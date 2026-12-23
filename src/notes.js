/* Notes on a lead or client. Each one has a title and a formatted body with room for a whole call transcript, so they live in
   a table of their own and are read one project at a time: the app's own lists stay small however long the notes get.
   The body is saved as the simple HTML the editor makes. The browser cleans it before saving AND before every drawing
   (noteClean in public/js/notes.js), so nothing in it can run. A client's page never gets these. */
export const NOTES_SQL = [
  "create table if not exists notes(id text primary key, studio_id text not null, project_id text not null, title text not null default '', body text not null default '', peek text not null default '', by_name text not null default '', rev integer not null default 1, created_at text not null, updated_at text not null)",
  'create index if not exists notes_p on notes(studio_id, project_id, updated_at)'
];
const NOTE_MAX = 600000, MANY = 500;   // characters in one note (a database row holds 2 MB), notes on one project
const line = (v, n) => String(v == null ? '' : v).replace(/[\x00-\x1f]+/g, ' ').trim().slice(0, n);
export function mountNotes(app, d) {
  const { q, auth, staff, sameSite, limit, wrap, HttpError, rid, seeGate, projectOk } = d, now = () => new Date().toISOString();
  const out = (r, full) => Object.assign({ id: r.id, projectId: r.project_id, title: r.title, peek: r.peek, by: r.by_name, rev: Number(r.rev) || 1, at: r.created_at, up: r.updated_at }, full ? { body: r.body } : {});
  const mine = async req => { const r = (await q('select * from notes where id=$1 and studio_id=$2', [String(req.params.id), req.user.studio_id]))[0]; if (!r) throw new HttpError(404, 'That note is no longer there.'); await seeGate(req, r.project_id); return r; };
  const words = b => { const body = String((b || {}).body || ''); if (body.length > NOTE_MAX) throw new HttpError(413, 'That note is too long for one note. Split it into two.'); return { title: line(b.title, 160), body, peek: line(b.peek, 200) }; };
  app.get('/api/notes', auth, staff, wrap(async (req, res) => {
    const pid = String(req.query.project || '').slice(0, 60), full = req.query.full === '1'; await seeGate(req, pid);
    const rows = await q(`select id, project_id, title, peek, by_name, rev, created_at, updated_at${full ? ', body' : ''} from notes where studio_id=$1 and project_id=$2 order by updated_at desc`, [req.user.studio_id, pid]);
    res.json({ notes: rows.map(r => out(r, full)) });
  }));
  app.get('/api/notes/:id', auth, staff, wrap(async (req, res) => res.json({ note: out(await mine(req), true) })));
  app.post('/api/notes', auth, staff, sameSite, limit('notes', 300, 6e4), wrap(async (req, res) => {
    const pid = String((req.body || {}).project || '').slice(0, 60), w = words(req.body); await seeGate(req, pid); if (!pid || !(await projectOk(req.user.studio_id, pid))) throw new HttpError(400, 'That project was not found.');
    const [n] = await q('select count(*) as n from notes where studio_id=$1 and project_id=$2', [req.user.studio_id, pid]); if (Number(n.n) >= MANY) throw new HttpError(400, 'This project has reached its limit of notes.');
    const id = 'n' + rid(12).replace(/[^a-z0-9]/gi, '').toLowerCase().padEnd(10, '0'), t = now();
    await q('insert into notes(id, studio_id, project_id, title, body, peek, by_name, created_at, updated_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9)', [id, req.user.studio_id, pid, w.title, w.body, w.peek, line(req.user.name || req.user.email, 80), t, t]);
    req.params.id = id; res.status(201).json({ note: out(await mine(req), true) });
  }));
  // Saved while typing. If someone else saved the same note in between, theirs is kept and this one is told, so nothing is lost silently.
  app.post('/api/notes/:id', auth, staff, sameSite, limit('notes', 300, 6e4), wrap(async (req, res) => {
    const r = await mine(req), b = req.body || {}, w = words(b); if (Number(b.rev) !== Number(r.rev)) throw new HttpError(409, 'This note was changed somewhere else.');
    const done = await q('update notes set title=$1, body=$2, peek=$3, rev=rev+1, updated_at=$4 where id=$5 and rev=$6 returning rev, updated_at', [w.title, w.body, w.peek, now(), r.id, r.rev]); if (!done.length) throw new HttpError(409, 'This note was changed somewhere else.');
    res.json({ rev: Number(done[0].rev), up: done[0].updated_at });
  }));
  app.delete('/api/notes/:id', auth, staff, sameSite, wrap(async (req, res) => { const r = await mine(req); await q('delete from notes where id=$1 and studio_id=$2', [r.id, req.user.studio_id]); res.json({ ok: true }); }));
  return { purge: (sid, pid) => q('delete from notes where studio_id=$1 and project_id=$2', [sid, pid]) };
}
