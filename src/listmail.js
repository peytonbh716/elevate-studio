/* What happens to an email to the list after it leaves: delivered, bounced, opened, clicked, unsubscribed. One row for each email sent (list_mail),
   kept in this studio's own database and nowhere else. The code in an email's links (mid) is random and says nothing about who it is for.
   tr says what was counted for that email: 1 opens, 2 clicks, 3 both. A rate is worked out over the emails where it was counted, so switching it off never reads as "nobody opened".
   A click is only ever sent on to an address that was in the email when it left (list_links), so these links cannot be made to lead anywhere else. */
import { HttpError } from './http.js';
export const LIST_SQL = [
  `create table if not exists list_mail(id text primary key, studio_id text not null, k text not null, cid text not null, step text not null default '', sid text not null, v text not null default '', at text not null, st text not null default 'sent', rid text not null default '', o1 text not null default '', ol text not null default '', o integer not null default 0, c1 text not null default '', cl text not null default '', c integer not null default 0, u1 text not null default '', tr integer not null default 0)`,
  'create index if not exists list_mail_c on list_mail(studio_id, cid)', 'create index if not exists list_mail_s on list_mail(studio_id, sid)', 'create index if not exists list_mail_r on list_mail(rid)',
  "create table if not exists list_links(id text primary key, studio_id text not null, cid text not null, step text not null default '', url text not null, tag text not null default '')", 'create index if not exists list_links_c on list_links(studio_id, cid)',
  'create table if not exists list_clicks(mid text not null, lid text not null, studio_id text not null, n integer not null default 1, at text not null, primary key(mid, lid))', 'create index if not exists list_clicks_l on list_clicks(studio_id, lid)'
];
const midOk = s => /^[\w-]{16}$/.test(String(s || '')), lidOk = s => /^[a-f0-9]{14}$/.test(String(s || ''));
// Mail filters press every link to look for trouble, and some apps fetch pages ahead of time. Neither is a person.
const ROBOT = /bot\b|crawl|spider|slurp|scan|preview|barracuda|mimecast|proofpoint|symantec|fireeye|trendmicro|sophos|urldefense|safelinks|python|curl|wget|go-http|java\/|okhttp|headless|facebookexternalhit/i;
const plain = h => h.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>'), safe = u => u.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function withUtm(u, name) { try { const x = new URL(u); if ([...x.searchParams.keys()].some(k => /^utm_/i.test(k))) return u; x.searchParams.set('utm_source', 'email'); x.searchParams.set('utm_medium', 'email'); x.searchParams.set('utm_campaign', name); return x.href; } catch (e) { return u; } }

// Resend telling us an email arrived, bounced or was marked as spam. Mounted before request bodies are read, because the signature is over the untouched body.
export function mountResendIn(app, d) {
  const { q, wrap, limit, raw, crypto, withStudio, studioCfg } = d;
  app.post('/api/in/resend/:studio', limit('rsnd', 3000, 6e4), raw({ limit: 3e5 }), wrap(async (req, res) => {
    const sid = String(req.params.studio || ''), cfg = /^s[a-f0-9]{14}$/.test(sid) ? await studioCfg(sid).catch(() => null) : null; if (!cfg || !cfg.resendWh) throw new HttpError(404, 'Not connected.');
    const body = req.body.toString('utf8'), id = String(req.get('svix-id') || ''), ts = String(req.get('svix-timestamp') || ''), given = String(req.get('svix-signature') || '').split(' ').map(x => x.slice(x.indexOf(',') + 1));
    const want = crypto.createHmac('sha256', Buffer.from(cfg.resendWh.replace(/^whsec_/, ''), 'base64')).update(`${id}.${ts}.${body}`).digest('base64'), same = g => g.length === want.length && crypto.timingSafeEqual(Buffer.from(g), Buffer.from(want));
    if (!id || !ts || !given.some(same) || !(Math.abs(Date.now() / 1000 - Number(ts)) <= 300)) throw new HttpError(400, 'Bad signature.');
    let ev; try { ev = JSON.parse(body); } catch (e) { throw new HttpError(400, 'That request could not be read.'); }
    const x = (ev && ev.data) || {}, rid1 = String(x.email_id || ''), kind = String((ev || {}).type || ''), hard = kind === 'email.bounced' && !/^(temporary|transient|undetermined)$/i.test(String((x.bounce || {}).type || '')); if (!rid1) return res.json({ received: true });
    const [m] = await q('select id, sid, st from list_mail where studio_id=$1 and rid=$2', [sid, rid1]); if (!m) return res.json({ received: true, ignored: true });   // a one-to-one email
    const st = kind === 'email.delivered' ? (m.st === 'sent' ? 'delivered' : '') : kind === 'email.complained' ? 'complaint' : kind === 'email.bounced' ? 'bounced' : ''; if (st) await q('update list_mail set st=$1 where id=$2', [st, m.id]);
    if (hard || kind === 'email.complained') await withStudio(sid, null, api => api.call('listBounce(a)', { sid: m.sid, why: hard ? 'bounced' : 'complaint' })); res.json({ received: true });
  }));
}

export function mountListMail(app, d) {
  const { q, qAll, wrap, limit, auth, staff, owner, sameSite, rid, sha, withStudio, studioCfg, putSecret, baseUrl, accessOf, emailHtml, bg, dot, RESEND_URL } = d, now = () => new Date().toISOString();
  const may = async req => { const acc = await accessOf(req); if (acc && !acc.pages.includes('messages')) throw new HttpError(403, 'Your login cannot see email.'); if (acc && acc.see === 'own') throw new HttpError(403, 'Your login cannot see the email list.'); return req.user.studio_id; };
  /* Gets a set of emails ready to leave: writes one row each, makes the designed version, and puts the counting links in. `o`: what the owner lets Elevate count. */
  async function ready(sid, base, list, o) {
    if (!list.length) return; const t = now(), links = new Map();
    for (const m of list) {
      m.mid = rid(12); const tok = String(m.unsub || '').split('/').pop(); if (tok) { m.body = m.body.split(`/unsubscribe/${tok})`).join(`/unsubscribe/${tok}?m=${m.mid})`); m.unsub += '?m=' + m.mid; }
      const pre = String(m.pre || '').trim(), on = base && /^https?:/.test(base); let html = emailHtml(m.body);
      html = html.replace(/href="(https?:\/\/[^"]+)"/g, (all, h) => { let u = plain(h); if (/\/(api\/public\/)?unsubscribe\//.test(u) && tok && u.includes(tok)) return all; if (o.utm) u = withUtm(u, m.utm || ''); if (!o.clicks || !on) return `href="${safe(u)}"`;
        const lid = sha([sid, m.cid, m.step || '', u].join('\n')).slice(0, 14); links.set(lid, { id: lid, cid: m.cid, step: m.step || '', url: u.slice(0, 2000), tag: m.tag || '' }); return `href="${base}/m/c/${m.mid}/${lid}"`; });
      m.html = (pre ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${safe(pre)}${'&nbsp;&zwnj;'.repeat(60)}</div>` : '') + `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#222">${html}</div>` + (o.opens && on ? `<img src="${base}/m/o/${m.mid}.gif" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0">` : '');
    }
    if (links.size) await q("insert into list_links(id, studio_id, cid, step, url, tag) select json_extract(value,'$.id'), $1, json_extract(value,'$.cid'), json_extract(value,'$.step'), json_extract(value,'$.url'), json_extract(value,'$.tag') from json_each($2) where true on conflict(id) do update set tag=excluded.tag", [sid, JSON.stringify([...links.values()])]);
    await q("insert into list_mail(id, studio_id, k, cid, step, sid, v, tr, at) select json_extract(value,'$.id'), $1, json_extract(value,'$.k'), json_extract(value,'$.cid'), json_extract(value,'$.step'), json_extract(value,'$.sid'), json_extract(value,'$.v'), $4, $2 from json_each($3)", [sid, t, JSON.stringify(list.map(m => ({ id: m.mid, k: m.key, cid: m.cid, step: m.step || '', sid: m.sid, v: m.v || '' }))), base && /^https?:/.test(base) ? (o.opens ? 1 : 0) + (o.clicks ? 2 : 0) : 0]);
  }
  const drop = (sid, list) => q('delete from list_mail where studio_id=$1 and id in (select value from json_each($2))', [sid, JSON.stringify(list.map(m => m.mid).filter(Boolean))]);
  const done = async (sid, list, ok, ids) => { const l = list.filter(m => m.mid); if (!l.length) return; if (!ok) return q("update list_mail set st='failed' where studio_id=$1 and id in (select value from json_each($2))", [sid, JSON.stringify(l.map(m => m.mid))]); if (ids && ids.length === list.length) await q("update list_mail set rid=(select json_extract(j.value,'$.r') from json_each($2) j where json_extract(j.value,'$.m')=list_mail.id) where studio_id=$1 and id in (select json_extract(value,'$.m') from json_each($2))", [sid, JSON.stringify(list.map((m, i) => ({ m: m.mid, r: String(ids[i] || '').slice(0, 80) })))]); };
  // What everybody did, for segments and for picking the better subject line. `cids`: campaigns a segment asks about.
  async function engage(sid, cids) {
    const by = {}, camp = {}; (await q("select sid, sum(st<>'failed' and st<>'bounced' and tr>0) as n, sum(o1<>'' or c1<>'') as o, sum(c1<>'') as c, max(case when ol > cl then ol else cl end) as lo, max(cl) as lc from list_mail where studio_id=$1 group by sid", [sid])).forEach(r => { by[r.sid] = [Number(r.n) || 0, Number(r.o) || 0, Number(r.c) || 0, r.lo || '', r.lc || '']; });
    const l = (cids || []).filter(x => /^[\w-]{1,40}$/.test(x)).slice(0, 40); l.forEach(c => { camp[c] = {}; });
    if (l.length) (await q("select cid, sid, max(case when c1<>'' then 2 when o1<>'' then 1 when tr & 1 then 0 else -1 end) as lv from list_mail where studio_id=$1 and st<>'failed' and cid in (select value from json_each($2)) group by cid, sid", [sid, JSON.stringify(l)])).forEach(r => { camp[r.cid][r.sid] = Number(r.lv) || 0; }); return { by, camp };
  }
  const abScore = async (sid, cids) => { const out = {}; if (!cids.length) return out; (await q("select cid, v, count(*) as n, sum(o1<>'' or c1<>'') as o, sum(c1<>'') as c from list_mail where studio_id=$1 and st<>'failed' and v<>'' and cid in (select value from json_each($2)) group by cid, v", [sid, JSON.stringify(cids)])).forEach(r => { (out[r.cid] = out[r.cid] || {})[r.v] = { n: Number(r.n), open: Number(r.o) / Math.max(1, Number(r.n)), click: Number(r.c) / Math.max(1, Number(r.n)) }; }); return out; };

  /* ---------- opens and clicks ---------- */
  app.get('/m/o/:file', wrap(async (req, res) => {
    const id = String(req.params.file || '').replace(/\.gif$/, ''); if (midOk(id) && req.raw.method !== 'HEAD') { const t = now(); await q("update list_mail set o=o+1, ol=$1, o1=case when o1='' then $1 else o1 end where id=$2", [t, id]).catch(() => { }); }
    res.set('Cache-Control', 'no-store, private').type('image/gif').send(dot());
  }));
  app.get('/m/c/:mid/:lid', wrap(async (req, res) => {
    const { mid, lid } = req.params, [l] = midOk(mid) && lidOk(lid) ? await q('select * from list_links where id=$1', [lid]) : []; if (!l || !/^https?:\/\//i.test(l.url)) throw new HttpError(404, 'This link is not valid.');
    const ua = String(req.get('user-agent') || ''), ahead = /prefetch|preview/i.test([req.get('purpose'), req.get('sec-purpose'), req.get('x-moz')].join(' ')), [m] = await q('select id, sid, at, c1 from list_mail where id=$1 and studio_id=$2 and cid=$3', [mid, l.studio_id, l.cid]);
    // Anything in the first seconds after it left is a mail filter trying the links, not a reader.
    if (m && req.raw.method !== 'HEAD' && ua && !ROBOT.test(ua) && !ahead && Date.now() - Date.parse(m.at) > 8000) { const t = now(); await qAll([["update list_mail set c=c+1, cl=$1, c1=case when c1='' then $1 else c1 end where id=$2", [t, mid]], ['insert into list_clicks(mid, lid, studio_id, n, at) values($1,$2,$3,1,$4) on conflict(mid, lid) do update set n=n+1', [mid, lid, l.studio_id, t]]]).catch(() => { }); if (!m.c1 && l.tag) bg(withStudio(l.studio_id, null, api => api.call('listTagOp(a)', { sid: m.sid, tag: l.tag }))); }
    res.set({ 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex' }); res.redirect(l.url);
  }));

  /* ---------- the numbers ---------- */
  app.get('/api/list/stats', auth, staff, limit('liststats', 600, 36e5), wrap(async (req, res) => {
    const sid = await may(req), cfg = await studioCfg(sid), [rows, hours] = await qAll([["select cid, step, v, count(*) as n, sum(st='failed') as f, sum(st='delivered') as d, sum(st='bounced') as b, sum(st='complaint') as x, sum(o1<>'' or c1<>'') as o, sum(o) as ot, sum(c1<>'') as c, sum(c) as ct, sum(u1<>'') as u, sum(st<>'failed' and st<>'bounced' and (tr & 1)) as no, sum(st<>'failed' and st<>'bounced' and (tr & 2)>0) as nc, min(at) as a, max(at) as z from list_mail where studio_id=$1 group by cid, step, v", [sid]], ["select strftime('%w', o1) as w, strftime('%H', o1) as h, count(*) as n from list_mail where studio_id=$1 and o1<>'' group by w, h", [sid]]]);
    res.json({ rows, hours, bounce: cfg.bulk ? (cfg.resendWh ? 'on' : 'off') : '' });
  }));
  app.get('/api/list/report/:cid', auth, staff, limit('listrep', 600, 36e5), wrap(async (req, res) => {
    const sid = await may(req), cid = String(req.params.cid), step = String(req.query.step || ''), one = step ? ' and step=$3' : '', p = step ? [sid, cid, step] : [sid, cid];
    const [people, links] = await qAll([[`select sid, step, v, at, st, o1, o, c1, c, u1 from list_mail where studio_id=$1 and cid=$2${one} order by at desc limit 20000`, p], [`select l.id, l.url, l.step, coalesce(sum(k.n),0) as n, count(k.mid) as people from list_links l left join list_clicks k on k.lid=l.id and k.studio_id=l.studio_id where l.studio_id=$1 and l.cid=$2${step ? ' and l.step=$3' : ''} group by l.id order by people desc, n desc limit 200`, p]]);
    res.json({ people: people.map(r => [r.sid, r.at, r.st, r.o1, Number(r.o), r.c1, Number(r.c), r.u1, r.v, r.step]), links: links.map(l => ({ id: l.id, url: l.url, step: l.step, n: Number(l.n), people: Number(l.people) })) });
  }));
  app.get('/api/list/link/:lid', auth, staff, limit('listrep', 600, 36e5), wrap(async (req, res) => { const sid = await may(req); res.json({ sids: (await q('select distinct m.sid from list_clicks k join list_mail m on m.id=k.mid where k.studio_id=$1 and k.lid=$2', [sid, String(req.params.lid)])).map(r => r.sid) }); }));
  app.get('/api/list/engage', auth, staff, limit('listrep', 600, 36e5), wrap(async (req, res) => { const sid = await may(req); res.json(await engage(sid, String(req.query.c || '').split(',').filter(Boolean))); }));
  app.get('/api/list/person/:sub', auth, staff, limit('listrep', 600, 36e5), wrap(async (req, res) => {
    const sid = await may(req), id = String(req.params.sub), [mail, clicks] = await qAll([['select id, cid, step, at, st, o1, o, c1, c, u1 from list_mail where studio_id=$1 and sid=$2 order by at desc limit 200', [sid, id]], ['select k.mid, l.url, k.n from list_clicks k join list_links l on l.id=k.lid join list_mail m on m.id=k.mid where k.studio_id=$1 and m.sid=$2 limit 500', [sid, id]]]);
    res.json({ mail: mail.map(m => Object.assign(m, { links: clicks.filter(c => c.mid === m.id).map(c => c.url) })) });
  }));

  /* ---------- bounces and spam complaints, told by Resend ---------- */
  async function hook(sid, base, cfg) {
    if (!/^https:/.test(base || '') && !d.test()) return '';
    try { const r = await fetch(RESEND_URL() + '/webhooks', { method: 'POST', headers: { Authorization: 'Bearer ' + cfg.bulk.resendKey, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000), body: JSON.stringify({ endpoint: `${base}/api/in/resend/${sid}`, events: ['email.delivered', 'email.bounced', 'email.complained'] }) }), j = await r.json().catch(() => ({})), sec = String(j.signing_secret || (j.data || {}).signing_secret || ''), id = String(j.id || (j.data || {}).id || ''); if (r.ok && sec) { await putSecret(sid, 'resend_wh', sec); await putSecret(sid, 'resend_whid', id); return 'on'; } if (r.status >= 500 || r.status === 429) return ''; }
    catch (e) { return ''; } return 'no';
  }
  app.post('/api/list/bounces', auth, owner, sameSite, limit('bounces', 20, 36e5), wrap(async (req, res) => { const sid = req.user.studio_id, cfg = await studioCfg(sid); if (!cfg.bulk) throw new HttpError(400, 'Set up Resend first.'); const r = cfg.resendWh ? 'on' : await hook(sid, baseUrl(req), cfg); if (r !== 'on') throw new HttpError(400, r === 'no' ? 'Resend did not allow it. Your API key can probably only send. In Resend, make a key with Full access and save it here.' : 'Resend could not be reached. Try again in a minute.'); res.json({ bounce: 'on' }); }));
  const left = (sid, mid) => (midOk(mid) ? q("update list_mail set u1=$1 where id=$2 and studio_id=$3 and u1=''", [now(), String(mid), sid]).catch(() => { }) : null);
  return { ready, drop, done, engage, abScore, left };
}
