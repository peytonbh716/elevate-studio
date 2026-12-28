// A quick health check. Starts the CRM on this computer with a throwaway database, walks through the things that
// must never break (sign up, inquiry form, workflows, a client's portal link, logging in), then stops.
// Run it with: npm run check     Run it before every deploy.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const PORT = 8791, B = `http://127.0.0.1:${PORT}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-check-'));
const WIN = process.platform === 'win32';
const dev = spawn('npx', ['wrangler', 'dev', '--local', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', dir, '--test-scheduled', '--show-interactive-dev-session=false'], { stdio: ['ignore', 'pipe', 'pipe'], shell: WIN, detached: !WIN });
let log = ''; dev.stdout.on('data', d => { log += d; }); dev.stderr.on('data', d => { log += d; });
// Stop the test server and everything it started, so the next run finds the port free.
const stop = code => { try { if (WIN) spawn('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); else process.kill(-dev.pid, 'SIGTERM'); } catch (e) { /* already stopped */ } try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* leave it */ } process.exit(code); };
const J = { 'Content-Type': 'application/json', 'X-CRM': '1' };
let cookie = '', n = 0;
const req = async (method, url, body, extra) => { const r = await fetch(B + url, { method, headers: { ...J, ...(cookie ? { cookie } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' }); const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch (e) { json = null; } return { status: r.status, json, text, headers: r.headers }; };
const ok = (cond, what) => { n++; if (!cond) { console.error(`\nFAILED: ${what}\n\nLast lines from the server:\n${log.split('\n').slice(-15).join('\n')}`); stop(1); } console.log('  ok  ' + what); };
try {
  try { await fetch(B + '/healthz'); console.error(`Something is already running on port ${PORT}. Close it and run the check again.`); stop(1); } catch (e) { /* good: the port is free */ }
  for (let i = 0; i < 90; i++) { try { if ((await fetch(B + '/healthz')).ok) break; } catch (e) { /* still starting */ } await new Promise(r => setTimeout(r, 1000)); if (i === 89) ok(false, 'the CRM starts'); }
  const hz = (await req('GET', '/healthz')).json; ok(hz.ok === true && /^\d+\.\d+\.\d+$/.test(hz.version || ''), `the CRM starts (version ${hz.version})`);
  for (const p of ['/login', '/js/core.js', '/js/sitematch.js', '/css/app.css']) ok((await req('GET', p)).status === 200, `page loads: ${p}`);
  ok((await req('GET', '/api/signup-open')).json.first === true, 'a new install offers "Create your studio"');
  const su = await req('POST', '/api/signup', { studio: 'Check Studio', name: 'Check Owner', email: 'owner@check.test', password: 'a-long-check-password', tz: 'America/Chicago' });
  ok(su.status === 200, 'creating the studio works'); cookie = (su.headers.get('set-cookie') || '').split(';')[0];
  ok((await req('GET', '/api/signup-open')).json.open === false, 'sign-ups close after the first studio');
  let st = (await req('GET', '/api/state')).json;
  ok(st && st.docs.settings.v.studio.name === 'Check Studio' && st.docs.settings.v.studio.tz === 'America/Chicago' && st.docs.projects.v.length === 0, 'the studio starts empty, in its own time zone');
  ok(st.docs.workflows.v.length > 0 && st.docs.workflows.v.every(w => !w.active || (w.from === 'sched' && w.steps.every(s => s.type === 'stage'))), 'a new studio starts with every workflow switched off, apart from the ones that put bookings in the pipeline and send nothing');
  { const w1 = st.docs.workflows.v.find(w => w.trigger.type === 'lead_created'), vs = Object.fromEntries(Object.entries(st.docs).map(([k, d]) => [k, d.ver]));
    await req('POST', '/api/sync', { vers: vs, docs: {}, patch: { workflows: { put: [{ b: w1, v: { ...w1, active: true } }], del: [] } } }); }
  const form = st.docs.forms.v.find(f => f.kind === 'lead'); ok(form && form.token, 'the inquiry form has a public link');
  const pub = await req('GET', '/api/public/form/' + form.token); ok(pub.status === 200 && pub.json.form.fields.length > 0, 'the inquiry form opens without a login');
  const future = new Date(Date.now() + 200 * 864e5).toISOString().slice(0, 10), answers = {};
  for (const f of pub.json.form.fields) answers[f.id] = f.type === 'email' ? 'sam@checkstudio.net' : f.type === 'date' ? future : f.type === 'select' ? (f.options || [''])[0] : f.type === 'checkbox' ? true : f.type === 'number' ? '100' : f.type === 'phone' ? '555-0100' : 'Sam and Alex';
  const stamp = pub.json.stamp; ok((await req('POST', '/api/public/form/' + form.token, { answers })).status === 400, 'a form sent without loading the page first is refused');
  ok((await req('POST', '/api/public/form/' + form.token, { answers, stamp })).status === 200, 'a form sent faster than a person can type is quietly ignored');
  await new Promise(r => setTimeout(r, 1600));
  ok((await req('POST', '/api/public/form/' + form.token, { answers, stamp })).status === 200, 'a visitor can send an inquiry');
  ok((await req('POST', '/api/public/form/' + form.token, { answers, stamp, website_url: 'spam' })).status === 200, 'spam bots are quietly ignored');
  ok((await req('POST', '/api/public/form/' + form.token, { answers, stamp })).status === 200, 'the same person can send the form again');
  // Opening the app only reads, so the automations are run the way they run for real: by the every-minute job.
  ok((await fetch(`${B}/__scheduled?cron=*+*+*+*+*`)).ok, 'the every-minute automation runs');
  st = (await req('GET', '/api/state')).json; const p = st.docs.projects.v[0];
  ok(st.docs.projects.v.length === 1 && p.portalToken, 'the inquiry became one lead with its own portal link, however many times it was sent');
  ok(st.docs.messages.v.some(m => m.dir === 'out'), 'the automatic reply was written');
  const portal = await req('GET', '/api/public/portal/' + p.portalToken); ok(portal.status === 200 && portal.json.state.projects.length === 1, "the client's portal link opens");
  ok((await req('GET', '/api/public/portal/' + p.portalToken.slice(0, -2) + 'zz')).status === 404, 'a wrong link is refused');
  const me = st.me, book = await req('GET', '/api/public/book/' + me.studio.slug); ok(book.status === 200 && book.json.state.settings.sessionTypes.length > 0 && book.json.state.projects.length === 0, 'the booking page opens and shows no client details');
  ok((await req('POST', '/api/sync', { vers: {}, docs: {} }, { 'X-CRM': '0' })).status === 403, 'requests from other sites are refused');
  // saving one record at a time: change one project the way a browser does, while the server's copy has moved on
  const stale = { ...st.docs.projects.v[0] }, vers = Object.fromEntries(Object.entries(st.docs).map(([k, d]) => [k, d.ver]));
  const second = { ...answers }; for (const f of pub.json.form.fields) if (f.type === 'email') second[f.id] = 'jo@checkstudio.net';
  ok((await req('POST', '/api/public/form/' + form.token, { answers: second, stamp })).status === 200, 'a second inquiry arrives');
  const sv = await req('POST', '/api/sync', { vers, docs: {}, patch: { projects: { put: [{ b: stale, v: { ...stale, notes: 'Saved from a browser' } }], del: [] } } });
  st = (await req('GET', '/api/state')).json;
  ok(sv.status === 200 && st.docs.projects.v.length === 2 && st.docs.projects.v.find(x => x.id === p.id).notes === 'Saved from a browser', 'a change saved from a browser and a change on the server are both kept');
  ok((await req('POST', '/api/backup', {})).json.backups.length >= 1, 'a backup can be made');
  const bk = (await req('GET', '/api/status')).json; ok(bk.version === hz.version && bk.backups.length >= 1 && bk.cronAt, 'the status page reports the version, backups and that automations ran');
  ok((await req('POST', `/api/backup/${bk.backups[0].day}/restore`, {})).status === 200 && (await req('GET', '/api/state')).json.docs.projects.v.length === 2, 'a backup can be restored');
  ok((await fetch(B + '/api/state')).headers.get('cache-control') === 'no-store', 'answers that hold data are never cached');
  ok((await req('POST', `/api/public/portal/${p.portalToken}/tip`, { amount: 50 })).status === 400, 'a tip is refused until the owner connects Stripe and switches tips on');
  ok((await req('GET', '/api/signup-open')).json.inn === true && (await (await fetch(B + '/api/signup-open')).json()).inn === false, 'the login page knows who is already logged in');
  { // a password on a client's page holds on every address of that page, and the page never says what it is
    const s0 = (await req('GET', '/api/state')).json, b0 = s0.docs.projects.v.find(x => x.id === p.id), V0 = Object.fromEntries(Object.entries(s0.docs).map(([k, d]) => [k, d.ver])), P0 = B + '/api/public/portal/' + p.portalToken, jf = (u, m, b, h) => fetch(u, { method: m || 'GET', headers: { 'Content-Type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined });
    await req('POST', '/api/sync', { vers: V0, docs: {}, patch: { projects: { put: [{ b: b0, v: { ...b0, portalPw: 'maple-1234' } }], del: [] } } });
    const shut = await jf(P0), text = await shut.text(), all = (await Promise.all([jf(P0 + '/files'), jf(P0 + '/page/portal/home'), jf(P0 + '/ops', 'POST', { ops: [{ op: 'message', body: 'x' }] })])).map(r => r.status), bad = await jf(P0 + '/unlock', 'POST', { password: 'nope' }), good = await jf(P0 + '/unlock', 'POST', { password: ' Maple-1234 ' }), ck = (good.headers.get('set-cookie') || '').split(';')[0], open = await jf(P0, 'GET', null, { cookie: ck }), ot = await open.text();
    ok(shut.status === 401 && !/maple/i.test(text) && !text.includes('checkstudio.net') && all.every(x => x === 401) && bad.status === 401 && good.status === 200 && open.status === 200 && !/maple-1234/i.test(ot), 'a password on a client page holds everywhere and is never sent out');
    const s1 = (await req('GET', '/api/state')).json, b1 = s1.docs.projects.v.find(x => x.id === p.id), v1 = { ...b1 }; delete v1.portalPw; await req('POST', '/api/sync', { vers: Object.fromEntries(Object.entries(s1.docs).map(([k, d]) => [k, d.ver])), docs: {}, patch: { projects: { put: [{ b: b1, v: v1 }], del: [] } } }); ok((await jf(P0)).status === 200, 'taking the password off opens the page again'); }
  ok((await req('GET', '/api/public/vendor/' + p.portalToken)).status === 404, 'the day-of page stays closed until the owner switches it on');
  ok(book.json.state.settings.availability.hoursSet === false && st.docs.packages.v.every(k => k.example === true), 'a new studio gives out no booking times and marks its packages as examples until the owner sets them');
  ok((await req('GET', '/js/sun.js')).status === 200 && (await fetch(B + '/data/zips.bin')).status === 200, 'the sunset maths and the ZIP table are in place');
  { // tutorial videos: a phone asks for one piece of the file at a time, and gets exactly that piece
    const whole = await fetch(B + '/help-video/tour.mp4'), all = new Uint8Array(await whole.arrayBuffer());
    const part = await fetch(B + '/help-video/tour.mp4', { headers: { Range: 'bytes=100-299' } }), bytes = new Uint8Array(await part.arrayBuffer());
    const tail = await fetch(B + '/help-video/tour.mp4', { headers: { Range: 'bytes=-50' } }), past = await fetch(B + '/help-video/tour.mp4', { headers: { Range: 'bytes=99999999-' } });
    ok(whole.status === 200 && all.length > 100000 && whole.headers.get('accept-ranges') === 'bytes' && part.status === 206 && bytes.length === 200 && part.headers.get('content-range') === `bytes 100-299/${all.length}` && bytes.every((v, i) => v === all[100 + i]) && tail.status === 206 && (await tail.arrayBuffer()).byteLength === 50 && past.status === 416
      && (await fetch(B + '/help-video/nothere.mp4')).status === 404 && (await fetch(B + '/help-video/..%2Fapp.html')).status === 404, 'a tutorial video is sent in the pieces a phone asks for'); }
  { // how updates arrive: a folder install says so, and a one-click copy on GitHub is recognised from Cloudflare's build without keeping its sign-in token
    const { buildInfo } = await import('./build-info.mjs'), fsx = await import('node:fs'), os = await import('node:os'), pth = await import('node:path');
    const job = fsx.readFileSync(new URL('../.github/workflows/update-elevate.yml', import.meta.url), 'utf8'), spare = fsx.readFileSync(new URL('./update-elevate.yml', import.meta.url), 'utf8');
    const tmp = fsx.mkdtempSync(pth.join(os.tmpdir(), 'crm-copy-')); fsx.mkdirSync(pth.join(tmp, '.git')); fsx.mkdirSync(pth.join(tmp, 'scripts')); fsx.writeFileSync(pth.join(tmp, 'scripts/update-elevate.yml'), spare);
    fsx.writeFileSync(pth.join(tmp, '.git/config'), '[core]\n\tbare = false\n[remote "origin"]\n\turl = https://x-access-token:ghs_NOTAREALTOKEN123@github.com/some-studio/my-elevate.git\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n');
    const copy = buildInfo(tmp, { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' }), folder = buildInfo(tmp, {}), src = (fsx.writeFileSync(pth.join(tmp, '.git/config'), '[remote "origin"]\n\turl = https://github.com/peytonbh716/elevate-studio\n'), buildInfo(tmp, { WORKERS_CI: '1' }));
    fsx.rmSync(tmp, { recursive: true, force: true });
    const stg = (await req('GET', '/api/status')).json.git || {};
    ok(job === spare && copy.ci && copy.repo === 'some-studio/my-elevate' && copy.auto === false && copy.flow === job && !/ghs_|x-access-token/.test(JSON.stringify(copy)) && folder.repo === '' && src.repo === '' && stg.ci === false && stg.copy === false && stg.on === false,
      'Status can tell a one-click copy from a folder install, and keeps no sign-in token from the build'); }
  { // an imported lead stays quiet until they apply themselves, and then it is the same lead, not a second one
    const now = async () => (await req('GET', '/api/state')).json, put = async (list, fn) => { const s = await now(), b = s.docs[list].v.find(fn.find); await req('POST', '/api/sync', { vers: Object.fromEntries(Object.entries(s.docs).map(([k, d]) => [k, d.ver])), docs: {}, patch: { [list]: { put: [{ b, v: fn.to(b) }], del: [] } } }); };
    let s = await now(); const c = s.docs.contacts.v.find(x => x.email === 'jo@checkstudio.net'), p0 = s.docs.projects.v.find(x => x.contactId === c.id), count = s.docs.projects.v.length, old = new Date(Date.now() - 300 * 864e5).toISOString();
    await put('projects', { find: x => x.id === p0.id, to: b => ({ ...b, imp: 'x1', noAuto: true, created: old }) });
    const pg = (await req('GET', '/api/public/form/' + form.token)).json; await new Promise(r => setTimeout(r, 1700)); await req('POST', '/api/public/form/' + form.token, { answers: second, stamp: pg.stamp });
    s = await now(); const p1 = s.docs.projects.v.find(x => x.id === p0.id); ok(s.docs.projects.v.length === count && !p1.noAuto && p1.autoFrom && p1.againAt && !p1.web, 'an old imported lead who applies is the same lead again, and nothing about their browser is kept without Meta'); }
  { // which call a recording belongs to: never by the time alone, never a meeting on the "never" list
    const { makeEngine } = await import('../src/engine.gen.js'), eng = makeEngine({ Date, console, crypto: globalThis.crypto, TextEncoder, URLSearchParams, setTimeout, clearTimeout, h: { base: 'http://localhost', slug: 's', id: 's', live: false, mk: () => 's.x' } });
    const s = (await req('GET', '/api/state')).json, data = Object.fromEntries(Object.entries(s.docs).map(([k, d]) => [k, d.v])), p = data.projects[0], at = '2027-03-01T15:00'; data.settings.recNever = ['weekly group call'];
    data.appts = [{ id: 'a1', title: 'Call', projectId: p.id, name: 'Dana Whitlock', email: 'dana@checkstudio.net', start: at, end: '2027-03-01T15:30', status: 'confirmed' }]; eng.load(JSON.stringify(data), false);
    const m = (title, x) => eng.run('callMatch(a)', { title, at: new Date(at).toISOString(), emails: [], ...x }).apptId;
    ok(m('Dana Whitlock and Zach') === 'a1' && m('Someone Else') === '' && m('Weekly Group Call: Dana Whitlock') === '' && m('Untitled', { emails: ['dana@checkstudio.net'] }) === 'a1' && m('Untitled', { loose: true }) === 'a1', 'a recording goes to a call only by name or email, and group calls never do'); }
  { // someone else who signs (a parent who pays): their private link never reaches the clients, and they sign only words that are finished
    const { makeEngine } = await import('../src/engine.gen.js'), eng = makeEngine({ Date, console, crypto: globalThis.crypto, TextEncoder, URLSearchParams, setTimeout, clearTimeout, h: { base: 'http://localhost', slug: 's', id: 's', live: false, mk: () => 's.x' } });
    const s = (await req('GET', '/api/state')).json, d = Object.fromEntries(Object.entries(s.docs).map(([k, x]) => [k, x.v])), p = d.projects[0], P = 's.' + 'c'.repeat(24), Y = 's.' + 'p'.repeat(24), body = 'Payor: {{my.n}} Address: {{my.a}}', at = '2026-12-02T10:00:00Z';
    Object.assign(p, { status: 'active', portalToken: P, payers: [{ id: 'y1', name: 'Pat Vale', email: 'pat@checkstudio.net', relation: '', token: Y, only: true }] });
    d.contracts = [{ id: 'k1', projectId: p.id, title: 'Addendum', body, bodyFinal: body, status: 'sent', sentAt: at, otherId: 'y1', signers: [{ id: 'g1', name: 'Tessa Vale', sig: null, role: 'client' }, { id: 'g2', name: 'Pat Vale', sig: null, role: 'other', py: 'y1' }], clientSig: null, studioSig: null, hash: '', audit: [], created: at, blanks: [{ id: 'n', name: "Payor's full name", who: 'client', req: true }, { id: 'a', name: "Payor's address", who: 'other', req: true }], vals: {} }];
    d.messages = [{ id: 'm1', projectId: p.id, dir: 'out', to: 'pat@checkstudio.net', subject: 'For you to sign', body: 'http://localhost/p/' + Y, ts: at, status: 'sent' }, { id: 'm2', projectId: p.id, dir: 'out', to: 'sam@checkstudio.net', subject: 'Hello', body: 'Hi', ts: at, status: 'sent' }]; eng.load(JSON.stringify(d), false);
    const view = t => eng.run('portalSlice(a.t, a.c)', { t, c: {} }), sign = (t, id, name, fills) => eng.run('portalOp(a.t, a.op, a.meta, a.c)', { t, op: { op: 'sign', id: 'k1', at, sig: { name, mode: 'typed', signerId: id }, fills }, meta: {}, c: {} });
    const seen = view(P); ok(!JSON.stringify(seen).includes(Y) && seen.messages.length === 1 && seen.messages[0].id === 'm2', "the clients' page never shows the other signer's emails or their private link");
    const early = sign(Y, 'g2', 'Pat Vale', { a: '1 Oak St' }), couple = sign(P, 'g1', 'Tessa Vale', { n: 'Pat Vale' }), mid = view(P).contracts[0].bodyFinal, last = sign(Y, 'g2', 'Pat Vale', { a: '1 Oak St' }), end = view(P).contracts[0];
    ok(/details to fill in/.test(early) && couple === '' && last === '' && end.clientSig && end.bodyFinal === mid.replace('{{my.a}}', '1 Oak St'), 'the other signer waits until the clients have filled in their part'); }
  { // late fees and proposals that end, on a clock that can be moved
    const { makeEngine } = await import('../src/engine.gen.js'); let now = Date.parse('2027-01-04T17:00:00Z'); class At extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } }
    const s = (await req('GET', '/api/state')).json, T = 's.' + 'c'.repeat(24), H = 36e5, day = 24 * H, base = JSON.stringify(Object.fromEntries(Object.entries(s.docs).map(([k, x]) => [k, x.v])));
    const world = f => { const e = makeEngine({ Date: At, console, crypto: globalThis.crypto, TextEncoder, URLSearchParams, setTimeout, clearTimeout, h: { base: 'http://localhost', slug: 's', id: 's', live: false, mk: () => 's.x', rid: () => 'x' } }), d = JSON.parse(base), p = d.projects[0]; Object.assign(p, { status: 'active', portalToken: T, autopay: null }); delete p.noLateFee; d.projects = [p]; ['invoices', 'proposals', 'contracts', 'messages', 'runs', 'workflows', 'tasks', 'appts', 'formSends'].forEach(k => { d[k] = []; }); d.settings.studio.tz = 'America/New_York'; delete d.settings.pause; f(d, p); e.load(JSON.stringify(d), false);
      return { tick: () => e.run('(ensureTokens(mkToken), tick(), true)'), inv: () => JSON.parse(e.dump().invoices)[0], mail: () => JSON.parse(e.dump().messages || '[]').map(m => m.subject), set: () => JSON.parse(e.dump().settings), pay: i => e.run('payable(a.t, a.i, a.p)', { t: T, i, p: 'b' }), paid: n => e.run('markPaid(a.inv, a.part, a.amount, "Card (Stripe)", a.ref)', { inv: 'i1', part: 'b', amount: n, ref: 'pi_1' }), op: o => e.run('portalOp(a.t, a.op, a.meta, a.c)', { t: T, op: o, meta: {}, c: { test: true } }) }; };
    const inv = p => ({ id: 'i1', projectId: p.id, number: 'INV-1', title: 'T', status: 'sent', items: [{ desc: 'W', qty: 1, price: 1000 }], taxRate: 10, sentAt: '2026-11-01T00:00:00Z', created: '2026-11-01T00:00:00Z', schedule: [{ id: 'a', label: 'Retainer', amount: 737.6, due: '2026-12-01', paidAt: '2026-12-01T12:00:00Z', method: 'Check' }, { id: 'b', label: 'Payment 2', amount: 362.4, due: '2026-12-31', paidAt: null, method: '' }] }), fee = { on: true, type: 'flat', value: 75, days: 5, from: '2026-12-01' }, b = w => w.inv().schedule[1];
    const w = world((d, p) => { d.settings.payments.lateFee = fee; d.invoices = [inv(p)]; }); w.tick(); const early = b(w).amount; now += day; w.tick(); now += 9 * day; w.tick(); ok(early === 362.4 && b(w).amount === 437.4 && b(w).lateFee.amount === 75 && w.pay('i1').amount === 437.4, 'a late fee is added once, on its day, and checkout asks for it');
    ok(w.paid(36240) === 'paid' && b(w).amount === 362.4 && !b(w).lateFee, 'someone who opened the payment page before the fee was added is still marked paid');
    { // no client is emailed unless a switch or a live workflow says so
      const old = d => { delete d.settings.mails; d.settings.reminders = { on: true, before: 3, after: 1, late: [1, 7, 14], call: true }; }, flow = { id: 'wp', name: 'Receipt', active: true, trigger: { type: 'payment_received' }, steps: [{ id: 's1', type: 'email', subject: 'Got {{payment.amount}}', body: 'Thanks', delay: { n: 0, unit: 'minutes', anchor: 'after_prev' } }] };
      const q = world((d, p) => { old(d); d.invoices = [inv(p)]; }); q.tick(); q.paid(36240); q.tick(); ok(q.mail().length === 0 && q.inv().schedule[1].paidAt && q.set().reminders.on === false, 'an account from before: a late payment and a card payment email the client nothing');
      const y = world((d, p) => { old(d); d.invoices = [inv(p)]; d.workflows = [flow]; }); y.tick(); y.paid(36240); y.tick(); y.tick(); ok(JSON.stringify(y.mail()) === '["Got $362.40"]', 'a live payment workflow sends one receipt, with the amount');
      const z = world((d, p) => { old(d); d.settings.mails = { receipt: true, v: 2 }; d.settings.reminders.on = false; d.invoices = [inv(p)]; }); z.paid(36240); ok(z.mail().length === 1, 'with the receipt switch on, a card payment sends one receipt');
      const k = world((d, p) => { old(d); d.settings.reminders.from = '2026-11-01'; d.invoices = [inv(p)]; }); k.tick(); ok(k.mail().length === 1, 'reminders the owner set up themselves keep going out'); }
    const none = [(d, p) => { p.noLateFee = true; }, (d, p) => { p.autopay = { on: true }; }, d => { d.settings.payments.lateFee = { ...fee, from: '2027-01-01' }; }, d => { delete d.settings.payments.lateFee; }].every(f => { const x = world((d, p) => { d.settings.payments.lateFee = fee; d.invoices = [inv(p)]; f(d, p); }); x.tick(); return b(x).amount === 362.4; }); ok(none, 'no late fee when it is off, waived, paid automatically, or due before it was switched on'); now = Date.parse('2027-01-04T17:00:00Z');
    const pr = { id: 'q1', title: 'P', message: '', packageIds: [], addonIds: [], planIds: [], status: 'accepted', selected: { packageId: '', addonIds: [] }, contractId: 'k1', invoiceId: 'i1', sentAt: '2027-01-04T17:00:00Z', created: '2027-01-04T17:00:00Z', until: '2027-01-07', untilT: '12:00', endsAt: '2027-01-07T17:00:00.000Z' }, held = (d, p) => { const i = inv(p); i.schedule.shift(); d.invoices = [i]; d.proposals = [{ ...pr, projectId: p.id }]; }, z = world(held), open = z.pay('i1').amount; now += 72 * H; const shut = z.pay('i1');
    ok(open === 362.4 && /ended Thursday, January 7 at 12:00 PM/.test(shut.over || '') && /ended/.test(z.op({ op: 'payTest', invoiceId: 'i1', partId: 'b' })) && /ended/.test(z.op({ op: 'select', id: 'q1', packageId: 'x' })), 'a proposal that ended cannot be chosen or paid');
    ok(z.paid(36240) === 'paid', 'money that arrives after the end is still recorded'); const old = world((d, p) => { held(d, p); delete d.proposals[0].endsAt; delete d.proposals[0].untilT; }); now += 9 * day; ok(old.pay('i1').amount === 362.4, 'a signed proposal from before end times keeps working'); }
  { const js = await fetch(B + '/js/portal.js').then(r => r.text()), ids = [...js.slice(js.indexOf('const TUTORIALS = ['), js.indexOf('const TUT_PAGE')).matchAll(/^  \['([a-z]+)', '/gm)].map(m => m[1]), gone = [];
    for (const id of ids.slice(0, 17)) if ((await fetch(B + '/help-video/' + id + '.mp4', { headers: { Range: 'bytes=0-9' } })).status !== 206) gone.push(id); ok(ids.includes('domain') && !gone.includes('domain'), 'the domain tutorial has its video'); }
  { const { brandFrom } = await import('../src/brand.js'), f = css => { const b = brandFrom('<link href="https://fonts.googleapis.com/css?family=Caveat|Karla"><style>' + css + '</style>', '', 'https://x.test'); return b.headFont + '/' + b.bodyFont; };
    ok(f(".d .st-d-title{font-size:45px;font-family:'Coconat';}.d .st-d-paragraph{font-family:'Work Sans';}") === 'Coconat/Work Sans' && f(':root{--heading-font-font-family:Lora;--body-font-font-family:Poppins}') === 'Lora/Poppins' && f('body{font-family:Inter,serif}h1{font-family:"Lora"}') === 'Lora/Inter', 'a website is read for the fonts it really uses, not the first one it loads'); }
  { const w = await fetch(B + '/embed.js').then(r => r.text()); ok(/tellWeb\(f, true\)/.test(w) && /any \? '\*' : base/.test(w), "a form on another website can be told about the ad click"); }
  { const a = (await req('GET', '/api/vers')).json, st2 = (await req('GET', '/api/state')).json, b = (await req('GET', '/api/vers')).json;
    ok(a && a.vers && a.vers.projects === st2.docs.projects.ver && a.vers.settings === st2.docs.settings.ver && JSON.stringify(a.vers) === JSON.stringify(b.vers), 'opening the app only reads: nothing on the server changes'); }
  { // a studio's own font file: only real font bytes are kept, and it comes back as a font, as a download, from this address only
    const up = body => fetch(B + '/api/assets', { method: 'POST', headers: { 'Content-Type': 'font/woff2', 'X-CRM': '1', cookie }, body }).then(async r => ({ status: r.status, json: await r.json().catch(() => ({})) }));
    const bad = await up(Buffer.from('<html><script>alert(1)</script></html> padding')), good = await up(Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(60, 1)]));
    const got = good.json.url ? await fetch(B + good.json.url) : null, csp = (await fetch(B + '/login')).headers.get('content-security-policy') || '';
    ok(bad.status === 400 && good.status === 200 && got && got.headers.get('content-type') === 'font/woff2' && /attachment/.test(got.headers.get('content-disposition') || '') && got.headers.get('x-content-type-options') === 'nosniff' && /font-src 'self' https:\/\/fonts\.gstatic\.com;/.test(csp) && /script-src 'self';/.test(csp), 'an uploaded font must be a real font file, and pages load fonts from here and Google only'); }
  // Bookings name the time zone, and the calendar file holds the exact moment.
  { const sync = async patch => { const s = (await req('GET', '/api/state')).json; return req('POST', '/api/sync', { vers: Object.fromEntries(Object.entries(s.docs).map(([k, d]) => [k, d.ver])), docs: {}, patch: patch(s) }); }, day = new Date(Date.UTC(new Date().getUTCFullYear() + 1, 0, 15)).toISOString().slice(0, 10);
    await sync(s => { const p = s.docs.projects.v[0]; return { appts: { put: [{ b: null, v: { id: 'chkap', title: 'Check call', projectId: p.id, name: 'Sam', email: 'sam@checkstudio.net', start: day + 'T10:00', end: day + 'T10:30', status: 'confirmed', location: 'Video call', token: 'chk-token-1234567890-abcdef', created: new Date().toISOString() } }], del: [] },
      invoices: { put: [{ b: null, v: { id: 'chkinv', projectId: p.id, number: 'INV-9001', title: 'Check', status: 'sent', items: [{ desc: 'Work', qty: 1, price: 1000 }], taxRate: 0, schedule: [{ id: 'chkpp', label: 'Retainer', amount: 1000, due: day, paidAt: new Date().toISOString(), method: 'Check', ref: '' }], created: new Date().toISOString() } }], del: [] } }; });
    const tok = (await req('GET', '/api/state')).json.docs.appts.v.find(a => a.id === 'chkap'), r = await fetch(`${B}/book/${me.studio.slug}/calendar/${tok && tok.token}`), t = await r.text(); ok(r.status === 200 && t.includes('DTSTART:' + day.replace(/-/g, '') + 'T160000Z'), 'a booking comes as a calendar file at the right moment (10 in Chicago is 16:00 UTC)');
    ok((await fetch(`${B}/book/${me.studio.slug}/calendar/not-a-real-code`)).status === 404, 'a wrong calendar link is refused');
    const rf = b => req('POST', '/api/refund', b); ok((await rf({ invoiceId: 'chkinv', partId: 'chkpp', amount: 10 })).status === 400 && (await rf({ invoiceId: 'nope', partId: 'nope', amount: 10 })).status === 400, 'only a payment Stripe took can be refunded through Stripe');
    const c0 = cookie; cookie = ''; ok((await rf({ invoiceId: 'chkinv', partId: 'chkpp', amount: 10 })).status === 401, 'a refund needs a login'); cookie = c0; }
  cookie = ''; ok((await req('GET', '/api/state')).status === 401 && (await req('GET', '/api/vers')).status === 401, 'data needs a login');
  ok((await req('POST', '/api/login', { email: 'owner@check.test', password: 'wrong-password-here' })).status === 401, 'a wrong password is refused');
  ok((await req('POST', '/api/reset', { email: 'owner@check.test', code: 'anything-at-all-here', password: 'a-brand-new-password' })).status === 400, 'a password cannot be reset until the owner adds a reset code in Cloudflare');
  let locked = 0; for (let i = 0; i < 9; i++) locked = (await req('POST', '/api/login', { email: 'nobody@check.test', password: 'guess-' + i })).status; ok(locked === 429, 'repeated wrong passwords are locked out');
  const li = await req('POST', '/api/login', { email: 'owner@check.test', password: 'a-long-check-password' }); ok(li.status === 200 && /sid=/.test(li.headers.get('set-cookie') || ''), 'logging in works');
  console.log(`\nAll ${n} checks passed. Safe to deploy.`); stop(0);
} catch (e) { console.error('\nThe check itself hit a problem: ' + e.message + '\n' + log.split('\n').slice(-15).join('\n')); stop(1); }
