/* Galleries: photos and films delivered to a client on their own page.
   The pictures live in the studio's own Cloudflare storage (an R2 bucket bound as GALLERY). Without that binding, small
   copies are kept in the studio's own database instead (smallStore), so galleries work for everyone from the start.
   A gallery page has no login. Its link is the key, with an optional password on top. A link opens that one gallery and
   nothing else: no client record, price or message is ever sent to it. */
import crypto from 'node:crypto';

const SQL = [
  `create table if not exists galleries(id text primary key, studio_id text not null, project_id text not null, name text not null, token text not null unique, pass_hash text not null default '', expires text not null default '', downloads integer not null default 1, live integer not null default 0, cover text not null default '', sections text not null default '[]', views integer not null default 0, last_view text not null default '', created_at text not null)`,
  `create table if not exists gallery_items(id text primary key, gallery_id text not null, studio_id text not null, sec text not null default '', name text not null, kind text not null default 'photo', w integer not null default 0, h integer not null default 0, size integer not null default 0, crc integer not null default 0, fav integer not null default 0, dl integer not null default 0, pos integer not null default 0, ready integer not null default 0, created_at text not null)`,
  `create index if not exists gallery_items_g on gallery_items(gallery_id, pos)`
];
import { siteHtml, galleryParts } from './site.js';
import { mountBlog } from './blog.js';
import { mountSocial, SOCIAL_BOX } from './social.js';
import { mountLightroom } from './lightroom.js';
export const GALLERY_SQL = SQL;
// Added in 2.20.0: how a gallery looks, asking visitors for an email, each visitor's own favorite lists, and web-size downloads.
export const GALLERY_SQL2 = [
  `alter table galleries add column design text not null default ''`,
  `alter table galleries add column ask_email integer not null default 0`,
  `alter table gallery_items add column crc_m integer not null default 0`,
  `create table if not exists gallery_lists(id text primary key, gallery_id text not null, studio_id text not null, email text not null, name text not null, items text not null default '[]', note text not null default '', sent_at text not null default '', created_at text not null)`,
  `create index if not exists gallery_lists_g on gallery_lists(gallery_id, email)`,
  `create table if not exists gallery_visitors(gallery_id text not null, studio_id text not null, email text not null, name text not null default '', created_at text not null, primary key(gallery_id, email))`
];

const cut = (v, n) => String(v == null ? '' : v).replace(/[\x00-\x1f]+/g, ' ').trim().slice(0, n);
const fileName = s => cut(s, 140).replace(/["\\/<>:|?*]+/g, ' ').replace(/\s+/g, ' ').trim() || 'file';
const idOk = s => /^[a-z0-9]{6,30}$/.test(String(s || ''));
const VERS = { t: 't', m: 'm', o: 'o' }, STILLS = 6; for (let n = 1; n <= STILLS; n++) VERS['s' + n] = 's' + n;   // s1 to s6: frames taken from a film, for a design to show
// Added in 2.23.0: a PIN for downloads, albums to approve (with notes per page), and music for the slideshow.
export const GALLERY_SQL3 = [
  `alter table galleries add column pin_hash text not null default ''`,
  `alter table galleries add column proof integer not null default 0`,
  `alter table galleries add column approved text not null default ''`,
  `alter table galleries add column music text not null default ''`,
  `create table if not exists gallery_notes(id text primary key, gallery_id text not null, studio_id text not null, item_id text not null, email text not null, text text not null, created_at text not null)`,
  `create index if not exists gallery_notes_g on gallery_notes(gallery_id)`
];
// Added in 2.24.0: carts left in a gallery, for one reminder email.
export const GALLERY_SQL4 = [`create table if not exists gallery_carts(gallery_id text not null, studio_id text not null, email text not null, n integer not null default 0, base text not null default '', updated_at text not null, nudged integer not null default 0, primary key(gallery_id, email))`];
// Added in 2.35.0: a film's own title, and a price a client pays to unlock it (paid: unlocked, by a payment or by the studio).
export const GALLERY_SQL5 = [`alter table gallery_items add column title text not null default ''`, `alter table gallery_items add column price integer not null default 0`, `alter table gallery_items add column paid integer not null default 0`];
const MAX_FILE = 95e6;          // one upload request; Cloudflare's own limit is 100 MB on the free plan
const DL = ['off', 'full', 'web'];   // what a client may download: nothing, the originals, or screen-size copies of photos
const DESIGN = { layout: ['rows', 'grid', 'columns'], cover: ['full', 'split', 'none'], font: ['sans', 'serif'], tone: ['auto', 'light', 'dark'] };
const design = v => { let d = {}; try { d = typeof v === 'string' ? JSON.parse(v || '{}') : v || {}; } catch (e) { d = {}; } const out = {}; Object.keys(DESIGN).forEach(k => { out[k] = DESIGN[k].includes(d[k]) ? d[k] : DESIGN[k][0]; }); out.watermark = cut(d.watermark, 40); out.sell = d.sell === true; out.main = idOk(d.main) ? d.main : ''; out.page = /^[\w-]{1,40}$/.test(d.page || '') ? d.page : ''; return out; };
// The studio's own page where a locked film is paid for (a Stripe payment link, say). Only a full https address is ever kept or handed out.
const buyLink = v => { const s = String(v || '').trim(); if (!s) return ''; try { const u = new URL(s); return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.') && u.href.length <= 1000 ? u.href : ''; } catch (e) { return ''; } };
const lockedFilm = r => r.kind === 'video' && r.price > 0 && !r.paid;   // a film the client has to pay for before it plays or downloads
const AUDIO = ['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/x-m4a'], approval = v => { try { const a = JSON.parse(v || 'null'); return a && a.at ? { name: cut(a.name, 80), at: String(a.at) } : null; } catch (e) { return null; } };
const emailOk = e => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e);
const ids = v => { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a.filter(idOk).slice(0, 5000) : []; } catch (e) { return []; } };
const MAX_ITEMS = 5000;
/* Galleries work from the first day, with nothing to switch on: small pictures fit in the database every copy already has. Films, originals and
   large galleries need Cloudflare's own file storage (R2), which the owner can add later. This gives the database the same few commands R2 has,
   so the rest of this file does not know the difference. With R2 on, new files go there and what is already in the database is still served. */
export const GALLERY_SQL6 = ["create table if not exists gallery_blobs(k text not null, n integer not null, type text not null default '', size integer not null default 0, data blob not null, primary key(k, n))"];
export const SMALL_MAX = 200e6, SMALL_FILE = 8e6; const CHUNK = 9e5;   // a free database holds 500 MB, and the CRM itself needs room in it
export function smallStore({ q, HttpError }) {
  const more = 'Add more space on the Galleries page: it takes three steps and the first 10 GB is free.';
  const count = by => q("insert into meta(key, val) values('gal_small', $1) on conflict (key) do update set val = cast(max(0, cast(val as integer) + cast($1 as integer)) as text)", [String(by)]), used = async () => Number(((await q("select val from meta where key='gal_small'"))[0] || {}).val) || 0;
  const drop = async k => { const was = Number(((await q('select size from gallery_blobs where k=$1 and n=0', [k]))[0] || {}).size) || 0; if (!was) return; await q('delete from gallery_blobs where k=$1', [k]); await count(-was); };
  return { used,
    async put(k, body, o) {
      const buf = Buffer.from(await new Response(body).arrayBuffer()); if (buf.length > SMALL_FILE) throw new HttpError(413, `That file is over ${SMALL_FILE / 1e6} MB, too big for the space that comes with Elevate. ${more}`);
      await drop(k); if (await used() + buf.length > SMALL_MAX) throw new HttpError(400, `The ${SMALL_MAX / 1e6} MB that comes with Elevate is full. ${more}`);
      const type = String(((o || {}).httpMetadata || {}).contentType || ''); for (let n = 0, at = 0; at < buf.length; n++, at += CHUNK) await q('insert into gallery_blobs(k, n, type, size, data) values($1,$2,$3,$4,$5)', [k, n, type, buf.length, buf.subarray(at, at + CHUNK)]);
      await count(buf.length); return { size: buf.length };
    },
    async get(k, o) {
      // A photo kept at one size only answers for its original too.
      const find = x => q('select type, data from gallery_blobs where k=$1 order by n', [x]); let rows = await find(k); if (!rows.length && /\/o$/.test(k)) rows = await find(k.replace(/\/o$/, '/m')); if (!rows.length) return null;
      let bytes = Buffer.concat(rows.map(r => Buffer.from(r.data instanceof ArrayBuffer ? new Uint8Array(r.data) : r.data))), range; const size = bytes.length, h = o && o.range && o.range.get ? o.range.get('range') : '', m = /^bytes=(\d*)-(\d*)$/.exec(h || '');
      if (m && (m[1] || m[2])) { const a = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])), b = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1; if (a <= b) { range = { offset: a, length: b - a + 1 }; bytes = bytes.subarray(a, b + 1); } }
      return { size, range, httpMetadata: { contentType: rows[0].type }, body: new Response(bytes).body };
    },
    async delete(ks) { for (const k of [].concat(ks)) await drop(k); },
    createMultipartUpload() { throw new HttpError(413, `Films and big files need more space than comes with Elevate. ${more}`); }, resumeMultipartUpload() { return { uploadPart() { throw new HttpError(400, more); }, complete() { throw new HttpError(400, more); }, abort: async () => { } }; } };
}
export function bothStores(big, small) {
  return { put: (k, b, o) => big.put(k, b, o), get: async (k, o) => (await big.get(k, o)) || small.get(k, o), delete: async ks => { await big.delete(ks); if (await small.used()) await small.delete(ks); }, createMultipartUpload: (k, o) => big.createMultipartUpload(k, o), resumeMultipartUpload: (k, u) => big.resumeMultipartUpload(k, u) };
}

export function mountGalleries(app, d) {
  const { q, auth, owner, staff, sameSite, limit, wrap, HttpError, baseUrl, page, rid, bucket, tokenOk, studioOfToken, projectOk, studioFace, galleryPage, sendLink, selection, proofed, shop } = d;
  const need = () => { const b = bucket(); if (!b) throw new HttpError(400, 'Photo storage is not ready.'); return b; };
  const now = () => new Date().toISOString();
  const key = (sid, gid, item, v) => `${sid}/${gid}/${item}/${v}`;
  const passHash = (sid, gid, pw) => crypto.createHash('sha256').update(sid + '|' + gid + '|' + pw).digest('hex');
  const dlKey = g => crypto.createHmac('sha256', g.pin_hash + '|' + g.token).update('download').digest('hex').slice(0, 40), pinOk = (req, g) => !g.pin_hash || String(req.query.d || '') === dlKey(g);
  /* Where gallery links live. A gallery opens on every address that leads to this CRM, so no domain of its own is needed: it is /g/... on the CRM's
     address or on one of the studio's website domains. The owner picks which one links are written with (meta galhome:<studio>): 'crm', or a website
     domain. Nothing picked, or a domain that is no longer connected: the first connected website domain, then the CRM's address. */
  const homes = async sid => (await q('select host, site from site_domains where studio_id=$1 and live=1 order by site', [sid]).catch(() => [])).map(r => ({ host: r.host, site: r.site || '' }));
  const picked = async sid => ((await q('select val from meta where key=$1', ['galhome:' + sid]))[0] || {}).val || '';
  const home = async (sid, base) => { const l = await homes(sid); if (!l.length) return base; const p = await picked(sid); if (p === 'crm') return base; return 'https://' + (l.find(h => h.host === p) || l[0]).host; };
  app.get('/api/gallery/home', auth, owner, wrap(async (req, res) => { const sid = req.user.studio_id, crm = baseUrl(req), l = (await homes(sid)).filter(h => 'https://' + h.host !== crm), now = await home(sid, crm); res.json({ crm, now: now === crm ? 'crm' : now.slice(8), domains: l }); }));
  app.post('/api/gallery/home', auth, owner, sameSite, wrap(async (req, res) => { const sid = req.user.studio_id, to = String((req.body || {}).to || ''); if (to !== 'crm' && !(await homes(sid)).some(h => h.host === to)) throw new HttpError(400, 'That domain is not connected yet.'); await q('insert into meta(key, val) values($1,$2) on conflict (key) do update set val = excluded.val', ['galhome:' + sid, to]); res.json({ ok: true, base: await home(sid, baseUrl(req)) }); }));
  const unlockKey = g => crypto.createHmac('sha256', g.pass_hash + '|' + g.token).update('gallery').digest('hex').slice(0, 40);
  const sections = g => { try { const s = JSON.parse(g.sections || '[]'); return Array.isArray(s) ? s.filter(x => x && idOk(x.id)).map(x => ({ id: x.id, name: cut(x.name, 60) })).slice(0, 30) : []; } catch (e) { return []; } };
  // A login limited to its own leads reaches only the galleries of those leads (d.seeSet gives their ids, or null for everyone else).
  const mine = async (req, id) => { const g = (await q('select * from galleries where id=$1 and studio_id=$2', [String(id || ''), req.user.studio_id]))[0], see = g && d.seeSet ? await d.seeSet(req) : null; if (!g || (see && !see.has(g.project_id))) throw new HttpError(404, 'That gallery was not found.'); return g; };
  const stats = async gid => (await q('select count(*) as n, coalesce(sum(size),0) as bytes, coalesce(sum(fav),0) as favs, coalesce(sum(dl),0) as dls from gallery_items where gallery_id=$1 and ready=1', [gid]))[0] || {};
  const outG = async (g, base) => { const s = await stats(g.id), ls = await q('select items, sent_at from gallery_lists where gallery_id=$1', [g.id]); s.favs = new Set(ls.flatMap(l => ids(l.items))).size; s.sent = ls.filter(l => l.sent_at).length; s.people = Number(((await q('select count(*) as n from gallery_visitors where gallery_id=$1', [g.id]))[0] || {}).n) || 0; s.notes = Number(((await q('select count(*) as n from gallery_notes where gallery_id=$1', [g.id]))[0] || {}).n) || 0; return { id: g.id, projectId: g.project_id, name: g.name, url: `${await home(g.studio_id, base)}/g/${g.token}`, pin: !!g.pin_hash, proof: !!g.proof, approved: approval(g.approved), music: !!g.music, notes: s.notes, password: !!g.pass_hash, expires: g.expires, downloads: DL[g.downloads] || 'off', design: design(g.design), askEmail: !!g.ask_email, sent: s.sent, people: s.people, live: !!g.live, cover: g.cover, sections: sections(g), views: g.views, lastView: g.last_view, count: Number(s.n) || 0, bytes: Number(s.bytes) || 0, favs: Number(s.favs) || 0, dls: Number(s.dls) || 0 }; };
  const outI = r => ({ id: r.id, pos: r.pos, sec: r.sec, name: r.name, kind: r.kind, w: r.w, h: r.h, size: r.size, dl: r.dl, title: r.title || '', price: (r.price || 0) / 100, paid: !!r.paid, buy: r.buy || '', stills: Number(r.stills) || 0, rev: Number(r.rev) || 0 });
  // A payment for a film is recorded on the order. The film itself is marked paid the next time the gallery is opened, so it stays open for everyone with the link.
  const syncPaid = async (g, rows) => { if (!rows.some(lockedFilm)) return; const got = await shop.films(g.studio_id, { galleryId: g.id }).catch(() => []); for (const r of rows) if (lockedFilm(r) && got.includes(r.id)) { await q('update gallery_items set paid=1 where id=$1 and gallery_id=$2', [r.id, g.id]); r.paid = 1; } };

  /* ---------- the studio's side ---------- */
  app.get('/api/galleries', auth, staff, wrap(async (req, res) => {
    const pid = cut(req.query.project, 60), see = d.seeSet ? await d.seeSet(req) : null, rows = (await q(`select * from galleries where studio_id=$1${pid ? ' and project_id=$2' : ''} order by created_at desc`, pid ? [req.user.studio_id, pid] : [req.user.studio_id])).filter(g => g.project_id !== SOCIAL_BOX && (!see || see.has(g.project_id)));
    const used = Number(((await q('select coalesce(sum(size),0) as n from gallery_items where studio_id=$1 and ready=1', [req.user.studio_id]))[0] || {}).n) || 0;
    const none = rows.filter(g => !g.cover), first = none.length ? new Map((await q("select gallery_id, min(id) as id from gallery_items where studio_id=$1 and kind='photo' and ready=1 group by gallery_id", [req.user.studio_id])).map(r => [r.gallery_id, r.id])) : new Map();   // a gallery with no cover chosen shows one of its photos
    res.json({ storage: true, small: d.big() ? null : { used: await bucket().used(), max: SMALL_MAX, file: SMALL_FILE }, used, galleries: await Promise.all(rows.map(async g => Object.assign(await outG(g, baseUrl(req)), { first: g.cover || first.get(g.id) || '' }))) });
  }));
  const make = async (req, pid, name) => {
    need(); if (!pid || name.length < 2) throw new HttpError(400, 'Give the gallery a name.');
    const see = d.seeSet ? await d.seeSet(req) : null; if (!(await projectOk(req.user.studio_id, pid)) || (see && !see.has(pid))) throw new HttpError(400, 'That project was not found.');
    const g = { id: 'g' + rid(9).replace(/[^a-z0-9]/gi, '').toLowerCase().padEnd(8, '0'), token: req.user.studio_id + '.' + rid(24) };
    await q('insert into galleries(id, studio_id, project_id, name, token, created_at) values($1,$2,$3,$4,$5,$6)', [g.id, req.user.studio_id, pid, name, g.token, now()]);
    return mine(req, g.id);
  };
  app.post('/api/galleries', auth, staff, sameSite, wrap(async (req, res) => { const b = req.body || {}; res.status(201).json(await outG(await make(req, cut(b.projectId, 60), cut(b.name, 120)), baseUrl(req))); }));
  app.post('/api/galleries/:id', auth, staff, sameSite, wrap(async (req, res) => {
    const g = await mine(req, req.params.id), b = req.body || {}, set = {};
    if (typeof b.name === 'string' && cut(b.name, 120).length > 1) set.name = cut(b.name, 120);
    if (typeof b.downloads === 'boolean') set.downloads = b.downloads ? 1 : 0; else if (DL.includes(b.downloads)) set.downloads = DL.indexOf(b.downloads);
    if (b.design && typeof b.design === 'object') set.design = JSON.stringify(design(b.design));
    if (typeof b.askEmail === 'boolean') set.ask_email = b.askEmail ? 1 : 0;
    if (typeof b.proof === 'boolean') set.proof = b.proof ? 1 : 0;
    if (typeof b.pin === 'string') { if (b.pin && !/^\d{4,8}$/.test(b.pin)) throw new HttpError(400, 'A PIN is 4 to 8 digits.'); set.pin_hash = b.pin ? passHash(g.studio_id, g.id, 'pin:' + b.pin) : ''; }
    if (typeof b.live === 'boolean') set.live = b.live ? 1 : 0;
    if (typeof b.expires === 'string') set.expires = /^\d{4}-\d\d-\d\d$/.test(b.expires) ? b.expires : '';
    if (typeof b.password === 'string') set.pass_hash = b.password ? passHash(g.studio_id, g.id, b.password.slice(0, 100)) : '';
    if (typeof b.cover === 'string' && (b.cover === '' || idOk(b.cover))) set.cover = b.cover;
    if (Array.isArray(b.sections)) set.sections = JSON.stringify(b.sections.slice(0, 30).map(x => ({ id: idOk(x && x.id) ? x.id : 's' + rid(6).replace(/[^a-z0-9]/gi, '').toLowerCase().padEnd(6, '0'), name: cut(x && x.name, 60) })).filter(x => x.name));
    const ks = Object.keys(set); if (ks.length) await q(`update galleries set ${ks.map((k, i) => `${k}=$${i + 1}`).join(', ')} where id=$${ks.length + 1}`, ks.map(k => set[k]).concat([g.id]));
    res.json(await outG(await mine(req, g.id), baseUrl(req)));
  }));
  app.get('/api/galleries/:id/items', auth, staff, wrap(async (req, res) => { const g = await mine(req, req.params.id); res.json({ items: (await q('select * from gallery_items where gallery_id=$1 and ready=1 order by pos, created_at', [g.id])).map(r => Object.assign(outI(r), { fav: Number(r.fav) || 0 })) }); }));
  // One picture or film: its details first, then its three sizes one request each (small, screen, original).
  app.post('/api/galleries/:id/items', auth, staff, sameSite, wrap(async (req, res) => {
    need(); const g = await mine(req, req.params.id), b = req.body || {}, n = Number(((await q('select count(*) as n from gallery_items where gallery_id=$1', [g.id]))[0] || {}).n) || 0;
    if (n >= MAX_ITEMS) throw new HttpError(400, 'A gallery holds up to 5,000 files. Start a second gallery for the rest.');
    const id = 'i' + rid(10).replace(/[^a-z0-9]/gi, '').toLowerCase().padEnd(10, '0'), num = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
    await q('insert into gallery_items(id, gallery_id, studio_id, sec, name, kind, w, h, crc, crc_m, pos, created_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$12,$10,$11)', [id, g.id, g.studio_id, idOk(b.sec) ? b.sec : '', fileName(b.name), ['video', 'file'].includes(b.kind) ? b.kind : 'photo', num(b.w, 60000), num(b.h, 60000), num(b.crc, 4294967295), b.pos == null ? n : num(b.pos, 1e6), now(), num(b.crcM, 4294967295)]);
    res.status(201).json({ id });
  }));
  // A film's title, its price to unlock, whether it is unlocked, and the size of its thumbnail once one has been made.
  app.post('/api/galleries/:id/items/:item/info', auth, staff, sameSite, wrap(async (req, res) => {
    const g = await mine(req, req.params.id), b = req.body || {}, it = (await q('select * from gallery_items where id=$1 and gallery_id=$2', [String(req.params.item), g.id]))[0]; if (!it) throw new HttpError(404, 'That file was not found.'); const set = {};
    if (typeof b.title === 'string') set.title = cut(b.title, 80);
    if (b.price != null) { const c = Math.round(Number(b.price) * 100); if (!(c >= 0 && c <= 5e10)) throw new HttpError(400, 'That price is too high.'); if (it.kind !== 'video' && c) throw new HttpError(400, 'Only a film can have a price to unlock.'); set.price = c; if (!c) { set.paid = 0; set.buy = ''; } }
    if (typeof b.buy === 'string' && it.kind === 'video' && set.price !== 0) { const u = buyLink(b.buy); if (b.buy.trim() && !u) throw new HttpError(400, 'Paste the full link, starting with https://'); set.buy = u; }
    if (b.stills != null && it.kind === 'video') set.stills = Math.max(0, Math.min(STILLS, Math.round(Number(b.stills) || 0)));
    if (typeof b.paid === 'boolean') set.paid = b.paid ? 1 : 0;
    if (b.w != null && b.h != null) { set.w = Math.max(0, Math.min(60000, Math.round(Number(b.w) || 0))); set.h = Math.max(0, Math.min(60000, Math.round(Number(b.h) || 0))); }
    const ks = Object.keys(set); if (ks.length) await q(`update gallery_items set ${ks.map((k, i) => `${k}=$${i + 1}`).join(', ')} where id=$${ks.length + 1}`, ks.map(k => set[k]).concat([it.id]));
    res.json(outI((await q('select * from gallery_items where id=$1', [it.id]))[0]));
  }));
  /* A file too big for one request (a full film, a folder of RAW files zipped) is sent in equal parts and joined in storage.
     The parts go straight through to storage; nothing large is ever held here. */
  const part = async req => { const b = need(), g = await mine(req, req.params.id), it = (await q('select * from gallery_items where id=$1 and gallery_id=$2', [String(req.params.item), g.id]))[0]; if (!it) throw new HttpError(404, 'That file was not found.'); return { b, g, it, k: key(g.studio_id, g.id, it.id, 'o') }; };
  const upId = req => { const u = String(req.query.u || (req.body || {}).u || ''); if (!/^[\w.~+/=-]{8,1100}$/.test(u)) throw new HttpError(400, 'That upload was not found. Start it again.'); return u; };
  app.post('/api/galleries/:id/items/:item/parts', auth, staff, sameSite, wrap(async (req, res) => {
    const { b, k } = await part(req), t = String((req.body || {}).type || ''), up = await b.createMultipartUpload(k, { httpMetadata: { contentType: /^(image|video)\/[\w.+-]{1,40}$/.test(t) ? t : 'application/octet-stream' } });
    res.json({ u: up.uploadId });
  }));
  app.post('/api/galleries/:id/items/:item/part/:n', auth, staff, sameSite, wrap(async (req, res) => {
    const { b, k } = await part(req), n = Number(req.params.n), len = Number(req.get('content-length') || 0); if (!(n >= 1 && n <= 10000) || !len || !req.raw.body) throw new HttpError(400, 'Nothing was sent.'); if (len > MAX_FILE) throw new HttpError(413, 'A part can be up to 95 MB.');
    const done = await b.resumeMultipartUpload(k, upId(req)).uploadPart(n, req.raw.body); res.json({ n: done.partNumber, etag: done.etag });
  }));
  app.post('/api/galleries/:id/items/:item/done', auth, staff, sameSite, wrap(async (req, res) => {
    const { b, k, it } = await part(req), body = req.body || {}, parts = (Array.isArray(body.parts) ? body.parts : []).slice(0, 10000).map(p => ({ partNumber: Number(p.n), etag: String(p.etag || '') })); if (!parts.length) throw new HttpError(400, 'Nothing was sent.');
    const obj = await b.resumeMultipartUpload(k, upId(req)).complete(parts); await q('update gallery_items set size=$1, crc=$2, ready=1 where id=$3', [obj.size, Math.max(0, Math.min(4294967295, Math.round(Number(body.crc) || 0))), it.id]); res.json({ ok: true, size: obj.size });
  }));
  app.delete('/api/galleries/:id/items/:item/parts', auth, staff, sameSite, wrap(async (req, res) => { const { b, k } = await part(req); await b.resumeMultipartUpload(k, upId(req)).abort().catch(() => { }); res.json({ ok: true }); }));
  app.post('/api/galleries/:id/items/:item/:v', auth, staff, sameSite, wrap(async (req, res) => {
    const b = need(), g = await mine(req, req.params.id), v = VERS[req.params.v], it = (await q('select * from gallery_items where id=$1 and gallery_id=$2', [String(req.params.item), g.id]))[0];
    if (!v || !it || (v[0] === 's' && it.kind !== 'video')) throw new HttpError(404, 'That file was not found.');
    const len = Number(req.get('content-length') || 0); if (!len || !req.raw.body) throw new HttpError(400, 'Nothing was sent.'); if (len > MAX_FILE || (v[0] === 's' && len > 3e6)) throw new HttpError(413, 'One file can be up to 95 MB for now.');
    const type = v === 'o' ? (/^(image|video)\/[\w.+-]{1,40}$/.test(req.get('content-type') || '') ? req.get('content-type') : 'application/octet-stream') : 'image/jpeg';
    const put = await b.put(key(g.studio_id, g.id, it.id, v), req.raw.body, { httpMetadata: { contentType: type } });
    if (v === 'o' || (v === 'm' && req.query.only === '1')) await q('update gallery_items set size=$1, ready=1 where id=$2', [put.size, it.id]);   // only=1: this one copy is all there is of the photo
    res.json({ ok: true, size: put.size });
  }));
  // Music for the slideshow: one sound file per gallery, kept beside its pictures.
  app.post('/api/galleries/:id/music', auth, staff, sameSite, wrap(async (req, res) => {
    const b = need(), g = await mine(req, req.params.id), type = String(req.get('content-type') || '').split(';')[0], len = Number(req.get('content-length') || 0); if (!AUDIO.includes(type)) throw new HttpError(400, 'Choose an MP3 or M4A file.'); if (!len || !req.raw.body) throw new HttpError(400, 'Nothing was sent.'); if (len > 25e6) throw new HttpError(413, 'A music file can be up to 25 MB.');
    await b.put(key(g.studio_id, g.id, 'music', 'o'), req.raw.body, { httpMetadata: { contentType: type } }); await q('update galleries set music=$1 where id=$2', [type, g.id]); res.json(await outG(await mine(req, g.id), baseUrl(req)));
  }));
  app.delete('/api/galleries/:id/music', auth, staff, sameSite, wrap(async (req, res) => { const b = need(), g = await mine(req, req.params.id); await b.delete(key(g.studio_id, g.id, 'music', 'o')); await q("update galleries set music='' where id=$1", [g.id]); res.json(await outG(await mine(req, g.id), baseUrl(req))); }));
  // An album to approve: a new round clears the notes and the approval, after the studio has swapped in new pages.
  app.post('/api/galleries/:id/round', auth, staff, sameSite, wrap(async (req, res) => { const g = await mine(req, req.params.id); await q('delete from gallery_notes where gallery_id=$1', [g.id]); await q("update galleries set approved='' where id=$1", [g.id]); res.json(await outG(await mine(req, g.id), baseUrl(req))); }));
  const dropItem = async (b, g, id) => { await b.delete(Object.keys(VERS).map(v => key(g.studio_id, g.id, id, v))); await q('delete from gallery_items where id=$1 and gallery_id=$2', [id, g.id]); };
  app.delete('/api/galleries/:id/items/:item', auth, staff, sameSite, wrap(async (req, res) => { const b = need(), g = await mine(req, req.params.id); await dropItem(b, g, String(req.params.item)); if (g.cover === req.params.item) await q("update galleries set cover='' where id=$1", [g.id]); res.json({ ok: true }); }));
  app.delete('/api/galleries/:id', auth, staff, sameSite, wrap(async (req, res) => {
    const b = need(), g = await mine(req, req.params.id), items = await q('select id from gallery_items where gallery_id=$1', [g.id]);
    for (let i = 0; i < items.length; i += 300) await b.delete(items.slice(i, i + 300).flatMap(x => ['t', 'm', 'o'].map(v => key(g.studio_id, g.id, x.id, v))));
    await b.delete(key(g.studio_id, g.id, 'music', 'o')); await q('delete from gallery_posts where gallery_id=$1', [g.id]); await q('delete from gallery_notes where gallery_id=$1', [g.id]); await q('delete from gallery_carts where gallery_id=$1', [g.id]); await q('delete from gallery_items where gallery_id=$1', [g.id]); await q('delete from gallery_lists where gallery_id=$1', [g.id]); await q('delete from gallery_visitors where gallery_id=$1', [g.id]); await q('delete from galleries where id=$1', [g.id]); res.json({ ok: true });
  }));
  // The studio looking at its own pictures while it builds a gallery.
  // The studio sees thumbnails and screen-size copies. A film's original is also served to the studio, so its thumbnail can be made from it.
  app.get('/api/galleries/:id/i/:item/:v', auth, staff, wrap(async (req, res) => { const g = await mine(req, req.params.id), id = String(req.params.item), film = req.params.v === 'o' && ((await q('select kind from gallery_items where id=$1 and gallery_id=$2', [id, g.id]))[0] || {}).kind === 'video'; await serve(req, res, g, id, film ? 'o' : ['t', 'm'].concat(Array.from({ length: STILLS }, (x, i) => 's' + (i + 1))).includes(VERS[req.params.v]) ? VERS[req.params.v] : 'm', false); }));
  // Who has visited (when the gallery asks for an email) and the favorite lists each person has made or sent in.
  app.get('/api/galleries/:id/people', auth, staff, wrap(async (req, res) => {
    const g = await mine(req, req.params.id), vs = await q('select email, name, created_at from gallery_visitors where gallery_id=$1 order by created_at desc limit 2000', [g.id]), names = Object.fromEntries(vs.map(v => [v.email, v.name]));
    res.json({ visitors: vs.map(v => ({ email: v.email, name: v.name, at: v.created_at })), lists: (await q('select * from gallery_lists where gallery_id=$1 order by sent_at desc, created_at', [g.id])).map(l => ({ id: l.id, email: l.email, who: names[l.email] || '', name: l.name, items: ids(l.items), sent: l.sent_at, note: l.note })).filter(l => l.items.length || l.sent),
      notes: (await q('select * from gallery_notes where gallery_id=$1 order by created_at', [g.id])).map(n => ({ item: n.item_id, who: names[n.email] || n.email, text: n.text, at: n.created_at, t: Number(n.t) >= 0 ? Number(n.t) : -1 })) });
  }));
  // Email the client their link, through the same queue as every other client email.
  app.post('/api/galleries/:id/send', auth, staff, sameSite, limit('gsend', 30, 36e5), wrap(async (req, res) => {
    const g = await mine(req, req.params.id); if (!g.live) throw new HttpError(400, 'Turn the gallery on first.');
    const out = await sendLink(g.studio_id, baseUrl(req), { projectId: g.project_id, name: g.name, url: `${await home(g.studio_id, baseUrl(req))}/g/${g.token}`, password: !!g.pass_hash, expires: g.expires });
    if (out !== true) throw new HttpError(400, typeof out === 'string' ? out : 'That project has no client email.'); res.json({ ok: true });
  }));

  /* ---------- the client's side ---------- */
  const open = async (req, needKey) => {
    const t = String(req.params.token || ''); if (!tokenOk(t)) throw new HttpError(404, 'This gallery is not available.');
    const g = (await q('select * from galleries where token=$1 and studio_id=$2', [t, studioOfToken(t)]))[0]; if (!g || !g.live) throw new HttpError(404, 'This gallery is not available.');
    if (g.expires && g.expires < new Date().toISOString().slice(0, 10)) throw new HttpError(410, 'This gallery has closed. Ask your photographer to open it again.');
    const k = String(req.query.k || (req.body || {}).k || ''), okKey = !g.pass_hash || (/^[a-f0-9]{40}$/.test(k) && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(unlockKey(g))));
    if (needKey && !okKey) throw new HttpError(401, 'Enter the password.');
    return { g, okKey };
  };
  async function serve(req, res, g, item, v, asFile, webCopy, keep) {
    const b = need(), it = (await q('select * from gallery_items where id=$1 and gallery_id=$2 and ready=1', [item, g.id]))[0]; if (!it) throw new HttpError(404, 'That file was not found.');
    const range = req.get('range'), obj = await b.get(key(g.studio_id, g.id, it.id, v), range ? { range: req.raw.headers } : undefined); if (!obj) throw new HttpError(404, 'That file was not found.');
    const h = { 'Cache-Control': keep || 'private, max-age=86400', 'Accept-Ranges': 'bytes', 'Content-Length': String(obj.range ? obj.range.length : obj.size), 'X-Content-Type-Options': 'nosniff' };
    if (obj.range && range) { res.status(206); h['Content-Range'] = `bytes ${obj.range.offset}-${obj.range.offset + obj.range.length - 1}/${obj.size}`; }
    const nm = webCopy ? it.name.replace(/\.[^.]+$/, '') + '.jpg' : it.name; if (asFile || it.kind === 'file') h['Content-Disposition'] = `attachment; filename="${nm.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(nm)}`;
    const type = (obj.httpMetadata || {}).contentType || 'application/octet-stream';
    res.set(h).sendBytes(obj.body, /^(image\/(jpeg|png|webp|gif|avif|heic)|video\/(mp4|quicktime|webm))$/.test(type) ? type : 'application/octet-stream');   // never served as a page
  }
  mountBlog(app, d, { mine, serve, home, lockedFilm });
  mountLightroom(app, d, { mine, make, key, need, dropItem, sections, cut, fileName, idOk });
  const social = d.social ? mountSocial(app, d, { mine, serve, dropItem: (g, id) => dropItem(need(), g, id), trim: async (g, id) => { await need().delete(['o', 'm'].map(v => key(g.studio_id, g.id, id, v))); await q('update gallery_items set size=0 where id=$1 and gallery_id=$2', [id, g.id]); } }) : null;
  app.get('/g/:token', page('gallery.html'));
  app.get('/api/public/gallery/:token', limit('pget', 240, 6e4), wrap(async (req, res) => {
    const { g, okKey } = await open(req, false), st = await studioFace(g.studio_id);
    if (!okKey) { delete st.store; return res.json({ studio: st, locked: true, name: g.name }); }
    if (req.query.seen === '1') await q('update galleries set views=views+1, last_view=$1 where id=$2', [now(), g.id]);
    const rows = await q('select * from gallery_items where gallery_id=$1 and ready=1 order by pos, created_at', [g.id]); await syncPaid(g, rows);
    const items = rows.map(r => Object.assign({ id: r.id, sec: r.sec, name: r.name, kind: r.kind, w: r.w, h: r.h, size: r.kind === 'photo' ? 0 : r.size }, r.rev > 1 ? { rev: r.rev } : {}, r.title ? { title: r.title } : {}, r.stills >= 3 && !lockedFilm(r) ? { later: 1 } : {}, lockedFilm(r) ? Object.assign({ locked: true, cents: r.price, size: 0 }, buyLink(r.buy) ? { buy: buyLink(r.buy) } : {}) : {}));
    const names = g.proof ? Object.fromEntries((await q('select email, name from gallery_visitors where gallery_id=$1', [g.id])).map(v => [v.email, v.name])) : {};
    const notes = g.proof ? (await q('select * from gallery_notes where gallery_id=$1 order by created_at', [g.id])).map(n => ({ item: n.item_id, who: names[n.email] || 'A guest', text: n.text, at: n.created_at, t: Number(n.t) >= 0 ? Number(n.t) : -1 })) : [];   // names only; never an email address
    const store = design(g.design).sell && !g.proof ? st.store || null : null; delete st.store;
    // A gallery with a design of its own: the finished page, drawn round this gallery's photos. A design that cannot be drawn falls back to the standard page.
    let page = null; const dz = design(g.design); if (dz.page) try { const pg = await galleryPage(g.studio_id, { design: dz.page, projectId: g.project_id }), k = req.query.k ? '?k=' + encodeURIComponent(String(req.query.k).slice(0, 80)) : '', revs = Object.fromEntries(rows.map(r => [r.id, r.rev])), at = (i, v) => ({ id: i.id, url: `/api/public/gallery/${encodeURIComponent(req.params.token)}/i/${i.id}/${v}${k}${revs[i.id] > 1 ? (k ? '&' : '?') + 'r=' + revs[i.id] : ''}`, w: i.w, h: i.h }), G = galleryParts(rows.map(r => ({ id: r.id, kind: r.kind, w: r.w, h: r.h, title: r.title || r.name.replace(/\.[^.]+$/, ''), stills: r.stills, locked: lockedFilm(r) })), g.cover, dz.main, at);
      if (pg) page = siteHtml({ site: pg.site, name: st.name, fonts: pg.fonts }, baseUrl(req) + '/', { gallery: Object.assign(G, { live: true, words: Object.assign({}, pg.words, { name: g.name }, G.words) }) }); } catch (e) { console.error('gallery design', e); }
    res.json({ page, studio: st, store, name: g.name, cover: g.cover, sections: sections(g), downloads: DL[g.downloads] || 'off', design: design(g.design), askEmail: !!g.ask_email, pin: !!g.pin_hash, music: !!g.music, proof: !!g.proof, approved: approval(g.approved), notes, expires: g.expires, items });
  }));
  app.post('/api/public/gallery/:token/unlock', limit('gunlock', 12, 6e5), wrap(async (req, res) => {
    const { g } = await open(req, false), pw = String((req.body || {}).password || '').slice(0, 100);
    if (!g.pass_hash || passHash(g.studio_id, g.id, pw) !== g.pass_hash) throw new HttpError(401, 'That password is not right.'); res.json({ k: unlockKey(g) });
  }));
  app.get('/api/public/gallery/:token/i/:item/:v', limit('gimg', 3000, 6e4), wrap(async (req, res) => {
    const { g } = await open(req, true), v = VERS[req.params.v], id = String(req.params.item); if (!v) throw new HttpError(404, 'Not found.');
    const row = (await q('select id, kind, price, paid from gallery_items where id=$1 and gallery_id=$2', [id, g.id]))[0] || {}, kind = row.kind, mode = DL[g.downloads] || 'off', dl = req.query.dl === '1';
    if (v[0] === 's' && lockedFilm(row)) throw new HttpError(403, 'This film is locked.');
    if (v === 'o' && lockedFilm(row)) { await syncPaid(g, [row]); if (lockedFilm(row)) throw new HttpError(403, 'This film is locked.'); }
    const film = v === 'o' && req.query.play === '1' && kind === 'video';   // a film plays from its original
    // Someone who bought this photo (or every photo) as a digital download gets its original with their order's link, whatever the gallery's download setting.
    const ot = String(req.query.o || ''), own = v === 'o' && /^[\w-]{16,60}$/.test(ot) ? await shop.allows(g.studio_id, { galleryId: g.id, token: ot }) : null;
    if (own && (own === 'all' || own.includes(id))) { if (dl) await q('update gallery_items set dl=dl+1 where id=$1 and gallery_id=$2', [id, g.id]); return serve(req, res, g, id, 'o', true, false); }
    // Originals go out only when downloads allow it: every original on "full"; films and other files (which have no screen size) on "web" too.
    if (v === 'o' && !film && !(mode === 'full' || (mode === 'web' && kind !== 'photo'))) throw new HttpError(403, 'Downloads are turned off for this gallery.');
    if (v === 'm' && dl && mode === 'off') throw new HttpError(403, 'Downloads are turned off for this gallery.');
    if (((v === 'o' && !film) || (v === 'm' && dl)) && !pinOk(req, g)) throw new HttpError(403, 'Enter the download PIN.');
    if (dl && v !== 't') await q('update gallery_items set dl=dl+1 where id=$1 and gallery_id=$2', [id, g.id]);
    await serve(req, res, g, id, v, dl && v !== 't', v === 'm');
  }));
  app.post('/api/public/gallery/:token/pin', limit('gpin', 10, 6e5), wrap(async (req, res) => { const { g } = await open(req, true), pin = String((req.body || {}).pin || '').slice(0, 12); if (!g.pin_hash || passHash(g.studio_id, g.id, 'pin:' + pin) !== g.pin_hash) throw new HttpError(401, 'That PIN is not right.'); res.json({ d: dlKey(g) }); }));
  app.get('/api/public/gallery/:token/music', limit('gimg', 3000, 6e4), wrap(async (req, res) => {
    const { g } = await open(req, true), b = need(); if (!g.music) throw new HttpError(404, 'Not found.'); const range = req.get('range'), obj = await b.get(key(g.studio_id, g.id, 'music', 'o'), range ? { range: req.raw.headers } : undefined); if (!obj) throw new HttpError(404, 'Not found.');
    const h = { 'Cache-Control': 'private, max-age=86400', 'Accept-Ranges': 'bytes', 'Content-Length': String(obj.range ? obj.range.length : obj.size), 'X-Content-Type-Options': 'nosniff' }; if (obj.range && range) { res.status(206); h['Content-Range'] = `bytes ${obj.range.offset}-${obj.range.offset + obj.range.length - 1}/${obj.size}`; }
    res.set(h).sendBytes(obj.body, AUDIO.includes(g.music) ? g.music : 'audio/mpeg');
  }));
  /* An album to approve. A visitor leaves notes on a page, sends them, or approves the album. Notes show the name they gave. */
  const proofOf = async req => { const { g } = await open(req, true); if (!g.proof) throw new HttpError(400, 'This gallery is not an album to approve.'); const email = who(req); if (!(await q('select email from gallery_visitors where gallery_id=$1 and email=$2', [g.id, email]))[0]) throw new HttpError(400, 'Enter your email address.'); const v = (await q('select name from gallery_visitors where gallery_id=$1 and email=$2', [g.id, email]))[0] || {}; return { g, email, name: v.name || email }; };
  app.post('/api/public/gallery/:token/note', limit('gnote', 120, 6e5), wrap(async (req, res) => {
    const { g, email } = await proofOf(req), b = req.body || {}, text = cut(b.text, 600); if (!idOk(b.item) || !text) throw new HttpError(400, 'Write your note first.'); if (!(await q('select id from gallery_items where id=$1 and gallery_id=$2', [b.item, g.id]))[0]) throw new HttpError(404, 'That page was not found.');
    if ((Number(((await q('select count(*) as n from gallery_notes where gallery_id=$1', [g.id]))[0] || {}).n) || 0) >= 500) throw new HttpError(400, 'This album has reached its limit of notes.');
    const t = Number.isInteger(b.t) && b.t >= 0 && b.t <= 86400 ? b.t : -1;   // on a film: the second the comment is about
    await q('insert into gallery_notes(id, gallery_id, studio_id, item_id, email, text, created_at, t) values($1,$2,$3,$4,$5,$6,$7,$8)', ['n' + rid(12).replace(/[^a-z0-9]/gi, '').toLowerCase().padEnd(10, '0'), g.id, g.studio_id, b.item, email, text, now(), t]); res.json({ ok: true });
  }));
  app.post('/api/public/gallery/:token/proof', limit('gsel', 10, 6e5), wrap(async (req, res) => {
    const { g, email, name } = await proofOf(req), ok = (req.body || {}).approve === true, n = Number(((await q('select count(*) as n from gallery_notes where gallery_id=$1 and email=$2', [g.id, email]))[0] || {}).n) || 0;
    if (ok) await q('update galleries set approved=$1 where id=$2', [JSON.stringify({ name, email, at: now() }), g.id]); else if (!n) throw new HttpError(400, 'Add a note to a page first.');
    await proofed(g.studio_id, baseUrl(req), { projectId: g.project_id, gallery: g.name, who: name, approved: ok, notes: n }).catch(() => { }); res.json({ ok: true, approved: ok ? approval((await q('select approved from galleries where id=$1', [g.id]))[0].approved) : null });
  }));
  /* Paying to unlock a film. The browser says only which film; the price is the one saved on it here. */
  app.post('/api/public/gallery/:token/film', limit('gorder', 20, 6e5), wrap(async (req, res) => {
    const { g } = await open(req, true), email = who(req), b = req.body || {}, it = idOk(b.item) ? (await q('select * from gallery_items where id=$1 and gallery_id=$2 and ready=1', [b.item, g.id]))[0] : null; if (!it) throw new HttpError(404, 'That film was not found.');
    await syncPaid(g, [it]); if (!lockedFilm(it)) return res.json({ open: true }); if (buyLink(it.buy)) return res.json({ url: buyLink(it.buy) });   // paid for on the studio's own page, never here as well
    const base = await home(g.studio_id, baseUrl(req)), token = 'o' + rid(24).replace(/[^A-Za-z0-9]/g, '').padEnd(20, '0'), back = `${base}/g/${g.token}?order=${token}`;
    const o = await shop.film(g.studio_id, baseUrl(req), { galleryId: g.id, gallery: g.name, projectId: g.project_id, email, name: cut(b.name, 80), itemId: it.id, itemName: it.title || it.name.replace(/\.[^.]+$/, ''), cents: it.price, token, url: back });
    if (!o || o.error) throw new HttpError(400, (o && o.error) || 'That could not be started.');
    res.json({ url: await shop.checkout(g.studio_id, Object.assign(o, { email, back, cancel: `${base}/g/${g.token}` })) });
  }));
  /* The store. The browser says which product, which photo and how many; every price and total is worked out on the server. */
  const cartSave = (g, email, n, base) => (n > 0 ? q('insert into gallery_carts(gallery_id, studio_id, email, n, base, updated_at, nudged) values($1,$2,$3,$4,$5,$6,0) on conflict (gallery_id, email) do update set n=excluded.n, base=excluded.base, updated_at=excluded.updated_at, nudged=0', [g.id, g.studio_id, email, Math.min(99, n), base, now()]) : q('delete from gallery_carts where gallery_id=$1 and email=$2', [g.id, email]));
  app.post('/api/public/gallery/:token/cart', limit('gcart', 120, 6e5), wrap(async (req, res) => { const { g } = await open(req, true), email = who(req); if (!(await q('select email from gallery_visitors where gallery_id=$1 and email=$2', [g.id, email]))[0]) throw new HttpError(400, 'Enter your email address.'); await cartSave(g, email, Math.max(0, Math.round(Number((req.body || {}).n) || 0)), await home(g.studio_id, baseUrl(req))); res.json({ ok: true }); }));
  app.post('/api/public/gallery/:token/order', limit('gorder', 20, 6e5), wrap(async (req, res) => {
    const { g } = await open(req, true), email = who(req), b = req.body || {}; if (!design(g.design).sell || g.proof) throw new HttpError(400, 'The store is closed.');
    const items = Object.fromEntries((await q("select id, name from gallery_items where gallery_id=$1 and ready=1 and kind='photo'", [g.id])).map(r => [r.id, r.name])), base = await home(g.studio_id, baseUrl(req)), token = 'o' + rid(24).replace(/[^A-Za-z0-9]/g, '').padEnd(20, '0'), v = (await q('select name from gallery_visitors where gallery_id=$1 and email=$2', [g.id, email]))[0] || {};
    const back = `${base}/g/${g.token}?order=${token}`, o = await shop.create(g.studio_id, baseUrl(req), { galleryId: g.id, gallery: g.name, projectId: g.project_id, email, name: cut(b.name, 80) || v.name || '', lines: b.lines, code: cut(b.code, 30), to: cut(b.to, 2), addr: b.addr && typeof b.addr === 'object' ? b.addr : null, items, token, url: back });
    if (o && o.address) return res.json({ address: true, to: o.to || '', error: o.error || '' }); if (!o || o.error) throw new HttpError(400, (o && o.error) || 'That order could not be made.'); await cartSave(g, email, 0, base);
    if (o.paid) return res.json({ order: token }); res.json({ url: await shop.checkout(g.studio_id, Object.assign(o, { email, back, cancel: `${base}/g/${g.token}` })) });
  }));
  app.post('/api/public/gallery/:token/order/confirm', limit('pay', 20, 6e5), wrap(async (req, res) => {
    const { g } = await open(req, true), sid = String((req.body || {}).session || ''); if (!/^cs_[A-Za-z0-9_]{6,200}$/.test(sid)) throw new HttpError(400, 'That payment could not be checked.'); res.json({ status: await shop.settle(g.studio_id, await shop.session(g.studio_id, sid), baseUrl(req)) });
  }));
  app.get('/api/public/gallery/:token/order/:order', limit('pget', 240, 6e4), wrap(async (req, res) => { const { g } = await open(req, true), o = /^[\w-]{16,60}$/.test(String(req.params.order)) ? await shop.view(g.studio_id, { galleryId: g.id, token: String(req.params.order) }) : null; if (!o) throw new HttpError(404, 'That order was not found.'); res.json(o); }));
  /* Favorite lists. A visitor gives an email once; their lists are kept under it, so they find them again on another device.
     The email is not checked, the same as other gallery hosts: a list holds picture choices and nothing private. */
  const who = req => { const e = String((req.body || {}).email || req.query.email || '').trim().toLowerCase().slice(0, 254); if (!emailOk(e)) throw new HttpError(400, 'Enter your email address.'); return e; };
  const outL = r => ({ id: r.id, name: r.name, items: ids(r.items), sent: r.sent_at });
  const listsOf = async (g, email) => (await q('select * from gallery_lists where gallery_id=$1 and email=$2 order by created_at', [g.id, email])).map(outL);
  const newList = async (g, email, name) => { const id = 'l' + rid(10).replace(/[^a-z0-9]/gi, '').toLowerCase().padEnd(10, '0'); await q('insert into gallery_lists(id, gallery_id, studio_id, email, name, created_at) values($1,$2,$3,$4,$5,$6)', [id, g.id, g.studio_id, email, cut(name, 40) || 'Favorites', now()]); return id; };
  app.post('/api/public/gallery/:token/visitor', limit('gvis', 40, 6e5), wrap(async (req, res) => {
    const { g } = await open(req, true), email = who(req), name = cut((req.body || {}).name, 80);
    const had = (await q('select email from gallery_visitors where gallery_id=$1 and email=$2', [g.id, email]))[0];
    if (!had) { if ((Number(((await q('select count(*) as n from gallery_visitors where gallery_id=$1', [g.id]))[0] || {}).n) || 0) >= 2000) throw new HttpError(400, 'This gallery cannot take more visitors.'); await q('insert into gallery_visitors(gallery_id, studio_id, email, name, created_at) values($1,$2,$3,$4,$5)', [g.id, g.studio_id, email, name, now()]); }
    else if (name) await q('update gallery_visitors set name=$1 where gallery_id=$2 and email=$3', [name, g.id, email]);
    let lists = await listsOf(g, email); if (!lists.length) { await newList(g, email, 'Favorites'); lists = await listsOf(g, email); } res.json({ lists });
  }));
  app.post('/api/public/gallery/:token/list', limit('glist', 40, 6e5), wrap(async (req, res) => {
    const { g } = await open(req, true), email = who(req), name = cut((req.body || {}).name, 40); if (name.length < 1) throw new HttpError(400, 'Give the list a name.');
    if (!(await q('select email from gallery_visitors where gallery_id=$1 and email=$2', [g.id, email]))[0]) throw new HttpError(400, 'Enter your email address.'); if ((await listsOf(g, email)).length >= 10) throw new HttpError(400, 'You can keep up to 10 lists.');
    await newList(g, email, name); res.json({ lists: await listsOf(g, email) });
  }));
  app.post('/api/public/gallery/:token/list/:list', limit('gfav', 900, 6e4), wrap(async (req, res) => {
    const { g } = await open(req, true), email = who(req), b = req.body || {}, l = (await q('select * from gallery_lists where id=$1 and gallery_id=$2 and email=$3', [String(req.params.list), g.id, email]))[0]; if (!l) throw new HttpError(404, 'That list was not found.');
    if (b.del) { if ((await listsOf(g, email)).length < 2) throw new HttpError(400, 'Keep at least one list.'); await q('delete from gallery_lists where id=$1', [l.id]); return res.json({ lists: await listsOf(g, email) }); }
    let items = ids(l.items); if (idOk(b.add) && !items.includes(b.add) && items.length < 5000) items.push(b.add); if (idOk(b.remove)) items = items.filter(x => x !== b.remove);
    await q('update gallery_lists set items=$1, name=$2 where id=$3', [JSON.stringify(items), typeof b.name === 'string' && cut(b.name, 40) ? cut(b.name, 40) : l.name, l.id]); res.json({ ok: true });
  }));
  // "Send to my photographer": the list is marked as sent and the studio is told, on the project.
  app.post('/api/public/gallery/:token/list/:list/send', limit('gsel', 10, 6e5), wrap(async (req, res) => {
    const { g } = await open(req, true), email = who(req), l = (await q('select * from gallery_lists where id=$1 and gallery_id=$2 and email=$3', [String(req.params.list), g.id, email]))[0]; if (!l) throw new HttpError(404, 'That list was not found.');
    const n = ids(l.items).length; if (!n) throw new HttpError(400, 'Add at least one photo to the list first.'); const note = cut((req.body || {}).note, 1000);
    await q('update gallery_lists set sent_at=$1, note=$2 where id=$3', [now(), note, l.id]);
    const v = (await q('select name from gallery_visitors where gallery_id=$1 and email=$2', [g.id, email]))[0] || {};
    await selection(g.studio_id, baseUrl(req), { projectId: g.project_id, gallery: g.name, who: v.name || email, email, list: l.name, count: n, note }).catch(() => { });
    res.json({ lists: await listsOf(g, email) });
  }));
  /* Everything (or one section, or the favorites) as one zip, sent as it is read so nothing large is ever held in memory.
     Files are stored, not squeezed: photos and films do not shrink, and it lets each file pass straight through. */
  app.get('/api/public/gallery/:token/zip', limit('gzip', 20, 6e5), wrap(async (req, res) => {
    const { g } = await open(req, true), b = need(), ot = String(req.query.o || ''), own = /^[\w-]{16,60}$/.test(ot) ? await shop.allows(g.studio_id, { galleryId: g.id, token: ot }) : null, mode = own ? 'full' : DL[g.downloads] || 'off'; if (mode === 'off') throw new HttpError(403, 'Downloads are turned off for this gallery.'); if (!own && !pinOk(req, g)) throw new HttpError(403, 'Enter the download PIN.');
    const sec = String(req.query.sec || ''), lid = String(req.query.list || ''), secs = sections(g); let pick = Array.isArray(own) ? new Set(own) : null, lname = own ? 'order' : '';
    if (lid) { const l = (await q('select * from gallery_lists where id=$1 and gallery_id=$2 and email=$3', [lid, g.id, who(req)]))[0]; if (!l) throw new HttpError(404, 'That list was not found.'); pick = new Set(ids(l.items)); lname = l.name; }
    // On "web", photos go out at screen size; a photo with no check number for that size (added before 2.20.0) is left out rather than sent broken.
    const rows = (await q('select * from gallery_items where gallery_id=$1 and ready=1 order by pos, created_at', [g.id])).filter(r => (!sec || r.sec === sec) && (!pick || pick.has(r.id)) && !(mode === 'web' && r.kind === 'photo' && !r.crc_m) && !lockedFilm(r));   // a locked film is never part of a download
    if (!rows.length) throw new HttpError(404, 'There is nothing to download.');
    const used = new Set(), files = rows.map(r => { const web = mode === 'web' && r.kind === 'photo', folder = (secs.find(s => s.id === r.sec) || {}).name || ''; let n = (folder ? folder.replace(/[\\/]+/g, ' ') + '/' : '') + (web ? r.name.replace(/\.[^.]+$/, '') + '.jpg' : r.name), i = 1; while (used.has(n.toLowerCase())) n = n.replace(/( \(\d+\))?(\.[^./]+)?$/, ` (${++i})$2`); used.add(n.toLowerCase()); return { r, v: web ? 'm' : 'o', crc: (web ? r.crc_m : r.crc) >>> 0, name: new TextEncoder().encode(n) }; });
    if (!pick) await q(`update gallery_items set dl=dl+1 where gallery_id=$1 and ready=1${sec ? ' and sec=$2' : ''}`, sec ? [g.id, sec] : [g.id]);
    const label = (g.name + (lname ? ' ' + lname : sec ? ' ' + ((secs.find(s => s.id === sec) || {}).name || '') : '')).replace(/[^\w .-]+/g, ' ').trim().slice(0, 80) || 'gallery';
    res.set({ 'Content-Disposition': `attachment; filename="${label}.zip"`, 'Cache-Control': 'private, no-store' }).sendBytes(zipStream(files, f => b.get(key(g.studio_id, g.id, f.r.id, f.v))), 'application/zip');
  }));
  return { social };
}

/* ---------- a zip written by hand, with the 64-bit records so it can pass 4 GB ---------- */
const u16 = n => new Uint8Array([n & 255, (n >>> 8) & 255]);
const u32 = n => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);
const u64 = n => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n), true); return b; };
const cat = parts => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; parts.forEach(p => { out.set(p, o); o += p.length; }); return out; };
const DOS = (() => { const d = new Date(); return { time: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5), date: ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate() }; })();
const FOUR = 0xFFFFFFFF;
export function zipStream(files, getBody) {
  let i = 0, offset = 0, reader = null; const dir = [];
  return new ReadableStream({
    async pull(ctl) {
      try {
        if (reader) { const { done, value } = await reader.read(); if (!done) { offset += value.length; return ctl.enqueue(value); } reader = null; i++; }
        if (i < files.length) {
          const f = files[i], obj = await getBody(f), size = obj ? obj.size : 0, crc = obj ? f.crc >>> 0 : 0, big = size >= FOUR;   // a file of 4 GB or more carries its size in the 64-bit record
          const extra = big ? cat([u16(1), u16(16), u64(size), u64(size)]) : new Uint8Array(0);
          const head = cat([u32(0x04034b50), u16(45), u16(0x0800), u16(0), u16(DOS.time), u16(DOS.date), u32(crc), u32(big ? FOUR : size), u32(big ? FOUR : size), u16(f.name.length), u16(extra.length), f.name, extra]);
          dir.push({ f, size, crc, at: offset }); offset += head.length; ctl.enqueue(head);
          if (obj && obj.body) reader = obj.body.getReader(); else i++;
          return;
        }
        const start = offset, recs = dir.map(e => { const bigS = e.size >= FOUR, bigO = e.at >= FOUR, parts = []; if (bigS) parts.push(u64(e.size), u64(e.size)); if (bigO) parts.push(u64(e.at)); const data = cat(parts), extra = data.length ? cat([u16(1), u16(data.length), data]) : data;
          return cat([u32(0x02014b50), u16(45), u16(45), u16(0x0800), u16(0), u16(DOS.time), u16(DOS.date), u32(e.crc), u32(bigS ? FOUR : e.size), u32(bigS ? FOUR : e.size), u16(e.f.name.length), u16(extra.length), u16(0), u16(0), u16(0), u32(0), u32(bigO ? FOUR : e.at), e.f.name, extra]); });
        const cd = cat(recs), n = dir.length;
        ctl.enqueue(cat([cd, u32(0x06064b50), u64(44), u16(45), u16(45), u32(0), u32(0), u64(n), u64(n), u64(cd.length), u64(start),
          u32(0x07064b50), u32(0), u64(start + cd.length), u32(1),
          u32(0x06054b50), u16(0), u16(0), u16(Math.min(n, 0xFFFF)), u16(Math.min(n, 0xFFFF)), u32(Math.min(cd.length, FOUR)), u32(Math.min(start, FOUR)), u16(0)]));
        ctl.close();
      } catch (e) { ctl.error(e); }
    },
    cancel() { if (reader) reader.cancel().catch(() => { }); }
  });
}
