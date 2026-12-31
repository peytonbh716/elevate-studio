// Talks to a mailbox directly, the way a mail app does: sends through SMTP and reads new mail through IMAP.
// Used for "Connect Gmail" (the studio's own address plus a Google app password). Nothing here changes the mailbox:
// the inbox is opened read-only, so messages are never marked as read, moved or deleted.
import { connect } from 'cloudflare:sockets';
import { Buffer } from 'node:buffer';

const enc = new TextEncoder();
const b64 = s => Buffer.from(s, 'utf8').toString('base64');
const clean = s => String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').trim();
const word = s => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);          // header text that is not plain ASCII

function open(host, port, tls) {
  const sock = connect({ hostname: host, port }, { secureTransport: tls ? 'on' : 'off' });
  const rd = sock.readable.getReader(), wr = sock.writable.getWriter(); let buf = new Uint8Array(0);
  const more = async () => { const { value, done } = await rd.read(); if (done) throw new Error('The mail server closed the connection.'); const n = new Uint8Array(buf.length + value.length); n.set(buf); n.set(value, buf.length); buf = n; };
  return {
    async line() { for (;;) { const i = buf.indexOf(10); if (i >= 0) { const l = Buffer.from(buf.subarray(0, i + 1)).toString('latin1').replace(/\r?\n$/, ''); buf = buf.slice(i + 1); return l; } await more(); } },
    async bytes(n) { while (buf.length < n) await more(); const b = buf.slice(0, n); buf = buf.slice(n); return b; },
    write: t => wr.write(typeof t === 'string' ? enc.encode(t) : t),
    close: () => { try { sock.close(); } catch (e) { /* already closed */ } }
  };
}
// Give up rather than hang if the mail server stops answering.
const within = (ms, c, work) => { let timer; return Promise.race([work, new Promise((_, no) => { timer = setTimeout(() => { c.close(); no(new Error('The mail server took too long to answer.')); }, ms); })]).finally(() => { clearTimeout(timer); c.close(); }); };

/* ---------- sending ---------- */
// cfg: { host, port, tls, user, pass }. msg: { fromName, to, subject, text, html, replyTo }. With no msg it only checks the login.
export function smtpSend(cfg, msg) {
  const c = open(cfg.host, cfg.port, cfg.tls);
  return within(msg && (msg.files || []).length ? 90000 : 20000, c, (async () => {
    const expect = async code => { let l; do { l = await c.line(); } while (/^\d{3}-/.test(l)); if (!l.startsWith(String(code))) throw Object.assign(new Error(l.slice(4, 200) || 'The mail server refused.'), { code: l.slice(0, 3) }); };
    const say = async (t, code) => { await c.write(t + '\r\n'); await expect(code); };
    await expect(220); await say('EHLO crm.invalid', 250);
    await say('AUTH PLAIN ' + b64('\0' + cfg.user + '\0' + cfg.pass), 235);
    if (msg) {
      if (/[<>\s]/.test(msg.to)) throw new Error('That address cannot be used.');
      const enc = t => (b64(String(t || '')).match(/.{1,76}/g) || ['']).join('\r\n'), mark = 'crm' + crypto.randomUUID().replace(/-/g, ''), part = (type, t) => `--${mark}\r\nContent-Type: ${type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${enc(t)}\r\n`;
      // With a designed version, the message holds both; the reader's mail app picks one.
      const body = msg.html ? part('text/plain', msg.text) + part('text/html', msg.html) + `--${mark}--` : enc(msg.text);
      // Files travel in an outer envelope: the message first, then each file.
      const files = msg.files || [], outer = 'mix' + crypto.randomUUID().replace(/-/g, ''), fold = b => Buffer.from(b).toString('base64').replace(/.{76}(?=.)/g, '$&\r\n');
      const kind = msg.html ? [`Content-Type: multipart/alternative; boundary="${mark}"`] : ['Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64'];
      const head = [`From: ${word(clean(msg.fromName).replace(/["<>]/g, ''))} <${cfg.user}>`, `To: <${msg.to}>`, `Subject: ${word(clean(msg.subject).slice(0, 300))}`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
        `Message-ID: <${crypto.randomUUID()}@${cfg.user.split('@')[1] || 'crm.invalid'}>`, 'MIME-Version: 1.0', ...(files.length ? [`Content-Type: multipart/mixed; boundary="${outer}"`] : kind)];
      if (msg.replyTo && !/[<>\s]/.test(msg.replyTo)) head.push(`Reply-To: <${msg.replyTo}>`);
      await say(`MAIL FROM:<${cfg.user}>`, 250); await say(`RCPT TO:<${msg.to}>`, 250); await say('DATA', 354);
      if (!files.length) await say(head.join('\r\n') + '\r\n\r\n' + body + '\r\n.', 250);
      else {   // one file at a time, so a big one is never held several times over
        await c.write(head.join('\r\n') + `\r\n\r\n--${outer}\r\n${kind.join('\r\n')}\r\n\r\n${body}\r\n`);
        for (const f of files) { const plain = clean(f.name).replace(/[^\x20-\x7e]|["\\]/g, '_'); await c.write(`--${outer}\r\nContent-Type: ${f.type}\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(clean(f.name)).replace(/['()*]/g, x => '%' + x.charCodeAt(0).toString(16).toUpperCase())}\r\n\r\n`); await c.write(fold(f.data) + '\r\n'); }
        await say(`--${outer}--\r\n.`, 250);
      }
    }
    await c.write('QUIT\r\n');
  })());
}

/* ---------- reading ---------- */
const qp = s => s.replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
const decode = (latin1, charset) => { const bytes = Buffer.from(latin1, 'latin1'); try { return new TextDecoder(charset || 'utf-8').decode(bytes); } catch (e) { return new TextDecoder('utf-8').decode(bytes); } };
const words = s => String(s || '').replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=(\s+(?==\?))?/g, (m, cs, kind, text) => decode(/b/i.test(kind) ? Buffer.from(text, 'base64').toString('latin1') : qp(text.replace(/_/g, ' ')), cs));
function headers(block) { const h = {}; block.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/).forEach(l => { const i = l.indexOf(':'); if (i > 0) { const k = l.slice(0, i).toLowerCase(); if (!(k in h)) h[k] = l.slice(i + 1).trim(); } }); return h; }
const param = (v, name) => { const m = new RegExp(name + '\\s*=\\s*("([^"]*)"|[^;\\s]+)', 'i').exec(v || ''); return m ? (m[2] !== undefined ? m[2] : m[1]) : ''; };
const fromHtml = s => s.replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
// Finds the readable text of one message part. Prefers plain text, falls back to the web version with tags removed.
function partText(raw, depth) {
  const cut = raw.search(/\r?\n\r?\n/), h = headers(cut < 0 ? raw : raw.slice(0, cut)), body = cut < 0 ? '' : raw.slice(cut).replace(/^\r?\n\r?\n/, '');
  const type = (h['content-type'] || 'text/plain').toLowerCase(), boundary = param(h['content-type'], 'boundary');
  if (type.startsWith('multipart/') && boundary && depth < 5) {
    const parts = body.split('--' + boundary).slice(1).filter(p => !p.startsWith('--')).map(p => partText(p.replace(/^\r?\n/, ''), depth + 1)).filter(Boolean);
    return parts.find(p => p.kind === 'plain') || parts.find(p => p.kind === 'html') || null;
  }
  if (!type.startsWith('text/') || /attachment/i.test(h['content-disposition'] || '')) return null;
  const te = (h['content-transfer-encoding'] || '').toLowerCase(), bin = te === 'base64' ? Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('latin1') : te === 'quoted-printable' ? qp(body) : body;
  const text = decode(bin, param(h['content-type'], 'charset'));
  return type.startsWith('text/html') ? { kind: 'html', text: fromHtml(text) } : { kind: 'plain', text };
}
// Keeps what the person wrote and drops the quoted copy of the email they were replying to.
function trimQuote(t) {
  const lines = t.replace(/\r/g, '').split('\n'); let end = lines.length;
  for (let i = 0; i < lines.length; i++) if (/^On .{6,200}wrote:\s*$/.test(lines[i]) || /^-{2,}\s*Original Message/i.test(lines[i]) || (/^From: .+/.test(lines[i]) && /^(Sent|Date): /.test(lines[i + 1] || '')) || /^_{10,}$/.test(lines[i])) { end = i; break; }
  let out = lines.slice(0, end); while (out.length && (/^\s*>/.test(out[out.length - 1]) || !out[out.length - 1].trim())) out.pop();
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
export function parseMail(raw, whole) {
  const cut = raw.search(/\r?\n\r?\n/), h = headers(cut < 0 ? raw : raw.slice(0, cut)), part = partText(raw, 0);
  const from = (/<([^<>\s]+@[^<>\s]+)>/.exec(h.from || '') || /([^\s<>"]+@[^\s<>"]+)/.exec(h.from || '') || [])[1] || '';
  const when = new Date(h.date || ''), text = part ? (whole ? part.text : trimQuote(part.text)) : '';
  return { from: from.toLowerCase(), subject: words(h.subject).slice(0, 300), date: isNaN(when) ? '' : when.toISOString(), mid: (h['message-id'] || '').slice(0, 300), text: text.slice(0, 8000) };
}

// Which addresses a delivery failure is about, and the reason in plain words. A "delayed" notice is not a failure.
export function bouncedTo(raw) {
  const t = raw.replace(/\r?\n[ \t]+/g, ' '), out = new Set(); if (/^Action:\s*(delayed|delivered|relayed)/im.test(t) && !/^Action:\s*failed/im.test(t)) return [];
  for (const m of t.matchAll(/^X-Failed-Recipients:\s*(.+)$/gim)) m[1].split(',').forEach(a => out.add(a.trim().toLowerCase())); for (const m of t.matchAll(/^(?:Final|Original)-Recipient:\s*rfc822;\s*<?([^\s<>]+)/gim)) out.add(m[1].toLowerCase());
  const st = (/^Status:\s*(\d\.\d+\.\d+)/im.exec(t) || [])[1] || '', why = /^5\.1\./.test(st) ? 'That address does not exist.' : /^5\.2\.2/.test(st) ? 'Their mailbox is full.' : /^5\.7\./.test(st) ? 'Their mail service refused it.' : 'It came back undelivered.';
  return [...out].filter(a => /^[^@\s]+@[^@\s]+$/.test(a)).slice(0, 10).map(to => ({ to, why }));
}

// Looks for mail that arrived since last time. Only messages from an address in `wanted` are read; the rest are skipped.
// state: { v, last } from the previous run (or null the first time, which just marks "start from now").
// `lead`: { to, from }: mail the owner forwarded to their own +lead address becomes a lead. Only their own addresses count.
export function imapNew(cfg, state, wanted, lead) {
  const c = open(cfg.host, cfg.port, cfg.tls); let tag = 0;
  return within(25000, c, (async () => {
    // Sends one command and collects everything the server says back, including attached blocks of raw data.
    const cmd = async text => {
      const t = 'c' + (++tag), items = []; await c.write(`${t} ${text}\r\n`);
      for (;;) {
        let l = await c.line(); if (l.startsWith(t + ' ')) { if (!/^\S+ OK/i.test(l)) throw new Error(l.slice(t.length + 1, 200)); return items; }
        const item = { text: l, data: [] }; let m;
        while ((m = /\{(\d+)\}$/.exec(l))) { item.data.push(Buffer.from(await c.bytes(Number(m[1]))).toString('latin1')); l = await c.line(); item.text += ' ' + l; }
        items.push(item);
      }
    };
    const q = s => '"' + String(s).replace(/([\\"])/g, '\\$1') + '"';
    if (!/^\* OK/i.test(await c.line())) throw new Error('The mail server did not say hello.');
    await cmd(`LOGIN ${q(cfg.user)} ${q(cfg.pass)}`);
    const box = (await cmd('EXAMINE INBOX')).map(i => i.text).join(' '), v = Number((/UIDVALIDITY (\d+)/i.exec(box) || [])[1]) || 0, next = Number((/UIDNEXT (\d+)/i.exec(box) || [])[1]) || 1;
    const done = async out => { await c.write(`c${++tag} LOGOUT\r\n`); return out; };
    if (!state || state.v !== v || !(state.last >= 0)) return done({ state: { v, last: next - 1 }, messages: [] });
    const found = (await cmd(`UID SEARCH UID ${state.last + 1}:*`)).map(i => (/^\* SEARCH(.*)$/i.exec(i.text) || [])[1] || '').join(' ');
    const uids = found.split(/\s+/).map(Number).filter(n => n > state.last).sort((a, b) => a - b).slice(0, 40);
    if (!uids.length) return done({ state, messages: [], whole: true });
    const want = new Set(wanted), hits = [], fwd = [], leads = [], back = [], bounces = [];
    for (const it of await cmd(`UID FETCH ${uids.join(',')} (UID BODY.PEEK[HEADER.FIELDS (FROM TO CC DELIVERED-TO)])`)) {
      const uid = Number((/\bUID (\d+)/i.exec(it.text.replace(/\{\d+\}/g, '')) || [])[1]), hd = headers(it.data[0] || ''), from = (/<([^<>\s]+@[^<>\s]+)>/.exec(hd.from || '') || /([^\s<>":]+@[^\s<>"]+)/.exec(hd.from || '') || [])[1];
      if (uid && from && /^(mailer-daemon|postmaster)@/i.test(from)) { back.push(uid); continue; }   // a delivery failure
      if (uid && from && lead && lead.from.includes(from.toLowerCase()) && [hd.to, hd.cc, hd['delivered-to']].join(' ').toLowerCase().includes(lead.to)) { fwd.push(uid); continue; }
      if (uid && from && lead && (lead.forms || []).includes(from.toLowerCase())) { fwd.push(uid); continue; }   // the address the owner's website form writes from
      if (uid && from && want.has(from.toLowerCase())) hits.push(uid);
    }
    const messages = [];
    for (const uid of hits.slice(0, 10)) { const it = (await cmd(`UID FETCH ${uid} (UID BODY.PEEK[]<0.60000>)`)).find(i => i.data.length); if (it) messages.push(parseMail(it.data[0])); }
    for (const uid of fwd.slice(0, 10)) { const it = (await cmd(`UID FETCH ${uid} (UID BODY.PEEK[]<0.60000>)`)).find(i => i.data.length); if (it) { const x = parseMail(it.data[0], true); if (lead && (lead.forms || []).includes(x.from)) x.form = true; leads.push(x); } }
    for (const uid of back.slice(0, 8)) { const it = (await cmd(`UID FETCH ${uid} (UID BODY.PEEK[]<0.40000>)`)).find(i => i.data.length); if (it) bounces.push(...bouncedTo(it.data[0])); }
    return done({ state: { v, last: uids[uids.length - 1] }, messages, leads, bounces, whole: uids.length < 40 });
  })());
}
