/* The social calendar: posts written ahead of time. Instagram and Facebook posts go out by themselves through the studio's own Composio
   account, where the owner signed in to each app. For every other app (TikTok, Pinterest and so on) the person gets a notification at the
   set time with the caption and files ready to share.
   - A post waits as 'scheduled'. The every-minute job claims it ('posting') and works through it in small steps, each one written down
     before the next, so a run that stops half way carries on and nothing is ever posted twice.
   - When an app does not answer the moment it was asked to publish, the post is never tried again by itself: the owner is told to look first.
   - Instagram and Facebook fetch the pictures from an address of their own, open only while that post is being sent.
   - Files live in one hidden gallery per studio (project '~social'), so they use the same storage and the same limits as every gallery. */
export const SOCIAL_BOX = '~social';
export const SOCIAL_SQL = [`create table if not exists social_posts(id text primary key, studio_id text not null, status text not null default 'draft', at text not null default '', body text not null default '{}', state text not null default '{}', token text not null unique, who text not null default '', lock text not null default '', slim integer not null default 0, created_at text not null, updated_at text not null)`,
  'create index if not exists social_posts_due on social_posts(status, at)', 'create index if not exists social_posts_studio on social_posts(studio_id, at)'];
const cut = (v, n) => String(v == null ? '' : v).replace(/\r/g, '').replace(/[\x00-\x09\x0b-\x1f]+/g, ' ').trim().slice(0, n), idOk = s => /^[a-z0-9]{6,30}$/.test(String(s || ''));
export const AUTO = ['ig', 'fb'], HAND = ['tt', 'pin', 'yt', 'li', 'th']; const NAMES = { ig: 'Instagram', fb: 'Facebook', tt: 'TikTok', pin: 'Pinterest', yt: 'YouTube', li: 'LinkedIn', th: 'Threads' }, MAX_MEDIA = 10;
// The design a post was made from in the post maker: plain data the browser draws again when the post is opened. Kept as it is, up to a size.
const designOf = m => { if (!m || typeof m !== 'object' || Array.isArray(m) || !['car', 'reel'].includes(m.kind)) return null; const t = JSON.stringify(m); return t.length <= 60000 ? JSON.parse(t) : null; };
const unit = v => Math.max(0, Math.min(1, Number(v == null ? 0.5 : v) || 0));
export function socialClean(b) {
  b = b && typeof b === 'object' ? b : {}; const seen = new Set();
  return { make: designOf(b.make), caption: cut(b.caption, 5000), story: b.story === true, shape: ['auto', 'tall', 'square', 'wide', 'fit'].includes(b.shape) ? b.shape : 'auto', places: AUTO.concat(HAND).filter(k => (Array.isArray(b.places) ? b.places : []).includes(k)),
    media: (Array.isArray(b.media) ? b.media : []).filter(m => m && idOk(m.g) && idOk(m.i) && !seen.has(m.i) && seen.add(m.i)).slice(0, MAX_MEDIA).map(m => ({ g: String(m.g), i: String(m.i), kind: m.kind === 'video' ? 'video' : 'photo', src: m.src && idOk(m.src.g) && idOk(m.src.i) ? { g: String(m.src.g), i: String(m.src.i) } : null, fx: unit(m.fx), fy: unit(m.fy) })) };
}
// Instagram's and Facebook's answers come wrapped in different ways. This finds the first value with one of these names.
export function dig(o, names, deep = 0) { if (!o || typeof o !== 'object' || deep > 5) return ''; for (const k of names) if (['string', 'number'].includes(typeof o[k]) && String(o[k])) return String(o[k]); for (const v of Object.values(o)) { const r = dig(v, names, deep + 1); if (r) return r; } return ''; }
const listIn = (o, deep = 0) => { if (Array.isArray(o)) return o; if (!o || typeof o !== 'object' || deep > 4) return null; for (const k of ['data', 'items', 'pages', 'response_data', 'conversations', 'messages']) { const r = o[k] && listIn(o[k], deep + 1); if (r) return r; } return null; };
export { listIn };

/* g: what gallery.js lends (mine, serve, dropItem, bucket, key). d.social: { cfg, run(cfg, sid, tool, args), accounts(cfg, sid), keep(sid, k, v), notify(sid, who, note), access(req) } */
export function mountSocial(app, d, g) {
  const { q, auth, staff, sameSite, limit, wrap, HttpError, rid, bg } = d, so = d.social, now = () => new Date().toISOString(), nap = ms => new Promise(r => setTimeout(r, ms));
  // The calendar belongs to the business, not to one lead, so a login that only sees its own leads, or whose role leaves out Tools, does not get it.
  const gate = wrap(async (req, res, next) => { const acc = await so.access(req); if (acc && (acc.own || !acc.pages.includes('tools'))) throw new HttpError(403, 'Your role does not include the social calendar.'); next(); }), use = [auth, staff, gate];
  const js = v => { try { return JSON.parse(v || '{}') || {}; } catch (e) { return {}; } };
  const out = r => { const st = js(r.state), done = {}; Object.keys(st).forEach(k => { done[k] = { s: st[k].s || '', err: st[k].err || '', link: st[k].link || '' }; }); const b = socialClean(js(r.body)); return Object.assign(b, { make: undefined, made: b.make ? b.make.kind : '', id: r.id, status: r.status, at: r.at, state: done, slim: !!r.slim }); };
  const one = async req => { const r = (await q('select * from social_posts where id=$1 and studio_id=$2', [String(req.params.id || ''), req.user.studio_id]))[0]; if (!r) throw new HttpError(404, 'That post was not found.'); return r; };
  const acctOut = c => ({ composio: c.composio, ig: c.socIgId ? { id: c.socIgId, name: c.socIgName } : null, fb: c.socFbId ? { id: c.socFbId, name: c.socFbName } : null });
  const box = async sid => ((await q('select id from galleries where studio_id=$1 and project_id=$2 limit 1', [sid, SOCIAL_BOX]))[0] || {}).id || '';

  app.get('/api/social', ...use, wrap(async (req, res) => {
    const from = new Date(Date.now() - 200 * 864e5).toISOString(), rows = await q("select * from social_posts where studio_id=$1 and (at='' or at > $2 or status in ('draft','scheduled','failed')) order by at limit 600", [req.user.studio_id, from]);
    res.json({ posts: rows.map(out), acct: acctOut(await so.cfg(req.user.studio_id)), box: await box(req.user.studio_id) });
  }));
  // Looks at which accounts are signed in at Composio, and reads their names. Pressed by the owner, or once after coming back from signing in.
  app.post('/api/social/accounts', ...use, sameSite, limit('socacct', 40, 6e5), wrap(async (req, res) => {
    if (req.user.role !== 'owner') throw new HttpError(403, 'Only the account owner can connect accounts.');
    const sid = req.user.studio_id, c = await so.cfg(sid), want = String((req.body || {}).page || ''); if (!c.composio) throw new HttpError(400, 'Connect Composio first, under Setup, Integrations.');
    const on = await so.accounts(c, sid); let pages = [], note = '';
    if (on.instagram) { const r = await so.run(c, sid, 'INSTAGRAM_GET_USER_INFO', { fields: 'id,username,name,account_type' }); const id = r.ok ? dig(r.data, ['id', 'user_id']) : ''; if (id) { await so.keep(sid, 'soc_ig_id', id); await so.keep(sid, 'soc_ig_name', dig(r.data, ['username']).slice(0, 60)); } else note = 'Instagram: ' + (r.error || 'your account could not be read. It has to be a Business or Creator account.'); }
    else for (const k of ['soc_ig_id', 'soc_ig_name']) await so.keep(sid, k, '');
    if (on.facebook) { const r = await so.run(c, sid, 'FACEBOOK_LIST_MANAGED_PAGES', { fields: 'id,name', limit: 50 }); pages = (r.ok ? listIn(r.data) || [] : []).filter(x => x && x.id).map(x => ({ id: String(x.id), name: cut(x.name || 'Facebook page', 80) }));
      const pick = pages.find(x => x.id === want) || pages.find(x => x.id === c.socFbId) || pages[0]; if (pick) { await so.keep(sid, 'soc_fb_id', pick.id); await so.keep(sid, 'soc_fb_name', pick.name); } else note = note || 'Facebook: ' + (r.error || 'no page was found. Posts go to a Facebook page, not a personal profile.'); }
    else for (const k of ['soc_fb_id', 'soc_fb_name']) await so.keep(sid, k, '');
    res.json({ acct: acctOut(await so.cfg(sid)), pages, note: note.slice(0, 240), signed: { ig: !!on.instagram, fb: !!on.facebook } });
  }));
  app.post('/api/social/box', ...use, sameSite, wrap(async (req, res) => {
    const sid = req.user.studio_id; let id = await box(sid); if (!id) { id = 'g' + rid(9).replace(/[^a-z0-9]/gi, '').toLowerCase().padEnd(8, '0'); await q('insert into galleries(id, studio_id, project_id, name, token, created_at) values($1,$2,$3,$4,$5,$6)', [id, sid, SOCIAL_BOX, 'Social posts', sid + '.' + rid(24), now()]); } res.json({ id });
  }));

  // What has to be right before a post can wait to go out. Says it in words the person can act on.
  async function ready(sid, b, at) {
    const c = await so.cfg(sid); if (!b.places.length) throw new HttpError(400, 'Choose where to post it.'); if (!at) throw new HttpError(400, 'Choose a day and time.');
    if (b.places.includes('ig')) { if (!c.socIgId) throw new HttpError(400, 'Connect Instagram first, or untick it.'); if (!b.media.length) throw new HttpError(400, 'Instagram needs a photo or a video.'); if (b.caption.length > 2200) throw new HttpError(400, 'Instagram captions can be up to 2,200 characters.'); if ((b.caption.match(/#[\p{L}\p{N}_]+/gu) || []).length > 30) throw new HttpError(400, 'Instagram allows up to 30 hashtags.'); }
    if (b.places.includes('fb')) { if (!c.socFbId) throw new HttpError(400, 'Connect Facebook first, or untick it.'); if (!b.media.length && !b.caption) throw new HttpError(400, 'Write something or add a photo.'); if (b.story) throw new HttpError(400, 'Stories go to Instagram only. Untick Facebook, or turn Story off.'); }
    if (b.story && b.media.length !== 1) throw new HttpError(400, 'A story is one photo or one video.');
    if (b.media.length) { const have = new Map((await q(`select i.id, i.kind, i.size, i.price, i.paid, i.gallery_id from gallery_items i where i.studio_id=$1 and i.ready=1 and i.id in (${b.media.map((m, n) => '$' + (n + 2)).join(',')})`, [sid].concat(b.media.map(m => m.i)))).map(r => [r.id, r])); for (const m of b.media) { const r = have.get(m.i); if (!r || r.gallery_id !== m.g || !['photo', 'video'].includes(r.kind)) throw new HttpError(400, 'One of the files is gone. Take it out and add it again.'); m.kind = r.kind; if (r.kind === 'video' && b.places.includes('ig') && r.size > 300e6) throw new HttpError(400, 'Instagram takes videos up to 300 MB. Export a smaller copy of that one.'); } }
  }
  const when = v => { const t = Date.parse(String(v || '')); return Number.isFinite(t) && t > Date.UTC(2020, 0, 1) && t < Date.now() + 730 * 864e5 ? new Date(t).toISOString() : ''; };
  // Only files of the person's own studio, and never a film a client still has to pay for.
  async function owns(req, b) { const ok = new Map(); for (const m of b.media) { if (!ok.has(m.g)) ok.set(m.g, !!(await g.mine(req, m.g).catch(() => null))); if (!ok.get(m.g)) throw new HttpError(400, 'One of the files is gone. Take it out and add it again.'); } }
  const put = async (req, r) => {
    const b = req.body || {}, body = socialClean(b), at = when(b.at), was = r && b.make === undefined ? socialClean(js(r.body)).make : null, st = b.status === 'scheduled' ? 'scheduled' : 'draft', sid = req.user.studio_id; if (was) body.make = was; await owns(req, body); if (st === 'scheduled') await ready(sid, body, at);
    if (!r) { if (Number(((await q("select count(*) as n from social_posts where studio_id=$1 and status in ('draft','scheduled')", [sid]))[0] || {}).n) >= 400) throw new HttpError(400, 'You can plan 400 posts at a time.'); const id = 'p' + rid(9).replace(/[^a-z0-9]/gi, '').toLowerCase().padEnd(8, '0'); await q('insert into social_posts(id, studio_id, status, at, body, token, who, created_at, updated_at) values($1,$2,$3,$4,$5,$6,$7,$8,$8)', [id, sid, st, at, JSON.stringify(body), rid(24), req.user.id, now()]); return id; }
    // Only a post that is not on its way can change. The check is in the update itself, so a post claimed this second is left alone.
    const [hit] = await q("update social_posts set status=$1, at=$2, body=$3, state='{}', updated_at=$4 where id=$5 and studio_id=$6 and status in ('draft','scheduled','failed') returning id", [st, at, JSON.stringify(body), now(), r.id, sid]); if (!hit) throw new HttpError(409, 'This post is already going out, so it cannot be changed here.'); return r.id;
  };
  const sweep = async (sid, body, keep) => { const bx = await box(sid); if (!bx) return; const live = new Set(); (await q('select id, body from social_posts where studio_id=$1 and id<>$2', [sid, keep || ''])).forEach(r => (js(r.body).media || []).forEach(m => { live.add(m.i); if (m.src) live.add(m.src.i); })); if (keep) { const [r] = await q('select body from social_posts where id=$1', [keep]); (js((r || {}).body).media || []).forEach(m => { live.add(m.i); if (m.src) live.add(m.src.i); }); }
    const gone = [...new Set((body.media || []).flatMap(m => [m].concat(m.src || [])).filter(m => m.g === bx && !live.has(m.i)).map(m => m.i))]; for (const i of gone) await g.dropItem({ studio_id: sid, id: bx }, i); };
  /* The studio's own AI picks the photos and writes the words, from numbered sheets of small copies the browser made. Only when the owner
     switched it on (settings.social.aiPhotos) and saved their own key. Nothing else about the client is sent: no name, date or email. */
  app.post('/api/social/pick', ...use, sameSite, limit('socpick', 40, 36e5), wrap(async (req, res) => {
    const b = req.body || {}, sid = req.user.studio_id, c = await so.cfg(sid), n = Math.max(0, Math.min(96, Number(b.n) || 0)), want = Math.max(3, Math.min(30, Number(b.want) || 9)), sheets = (Array.isArray(b.sheets) ? b.sheets : []).filter(x => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{100,900000}$/.test(x)).slice(0, 4).map(x => x.slice(23)); if (!c.ai) throw new HttpError(400, 'Connect your own AI first, under Setup, Integrations.'); if (!(await so.aiOk(sid))) throw new HttpError(400, 'The account owner has to allow this first.'); if (!sheets.length || n < 3) throw new HttpError(400, 'There were no photos to look at.');
    const reel = b.kind === 'reel', dir = cut(b.dir, 600), about = b.wed ? 'a wedding photographer or filmmaker' : 'a small service business';
    const text = await so.ai(c, `You choose photos for one Instagram ${reel ? 'reel' : 'carousel'} by ${about}. The pictures are numbered 1 to ${n} on the contact sheets, in the order they were taken.\n${dir ? `The owner asked for this: "${dir}"\n` : ''}Choose the ${want} strongest pictures that belong together and tell one small story. Mix close and wide. Leave out near copies, closed eyes and anything unflattering. ${reel ? 'Put the most striking one first.' : 'The cover has to stop someone scrolling.'}\nThen write the words. Sound like a real person, plain and specific. No names, places, dates, prices, guest counts or promises unless the owner wrote them above. Do not claim anything you cannot see. No hashtags, no emojis, no exclamation marks.\nAnswer with JSON only: {"pick":[numbers in the order to show them],"cover":number,"title":"${reel ? 'the words on screen, at most 9 words' : 'the cover line, at most 6 words'}","lines":["up to 3 short lines, at most 14 words each, for slides between the photos"],"caption":"two to four short sentences"}`, sheets);
    let j = null; try { j = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch (e) { j = null; } const num = v => { const k = Math.round(Number(v)); return k >= 1 && k <= n ? k : 0; }, pick = [...new Set((j && Array.isArray(j.pick) ? j.pick : []).map(num).filter(Boolean))].slice(0, 30); if (pick.length < 3) throw new HttpError(400, 'Your AI sent back something Elevate could not use. Press Make it again.');
    res.json({ pick, cover: num(j.cover) || pick[0], title: cut(j.title, 90), lines: (Array.isArray(j.lines) ? j.lines : []).map(x => cut(x, 140)).filter(Boolean).slice(0, 3), caption: cut(j.caption, 1200) });
  }));
  app.post('/api/social', ...use, sameSite, limit('soc', 300, 6e5), wrap(async (req, res) => { const id = await put(req, null); res.status(201).json(out((await q('select * from social_posts where id=$1', [id]))[0])); }));
  app.post('/api/social/:id', ...use, sameSite, limit('soc', 300, 6e5), wrap(async (req, res) => { const r = await one(req); await put(req, r); bg(sweep(r.studio_id, js(r.body), r.id)); res.json(out(await one(req))); }));
  app.get('/api/social/:id/make', ...use, wrap(async (req, res) => { res.json({ make: socialClean(js((await one(req)).body)).make }); }));
  app.post('/api/social/:id/move', ...use, sameSite, limit('soc', 300, 6e5), wrap(async (req, res) => { const r = await one(req), at = when((req.body || {}).at); if (!at) throw new HttpError(400, 'Choose a day and time.'); const [hit] = await q("update social_posts set at=$1, updated_at=$2 where id=$3 and status in ('draft','scheduled','failed') returning id", [at, now(), r.id]); if (!hit) throw new HttpError(409, 'This post already went out.'); res.json(out(await one(req))); }));
  app.post('/api/social/:id/go', ...use, sameSite, limit('socgo', 60, 6e5), wrap(async (req, res) => {
    const r = await one(req), what = (req.body || {}).what, body = socialClean(js(r.body));
    if (what === 'done') { const st = js(r.state); HAND.forEach(k => { if (body.places.includes(k)) st[k] = { s: 'done' }; }); await q("update social_posts set status='posted', state=$1, updated_at=$2 where id=$3 and status='todo'", [JSON.stringify(st), now(), r.id]); }
    else if (what === 'now' || what === 'retry') { await ready(r.studio_id, body, now()); const st = js(r.state); if (what === 'retry') AUTO.forEach(k => { if (st[k] && st[k].s !== 'done') delete st[k]; });
      const [hit] = await q(`update social_posts set status='scheduled', at=$1, state=$2, lock='', updated_at=$1 where id=$3 and status in (${what === 'retry' ? "'failed'" : "'draft','scheduled'"}) returning id`, [now(), what === 'retry' ? JSON.stringify(st) : '{}', r.id]); if (!hit) throw new HttpError(409, 'This post is already going out.'); bg(run(r.id)); }
    else throw new HttpError(400, 'Not found.'); res.json(out(await one(req)));
  }));
  app.delete('/api/social/:id', ...use, sameSite, wrap(async (req, res) => { const r = await one(req); if (r.status === 'posting') throw new HttpError(409, 'This post is going out right now. Wait a minute and try again.'); await q('delete from social_posts where id=$1', [r.id]); await sweep(r.studio_id, js(r.body), ''); res.json({ ok: true }); }));
  // Where Instagram and Facebook fetch a file. Open only while the post is being sent, and only for the files in it.
  app.get('/api/public/social/:token/:file', limit('socimg', 600, 6e4), wrap(async (req, res) => {
    const t = String(req.params.token || ''), n = /^(\d)\.(jpg|mp4)$/.exec(String(req.params.file || '')), r = /^[\w-]{16,40}$/.test(t) && n ? (await q("select * from social_posts where token=$1 and status='posting'", [t]))[0] : null, m = r && socialClean(js(r.body)).media[Number(n[1])]; if (!m) throw new HttpError(404, 'Not found.');
    await g.serve(req, res, { id: m.g, studio_id: r.studio_id }, m.i, m.kind === 'video' ? 'o' : 'm', false, false, 'no-store');
  }));

  /* ---------- sending ---------- */
  const save = (id, st) => q('update social_posts set state=$1, updated_at=$2 where id=$3', [JSON.stringify(st), now(), id]);
  const plain = e => { const t = String(e || '').replace(/\s+/g, ' ').trim(); return /aspect ratio/i.test(t) ? 'Instagram did not like the shape of a photo. Choose Tall, Square or Fit and try again.' : /expired|OAuth|access token|not connected|No connected account/i.test(t) ? 'The sign-in ran out. Connect the account again on the Social page.' : /limit|quota|too many/i.test(t) ? 'The app says you have reached its limit for today. Try again tomorrow.' : (t || 'The app refused it.').slice(0, 220); };
  async function instagram(r, b, st, c, url) {
    const s = (st.ig = st.ig || { s: 'new', ids: [], n: 0 }), call = (tool, args, ms) => so.run(c, r.studio_id, tool, args, ms), user = c.socIgId, fail = e => { s.s = 'fail'; s.err = plain(e); }; if (!user) return fail('not connected'); s.n = (s.n || 0) + 1; if (s.n > 25) return fail('Instagram took too long to get the video ready. Try again.');
    const many = b.media.length > 1, make = async args => { const x = await call('INSTAGRAM_POST_IG_USER_MEDIA', Object.assign({ ig_user_id: user }, args), 50000), id = x.ok ? dig(x.data, ['id', 'creation_id', 'container_id']) : ''; return id ? { id } : { err: x.error || 'Instagram did not take the file.' }; };
    const look = async id => { const x = await call('INSTAGRAM_GET_POST_STATUS', { creation_id: id, fields: 'status_code,status' }); return { code: x.ok ? dig(x.data, ['status_code']).toUpperCase() : '', why: x.ok ? dig(x.data, ['status']) : '' }; };
    if (s.s === 'new') {
      for (let i = s.ids.length; i < b.media.length; i++) { const m = b.media[i], v = m.kind === 'video', a = v ? { video_url: url(i, 'mp4') } : { image_url: url(i, 'jpg') }; if (b.story) a.media_type = 'STORIES'; else if (many) a.is_carousel_item = true; else { a.caption = b.caption; if (v) { a.media_type = 'REELS'; a.share_to_feed = true; } }
        let x = await make(a); if (x.err && many && v && /media.?type|carousel/i.test(x.err)) x = await make(Object.assign(a, { media_type: 'VIDEO' }));   // a video among photos: the kind is usually worked out from is_carousel_item
        if (x.err) return fail(x.err); s.ids.push(x.id); await save(r.id, st); }
      s.s = 'wait'; await save(r.id, st);
    }
    if (s.s === 'wait') {
      for (let i = 0; i < s.ids.length; i++) { if (b.media[i].kind !== 'video' || (s.ok || []).includes(i)) continue; let k; for (let t = 0; t < 4; t++) { k = await look(s.ids[i]); if (k.code !== 'IN_PROGRESS') break; await nap(so.wait); } if (k.code === 'IN_PROGRESS' || !k.code) return save(r.id, st); if (k.code === 'ERROR' || k.code === 'EXPIRED') return fail(k.why || 'Instagram could not use that video.'); (s.ok = s.ok || []).push(i); }
      if (many && !s.id) { const x = await make({ media_type: 'CAROUSEL', children: s.ids, caption: b.caption }); if (x.err) { if (/not ready|not finished|in progress/i.test(x.err)) return save(r.id, st); return fail(x.err); } s.id = x.id; } else if (!many) s.id = s.ids[0];
      s.s = 'pub'; s.sent = 0; await save(r.id, st);
    }
    if (s.s === 'pub') {
      // Asked before and nothing came back: find out what happened before asking again.
      if (s.sent) { const k = await look(s.id); if (k.code === 'PUBLISHED') { s.s = 'done'; return; } if (k.code !== 'FINISHED') { s.s = 'fail'; s.err = 'Instagram did not answer, so this may or may not be posted. Look at your profile before trying again.'; return; } }
      s.sent = 1; await save(r.id, st); const x = await call('INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', { ig_user_id: user, creation_id: s.id, max_wait_seconds: 30 }, 58000);
      if (x.ok) { s.s = 'done'; s.link = c.socIgName ? 'https://www.instagram.com/' + encodeURIComponent(c.socIgName) + '/' : ''; } else if (x.lost) await save(r.id, st); else if (/not ready|not available|in progress|not finished|IN_PROGRESS/i.test(x.error)) { s.sent = 0; await save(r.id, st); } else fail(x.error);
    }
  }
  async function facebook(r, b, st, c, url) {
    const s = (st.fb = st.fb || { s: 'new' }), page = c.socFbId, unsure = 'Facebook did not answer, so this may or may not be posted. Look at your page before trying again.'; if (!page) { s.s = 'fail'; s.err = plain('not connected'); return; }
    if (s.s === 'ask') { s.s = 'fail'; s.err = unsure; return; }   // a run stopped between asking and hearing back
    const pics = b.media.map((m, i) => [m, i]).filter(x => x[0].kind === 'photo').map(x => url(x[1], 'jpg')), film = b.media.findIndex(m => m.kind === 'video');
    const [tool, args] = pics.length > 1 ? ['FACEBOOK_CREATE_MULTI_PHOTO_POST', { page_id: page, message: b.caption, photo_urls: pics }] : pics.length ? ['FACEBOOK_CREATE_PHOTO_POST', { page_id: page, message: b.caption, url: pics[0], published: true }] : film >= 0 ? ['FACEBOOK_CREATE_VIDEO_POST', { page_id: page, description: b.caption, file_url: url(film, 'mp4'), published: true }] : ['FACEBOOK_CREATE_POST', { page_id: page, message: b.caption, published: true }];
    s.s = 'ask'; await save(r.id, st); const x = await so.run(c, r.studio_id, tool, args, 58000); if (x.ok) { s.s = 'done'; const id = dig(x.data, ['post_id', 'id']); if (/^\d+(_\d+)?$/.test(id)) s.link = 'https://www.facebook.com/' + id; } else { s.s = 'fail'; s.err = x.lost ? unsure : plain(x.error); }
  }
  const over = s => !!s && (s.s === 'done' || s.s === 'fail');
  async function run(id) {
    const t = now(), [r] = await q("update social_posts set lock=$1, status='posting' where id=$2 and ((status='scheduled' and at<=$1) or status='posting') and lock < $3 returning *", [t, id, new Date(Date.now() - 4 * 6e4).toISOString()]); if (!r) return;   // someone else has it
    const b = socialClean(js(r.body)), st = js(r.state), c = await so.cfg(r.studio_id), base = await so.base(), url = (i, x) => `${base}/api/public/social/${r.token}/${i}.${x}`, hand = b.places.filter(k => HAND.includes(k)), auto = b.places.filter(k => AUTO.includes(k)), note = (title, body) => so.notify(r.studio_id, r.who, { title, body, url: '/app#social' }).catch(e => console.error('social note', e.message));
    try {
      const late = Date.now() - Date.parse(r.at) > 12 * 36e5; if (late && !Object.keys(st).length) auto.forEach(k => { st[k] = { s: 'fail', err: 'Elevate could not post this at its time. Press Try again to post it now.' }; });
      if (hand.length && !st._hand) { st._hand = { s: 'done' }; await save(id, st); await note(`Time to post on ${hand.map(k => NAMES[k]).join(' and ')}`, b.caption || 'Your post is ready. Open it to share the files.'); }
      if (auto.includes('fb') && !over(st.fb)) { await facebook(r, b, st, c, url); await save(id, st); }
      if (auto.includes('ig') && !over(st.ig)) { await instagram(r, b, st, c, url); await save(id, st); }
    } catch (e) { console.error('social post', e.message); await save(id, st); }
    if (auto.every(k => over(st[k]))) { const bad = auto.filter(k => st[k].s === 'fail'), end = bad.length ? 'failed' : hand.length ? 'todo' : 'posted'; await q("update social_posts set status=$1, lock='', updated_at=$2 where id=$3", [end, now(), id]); if (bad.length) await note(`A post did not go out on ${bad.map(k => NAMES[k]).join(' and ')}`, st[bad[0]].err); }
    else await q("update social_posts set lock='' where id=$1", [id]);   // a video is still being prepared: the next minute carries on
  }
  // Called every minute. One small question to the database; the rest only when something is due.
  async function tick() {
    const t = now(); for (const x of await q("select id from social_posts where (status='scheduled' and at<=$1) or status='posting' order by at limit 4", [t])) await run(x.id).catch(e => console.error('social', e.message));
    // A month after a post went out its files are let go, except the small picture the calendar shows. Files that belong to a client's gallery are never touched.
    if (new Date().getUTCMinutes() === 7 || so.always) for (const r of await q("select * from social_posts where status='posted' and slim=0 and at < $1 limit 3", [new Date(Date.now() - 30 * 864e5).toISOString()])) { const bx = await box(r.studio_id); for (const m of socialClean(js(r.body)).media.flatMap(m => [m].concat(m.src || []))) if (m.g === bx) await g.trim({ studio_id: r.studio_id, id: bx }, m.i).catch(() => { }); await q('update social_posts set slim=1 where id=$1', [r.id]); }
  }
  return { tick };
}
