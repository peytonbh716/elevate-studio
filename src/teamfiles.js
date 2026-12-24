/* Team files: footage, RAW photos and project files passed between the owner, associates, second shooters and editors.
   Everything is kept in the studio's own Cloudflare storage (the GALLERY bucket). A file goes up in parts that pass straight
   through to storage, and each finished part is written down, so an upload that stops can carry on from where it was.

   Three kinds of people reach this, always through ctx(): someone signed in with the app ("staff"), a crew login (only the
   folders of projects they are on, or folders they were added to), and the holder of a share link (one folder, only what the
   link allows, until it ends). Nobody else. A file is sent back as a picture, a film, sound or a download, never as a page. */
export const TEAM_SQL = [
  "create table if not exists team_spaces(id text primary key, studio_id text not null, project_id text not null default '', name text not null, note text not null default '', people text not null default '[]', clear_on text not null default '', clear_auto integer not null default 0, warned text not null default '', created_at text not null)",
  'create index if not exists team_spaces_s on team_spaces(studio_id, project_id)',
  "create table if not exists team_files(id text primary key, space_id text not null, studio_id text not null, folder text not null default '', name text not null, size integer not null default 0, type text not null default '', mod integer not null default 0, by_name text not null default '', by_key text not null default '', stage text not null default '', part integer not null default 0, up_id text not null default '', ready integer not null default 0, stack text not null default '', ver integer not null default 0, gone integer not null default 0, created_at text not null)",
  'create index if not exists team_files_s on team_files(space_id, ready)', 'create index if not exists team_files_t on team_files(studio_id, ready)',
  'create table if not exists team_parts(file_id text not null, n integer not null, etag text not null, size integer not null, primary key(file_id, n))',
  "create table if not exists team_notes(id text primary key, file_id text not null, space_id text not null, t real not null default -1, text text not null, by_name text not null default '', by_key text not null default '', done integer not null default 0, reply text not null default '', created_at text not null)",
  'create index if not exists team_notes_s on team_notes(space_id)',
  "create table if not exists team_links(id text primary key, token text not null unique, space_id text not null, studio_id text not null, label text not null default '', can_up integer not null default 1, can_down integer not null default 0, expires text not null default '', created_at text not null)"
];
// Cloudflare's price for storage past the free part, in dollars per GB each month. Shown as an estimate only.
export const FREE_GB = 10, GB_PRICE = 0.0185;
const MB = 1024 * 1024, PART = 64 * MB, PART_MAX = 90 * MB, PARTS = 9900, MAX_FILE = PART_MAX * PARTS, LINK_CAP = 1e12;
const SHOW = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', aac: 'audio/aac' };
const STAGES = ['', 'review', 'changes', 'approved'];
const line = (v, n) => String(v == null ? '' : v).replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, n), day = v => (/^\d{4}-\d\d-\d\d$/.test(v || '') ? v : '');
const fileName = v => line(v, 200).replace(/[\\/:*?"<>|]+/g, '-') || 'File', folderName = v => line(v, 200).split('/').map(x => x.replace(/[\\:*?"<>|]+/g, '-').trim()).filter(x => x && x !== '.' && x !== '..').slice(0, 6).join('/');
export function mountTeamFiles(app, d) {
  const { q, sameSite, limit, wrap, HttpError, rid, bucket, userOf, accessOf, seeSet, teamOf, told, projectOk, baseUrl } = d, now = () => new Date().toISOString();
  const mk = p => p + rid(12).replace(/[^a-z0-9]/gi, '').toLowerCase().padEnd(12, '0'), key = f => `team/${f.studio_id}/${f.space_id}/${f.id}`, arr = v => { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const store = () => { const b = bucket(); if (!b) throw new HttpError(400, 'Team files need Cloudflare storage. The owner switches it on from the Team files page.'); return b; };
  // Who is asking. :w is "me" for a login, or a share link's token.
  async function ctx(req) {
    if (req.tf) return req.tf; const w = String(req.params.w || 'me');
    if (w === 'me') {
      const u = await userOf(req); if (!u) throw new HttpError(401, 'Please log in.'); req.user = u;
      if (u.role === 'crew') { const m = (await teamOf(u.studio_id, u.email)) || {}; return (req.tf = { kind: 'crew', sid: u.studio_id, name: m.name || u.name || u.email, by: 'u:' + u.id, tm: m.id || '', projects: new Set(m.projects || []), up: true, down: true }); }
      const acc = await accessOf(req); if (acc && !acc.pages.includes('hub') && !acc.pages.includes('delivery')) throw new HttpError(403, 'Your role does not include team files.');
      return (req.tf = { kind: 'staff', sid: u.studio_id, name: u.name || u.email, by: 'u:' + u.id, see: acc && acc.own ? await seeSet(req) : null, up: true, down: true });
    }
    if (!/^[A-Za-z0-9_-]{30,60}$/.test(w)) throw new HttpError(404, 'This link is not valid.'); const l = (await q('select * from team_links where token=$1', [w]))[0];
    if (!l || (l.expires && l.expires < now().slice(0, 10))) throw new HttpError(404, 'This link has ended. Ask for a new one.');
    return (req.tf = { kind: 'link', sid: l.studio_id, name: line(req.get('x-name') ? decodeURIComponent(req.get('x-name')) : '', 60) || l.label || 'Someone with the link', by: 'l:' + l.id, space: l.space_id, up: !!l.can_up, down: !!l.can_down });
  }
  const staffOnly = c => { if (c.kind !== 'staff') throw new HttpError(403, 'Only the studio can do this.'); };
  const canSee = (c, s) => s && s.studio_id === c.sid && (c.kind === 'link' ? s.id === c.space : c.kind === 'crew' ? (c.tm && arr(s.people).includes(c.tm)) || (s.project_id && c.projects.has(s.project_id)) : !c.see || (s.project_id && c.see.has(s.project_id)));
  const space = async (req, id) => { const c = await ctx(req), s = (await q('select * from team_spaces where id=$1', [String(id || '')]))[0]; if (!canSee(c, s)) throw new HttpError(404, 'That folder was not found.'); return s; };
  const file = async req => { const c = await ctx(req), f = (await q('select * from team_files where id=$1 and studio_id=$2', [String(req.params.fid), c.sid]))[0]; if (!f) throw new HttpError(404, 'That file was not found.'); await space(req, f.space_id); if (c.kind === 'link' && !c.down && f.by_key !== c.by) throw new HttpError(404, 'That file was not found.'); return f; };
  const own = (c, f) => c.kind === 'staff' || f.by_key === c.by;
  const outF = f => ({ id: f.id, folder: f.folder, name: f.name, size: Number(f.size) || 0, type: f.type, by: f.by_name, stage: f.stage, at: f.created_at, ready: !!f.ready, stack: f.stack, ver: Number(f.ver) || 0, gone: !!f.gone }), outS = (s, x) => Object.assign({ id: s.id, projectId: s.project_id, name: s.name, note: s.note, people: arr(s.people), clearOn: s.clear_on, clearAuto: !!s.clear_auto, at: s.created_at }, x);
  const drop = async list => { const b = bucket(); if (!list.length) return; for (const f of list) if (!f.ready && f.up_id && b) await b.resumeMultipartUpload(key(f), f.up_id).abort().catch(() => { }); const done = list.filter(f => f.ready); for (let i = 0; b && i < done.length; i += 900) await b.delete(done.slice(i, i + 900).map(key)); const j = JSON.stringify(list.map(f => f.id)); for (const t of ['team_parts', 'team_notes']) await q(`delete from ${t} where file_id in (select value from json_each($1))`, [j]); await q('delete from team_files where id in (select value from json_each($1))', [j]); };
  const G = (m, path, ...h) => app[m](path, ...h.slice(0, -1), wrap(h[h.length - 1])), many = limit('teamfiles', 6000, 36e5);

  /* ---------- folders ---------- */
  G('get', '/api/tf/me/spaces', async (req, res) => {
    const c = await ctx(req), rows = (await q('select s.*, (select count(*) from team_files f where f.space_id=s.id and f.ready=1 and f.gone=0) as n, (select coalesce(sum(size),0) from team_files f where f.space_id=s.id and f.ready=1) as bytes, (select max(created_at) from team_files f where f.space_id=s.id and f.ready=1) as last, (select count(*) from team_notes t where t.space_id=s.id and t.done=0 and t.reply=\'\') as open from team_spaces s where s.studio_id=$1 order by s.created_at desc', [c.sid])).filter(s => canSee(c, s));
    res.json({ storage: !!bucket(), spaces: rows.map(s => outS(s, { count: Number(s.n) || 0, bytes: Number(s.bytes) || 0, last: s.last || '', open: Number(s.open) || 0 })) });
  });
  const setOf = async (c, b) => { const set = {}; if (b.name != null) { set.name = line(b.name, 120); if (set.name.length < 1) throw new HttpError(400, 'Give the folder a name.'); } if (b.projectId != null) { const pid = line(b.projectId, 60); if (pid && (!(await projectOk(c.sid, pid)) || (c.see && !c.see.has(pid)))) throw new HttpError(400, 'That project was not found.'); if (!pid && c.see) throw new HttpError(400, 'Choose one of your projects.'); set.project_id = pid; } if (b.note != null) set.note = String(b.note).slice(0, 4000); if (Array.isArray(b.people)) set.people = JSON.stringify(b.people.map(x => line(x, 40)).filter(Boolean).slice(0, 100)); if (b.clearOn != null) { set.clear_on = day(b.clearOn); set.warned = ''; } if (b.clearAuto != null) set.clear_auto = b.clearAuto ? 1 : 0; return set; };
  G('post', '/api/tf/me/spaces', sameSite, async (req, res) => {
    const c = await ctx(req); staffOnly(c); store(); const set = await setOf(c, Object.assign({ name: '', projectId: '' }, req.body)); if (Number((await q('select count(*) as n from team_spaces where studio_id=$1', [c.sid]))[0].n) >= 3000) throw new HttpError(400, 'That is a lot of folders. Delete some old ones first.');
    const id = mk('w'); await q('insert into team_spaces(id, studio_id, project_id, name, note, people, clear_on, clear_auto, created_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9)', [id, c.sid, set.project_id, set.name, set.note || '', set.people || '[]', set.clear_on || '', set.clear_auto || 0, now()]); res.status(201).json({ id });
  });
  G('post', '/api/tf/me/spaces/:id', sameSite, async (req, res) => { const c = await ctx(req); staffOnly(c); const s = await space(req, req.params.id), set = await setOf(c, req.body || {}), ks = Object.keys(set); if (ks.length) await q(`update team_spaces set ${ks.map((k, i) => `${k}=$${i + 1}`).join(', ')} where id=$${ks.length + 1}`, ks.map(k => set[k]).concat([s.id])); res.json({ ok: true }); });
  // Takes a file out of storage but keeps its name, its version and every note on it.
  const clear = async list => { const b = bucket(); for (let i = 0; b && i < list.length; i += 900) await b.delete(list.slice(i, i + 900).map(key)); await q('update team_files set gone=1, size=0 where id in (select value from json_each($1))', [JSON.stringify(list.map(f => f.id))]); };
  const wipe = async (s, keep) => { if (keep) await clear(await q("select * from team_files where space_id=$1 and stack<>'' and ready=1 and gone=0", [s.id]));   // an edit with versions keeps its notes when the footage goes
    for (;;) { const l = await q(`select * from team_files where space_id=$1${keep ? ' and gone=0' : ''} limit 500`, [s.id]); if (!l.length) break; await drop(l); } if (keep) return q("update team_spaces set clear_on='', clear_auto=0, warned='' where id=$1", [s.id]); await q('delete from team_notes where space_id=$1', [s.id]); await q('delete from team_links where space_id=$1', [s.id]); await q('delete from team_spaces where id=$1', [s.id]); };
  G('delete', '/api/tf/me/spaces/:id', sameSite, async (req, res) => { const c = await ctx(req); staffOnly(c); await wipe(await space(req, req.params.id), req.query.files === '1'); res.json({ ok: true }); });
  G('get', '/api/tf/:w/s/:id', async (req, res) => {
    const c = await ctx(req), s = await space(req, req.params.id === 'this' ? c.space : req.params.id), mine = c.kind === 'link' && !c.down, fs = (await q('select * from team_files where space_id=$1 and ready=1 order by folder, name', [s.id])).filter(f => !mine || f.by_key === c.by), ids = new Set(fs.map(f => f.id));
    const face = await d.face(c.sid), out = outS(s, { files: fs.map(f => Object.assign(outF(f), { mine: own(c, f) })), up: c.up && !!bucket(), down: c.down, staff: c.kind === 'staff', studio: face.name, look: c.kind === 'staff' ? undefined : face.look, storage: !!bucket(),
      notes: (await q('select * from team_notes where space_id=$1 order by created_at', [s.id])).filter(n => ids.has(n.file_id)).map(n => ({ id: n.id, file: n.file_id, t: Number(n.t), text: n.text, by: n.by_name, at: n.created_at, done: !!n.done, reply: n.reply, mine: c.kind === 'staff' || n.by_key === c.by })) });
    if (c.kind === 'staff') out.links = (await q('select * from team_links where space_id=$1 order by created_at', [s.id])).map(l => ({ id: l.id, url: `${baseUrl(req)}/share/${l.token}`, label: l.label, up: !!l.can_up, down: !!l.can_down, expires: l.expires })); else { delete out.people; delete out.clearAuto; } if (c.kind === 'link') { delete out.projectId; delete out.note; }
    res.json(out);
  });

  /* ---------- versions of an edit ----------
     Files with the same stack are versions of one edit: 1, 2, 3 in the order they finished. Each keeps its own notes. */
  async function settle(c, f) {
    if (!f.stack) return; await q('update team_files set stack=id, ver=1 where id=$1 and stack=$2', [f.stack, '']); const n = Number(((await q('select max(ver) as n from team_files where stack=$1 and ready=1', [f.stack]))[0] || {}).n) || 1;
    await q("update team_files set ver=$1, stage='review' where id=$2", [n + 1, f.id]); if (c.kind !== 'staff') await told(c.sid, { who: c.name, file: `${f.name}, version ${n + 1}`, stage: 'review', id: f.space_id, n: 0 }).catch(() => { });
  }
  /* ---------- sending a file ---------- */
  G('post', '/api/tf/:w/s/:id/files', sameSite, many, async (req, res) => {
    const c = await ctx(req), s = await space(req, req.params.id === 'this' ? c.space : req.params.id), b = req.body || {}, bk = store(), size = Math.round(Number(b.size)), name = fileName(b.name), on = b.stack ? (await q('select * from team_files where id=$1 and space_id=$2 and ready=1', [String(b.stack), s.id]))[0] : null, folder = on ? on.folder : folderName(b.folder), stack = on ? on.stack || on.id : '', mod = Math.round(Number(b.mod) || 0); if (!c.up) throw new HttpError(403, 'This link is for looking, not for adding files.');
    if (!(size > 0)) throw new HttpError(400, 'That file is empty.'); if (b.stack && (!on || (!c.down && on.by_key !== c.by))) throw new HttpError(404, 'The edit this belongs to was not found.'); if (size > MAX_FILE) throw new HttpError(413, 'One file can be up to 930 GB.');
    const was = (await q('select * from team_files where space_id=$1 and name=$2 and folder=$3 and size=$4 and mod=$5 and by_key=$6 and stack=$7 and gone=0 order by ready desc limit 1', [s.id, name, folder, size, mod, c.by, stack]))[0];   // the same file chosen again carries on
    if (was && was.ready) return res.json({ id: was.id, there: true }); if (was) return res.json({ id: was.id, part: was.part, whole: !was.up_id, have: (await q('select n from team_parts where file_id=$1', [was.id])).map(r => r.n) });
    if (c.kind === 'link' && Number((await q('select coalesce(sum(size),0) as n from team_files where by_key=$1', [c.by]))[0].n) + size > LINK_CAP) throw new HttpError(400, 'This link has reached 1 TB. Ask for a new one.');
    const f = { id: mk('x'), space_id: s.id, studio_id: c.sid }, part = Math.min(PART_MAX, Math.max(PART, Math.ceil(size / PARTS / MB) * MB)), type = SHOW[(/\.([a-z0-9]+)$/i.exec(name) || [])[1]?.toLowerCase()] || 'application/octet-stream', whole = size <= part;
    const up = whole ? '' : (await bk.createMultipartUpload(key(f), { httpMetadata: { contentType: type } })).uploadId;
    await q('insert into team_files(id, space_id, studio_id, folder, name, size, type, mod, by_name, by_key, part, up_id, created_at, stack) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)', [f.id, s.id, c.sid, folder, name, size, type, mod, c.name, c.by, part, up, now(), stack]); res.status(201).json({ id: f.id, part, whole, have: [] });
  });
  const coming = async req => { const c = await ctx(req), f = await file(req), len = Number(req.get('content-length') || 0); if (!c.up || !own(c, f) || f.ready) throw new HttpError(400, 'That upload was not found. Choose the file again.'); return { f, len }; };
  G('post', '/api/tf/:w/f/:fid/part/:n', sameSite, async (req, res) => {
    const { f, len } = await coming(req), n = Number(req.params.n), last = Math.ceil(f.size / f.part), want = n === last ? f.size - f.part * (last - 1) : f.part; if (!f.up_id || !(n >= 1 && n <= last) || !req.raw.body || len !== want) throw new HttpError(400, 'That part did not arrive whole.');
    const x = await store().resumeMultipartUpload(key(f), f.up_id).uploadPart(n, req.raw.body); await q('insert into team_parts(file_id, n, etag, size) values($1,$2,$3,$4) on conflict (file_id, n) do update set etag=excluded.etag, size=excluded.size', [f.id, n, x.etag, len]); res.json({ ok: true });
  });
  G('post', '/api/tf/:w/f/:fid/whole', sameSite, async (req, res) => { const { f, len } = await coming(req); if (f.up_id || !req.raw.body || len !== Number(f.size)) throw new HttpError(400, 'That file did not arrive whole.'); await store().put(key(f), req.raw.body, { httpMetadata: { contentType: f.type } }); await q('update team_files set ready=1, created_at=$2 where id=$1', [f.id, now()]); await settle(req.tf, f); res.json({ ok: true }); });
  G('post', '/api/tf/:w/f/:fid/done', sameSite, async (req, res) => {
    const { f } = await coming(req), ps = await q('select n, etag, size from team_parts where file_id=$1 order by n', [f.id]); if (ps.length !== Math.ceil(f.size / f.part) || ps.reduce((t, p) => t + Number(p.size), 0) !== Number(f.size)) throw new HttpError(409, 'Some of that file is still missing.');
    await store().resumeMultipartUpload(key(f), f.up_id).complete(ps.map(p => ({ partNumber: p.n, etag: p.etag }))); await q("update team_files set ready=1, up_id='', created_at=$2 where id=$1", [f.id, now()]); await q('delete from team_parts where file_id=$1', [f.id]); await settle(req.tf, f); res.json({ ok: true });
  });
  // Once a batch is in, the studio hears about it once.
  G('post', '/api/tf/:w/s/:id/sent', sameSite, limit('tfsent', 200, 36e5), async (req, res) => { const c = await ctx(req), s = await space(req, req.params.id === 'this' ? c.space : req.params.id), n = Math.max(0, Math.min(1e5, Math.round(Number((req.body || {}).n) || 0))); if (n && c.kind !== 'staff') await told(c.sid, { who: c.name, space: s.name, id: s.id, projectId: s.project_id, n }).catch(e => console.error('team files', e.message)); res.json({ ok: true }); });

  /* ---------- a file that is there ---------- */
  G('get', '/api/tf/:w/f/:fid/get', async (req, res) => {
    const c = await ctx(req), f = await file(req); if (!f.ready) throw new HttpError(404, 'That file is still on its way.'); if (f.gone) throw new HttpError(404, 'This version was cleared to save space. Its notes are kept.'); if (!c.down && f.by_key !== c.by) throw new HttpError(403, 'This link does not allow downloads.');
    const range = req.get('range'), o = await store().get(key(f), range ? { range: req.raw.headers } : undefined); if (!o) throw new HttpError(404, 'That file was not found.'); const show = req.query.dl !== '1' && Object.values(SHOW).includes(f.type), cut = range && o.range;
    const h = { 'Content-Type': show ? f.type : 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff', 'Content-Length': String(cut ? o.range.length : o.size), 'Content-Disposition': `${show ? 'inline' : 'attachment'}; filename="${f.name.replace(/[^\x20-\x7e]|"/g, '_')}"; filename*=UTF-8''${encodeURIComponent(f.name)}` };
    if (cut) { res.status(206); h['Content-Range'] = `bytes ${o.range.offset}-${o.range.offset + o.range.length - 1}/${o.size}`; } const kind = h['Content-Type']; delete h['Content-Type']; res.set(h).sendBytes(o.body, kind);
  });
  G('post', '/api/tf/:w/f/:fid/info', sameSite, async (req, res) => { const c = await ctx(req), f = await file(req), b = req.body || {}, set = {}; if (c.kind === 'link') throw new HttpError(403, 'This link cannot change files.'); if (STAGES.includes(b.stage)) set.stage = b.stage; if (own(c, f)) { if (b.name != null && line(b.name, 200)) set.name = fileName(b.name); if (b.folder != null) set.folder = folderName(b.folder); } const ks = Object.keys(set); if (ks.length) await q(`update team_files set ${ks.map((k, i) => `${k}=$${i + 1}`).join(', ')} where id=$${ks.length + 1}`, ks.map(k => set[k]).concat([f.id])); let mailed = null; if (set.stage && set.stage !== f.stage && c.kind === 'staff' && ['changes', 'approved'].includes(set.stage) && f.by_key !== c.by) mailed = await d.tellMaker(c.sid, { by: f.by_key, who: c.name, file: f.name + (f.ver ? `, version ${f.ver}` : ''), stage: set.stage, id: f.space_id, notes: Number((await q("select count(*) as n from team_notes where file_id=$1 and done=0 and reply=''", [f.id]))[0].n) }).catch(() => false); if (set.stage && set.stage !== f.stage && c.kind === 'crew') await told(c.sid, { who: c.name, file: f.name, stage: set.stage, id: f.space_id, n: 0 }).catch(() => { }); res.json({ ok: true, mailed }); });
  G('delete', '/api/tf/:w/f/:fid', sameSite, async (req, res) => { const c = await ctx(req), f = await file(req); if (!own(c, f)) throw new HttpError(403, 'Only the person who added this file, or the studio, can delete it.'); if (req.query.keep === '1') await clear([f]); else await drop([f]); res.json({ ok: true }); });
  // Notes on a file. On a film each one remembers the moment it is about.
  G('post', '/api/tf/:w/f/:fid/notes', sameSite, limit('tfnotes', 300, 36e5), async (req, res) => { const c = await ctx(req), f = await file(req), b = req.body || {}, text = String(b.text || '').trim().slice(0, 4000), t = Number(b.t); if (!text) throw new HttpError(400, 'Write the note first.'); const id = mk('k'), up = b.reply ? (await q('select id, reply from team_notes where id=$1 and file_id=$2', [String(b.reply), f.id]))[0] : null; if (b.reply && !up) throw new HttpError(404, 'That note is no longer there.'); await q('insert into team_notes(id, file_id, space_id, t, text, by_name, by_key, created_at, reply) values($1,$2,$3,$4,$5,$6,$7,$8,$9)', [id, f.id, f.space_id, !up && b.t != null && t >= 0 && t < 1e6 ? t : -1, text, c.name, c.by, now(), up ? up.reply || up.id : '']); if (c.kind !== 'staff') await told(c.sid, { who: c.name, file: f.name, note: text.slice(0, 160), id: f.space_id, n: 0 }).catch(() => { }); res.status(201).json({ id }); });
  const note = async req => { const c = await ctx(req), n = (await q('select * from team_notes where id=$1', [String(req.params.nid)]))[0]; if (!n) throw new HttpError(404, 'That note is no longer there.'); await space(req, n.space_id); return { c, n }; };
  G('post', '/api/tf/:w/n/:nid', sameSite, async (req, res) => { const { c, n } = await note(req); if (c.kind === 'link') throw new HttpError(403, 'This link cannot change notes.'); await q('update team_notes set done=$1 where id=$2', [(req.body || {}).done ? 1 : 0, n.id]); res.json({ ok: true }); });
  G('delete', '/api/tf/:w/n/:nid', sameSite, async (req, res) => { const { c, n } = await note(req); if (c.kind !== 'staff' && n.by_key !== c.by) throw new HttpError(403, 'Only the person who wrote a note can delete it.'); await q('delete from team_notes where id=$1 or reply=$1', [n.id]); res.json({ ok: true }); });

  /* ---------- links for people without a login ---------- */
  G('post', '/api/tf/me/spaces/:id/links', sameSite, limit('tflinks', 60, 36e5), async (req, res) => { const c = await ctx(req); staffOnly(c); const s = await space(req, req.params.id), b = req.body || {}, days = Math.max(1, Math.min(365, Math.round(Number(b.days) || 30))), up = b.up !== false, down = !!b.down; if (!up && !down) throw new HttpError(400, 'Choose what the link is for.'); const token = rid(40); await q('insert into team_links(id, token, space_id, studio_id, label, can_up, can_down, expires, created_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9)', [mk('l'), token, s.id, c.sid, line(b.label, 60), up ? 1 : 0, down ? 1 : 0, new Date(Date.now() + days * 864e5).toISOString().slice(0, 10), now()]); res.status(201).json({ url: `${baseUrl(req)}/share/${token}` }); });
  G('delete', '/api/tf/me/links/:id', sameSite, async (req, res) => { const c = await ctx(req); staffOnly(c); const l = (await q('select * from team_links where id=$1 and studio_id=$2', [String(req.params.id), c.sid]))[0]; if (l) { await space(req, l.space_id); await q('delete from team_links where id=$1', [l.id]); } res.json({ ok: true }); });

  /* ---------- what storage is used, and about what it costs ---------- */
  G('get', '/api/storage', async (req, res) => {
    const c = await ctx(req); staffOnly(c); const n = async (sql, p) => Number(((await q(sql, p).catch(() => []))[0] || {}).n) || 0, sid = [c.sid];
    const live = await n('select coalesce(sum(i.size),0) as n from gallery_items i join galleries g on g.id=i.gallery_id where i.studio_id=$1 and i.ready=1 and g.live=1', sid), gal = await n('select coalesce(sum(size),0) as n from gallery_items where studio_id=$1 and ready=1', sid), team = await n('select coalesce(sum(size),0) as n from team_files where studio_id=$1 and ready=1', sid), calls = await n("select coalesce(sum(size),0) as n from calls where studio_id=$1 and media='file'", sid);
    const all = (await n('select coalesce(sum(size),0) as n from gallery_items where ready=1')) + (await n('select coalesce(sum(size),0) as n from team_files where ready=1')) + (await n("select coalesce(sum(size),0) as n from calls where media='file'"));   // the bill is one for the whole Cloudflare account, so every business here counts
    res.json({ on: !!bucket(), galleries: gal, live, team, calls, all, free: FREE_GB, price: GB_PRICE });
  });

  // Every ten minutes: a reminder before footage is due to be cleared, the clearing itself (only where the owner turned it on), and uploads nobody finished in a week.
  async function sweep(sid) {
    const td = now().slice(0, 10), soon = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
    for (const s of await q("select s.*, (select coalesce(sum(size),0) from team_files f where f.space_id=s.id and f.ready=1) as bytes from team_spaces s where s.studio_id=$1 and s.clear_on<>'' and s.clear_on<=$2 limit 20", [sid, soon])) {
      if (!Number(s.bytes)) { await q("update team_spaces set clear_on='', warned='' where id=$1", [s.id]); continue; }
      if (s.warned !== s.clear_on) { await q('update team_spaces set warned=clear_on where id=$1', [s.id]); await d.clearing(sid, { name: s.name, projectId: s.project_id, on: s.clear_on, auto: !!s.clear_auto, bytes: Number(s.bytes) }); continue; }
      if (s.clear_auto && s.clear_on < td && bucket()) await wipe(s, true);
    }
    const old = await q('select * from team_files where studio_id=$1 and ready=0 and created_at < $2 limit 50', [sid, new Date(Date.now() - 6.5 * 864e5).toISOString()]); if (old.length) await drop(old);
  }
  return { sweep, purge: (sid, pid) => q("update team_spaces set project_id='' where studio_id=$1 and project_id=$2", [sid, pid]) };   // a deleted lead never takes footage with it: the folder stays, on its own
}
