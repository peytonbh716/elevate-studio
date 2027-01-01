/* Refer friends. The counting happens on elevatecrm.co (a separate project); this file is everything a copy of Elevate says to it:
   a random install ID, this copy's address, its version, whether the install is new, a referral code if one was typed, and the Skool email
   once the owner types it. Never leads, clients, messages, payments or galleries.
   REFER_URL = "off" (a variable in Cloudflare) switches all of it off. If the counter is down, nothing here stops or slows anything else. */
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async t => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
// A pasted link ("elevatecrm.co/r/7KM4QX?x=1") or just the code. '' when it cannot be one.
export const referCode = v => { const t = String(v || '').trim().toUpperCase(), m = /\/R\/([A-Z0-9]{6})(?![A-Z0-9])/.exec(t) || /^#?([A-Z0-9]{6})$/.exec(t.replace(/[\s-]/g, '')); return m ? m[1] : ''; };
const WAIT = [2, 10, 60, 360, 1440];   // minutes between tries
export function mountRefer(app, d) {
  const { q, getMeta, setMeta, auth, sameSite, limit, wrap, HttpError, baseUrl, VERSION, vars } = d;
  const base = () => { const u = vars().REFER_URL; return u === 'off' ? '' : String(u || 'https://elevatecrm.co/r').replace(/\/$/, ''); };
  const read = async () => { try { return JSON.parse(await getMeta('refer')) || null; } catch (e) { return null; } }, keep = s => setMeta('refer', JSON.stringify(s));
  const fresh = () => hex(crypto.getRandomValues(new Uint8Array(32)));
  /* What this copy knows about itself. { id, kind: new|old, code: typed, at, done, tries, next, last } . "new" is only ever written at the very first sign-up. */
  async function mine() { let s = await read(); if (s && s.id) return s; s = Object.assign({ id: fresh(), kind: 'old', at: Date.now() }, s || {}); await q('insert into meta(key, val) values($1,$2) on conflict (key) do nothing', ['refer', JSON.stringify(s)]); s = await read(); if (!s || !s.id) { s = Object.assign({ id: fresh(), kind: 'old', at: Date.now() }, s || {}); await keep(s); } return s; }
  async function call(path, body, ms) {
    const r = await fetch(base() + '/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) }), j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'The referral counter did not answer.'), { told: r.status === 400 && j.error, status: r.status }); return j;
  }
  async function hello(s, addr, ms, trip) {
    const j = await call('hello', { id: s.id, addr, home: (await getMeta('wdev')) || '', v: VERSION, kind: s.kind, code: s.code || '', trip: !!trip }, ms), now = (await read()) || s;
    await keep(Object.assign(now, { done: true, tries: 0, next: 0, last: { code: j.code, link: j.link, need: j.need, have: j.have, days: j.days, unlock: j.unlock, words: j.words, at: Date.now() } })); return j;
  }
  // Only the owner of this copy: somebody who owns the first business made in it. Not team members, and not clients.
  const boss = wrap(async (req, res, next) => { const [r] = await q("select m.user_id from memberships m join studios s on s.id = m.studio_id where m.role='owner' and m.user_id=$1 and s.id = (select id from studios order by created_at, id limit 1)", [req.user.id]); if (!r || req.user.role !== 'owner') throw new HttpError(403, 'Only the owner of this Elevate can open this.'); next(); });
  // The counter calls this to make sure the address is this very copy. The answer fits only this question and gives nothing away.
  app.get('/api/refer/proof', limit('rproof', 60, 6e4), wrap(async (req, res) => {
    const n = String(req.query.n || ''); if (!base() || !/^[a-f0-9]{32}$/.test(n)) throw new HttpError(404, 'Not found.'); const s = await read(), [c] = await q('select count(*)::int as n from studios'); if (!s || !s.id) throw new HttpError(404, 'Not found.');
    res.json({ elevate: true, owner: Number(c.n) > 0, v: VERSION, p: await sha(n + '.' + s.id) });
  }));
  // Right after the account is made: checks in, and when no code was typed, says where to go for a moment so elevatecrm.co can read the code it saved.
  app.post('/api/refer/start', auth, sameSite, limit('rstart', 20, 36e5), boss, wrap(async (req, res) => {
    if (!base()) return res.json({}); const s = await mine(); if (s.kind !== 'new' || Date.now() - s.at > 36e5) return res.json({});
    try { const j = await hello(s, baseUrl(req), 3500, true); res.json({ go: j.go && j.go.startsWith(base() + '/back?t=') ? j.go : '' }); } catch (e) { res.json({}); }
  }));
  app.get('/api/refer', auth, limit('rget', 120, 36e5), boss, wrap(async (req, res) => {
    if (!base()) return res.json({ off: true }); const s = await mine(); try { const j = await hello(s, baseUrl(req), 5000); delete j.go; res.json(j); } catch (e) { res.json(s.last ? Object.assign({ ok: true, old: true }, s.last) : { wait: true }); }
  }));
  app.post('/api/refer/skool', auth, sameSite, limit('rskool', 12, 36e5), boss, wrap(async (req, res) => {
    const s = await mine(), email = String((req.body || {}).email || '').trim().slice(0, 200); if (!base()) throw new HttpError(400, 'Referrals are switched off for this copy.');
    try { res.json(await call('skool', { id: s.id, email }, 15000)); } catch (e) { throw new HttpError(400, e.told || 'That did not go through. Try again in a few minutes.'); }
  }));
  // Only for the person who runs the counter: a one-time way in to its private page. The counter decides who that is, by the address it has checked.
  app.post('/api/refer/owner', auth, sameSite, limit('rowner', 30, 36e5), boss, wrap(async (req, res) => {
    const s = await mine(); if (!base()) throw new HttpError(404, 'Not found.'); let j; try { j = await call('owner', { id: s.id }, 8000); } catch (e) { throw new HttpError(404, 'That page is not available here.'); }
    if (!j.go || !j.go.startsWith(base() + '/admin?in=')) throw new HttpError(404, 'That page is not available here.'); res.json({ go: j.go });
  }));
  let first = '', offer = '';   // offer: the counter's own words, so the line on Home follows a changed number or reward
  return {
    // Should this person see Refer friends? The server checks again (boss); this only decides whether the menu shows it. The first business is looked up once, in the background.
    sees(user, brands) { if (!base() || user.role !== 'owner') return false; if (!first) { q('select id from studios order by created_at, id limit 1').then(async r => { first = (r[0] || {}).id || ''; offer = String((((await read()) || {}).last || {}).words?.about || ''); }).catch(() => { }); return true; } return (brands || []).some(b => b.id === first && b.role === 'owner') && (offer || true); },
    // A business was deleted, so the first one may be another one now.
    moved() { first = ''; },
    // The first account on a new copy. Called from sign-up; it may fail without anyone noticing.
    async born(raw) { if (!base()) return; const [c] = await q('select count(*)::int as n from studios'); if (Number(c.n) !== 1 || (await read())) return; const code = referCode(raw); await keep({ id: fresh(), kind: 'new', at: Date.now(), next: Date.now() + 9e4, ...(code ? { code } : {}) }); },
    // The name Cloudflare gave this copy ("elevate.jane.workers.dev"), noted the first time it is opened there. It stays the same when a domain is added later.
    async seen(req) { const h = String(req.origin || ''); if (/^https:\/\/[a-z0-9.-]+\.workers\.dev$/i.test(h) && !(await getMeta('wdev'))) await setMeta('wdev', h); },
    // From the every-minute job: an install that has not been able to check in yet tries again, further and further apart.
    async tick() {
      if (!base()) return; let s = await read(); if (s && (s.done || (s.next || 0) > Date.now())) return !!s.done; const [c] = await q('select count(*)::int as n from studios'); if (!Number(c.n)) return; if (!s || !s.id) s = await mine();
      const addr = (await getMeta('base_url')) || (await getMeta('wdev')); if (!addr) return; try { await hello(s, addr, 8000); return true; } catch (e) { const now = (await read()) || s, n = (now.tries || 0) + 1; await keep(Object.assign(now, { tries: n, next: Date.now() + WAIT[Math.min(n, WAIT.length) - 1] * 6e4 })); }
    }
  };
}
