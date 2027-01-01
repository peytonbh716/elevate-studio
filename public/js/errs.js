'use strict';
/* Notices when something in Elevate itself breaks. It keeps the kind of error and the place in the code, never what was on the screen.
   In the app, the owner or a team member is asked once whether to send it to the Elevate team, and sees exactly what would go.
   On a client's page (this file is loaded with data-quiet there) nobody is asked: it is only listed on the owner's Status page. */
(() => {
  const quiet = !!(document.currentScript && document.currentScript.hasAttribute('data-quiet')), seen = new Set(); let asked = 0, early = null, id = '';
  const IGNORE = /ResizeObserver|^Script error|Failed to fetch|Load failed|NetworkError|network connection was lost|aborted|The play\(\) request|NotAllowedError|request is not allowed by the user agent|Java object is gone|Importing a module script failed/i;
  // Words a browser puts in an error can hold something somebody typed, so anything in quotes, any address, email or longer number is taken out.
  const clean = s => String(s || '').replace(/\((reading|setting) '([\w$]{1,40})'\)/g, '($1 $2)').replace(/"[^"]*"|'[^']*'|`[^`]*`|“[^”]*”/g, '…').replace(/\S+@\S+/g, '…').replace(/https?:\/\/\S+/g, '…').replace(/\d{4,}/g, '…').replace(/[^\w .:()\[\]…,+*\/$-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
  const places = (stack, file, line) => { const out = []; for (const l of String(stack || '').split('\n')) { const m = /(?:at\s+(?:async\s+)?([\w$.[\] <>]{1,40}?)\s*\(?|^([\w$.]{0,40})@)?(?:https?:\/\/[^/\s]+)\/js\/([\w-]{1,30}\.js)[^:\s]*:(\d+)/.exec(l); if (m) out.push(`${(m[1] || m[2] || '').replace(/[^\w$.]/g, '').slice(0, 40)} ${m[3]}:${m[4]}`.trim()); if (out.length > 4) break; } if (!out.length && file) out.push(`${file}:${line || 0}`); return out; };
  const ours = src => { try { const u = new URL(src, location.href); return u.origin === location.origin && /^\/js\/[\w-]+\.js$/.test(u.pathname) ? u.pathname.slice(4) : ''; } catch (e) { return ''; } };
  const where = () => (quiet ? 'client page ' + (/^\/([a-z]+)/.exec(location.pathname) || [])[1] : 'page ' + String((location.hash || '#home').slice(1)).split('-')[0].replace(/[^a-z]/gi, '').slice(0, 30));
  const browser = () => { const u = navigator.userAgent; return (/Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Other') + (/Mobi/.test(u) ? ' on a phone' : ''); };
  const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CRM': '1' }, credentials: 'same-origin', body: JSON.stringify(body) }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const open = () => !!document.getElementById('content');
  function add(kind, msg, at) {
    const text = [clean(msg) || 'Unknown error', at.join(' < '), where(), browser()].filter(Boolean).join(' | '); if (seen.has(text) || seen.size > 12) return; seen.add(text);
    if (!quiet && !open()) early = early || text;
    post(quiet ? '/api/public/problem' : '/api/problem', { text }).then(r => { if (quiet || !r || !r.id) return; if (!open()) { id = r.id; return; } if (r.ask) ask(r.id, text, r.v); });
  }
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const btn = (t, cls, fn) => { const b = el('button', 'btn sm ' + cls, t); b.type = 'button'; b.onclick = fn; return b; };
  const sendIt = (pid, mail) => post('/api/problem/send', { id: pid, mail: !!mail });
  function ask(pid, text, v) {
    if (asked > 1 || document.getElementById('err-ask')) return; asked++;
    const box = el('div', 'err-ask'); box.id = 'err-ask'; box.setAttribute('role', 'alert'); box.append(el('b', '', 'Something in Elevate did not work'), el('p', 'small', 'If you were in the middle of something, check that it saved. Send this error so it can be fixed? It holds no client details.'));
    const d = el('details', 'small'), pre = el('code', '', text + ' | version ' + (v || '')); d.append(el('summary', '', 'See exactly what is sent'), pre); const l = el('label', 'check small'), c = el('input'); c.type = 'checkbox'; l.append(c, el('span', '', 'Add my email so I can hear back'));
    const row = el('div', 'row'); row.append(btn('Send', 'primary', async e => { e.target.disabled = true; const r = await sendIt(pid, c.checked); box.replaceChildren(el('b', '', r ? 'Sent. Thank you.' : 'That did not send. It is kept under Setup, Status.')); setTimeout(() => box.remove(), 3500); }), btn('Not now', '', () => box.remove())); box.append(d, l, row); document.body.append(box);
  }
  // Elevate never opened. Without this the page would stay on "Opening Elevate" for good.
  function stuck(broke) {
    const app = document.getElementById('app'); if (!app || open() || document.getElementById('err-stuck')) return; const b = el('div', 'err-stuck'); b.id = 'err-stuck';
    b.append(el('h1', '', broke ? 'Elevate could not open' : 'This is taking longer than usual'), el('p', '', broke ? 'Your data is safe. Reload the page first. If it happens again, go back to the version you had before.' : 'Your data is safe. Check your connection, then reload the page.')); const row = el('div', 'row'); row.append(btn('Reload', 'primary', () => location.reload()));
    if (broke) { const a = el('a', 'btn sm', 'Go back to the last version'); a.href = '/previous'; row.append(a, btn('Send the error', '', async e => { e.target.disabled = true; e.target.textContent = id && await sendIt(id, false) ? 'Sent. Thank you.' : 'That did not send'; })); } b.append(row); app.replaceChildren(b);
  }
  window.addEventListener('error', e => {
    const t = e.target; if (t && t !== window && t.tagName === 'SCRIPT') { const f = ours(t.src); if (f) add('app', 'A file did not load', [f]); return; } if (!e.message && !e.error) return;
    const msg = (e.error && e.error.message) || e.message, file = ours(e.filename), at = places(e.error && e.error.stack, file, e.lineno); if (IGNORE.test(msg) || IGNORE.test((e.error || {}).name || '') || !at.length) return; add('app', ((e.error || {}).name || 'Error') + ': ' + msg, at);
  }, true);
  window.addEventListener('unhandledrejection', e => { const r = e.reason; if (!r || typeof r !== 'object' || r.status || IGNORE.test(r.message || '') || IGNORE.test(r.name || '')) return; const at = places(r.stack); if (at.length) add('app', (r.name || 'Error') + ': ' + (r.message || ''), at); });
  if (!quiet) window.addEventListener('load', () => { setTimeout(() => { if (early) stuck(true); }, 2500); setTimeout(() => stuck(!!early), 25000); });
  // The server failed on something the app asked for. It hands back the number of its own note.
  window.errServer = p => { if (!quiet && p && p.id && !seen.has(p.id)) { seen.add(p.id); ask(p.id, String(p.text || ''), p.v); } };
})();
