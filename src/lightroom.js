/* Upload from Lightroom Classic. The studio downloads a small add-on (public/lightroom) that already holds this address and a key of its own.
   A key opens the addresses below and nothing else: the names of galleries and projects to choose from, making a gallery, and adding, replacing or
   removing the photos the add-on sent. It never opens a lead, an email address, a price, or a photo that was added some other way.
   Every request is checked against the person the key belongs to, so a changed role or a removed login counts at once. */
import crypto from 'node:crypto';
import zlib from 'node:zlib';

export const LIGHTROOM_SQL = ["create table if not exists lr_keys(hash text primary key, user_id text not null, studio_id text not null, label text not null default '', created_at text not null, last_at text not null default '')", 'create index if not exists lr_keys_user on lr_keys(user_id)'];
// src: Lightroom's own id for the photo, so sending it again replaces it. rev: goes up each time, so browsers fetch the new picture. need: its small copies are still to be made.
export const LIGHTROOM_COLS = [['gallery_items', 'src', "text not null default ''"], ['gallery_items', 'rev', 'integer not null default 0'], ['gallery_items', 'need', 'integer not null default 0']];
export const ADDON = '1.0.0';
const sha = s => crypto.createHash('sha256').update(s).digest('hex'), SRC = /^[A-Za-z0-9-]{8,64}$/, MAX = 95e6;

/* g: what gallery.js lends: mine, make (a new gallery), key, need (the storage), dropItem, sections, cut, fileName, idOk. */
export function mountLightroom(app, d, g) {
  const { q, auth, staff, sameSite, limit, wrap, HttpError, rid, seeSet, lrSlice } = d, now = () => new Date().toISOString(), id = (p, n) => p + rid(n).replace(/[^a-z0-9]/gi, '').toLowerCase().padEnd(n, '0'), num = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));

  /* the studio's side: make the add-on, see where it is used, switch it off */
  const mineKeys = req => q('select hash, label, created_at, last_at from lr_keys where user_id=$1 and studio_id=$2 order by created_at desc', [req.user.id, req.user.studio_id]);
  const outKeys = rows => rows.map(r => ({ id: r.hash.slice(0, 16), label: r.label, at: r.created_at, last: r.last_at }));
  app.get('/api/lightroom', auth, staff, wrap(async (req, res) => res.json({ version: ADDON, keys: outKeys(await mineKeys(req)) })));
  app.post('/api/lightroom/key', auth, staff, sameSite, limit('lrkey', 20, 6e5), wrap(async (req, res) => {
    const rows = await mineKeys(req), spare = rows.filter(r => !r.last_at); if (rows.length - spare.length >= 10) throw new HttpError(400, 'You have 10 copies of the add-on. Turn one off first.');
    if (spare.length >= 3) await q('delete from lr_keys where hash=$1', [spare[spare.length - 1].hash]);   // copies that were downloaded and never used do not pile up
    const key = 'elr1_' + rid(32); await q('insert into lr_keys(hash, user_id, studio_id, label, created_at) values($1,$2,$3,$4,$5)', [sha(key), req.user.id, req.user.studio_id, g.cut((req.body || {}).label, 60) || 'Lightroom', now()]);
    res.status(201).json({ key, version: ADDON });
  }));
  app.delete('/api/lightroom/key/:id', auth, staff, sameSite, wrap(async (req, res) => { if (/^[a-f0-9]{16}$/.test(req.params.id)) await q('delete from lr_keys where user_id=$1 and studio_id=$2 and hash like $3', [req.user.id, req.user.studio_id, req.params.id + '%']); res.json({ keys: outKeys(await mineKeys(req)) }); }));
  // Photos the add-on could not finish: this browser makes their small copies (and puts the watermark on) the next time the gallery is opened.
  app.get('/api/galleries/:id/unfinished', auth, staff, wrap(async (req, res) => { const gal = await g.mine(req, req.params.id); res.json({ items: (await q('select id, rev from gallery_items where gallery_id=$1 and need=1 order by pos limit 5000', [gal.id])).map(r => ({ id: r.id, rev: r.rev })) }); }));
  app.get('/api/galleries/:id/unfinished/:item', auth, staff, wrap(async (req, res) => {
    const gal = await g.mine(req, req.params.id), [it] = await q('select id from gallery_items where id=$1 and gallery_id=$2 and need=1', [String(req.params.item), gal.id]), obj = it && (await g.need().get(g.key(gal.studio_id, gal.id, it.id, 'o'))); if (!obj) throw new HttpError(404, 'That file was not found.');
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }).sendBytes(obj.body, 'image/jpeg');
  }));
  app.post('/api/galleries/:id/unfinished/:item', auth, staff, sameSite, wrap(async (req, res) => {
    const gal = await g.mine(req, req.params.id), b = req.body || {}, [it] = await q('select id, rev from gallery_items where id=$1 and gallery_id=$2 and need=1', [String(req.params.item), gal.id]); if (!it) throw new HttpError(404, 'That file was not found.');
    if (num(b.rev, 1e9) === it.rev) await q('update gallery_items set need=0, ready=1, rev=rev+1, w=$1, h=$2, crc_m=$3 where id=$4', [num(b.w, 60000), num(b.h, 60000), num(b.crcM, 4294967295), it.id]);   // sent again meanwhile: leave it for the next time
    res.json({ ok: true });
  }));

  /* the add-on's side: no cookies, only the key in a header */
  const lr = wrap(async (req, res, next) => {
    const k = String(req.get('x-elevate-key') || ''), [r] = /^elr1_[\w-]{20,80}$/.test(k) ? await q('select k.hash, k.last_at, u.id, u.email, u.name, m.role, m.studio_id from lr_keys k join users u on u.id = k.user_id join memberships m on m.user_id = k.user_id and m.studio_id = k.studio_id where k.hash=$1', [sha(k)]) : [];
    if (!r || r.role === 'crew') throw new HttpError(401, 'This add-on is turned off. In Elevate, open Galleries, press Upload from Lightroom and download it again.');
    req.user = { id: r.id, email: r.email, name: r.name, role: r.role, studio_id: r.studio_id }; if (!r.last_at || Date.now() - Date.parse(r.last_at) > 36e5) await q('update lr_keys set last_at=$1 where hash=$2', [now(), r.hash]);
    next();
  }), many = limit('lr', 3000, 6e4);
  const one = async (req, gal) => { const [it] = await q("select * from gallery_items where id=$1 and gallery_id=$2 and src <> ''", [String(req.params.item), gal.id]); if (!it) throw new HttpError(404, 'That photo was not found.'); return it; };
  const small = () => !d.big();
  app.get('/api/lr/start', many, lr, wrap(async (req, res) => {
    const see = seeSet ? await seeSet(req) : null, s = await lrSlice(req.user.studio_id), names = Object.fromEntries(s.names), all = (await q('select * from galleries where studio_id=$1 order by created_at desc', [req.user.studio_id])).filter(x => names[x.project_id] && (!see || see.has(x.project_id)));
    res.set('Cache-Control', 'no-store').json({ studio: s.studio, who: req.user.name || req.user.email, small: small(), version: ADDON, projects: s.projects.filter(p => !see || see.has(p.id)), galleries: all.slice(0, 500).map(x => ({ id: x.id, name: x.name, client: names[x.project_id], sections: g.sections(x) })) });
  }));
  app.post('/api/lr/galleries', many, lr, wrap(async (req, res) => { const b = req.body || {}, gal = await g.make(req, g.cut(b.projectId, 60), g.cut(b.name, 120)), s = await lrSlice(req.user.studio_id); if (s.design) await q('update galleries set design=$1 where id=$2', [JSON.stringify({ page: s.design }), gal.id]); res.status(201).json({ id: gal.id, name: gal.name }); }));
  app.get('/api/lr/g/:id', many, lr, wrap(async (req, res) => { const x = await g.mine(req, req.params.id); res.set('Cache-Control', 'no-store').json({ id: x.id, name: x.name, live: !!x.live, small: small(), sections: g.sections(x) }); }));
  app.post('/api/lr/g/:id/section', many, lr, wrap(async (req, res) => {
    const x = await g.mine(req, req.params.id), name = g.cut((req.body || {}).name, 60), list = g.sections(x); if (!name) throw new HttpError(400, 'Give the section a name.');
    let s = list.find(y => y.name.toLowerCase() === name.toLowerCase()); if (!s) { if (list.length >= 30) throw new HttpError(400, 'A gallery can have 30 sections.'); s = { id: id('s', 8), name }; await q('update galleries set sections=$1 where id=$2', [JSON.stringify(list.concat([s])), x.id]); } res.json(s);
  }));
  // One photo: its details, then its sizes one request each, then "done". Sent again, it takes the place of the one already there and keeps its favorites and order.
  app.post('/api/lr/g/:id/photos', many, lr, wrap(async (req, res) => {
    g.need(); const x = await g.mine(req, req.params.id), b = req.body || {}, src = String(b.src || ''); if (!SRC.test(src)) throw new HttpError(400, 'That photo could not be read.'); let mark = ''; try { mark = String(JSON.parse(x.design || '{}').watermark || ''); } catch (e) { mark = ''; }
    const sec = g.idOk(b.sec) && g.sections(x).some(s => s.id === b.sec) ? b.sec : '', [was] = await q('select id, ready from gallery_items where gallery_id=$1 and src=$2', [x.id, src]);
    if (was) { await q('update gallery_items set name=$1, sec=$2 where id=$3', [g.fileName(b.name), sec, was.id]); return res.json({ id: was.id, again: !!was.ready, small: small(), marked: !!mark }); }
    const c = (await q('select count(*) as n, coalesce(max(pos),-1) as p from gallery_items where gallery_id=$1', [x.id]))[0] || {}; if (Number(c.n) >= 5000) throw new HttpError(400, 'A gallery holds up to 5,000 files. Start a second gallery for the rest.');
    const it = id('i', 12); await q('insert into gallery_items(id, gallery_id, studio_id, sec, name, kind, pos, src, created_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9)', [it, x.id, x.studio_id, sec, g.fileName(b.name), 'photo', Number(c.p) + 1, src, now()]); res.status(201).json({ id: it, again: false, small: small(), marked: !!mark });
  }));
  app.post('/api/lr/g/:id/photos/:item/:v(t|m|o)', many, lr, wrap(async (req, res) => {
    const b = g.need(), x = await g.mine(req, req.params.id), it = await one(req, x), v = req.params.v, len = Number(req.get('content-length') || 0); if (!len || !req.raw.body) throw new HttpError(400, 'Nothing was sent.'); if (len > MAX) throw new HttpError(413, 'One photo can be up to 95 MB.');
    // The first bytes say whether it is a JPEG. The check number a zip needs comes from the add-on; without it, it is worked out as the file goes by.
    const given = /^\d{1,10}$/.test(req.get('x-crc') || '') ? num(req.get('x-crc'), 4294967295) : null; let crc = 0, first = true;
    const through = new TransformStream({ transform(c, ctl) { if (first) { first = false; if (c[0] !== 0xFF || (c.length > 1 && c[1] !== 0xD8)) return ctl.error(new Error('not a jpeg')); } if (given === null) crc = zlib.crc32(c, crc); ctl.enqueue(c); } }), fixed = new FixedLengthStream(len);
    let put; const moving = req.raw.body.pipeThrough(through).pipeTo(fixed.writable).catch(e => e); try { put = await b.put(g.key(x.studio_id, x.id, it.id, v), fixed.readable, { httpMetadata: { contentType: 'image/jpeg' } }); } catch (e) { const why = await moving; if (/not a jpeg/.test(String((why || {}).message))) throw new HttpError(400, 'Only JPEG photos can be sent from Lightroom.'); throw e; }
    res.json({ size: put.size, crc: given === null ? crc >>> 0 : given });
  }));
  app.post('/api/lr/g/:id/photos/:item/done', many, lr, wrap(async (req, res) => {
    const x = await g.mine(req, req.params.id), it = await one(req, x), b = req.body || {}, need = b.need ? 1 : 0; let mark = ''; try { mark = String(JSON.parse(x.design || '{}').watermark || ''); } catch (e) { mark = ''; }
    // A gallery with a watermark never shows a photo without it: this photo waits until its marked copy is made. One already showing keeps its old picture until then.
    const wait = need || mark ? 1 : 0; if (!num(b.size, 95e6)) throw new HttpError(400, 'Nothing was sent.');
    await q('update gallery_items set w=$1, h=$2, size=$3, crc=$4, crc_m=$5, need=$6, ready=case when $6=1 then ready else 1 end, rev=rev+1 where id=$7', [num(b.w, 60000), num(b.h, 60000), num(b.size, 95e6), num(b.crc, 4294967295), num(b.crcM, 4294967295), wait, it.id]); res.json({ ok: true, waits: !!wait });
  }));
  app.delete('/api/lr/g/:id/photos/:item', many, lr, wrap(async (req, res) => { const b = g.need(), x = await g.mine(req, req.params.id), it = await one(req, x); await g.dropItem(b, x, it.id); if (x.cover === it.id) await q("update galleries set cover='' where id=$1", [x.id]); res.json({ ok: true }); }));
}
