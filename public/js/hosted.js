'use strict';
/* Studio app, hosted mode: data lives on the server, which also runs automations, sends email and takes payments. */
let ME = null, PORTAL_BASE = location.origin, STUDIO_SLUG = '', STUDIO_ID = '';
const PP_SAMPLE_BASE = '/site-demo/';   // sample photos for empty photo spots in the proposal builder; never saved on a page, never sent to a client
const VERS = {};
function setMe(me) { ME = me; PORTAL_BASE = me.base || location.origin; STUDIO_SLUG = me.studio.slug; STUDIO_ID = me.studio.id; if (typeof roleStops === 'function' && V.route && roleStops(V.route)) { V.route = 'dashboard'; V.id = null; try { location.hash = 'dashboard'; } catch (e) { } } }
function mkToken() { const b = new Uint8Array(24); crypto.getRandomValues(b); return STUDIO_ID + '.' + btoa(String.fromCharCode.apply(null, b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function ensureTokens() { S.projects.forEach(p => { if (!p.portalToken) p.portalToken = mkToken(); }); S.forms.forEach(f => { if (f.kind === 'lead' && !f.token) f.token = mkToken(); }); }
async function api(method, url, body, early) {
  const r = (early && await early) || await fetch(url, { method, headers: { 'Content-Type': 'application/json', 'X-CRM': '1' }, credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401) { location.href = '/login'; return new Promise(() => { }); }
  const j = await r.json().catch(() => ({}));
  if (j.problem && window.errServer) errServer(j.problem);
  if (!r.ok) throw Object.assign(new Error(j.error || 'The server could not complete that.'), { status: r.status });
  return j;
}

/* ---------- storage: replace the Claude/browser storage with the server ---------- */
initCaps = async () => { };
loadState = async () => {
  // One busy moment on the server should not stop the app from opening: the first load is tried four times before giving up.
  let r, err; const early = window.__boot; window.__boot = null;   // already on its way: boot.js asked for it at the top of the page
  for (let i = 0; i < 4 && !r; i++) { try { r = await api('GET', '/api/state', undefined, i ? null : early); } catch (e) { err = e; if (e && e.status === 403) { location.href = '/crew'; return new Promise(() => { }); } if (e && e.status && e.status < 500 && e.status !== 429) break; if (i < 3) await new Promise(z => setTimeout(z, [700, 1500, 3000][i])); } }
  if (!r) throw Object.assign(err || new Error('The server did not answer.'), { loading: true });
  setMe(r.me); CAP.storage = 'server'; if (typeof pushInit === 'function') setTimeout(pushInit, 1500);
  const data = {}; for (const [k, d] of Object.entries(r.docs)) { data[k] = d.v; VERS[k] = d.ver; setBase(k, d.v); }
  // The server works in the studio's own time zone. If it was never set, use this browser's and save it.
  try { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; if (tz && data.settings && data.settings.studio && !data.settings.studio.tz && r.me.user.role === 'owner') { data.settings.studio.tz = tz; setTimeout(save, 1500); } } catch (e) { /* keep the server default */ }
  return data;
};
/* ---------- saving ----------
   Only the records that changed are sent. The server merges them into its own copy and sends back any list that someone or
   something else changed in the meantime, which is merged into this screen the same way. Nothing typed here is thrown away. */
const BASE = {};          // list name -> { recs: Map of id -> saved text, ids: saved order }
function setBase(k, list, text) {
  lastJSON[k] = text !== undefined ? text : JSON.stringify(list);
  if (k !== 'settings' && isRecList(list)) BASE[k] = { recs: new Map(list.map(r => [r.id, JSON.stringify(r)])), ids: list.map(r => r.id) }; else delete BASE[k];
}
/* A browser with nothing to save used to make the server load the whole studio every 20 seconds. Now it asks only for the version
   numbers, and does the full save-and-fetch when something changed here or there, once just after opening, and every five
   minutes so automations still run where the every-minute job is not set up. A save that fails is tried again after 2 and 5
   seconds before anyone is told. */
let syncWarned = false, syncFails = 0, fullOkAt = 0, fullTryAt = 0; const openedAt = Date.now();
const fullDue = () => { const now = Date.now(); return now - openedAt > 3000 && now - fullTryAt > 60000 && (!fullOkAt || now - fullOkAt > 300000); };
if (typeof document !== 'undefined') setTimeout(() => { if (ME) flush(); }, 4500);
flush = async () => {
  if (flushing) { dirtyAgain = true; return; }
  flushing = true; let dirty = false;
  try {
    ensureTokens();
    const docs = {}, patch = {}, sent = {}, next = {};
    for (const k of KEYS) {
      const j = JSON.stringify(S[k]); if (j === lastJSON[k]) continue;
      sent[k] = j;
      if (k === 'settings') { const was = lastJSON[k] ? JSON.parse(lastJSON[k]) : null, x = was && partOf(was, JSON.parse(j)); patch[k] = x ? { b: x.b, v: x.v, part: true } : { b: was, v: JSON.parse(j) }; continue; }
      const c = BASE[k] ? listChanges(S[k], BASE[k].recs, BASE[k].ids) : null;
      if (c) { patch[k] = { put: c.put, del: c.del }; if (c.order) patch[k].order = c.order; next[k] = c; }
      else docs[k] = { v: JSON.parse(j), base: VERS[k] || 0 };
    }
    dirty = Object.keys(sent).length > 0 || EVENTS.length > 0;
    let go = dirty || fullDue();
    if (!go) { const v = await api('GET', '/api/vers'); go = !Object.keys(v.vers || {}).every(k => v.vers[k] === VERS[k]); }
    if (go) {
    if (!dirty) fullTryAt = Date.now();
    const r = await api('POST', '/api/sync', { vers: VERS, docs, patch, events: EVENTS.splice(0) });
    fullOkAt = Date.now(); syncFails = 0;
    Object.assign(VERS, r.vers); if (ME && r.config) Object.assign(ME.config, r.config);
    for (const k of Object.keys(sent)) if (!r.docs[k] && !r.rejected.includes(k)) { lastJSON[k] = sent[k]; if (next[k]) BASE[k] = { recs: next[k].recs, ids: next[k].ids }; else if (k !== 'settings') setBase(k, JSON.parse(sent[k]), sent[k]); }
    const changed = Object.keys(r.docs); let lost = r.rejected.length > 0, more = false, real = 0;
    for (const k of changed) {
      const theirs = r.docs[k].v, was = sent[k] !== undefined ? sent[k] : lastJSON[k], now = JSON.stringify(S[k]);
      // A login kept to its own leads is sent its lists on every save. One that is the same as what is on screen changes nothing.
      if (JSON.stringify(theirs) === now) { setBase(k, theirs); continue; }
      real++;
      // Something typed here while the save was on its way is kept: it is merged over what the server sent back, and saved on the next pass.
      const merged = now === was || was === undefined ? theirs : merge3(JSON.parse(was), S[k], theirs);
      if (now !== was && was !== undefined) more = true;
      setBase(k, theirs);
      if (k === 'settings') S.settings = merged; else S[k] = adoptList(S[k], merged);
    }
    if (lost) toast('New activity came in while you were editing. Check that your last change is still there.', 'bad');
    const a = document.activeElement, typing = a && (/INPUT|TEXTAREA|SELECT/.test(a.tagName) || a.isContentEditable) && a.id !== 'search';   // the email editor counts as typing
    if (real && !typing && !$('#modal-root').classList.contains('open')) render();
    if (changed.includes('texts') && typeof textsFresh === 'function') textsFresh(typing);
    syncWarned = false; if (more) dirtyAgain = true;
    }
  } catch (e) {
    // Nothing of ours was waiting: say nothing, the next look will do. Something was: try again shortly, and only then tell them.
    if (dirty) { syncFails++; if (e.status === 413) { if (!syncWarned) { syncWarned = true; toast('That change is too large to save.', 'bad'); } } else if (syncFails < 3) setTimeout(flush, syncFails === 1 ? 2000 : 5000); else if (!syncWarned) { syncWarned = true; toast('Could not reach the server. Your changes will save when the connection returns.', 'bad'); } }
    dirtyAgain = false; }
  flushing = false;
  if (dirtyAgain) { dirtyAgain = false; flush(); }
};
async function flushNow() { clearTimeout(flushTimer); while (flushing) await new Promise(r => setTimeout(r, 60)); await flush(); }
setInterval(() => { if (document.visibilityState === 'visible' && ME) flush(); }, 20000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ME) flush(); });

/* Email goes out from the server. Saving hands it over; the reply tells us whether it was sent. */
deliverGmail = async msg => {
  await flushNow();
  const m = S.messages.find(x => x.id === msg.id); if (m && m !== msg) Object.assign(msg, m);
  if (msg.status === 'sending') { msg.status = 'failed'; msg.error = 'The server did not confirm the send. Check Messages in a minute.'; }
  return msg;
};

/* ---------- lead form links ---------- */
function hostedFormLinks(f) {
  const url = PORTAL_BASE + '/f/' + f.token, code = `<script src="${PORTAL_BASE}/embed.js" data-form="${f.token}"><` + `/script>`;
  return `<div class="stack tight" style="margin-top:14px"><label class="field"><span>Share link</span><input readonly id="fl-${f.id}" value="${esc(url)}"></label>
    <label class="field"><span>Paste this where the form should appear on your website</span><textarea readonly id="fe-${f.id}" style="min-height:62px;font:12px/1.4 ui-monospace,monospace">${esc(code)}</textarea></label>
    <div class="row"><button class="btn sm" data-act="copy" data-from="fl-${f.id}">Copy link</button><button class="btn sm" data-act="copy" data-from="fe-${f.id}">Copy website code</button><a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">Open form</a></div></div>`;
}

/* ---------- files on a project ---------- */
const FILES = {};   // project id -> list, once loaded
const fileSize = n => n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
// Deleting a project also deletes its uploaded files and any saved card, so nothing about that client is left behind.
function filesPurge(pid) { delete FILES[pid]; api('DELETE', '/api/files/project/' + encodeURIComponent(pid)).catch(() => { }); }
async function filesLoad(pid) { try { FILES[pid] = (await api('GET', '/api/files?project=' + encodeURIComponent(pid))).files; } catch (e) { FILES[pid] = []; } if ((V.route === 'project' && V.id === pid) || (pid === 'hub' && V.route === 'hub')) render(); }
function hostedFilesCard(p) {
  const list = FILES[p.id]; if (!list) { filesLoad(p.id); return '<div class="card"><div class="card-head"><h2>Files</h2></div><p class="small muted">Loading files…</p></div>'; }
  return `<div class="card" id="files-card" data-pid="${p.id}"><div class="card-head"><h2>Files</h2><span class="small muted">${list.length ? list.length + (list.length === 1 ? ' file' : ' files') : ''}</span></div>
    ${list.length ? `<div class="list">${list.map(f => `<div class="item"><div class="grow"><b>${esc(f.name)}</b><div class="small muted">${f.url ? 'Link' : fileSize(f.size)} · added ${esc(fmtD(String(f.at).slice(0, 10)))}</div></div><label class="check"><input type="checkbox" data-chg="h.fileShare" data-id="${f.id}" data-pid="${p.id}" ${f.shared ? 'checked' : ''}><span class="small">Client can see it</span></label>${!f.url && fileSees(f.name) ? `<button type="button" class="btn sm" data-act="file.see" data-id="${esc(f.id)}" data-name="${esc(f.name)}">Open</button>` : ''}<a class="btn sm${!f.url && fileSees(f.name) ? ' ghost' : ''}" href="${f.url ? esc(f.url) : '/api/files/' + encodeURIComponent(f.id)}" ${f.url ? 'target="_blank" rel="noopener"' : 'download'}>${f.url ? 'Open' : 'Download'}</a><button class="btn sm ghost" data-act="h.fileDel" data-id="${f.id}" data-pid="${p.id}" aria-label="Delete file">✕</button></div>`).join('')}</div>` : '<p class="small muted">Signed contracts, plans, reference files: anything that belongs with this project. Drop files here or choose them below.</p>'}
    <div class="row" style="margin-top:12px"><label class="btn primary" for="file-up-${p.id}">Upload files</label><input type="file" id="file-up-${p.id}" data-chg="h.fileUp" data-pid="${p.id}" multiple style="position:absolute;left:-9999px"><span class="small muted" id="file-status">Up to 10 MB each. For anything larger, add a link.</span></div>
    <form data-form="h.fileLink" class="row" style="margin-top:10px"><input type="hidden" name="project" value="${p.id}"><input class="inp" style="max-width:200px" name="name" id="fl-name" placeholder="Link name" required aria-label="Link name"><input class="inp" style="max-width:300px" name="url" id="fl-url" type="url" placeholder="https://" required aria-label="Link address"><button class="btn sm">Add link</button></form></div>`;
}
/* ---------- files that go with an email ----------
   One row under the message box, the same in every place an email is written, on a template and on a workflow's email. key says which one:
   m:<lead> the email being written to them, d:<kind>-<id> the one that goes with a document, t:<template>, w:<workflow step>. pid is where a new file is kept:
   on the lead (their Files, hidden from the client), or "guides" for the ones every client can get. The server sends them (mailFiles in worker.js). */
const ATT = {}, ATTL = {}, ATT_IN = 12e6;
const attBox = k => ATT[k] || (ATT[k] = { files: [], busy: 0 });
function attOf(k) { return (ATT[k] ? ATT[k].files : []).map(f => ({ id: f.id, name: f.name, size: f.size })); }
function attSet(k, l) { attBox(k).files = clone(l || []); }
function attDone(k) { delete ATT[k]; attDraw(k); }
function attBusy(k) { if (!(ATT[k] || {}).busy) return false; toast('A file is still uploading. Try again in a moment.', 'bad'); return true; }
// A template brings its own files. Picking another one takes those off again and leaves what was added by hand.
function attTpl(k, t) { const b = attBox(k); b.files = b.files.filter(f => !f.tpl); ((t && t.files) || []).forEach(f => { if (b.files.length < 10 && !b.files.some(x => x.id === f.id)) b.files.push(Object.assign({ tpl: true }, f)); }); attDraw(k); }
function attRow(k, pid) {
  if (!HOSTED) return ''; const b = attBox(k), l = b.files, have = ATTL[pid], sum = l.reduce((n, f) => n + (f.size || 0), 0), more = (have || []).filter(f => !l.some(x => x.id === f.id)); if (!have) attLoad(pid);
  return `<div class="att" data-att="${esc(k)}" data-pid="${esc(pid)}">${l.length ? `<div class="att-l">${l.map(f => `<span class="att-f"><b>${esc(f.name)}</b>${f.size ? `<small>${fileSize(f.size)}</small>` : ''}<button type="button" data-act="att.rm" data-k="${esc(k)}" data-id="${esc(f.id)}" aria-label="Take off ${esc(f.name)}">✕</button></span>`).join('')}</div>` : ''}<div class="att-b"><button type="button" class="btn sm" data-act="att.add" data-k="${esc(k)}" ${b.busy ? 'disabled' : ''}>${b.busy ? '<span class="spin"></span> Uploading' : 'Attach a file'}</button>${more.length ? `<select class="inp sm" data-chg="att.pick" data-k="${esc(k)}" aria-label="Attach a file that is already in Elevate"><option value="">Or one already here</option>${opts(more.slice(0, 80).map(f => [f.id, f.name]), '')}</select>` : ''}${sum > ATT_IN ? '<span class="small muted">Over 12 MB together, so the last ones go as download links.</span>' : ''}</div></div>`;
}
function attDraw(k) { document.querySelectorAll('.att').forEach(x => { if (x.dataset.att === k) x.outerHTML = attRow(k, x.dataset.pid); }); }
async function attLoad(pid) { ATTL[pid] = []; const get = p => api('GET', '/api/files?project=' + encodeURIComponent(p)).then(r => r.files || []).catch(() => []); const l = await get(pid), g = pid === 'guides' ? [] : await get('guides'); ATTL[pid] = l.concat(g); document.querySelectorAll('.att').forEach(x => { if (x.dataset.pid === pid) attDraw(x.dataset.att); }); }
// A workflow's email keeps its files with the step, saved with the workflow. Everything else keeps them until it is sent or saved.
function attTold(k) { if (k[0] === 'w' && typeof WFC !== 'undefined' && WFC) { const s = WFC.steps.find(x => 'w:' + x.id === k); if (s) { const l = attOf(k); if (l.length) s.files = l; else delete s.files; WFC_DIRTY = true; } } const f = document.querySelector(`.att[data-att="${CSS.escape(k)}"]`), m = f && f.closest('form'); if (m) m.dataset.typed = '1'; attDraw(k); }
async function attUp(k, pid, files) {
  const b = attBox(k); for (const f of files) {
    if (b.files.length >= 10) { toast('Ten files is the most for one email.', 'bad'); break; } if (f.size > 10e6) { toast(`${f.name} is over 10 MB. Put it in a gallery or on Google Drive and send the link.`, 'bad'); continue; }
    b.busy++; attDraw(k);
    try { const r = await fetch(`/api/files?project=${encodeURIComponent(pid)}&name=${encodeURIComponent(f.name)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-CRM': '1' }, credentials: 'same-origin', body: f }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'The upload did not finish.');
      const had = new Set((ATTL[pid] || []).concat(FILES[pid] || []).map(x => x.id)), x = j.files.find(y => !had.has(y.id) && y.size === f.size) || j.files[0]; FILES[pid] = j.files; ATTL[pid] = j.files.concat((ATTL[pid] || []).filter(y => !j.files.some(z => z.id === y.id))); b.files.push({ id: x.id, name: x.name, size: x.size, up: pid }); }
    catch (e) { toast(`${f.name}: ${e.message}`, 'bad'); }
    b.busy--; attTold(k);
  }
}
ACT['att.add'] = (d, el) => { const box = el.closest('.att'), inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.id = 'att-file'; inp.style.display = 'none'; document.body.appendChild(inp); inp.addEventListener('change', () => { const l = [...inp.files]; inp.remove(); if (l.length) attUp(d.k, box.dataset.pid, l); }); inp.addEventListener('cancel', () => inp.remove()); inp.click(); };
CHG['att.pick'] = (v, d) => { const b = attBox(d.k), f = Object.values(ATTL).flat().find(x => x.id === v); if (!f) return; if (b.files.length >= 10) return toast('Ten files is the most for one email.', 'bad'); b.files.push({ id: f.id, name: f.name, size: f.size }); attTold(d.k); };
// Taken off before it was sent: a file uploaded just now for this email is thrown away too, so nothing piles up.
ACT['att.rm'] = d => { const b = attBox(d.k), f = b.files.find(x => x.id === d.id); b.files = b.files.filter(x => x.id !== d.id); if (f && f.up) { Object.keys(ATTL).forEach(p => { ATTL[p] = ATTL[p].filter(x => x.id !== f.id); }); api('DELETE', '/api/files/' + encodeURIComponent(f.id)).then(r => { FILES[f.up] = r.files; }).catch(() => { }); } attTold(d.k); };
{ const at = e => { const f = e.target.closest && e.target.closest('form'); return f && f.querySelector('.att') && e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files') ? f.querySelector('.att') : null; };
  document.addEventListener('dragover', e => { const x = at(e); if (x) { e.preventDefault(); x.classList.add('over'); } }); document.addEventListener('dragleave', () => document.querySelectorAll('.att.over').forEach(x => x.classList.remove('over')));
  document.addEventListener('drop', e => { const x = at(e); if (!x) return; e.preventDefault(); x.classList.remove('over'); attUp(x.dataset.att, x.dataset.pid, [...e.dataTransfer.files]); }); }
async function filesUpload(pid, files) {
  const say = t => { const s = document.getElementById('file-status'); if (s) s.textContent = t; }; let done = 0;
  for (const f of files) {
    if (f.size > 10e6) { toast(`${f.name} is over 10 MB. Add it as a link instead.`, 'bad'); continue; }
    say(`Uploading ${f.name}…`);
    try {
      const r = await fetch(`/api/files?project=${encodeURIComponent(pid)}&name=${encodeURIComponent(f.name)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-CRM': '1' }, credentials: 'same-origin', body: f });
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'The upload did not finish.'); FILES[pid] = j.files; done++;
    } catch (e) { toast(`${f.name}: ${e.message}`, 'bad'); }
  }
  if (done) toast(done === 1 ? 'File uploaded' : `${done} files uploaded`); render();
}
CHG['h.fileUp'] = (v, d, el) => { if (el.files && el.files.length) filesUpload(d.pid, Array.from(el.files)); };
CHG['h.fileShare'] = async (on, d) => { try { FILES[d.pid] = (await api('POST', `/api/files/${encodeURIComponent(d.id)}/share`, { shared: !!on })).files; toast(on ? 'The client can now see this file in their portal' : 'Hidden from the client'); } catch (e) { toast(e.message, 'bad'); } render(); };
ACT['h.fileDel'] = d => confirmModal('Delete this file', 'The file is removed from this project for good.', 'h.fileDel2', { id: d.id, pid: d.pid }, 'Delete');
ACT['h.fileDel2'] = async d => { closeModal(); try { FILES[d.pid] = (await api('DELETE', '/api/files/' + encodeURIComponent(d.id))).files; toast('File deleted'); } catch (e) { toast(e.message, 'bad'); } render(); };
FORM['h.fileLink'] = async v => { try { FILES[v.project] = (await api('POST', '/api/files/link', v)).files; toast('Link added'); } catch (e) { toast(e.message, 'bad'); } render(); };
// Dropping files anywhere on the Files card uploads them.
document.addEventListener('dragover', e => { if (e.target.closest?.('#files-card') && e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault(); });
document.addEventListener('drop', e => { const c = e.target.closest?.('#files-card'); if (!c || !e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); filesUpload(c.dataset.pid, Array.from(e.dataTransfer.files)); });

/* Everything needed to put a form in front of people: the link, the website code, and a tracking-only snippet. */
function hostedFormShare(f) {
  const url = PORTAL_BASE + '/f/' + f.token, code = `<script src="${PORTAL_BASE}/embed.js" data-form="${f.token}"><` + `/script>`, track = `<script src="${PORTAL_BASE}/embed.js"><` + `/script>`, frame = `<iframe src="${url}?embed=1" style="width:100%;height:900px;border:0" title="${f.name.replace(/"/g, '')}"></iframe>`;
  const box = (label, id, val, btn, help) => `<label class="field"><span>${label}</span><textarea readonly id="${id}" style="min-height:${val.length > 90 ? 62 : 44}px;font:12px/1.4 ui-monospace,monospace">${esc(val)}</textarea>${help ? `<small>${help}</small>` : ''}</label><div class="row"><button type="button" class="btn sm" data-act="copy" data-from="${id}">${btn}</button></div>`;
  return `<div class="stack tight">${box('Share link', 'fs-link-' + f.id, url, 'Copy link', 'Send this link to anyone, or use it in an ad. Add ?utm_source=facebook (and so on) to track where leads come from.')}
    ${box('Website code', 'fs-code-' + f.id, code, 'Copy website code', 'Paste this where the form should appear on your website. It fits its height by itself and passes ad tracking through.')}
    <details class="small"><summary>More ways to add it</summary><div class="stack tight" style="margin-top:10px">${box('Plain frame, for site builders that do not allow scripts', 'fs-frame-' + f.id, frame, 'Copy frame code', 'Set the height yourself. Redirects and ad tracking from the page address work best with the website code above.')}
      ${box('Tracking only, for every other page of your website', 'fs-track-' + f.id, track, 'Copy tracking code', 'Remembers which ad a visitor came from, so the form still knows when they reach it a few pages later.')}</div></details>
    <div class="row"><a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">Open the live form</a></div></div>`;
}

/* The forms on the Integrations page that talk to another company's servers. */
function hostedConnect(name) {
  const c = ME.config, own = ME.user.role === 'owner';
  if (!own) return '<p class="small muted">Only the account owner can change this.</p>';
  if (name === 'calendly') return c.calendly ? `<label class="check" style="margin-bottom:10px"><input type="checkbox" id="cal-all" data-chg="h.calWho" ${c.calendlyAll ? 'checked' : ''}><span>Bring in calls hosted by anyone on my Calendly team<small class="muted" style="display:block">Off, only calls you host yourself come in. Needs an owner or admin of the Calendly team.</small></span></label><div class="row"><span class="small muted">New bookings and cancellations arrive by themselves.</span><button class="btn sm danger" data-act="h.calendlyOff">Disconnect</button></div>`
    : `<ol class="howto"><li>In Calendly: Integrations and apps, then API and webhooks, then <b>Get a token now</b>.</li><li>Paste the token here.</li></ol>
      <form data-form="h.calendly" class="row nowrap" style="align-items:flex-end;margin-top:10px"><label class="field grow"><span>Calendly token</span><input name="token" id="f-calendly-token" type="password" autocomplete="off" required></label><button class="btn primary">Connect Calendly</button></form><p class="small muted" style="margin-top:8px">Calendly may ask for a paid plan. If it refuses, you will see why here.</p>`;
  if (name === 'composio') return `<ol class="howto"><li>Make a free Composio account. <a href="https://composio.dev" target="_blank" rel="noopener">Open Composio</a></li><li>In Composio, choose <b>Platform</b> at the top left (not "For You"), then click <b>API Keys</b> in the menu.</li><li>Press the button to make a new API key and name it Elevate. Where it asks what the key can do, check <b>Read all</b> and <b>Write all</b>. Without both, Elevate can connect but your apps will not work.</li><li>Create it and copy the key. It starts with <code>ak_</code>. A key that starts with <code>ck_</code> is from a different page and will not work.</li><li>Paste the key here.</li></ol>
      <form data-form="h.composio" class="row nowrap" style="align-items:flex-end;margin-top:10px"><label class="field grow"><span>Composio API key</span><input name="composio_key" id="f-composio_key" type="password" autocomplete="off" required></label><button class="btn primary">Connect Composio</button></form>`;
  if (name === 'meta') return hostedLeadForms(c) + '<div style="height:16px"></div>' + hostedAds(c) + '<h4 style="margin:16px 0 6px">Send events to Meta (pixel)</h4>' + hostedPixel(c);
  if (name === 'ai') return `<form data-form="h.ai" class="stack tight"><div class="fgrid">${sel('Whose AI', 'ai_provider', [['anthropic', 'Claude (Anthropic)'], ['openai', 'ChatGPT (OpenAI)'], ['xai', 'Grok (xAI)'], ['gemini', 'Gemini (Google)'], ['openrouter', 'Any other AI (through OpenRouter)']], c.aiProvider || 'anthropic')}${fld('Model name (optional)', 'ai_model', c.aiModel || '', { attrs: 'placeholder="Leave empty for the usual one"' })}<label class="field full"><span>Your API key${c.ai ? ' (saved; paste a new one to replace it)' : ''}</span><input name="ai_key" id="f-ai_key" type="password" autocomplete="off" ${c.ai ? '' : 'required'}></label></div>
      <p class="small muted">An API key is made in the company's developer console: console.anthropic.com, platform.openai.com, console.x.ai, aistudio.google.com or openrouter.ai. It is billed separately from a subscription such as Claude Pro or ChatGPT Plus. Elevate uses it to answer texts and Instagram messages, and to write drafts, when you turn those on. When you draft, the client's names, date, venue and the last few emails are sent to that provider. The key is kept on your own server and never shown again.</p>
      <div class="row"><button class="btn primary">${c.ai ? 'Save' : 'Turn on AI drafting'}</button>${c.ai ? '<button type="button" class="btn danger" data-act="h.draftOff">Turn off</button>' : ''}</div></form>`;
  return '';
}
/* Reading ad spend from the studio's Meta ad account, for the Ads page. Separate from the pixel, which sends events the other way. */
function hostedAds(c) {
  return `<h4 style="margin:0 0 6px">Read ad spend, for the Ads page</h4>${c.metaAds ? `<p class="small muted">Connected. Spend shows on the Ads page and on Home.</p><div class="row" style="margin-top:8px"><button type="button" class="btn sm" data-act="go" data-to="ads">Open Ads</button><button type="button" class="btn sm danger" data-act="h.metaAdsOff">Disconnect the ad account</button></div>`
    : `<p class="small muted">This is separate from the pixel below. It needs its own token. Meta only makes one for an app of yours, so the app comes first. About ten minutes, once.</p><ol class="howto" id="meta-how"><li><b>Make an app.</b> Open <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener">developers.facebook.com/apps</a> and press <b>Create app</b>. Name it Elevate, choose <b>Measure ad performance data with Marketing API</b>, pick your business, and press Next until you reach <b>Go to dashboard</b>. That is all it needs. You do not publish it or send it for review.</li><li><b>Add an employee.</b> Open <a href="https://business.facebook.com/settings/system-users" target="_blank" rel="noopener">Meta Business Settings, System users</a>. Press <b>Add</b>, name it Elevate, and choose <b>Employee</b>.</li><li><b>Give it the app.</b> With Elevate selected, press <b>Assign assets</b>, choose <b>Apps</b>, tick your Elevate app, and switch on <b>Develop app</b> (some accounts call it Manage app).</li><li><b>Give it your ad account.</b> Press <b>Assign assets</b> again, choose <b>Ad accounts</b>, tick yours, and switch on <b>View performance</b>. Nothing else.</li><li><b>Give it your Facebook pages.</b> Press <b>Assign assets</b> once more, choose <b>Pages</b>, tick every page you run ads from, and switch on the view option (<b>Insights</b> or <b>View performance</b>).<p class="small muted" style="margin:4px 0 0" id="meta-refresh"><b>Assigned something and it does not show?</b> Refresh the page. Meta is often slow to list it.</p></li><li><b>Make the token.</b> Press <b>Generate token</b>, pick your Elevate app, and set it to <b>never expire</b>. On the permissions screen tick only <b>ads_read</b>, then copy the token. Meta shows it once.<details class="small muted" style="margin-top:4px" id="meta-noapp"><summary>The app or ads_read is not in the list</summary>If the app is missing, refresh the page and check step 3. If ads_read is missing, the app was made with another use case: open it at developers.facebook.com/apps, press <b>Add use cases</b>, and add <b>Measure ad performance data with Marketing API</b>.</details></li><li><b>Copy your ad account ID.</b> In Meta Ads Manager it is the number beside the account name. Paste both below.</li></ol>
      <form data-form="h.metaAds" class="stack tight" style="margin-top:10px"><div class="fgrid">${fld('Ad account ID', 'meta_ad_account', '', { req: 1, id: 'meta-ads-id', attrs: 'autocomplete="off" inputmode="numeric"' })}${fld('Access token with ads_read', 'meta_ads_token', '', { type: 'password', id: 'meta-ads-token', attrs: 'autocomplete="off"' })}</div><p class="small muted">It only reads ad names and spend. Nothing about your clients is sent.</p><div><button class="btn primary">Connect my ad account</button></div></form>`}`;
}
FORM['h.metaAds'] = v => hostedCall(() => api('POST', '/api/secrets', { meta_ad_account: v.meta_ad_account, meta_ads_token: v.meta_ads_token || '' }), 'Ad account connected');
ACT['h.metaAdsOff'] = () => hostedCall(() => api('POST', '/api/secrets', { meta_ad_account: '' }), 'Ad account disconnected');
/* Meta's instant forms (lead ads). The list of forms comes from Meta through the server; where each one's leads go is settings.metaLeads (mlCfg in ctx-extra.js). */
const MLF = { got: null, busy: false, past: '' };
function hostedLeadForms(c) {
  const at = (S.settings.meta.metaLeads || {}), own = ME.user && ME.user.role === 'owner';
  return `<h4 style="margin:16px 0 6px">Lead forms</h4><p class="small muted">${c.metaLeads ? (c.metaLeadErr ? `<b>Not working right now.</b> ${esc(c.metaLeadErr)}` : `Connected. People who fill in your Facebook and Instagram instant forms become leads here${at.n ? `. ${at.n} so far, the last one ${esc(fmtDT(at.at))}` : ''}.`) : 'People who fill in an instant form on your Facebook or Instagram ad become leads here, with their answers.'}</p>${own ? `<div class="row" style="margin-top:8px"><button type="button" class="btn sm${c.metaLeads ? '' : ' primary'}" data-act="mlf.open" id="mlf-open">${c.metaLeads ? 'Open lead forms' : 'Connect my lead forms'}</button></div>` : '<p class="small muted">Only the account owner can set this up.</p>'}`;
}
ACT['mlf.open'] = () => { if (!HOSTED || !ME.user || ME.user.role !== 'owner') return toast('Only the account owner can set this up.', 'bad'); MLF.got = null; mlfDraw(); if (ME.config.metaLeads) mlfLoad(); };
async function mlfLoad(fresh) { MLF.busy = true; mlfDraw(); try { MLF.got = await api('GET', '/api/metaforms' + (fresh ? '?fresh=1' : '')); } catch (e) { MLF.got = MLF.got || { forms: [], errs: [] }; toast(e.message, 'bad'); } MLF.busy = false; if (document.getElementById('mlf')) mlfDraw(); }
const mlfSet = () => S.settings.metaLeads = Object.assign({ def: {}, forms: {} }, S.settings.metaLeads);
const mlfOf = id => { const x = S.settings.metaLeads || {}; return Object.assign({ pipe: '', stage: '', wf: '' }, x.def || {}, id ? (x.forms || {})[id] || {} : {}); };
function mlfSpot(id, label) {   // every stage a lead can start in, in every pipeline
  const c = mlfOf(id), own = id && ((S.settings.metaLeads || {}).forms || {})[id] && (((S.settings.metaLeads || {}).forms || {})[id].stage != null), pls = pipesNow().filter(x => !x.booked), val = (own || !id) && c.stage ? `${c.pipe}|${c.stage}` : '';
  const g = pls.map(pl => [pl, stagesIn(pl).filter(s => s.kind === 'lead' && s.role !== 'lost').map(s => { const v = `${pl.fixed ? '' : pl.id}|${s.id}`; return `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(s.name)}</option>`; }).join('')]).filter(x => x[1]);
  return `<label class="field"><span>${label}</span><select class="inp" data-chg="mlf.spot" data-id="${esc(id)}" ${id ? '' : 'id="mlf-def"'}><option value="">${id ? 'Same as the others' : 'Where new leads usually start'}</option>${g.length > 1 ? g.map(x => `<optgroup label="${esc(x[0].name)}">${x[1]}</optgroup>`).join('') : g.map(x => x[1]).join('')}</select></label>`;
}
const mlfWf = id => { const o = ((S.settings.metaLeads || {}).forms || {})[id] || {}, v = id ? o.wf : mlfOf('').wf, l = S.workflows.filter(w => w.active && w.trigger && w.trigger.type !== 'lead_created'); return `<label class="field"><span>Also start a workflow</span><select class="inp" data-chg="mlf.wf" data-id="${esc(id)}">${id ? `<option value="same"${v == null ? ' selected' : ''}>Same as the others</option>` : ''}<option value=""${v ? '' : v == null && id ? '' : ' selected'}>None</option>${l.map(w => `<option value="${esc(w.id)}"${v === w.id ? ' selected' : ''}>${esc(w.name)}</option>`).join('')}</select></label>`; };
const MLF_HOW = have => `<ol class="howto" id="mlf-how">
  <li><b>Open your Meta app.</b> ${have ? 'Use the one you made to read your ad spend. Find it at' : 'Go to'} <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener">developers.facebook.com/apps</a>.${have ? '' : ' No app yet? Press <b>Create app</b>, name it Elevate, choose <b>Capture &amp; manage ad leads with Marketing API</b>, pick your business, and press Next until you reach the dashboard. Then skip step 2.'}</li>
  <li><b>Let it read leads.</b> Press <b>Add use cases</b> at the top right and add <b>Capture &amp; manage ad leads with Marketing API</b>.</li>
  <li><b>Publish the app.</b> Meta only gives real leads to a published app. Under <b>App settings</b>, then Basic, paste the address of your website's privacy policy and save. Then press <b>Publish</b> in the menu. Nobody else can use it or see it.</li>
  <li><b>Give it your pages.</b> Open <a href="https://business.facebook.com/settings/system-users" target="_blank" rel="noopener">Meta Business Settings, System users</a>. ${have ? 'Pick Elevate' : 'Press <b>Add</b>, name it Elevate and choose <b>Employee</b>, then assign it your app with <b>Develop app</b> on'}. Press <b>Assign assets</b>, choose <b>Pages</b>, tick each page your forms belong to, and switch on <b>Ads</b>, and <b>Leads</b> if you see it.</li>
  <li><b>Make the token.</b> Press <b>Generate token</b>, pick the app, and set it to <b>never expire</b>. Tick all of these, then copy the token:<br><code>leads_retrieval</code> <code>pages_show_list</code> <code>pages_read_engagement</code> <code>pages_manage_ads</code> <code>ads_read</code><p class="small muted" style="margin:4px 0 0">One is missing from the list? Refresh the page. Meta is often slow after step 2.</p></li>
  <li><b>Paste it below.</b></li></ol>`;
const mlfForm = (have, again) => `<form data-form="mlf.connect" class="row nowrap" style="align-items:flex-end"><label class="field grow"><span>Access token</span><input class="inp" name="token" id="mlf-token" type="password" autocomplete="off" required></label><button class="btn primary">${again ? 'Save the new token' : 'Connect'}</button></form>`;
function mlfDraw() {
  const c = ME.config, got = MLF.got, off = (id) => !!(((S.settings.metaLeads || {}).forms || {})[id] || {}).off, set = (S.settings.meta.metaLeads || {});
  const body = !c.metaLeads ? `<p>Someone fills in the form on your Facebook or Instagram ad, and within about two minutes they are a lead here with every answer, and the ad they came from. No Zapier. About ten minutes to set up, once.</p>${MLF_HOW(!!c.metaAds)}${mlfForm()}<p class="small muted">Elevate only reads your forms and their answers. It changes nothing in Meta.</p>`
    : `${c.metaLeadErr ? `<div class="note warn" id="mlf-err"><span><b>Meta is refusing right now.</b> ${esc(c.metaLeadErr.replace(/([^.!?])$/, '$1.'))} Leads wait safely in Meta and come in once this is fixed.</span></div>` : `<div class="note" id="mlf-ok"><b>Connected.</b> New leads come in about every two minutes.${set.n ? ` ${set.n} so far, the last one ${esc(fmtDT(set.at))}.` : ''} <button type="button" class="btn sm" data-act="mlf.check" id="mlf-check">${MLF.busy ? 'Checking…' : 'Check now'}</button></div>`}
      <div class="fgrid">${mlfSpot('', 'New leads start in')}${mlfWf('')}</div><p class="small muted" style="margin-top:-6px">Your workflows for "A new lead arrives" start by themselves too.</p>
      <div class="row" style="justify-content:space-between"><h3>Your forms</h3><button type="button" class="btn sm ghost" data-act="mlf.fresh">Look for new forms</button></div>
      ${!got ? '<p class="small muted">Asking Meta…</p>' : got.forms.length ? `<div class="list" id="mlf-list">${got.forms.map(f => `<div class="item mlf-f" data-id="${esc(f.id)}"><div class="grow"><label class="check"><input type="checkbox" data-chg="mlf.on" data-id="${esc(f.id)}" ${off(f.id) ? '' : 'checked'}><span><b>${esc(f.name)}</b><small class="muted" style="display:block">${esc(f.page)}${f.qs.length ? ` · ${f.qs.length} question${f.qs.length === 1 ? '' : 's'}` : ''}</small></span></label>${off(f.id) ? '' : `<details class="more-fields" style="margin-top:6px" ${MLF.open === f.id ? 'open' : ''}><summary>Send these leads somewhere else</summary><div class="fgrid" style="margin-top:10px">${mlfSpot(f.id, 'These leads start in')}${mlfWf(f.id)}</div></details>`}</div></div>`).join('')}</div><p class="small muted">A form you make later comes in by itself.</p>` : '<div class="note" id="mlf-none"><b>No active forms found.</b><span> Make an instant form in Meta Ads Manager, then press Look for new forms.</span></div>'}
      ${got && got.errs && got.errs.length ? `<div class="note warn"><span><b>${esc(got.errs[0].page)} could not be read.</b> ${esc(got.errs[0].why)}</span></div>` : ''}
      <details class="more-fields" id="mlf-test"><summary>Send yourself a test lead</summary><ol class="howto" style="margin-top:10px"><li>Open <a href="https://developers.facebook.com/tools/lead-ads-testing" target="_blank" rel="noopener">Meta's lead ads testing tool</a>.</li><li>Pick your page and form, then press <b>Create lead</b>. Meta allows one test lead on each form: press <b>Delete lead</b> there to send another.</li><li>Come back and press <b>Check now</b>.</li></ol></details>
      <details class="more-fields" id="mlf-past"><summary>Bring in leads you already have</summary><div style="margin-top:10px"><p class="small muted">Meta keeps them for 90 days. They come in quietly: nobody is emailed and no workflow starts.</p><div class="row" style="margin-top:8px">${[7, 30, 90].map(n => `<button type="button" class="btn sm" data-act="mlf.past" data-n="${n}">Last ${n} days</button>`).join('')}</div></div></details>
      <details class="more-fields" id="mlf-key" ${c.metaLeadErr ? 'open' : ''}><summary>Use a new token, or disconnect</summary><div style="margin-top:10px" class="stack tight">${mlfForm(true, true)}<div><button type="button" class="btn sm danger" data-act="mlf.off">Disconnect lead forms</button></div></div></details>`;
  openModal('Meta lead forms', `<div class="stack" id="mlf">${body}</div>`, { wide: true, noFocus: true });
}
FORM['mlf.connect'] = async v => { const b = document.querySelector('#mlf form[data-form="mlf.connect"] button'); if (b) { b.disabled = true; b.textContent = 'Asking Meta…'; } try { const r = await api('POST', '/api/connect/metaforms', { token: v.token }); setMe(r.me); MLF.got = r.got; toast(`Connected. ${r.got.forms.length} form${r.got.forms.length === 1 ? '' : 's'} found`); render(); mlfDraw(); } catch (e) { toast(e.message, 'bad'); if (b) { b.disabled = false; b.textContent = 'Connect'; } const n = document.getElementById('mlf-why') || Object.assign(document.createElement('div'), { id: 'mlf-why', className: 'note warn' }); n.textContent = e.message; const f = document.querySelector('#mlf form[data-form="mlf.connect"]'); if (f) f.after(n); } };
ACT['mlf.fresh'] = () => mlfLoad(true);
ACT['mlf.check'] = async () => { if (MLF.busy) return; MLF.busy = true; mlfDraw(); try { if (typeof flushNow === 'function') await flushNow(); const r = await api('POST', '/api/metaforms/check', {}); setMe(r.me); toast(r.n ? `${r.n} new lead${r.n === 1 ? '' : 's'} came in` : r.why ? 'Meta says: ' + r.why : 'Nothing new yet', r.why && !r.n ? 'bad' : ''); } catch (e) { toast(e.message, 'bad'); } MLF.busy = false; await flushNow().catch(() => { }); if (document.getElementById('mlf')) mlfDraw(); };
ACT['mlf.past'] = async d => { if (MLF.busy) return; MLF.busy = true; toast('Asking Meta. This can take a minute.'); try { if (typeof flushNow === 'function') await flushNow(); const r = await api('POST', '/api/metaforms/past', { days: Number(d.n) }); toast(r.n ? `${r.n} lead${r.n === 1 ? '' : 's'} brought in` : r.found ? 'You already have all of them' : 'No leads in that time'); } catch (e) { toast(e.message, 'bad'); } MLF.busy = false; await flushNow().catch(() => { }); if (document.getElementById('mlf')) mlfDraw(); };
ACT['mlf.off'] = () => confirmModal('Disconnect your lead forms?', 'New answers stop coming into Elevate. The leads you have stay, and your forms and ads in Meta are not touched.', 'mlf.off2', {}, 'Disconnect');
ACT['mlf.off2'] = async () => { closeModal(); await hostedCall(() => api('DELETE', '/api/connect/metaforms'), 'Lead forms disconnected'); };
const mlfForId = (id, o) => { const m = mlfSet(); if (!id) m.def = Object.assign({}, m.def, o); else { const x = Object.assign({}, (m.forms || {})[id], o); Object.keys(x).forEach(k => { if (x[k] === undefined) delete x[k]; }); m.forms = Object.assign({}, m.forms, { [id]: x }); } commit(); };
CHG['mlf.spot'] = (v, d) => { const i = String(v).indexOf('|'); MLF.open = d.id; mlfForId(d.id, i < 0 ? (d.id ? { pipe: undefined, stage: undefined } : { pipe: '', stage: '' }) : { pipe: v.slice(0, i), stage: v.slice(i + 1) }); toast('Saved'); };
CHG['mlf.wf'] = (v, d) => { MLF.open = d.id; mlfForId(d.id, { wf: v === 'same' ? undefined : v }); toast('Saved'); };
CHG['mlf.on'] = (on, d) => { mlfForId(d.id, { off: on ? undefined : true }); toast(on ? 'New leads from this form come in' : 'This form is off. Its leads stay in Meta'); mlfDraw(); };
function hostedPixel(c) {
  return c.meta ? `<p class="small muted">Connected to pixel ${esc(c.metaPixel)}. Add a "Send event to Meta" step to any workflow, or send events from a form (its After submit tab).</p><form data-form="h.metaTest" class="row nowrap" style="align-items:flex-end;margin-top:8px"><label class="field grow"><span>Test event code (optional)</span><input name="code" id="f-meta-code" placeholder="TEST12345" autocomplete="off"></label><button class="btn">Send a test</button><button type="button" class="btn danger" data-act="h.metaOff">Disconnect</button></form>`
    : `<ol class="howto"><li>Open <a href="https://business.facebook.com/events_manager2" target="_blank" rel="noopener">Meta Events Manager</a> and pick your pixel.</li><li>Settings, then Conversions API, then <b>Generate access token</b>.</li><li>Paste the pixel ID and the token here.</li></ol>
      <form data-form="h.meta" class="stack tight" style="margin-top:10px"><div class="fgrid">${fld('Pixel ID', 'meta_pixel', '', { req: 1, attrs: 'autocomplete="off" inputmode="numeric"' })}${fld('Access token', 'meta_token', '', { type: 'password', req: 1, attrs: 'autocomplete="off"' })}</div><div><button class="btn primary">Connect Meta</button></div></form>`;
}
FORM['h.meta'] = v => hostedCall(() => api('POST', '/api/secrets', { meta_pixel: v.meta_pixel, meta_token: v.meta_token }), 'Meta connected');
ACT['h.metaOff'] = () => hostedCall(() => api('POST', '/api/secrets', { meta_pixel: '', meta_token: '' }), 'Meta disconnected');
FORM['h.metaTest'] = async v => { try { const r = await api('POST', '/api/connect/meta/test', { code: v.code || '' }); openModal('Meta received the test event', `<p>It carried every detail a real lead can have:</p><ul class="howto" id="meta-sent">${(r.sent || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul>${(r.sent || []).includes('phone') ? '' : '<p class="small muted">No phone number went along, because your business has none under Settings. Your leads\' own numbers are sent.</p>'}<p class="small muted">${v.code ? 'It shows in Events Manager under Test events, as a Lead from your website.' : 'Without a test code it counts as a real Lead. Use the code next time.'}</p>${foot('Done')}`); } catch (e) { toast(e.message, 'bad'); } };
FORM['h.calendly'] = async v => { const me = await hostedCall(() => api('POST', '/api/connect/calendly', { token: v.token }), 'Calendly connected'); if (me && me.config.calendly) calLinks(true); };
// Reads the studio's booking links from Calendly. Straight after connecting, the main link becomes the booking link unless one is already set.
async function calLinks(first) {
  try { const r = await api('GET', '/api/connect/calendly/links'), k = S.settings.calendly || (S.settings.calendly = {});
    k.types = (r.main ? [{ name: 'All my event types', url: r.main }] : []).concat(r.types || []).filter(t => calLinkOk(t.url)).slice(0, 20);
    if (first && !k.url && calLinkOk(r.main)) { k.url = r.main; k.on = true; toast('Booking links now use Calendly'); } else if (!first) toast(k.types.length ? 'Pick a link, then Save' : 'Calendly has no links to show');
    commit(); render(); }
  catch (e) { if (!first) toast(e.message, 'bad'); } }
ACT['h.calLinks'] = () => calLinks(false);
// Composio: the studio's own account for connecting other apps. CMP holds what Composio lists; nothing here is saved in the CRM.
const CMP = { apps: null, tools: {}, find: '', busy: false };
async function cmpLoad() { try { CMP.apps = (await api('GET', '/api/composio/apps' + (CMP.find ? '?search=' + encodeURIComponent(CMP.find) : ''))).apps; CMP.err = ''; } catch (e) { CMP.apps = []; CMP.err = e.message; } }
async function cmpTools(app) { try { CMP.tools[app] = (await api('GET', '/api/composio/tools?app=' + encodeURIComponent(app))).tools; } catch (e) { CMP.tools[app] = []; toast(e.message, 'bad'); } }
const cmpShow = () => { if (V.route === 'connections') render(); };
FORM['h.composio'] = async v => { const me = await hostedCall(() => api('POST', '/api/connect/composio', { key: v.composio_key }), 'Composio connected'); if (me) { CMP.apps = null; if (GCAL_WANT) return ACT['gcal.open'](); cmpLoad().then(cmpShow); } };
ACT['h.composioOff'] = () => confirmModal('Disconnect Composio?', 'Workflow steps that use other apps will stop working, and events from those apps will stop arriving. Your apps stay connected inside Composio.', 'h.composioOff2', {}, 'Disconnect');
ACT['h.composioOff2'] = () => { closeModal(); CMP.apps = null; CMP.tools = {}; hostedCall(() => api('DELETE', '/api/connect/composio'), 'Composio disconnected'); };
/* Microsoft 365 or Outlook.com email. Microsoft does not allow a password sign-in from an app, so it goes through the studio's Composio account. */
function outlookRow() {
  const c = ME.config, own = ME.user.role === 'owner';
  return cnRow('outlook', 'Microsoft 365 email', c.outlook ? (mailBroken() ? 'The last email did not go out' : 'Sending from Outlook') : 'Send and read email with Outlook', c.outlook ? (mailBroken() ? 'warn' : 'ok') : '', c.outlook ? (mailBroken() ? 'Not sending' : 'Connected') : '', !own ? '<p class="small muted">Only the account owner can change this.</p>'
    : c.outlook ? `<p>Emails to clients send from <b>${esc(c.outlookAddr || 'your Outlook mailbox')}</b>, and their replies show up in the project within a few minutes.</p>${mailBroken() ? `<div class="note bad">${esc(mailBroken())}</div>` : ''}<div class="row"><button class="btn sm" data-act="st.testmail">Send me a test</button><button class="btn sm danger" data-act="h.outlookOff">Stop using Outlook</button></div>`
    : c.gmail ? '<p class="small muted">Gmail is connected. Disconnect Gmail first if you want to use Outlook instead.</p>'
    : !c.composio ? `<p>For Microsoft 365, Office 365 and Outlook.com addresses. Microsoft only allows this through a sign-in page, which Composio provides.</p><ol class="howto"><li>Connect <b>Composio</b> first (the row above; it is free).</li><li>Come back here and sign in to Microsoft.</li></ol>`
    : `<p>For Microsoft 365, Office 365 and Outlook.com addresses.</p><ol class="howto"><li>Press <b>Sign in to Microsoft</b> and approve it on Microsoft's page. You come back here after.</li><li>Press <b>Use Outlook for email</b>.</li></ol><div class="row"><button class="btn" data-act="h.outlookLink">Sign in to Microsoft</button><button class="btn primary" data-act="h.outlookOn" id="outlook-on">Use Outlook for email</button></div><p class="small muted" style="margin-top:8px">A work account may need your Microsoft 365 admin to approve Composio the first time.</p>`);
}
ACT['h.outlookLink'] = async () => { try { const r = await api('POST', '/api/composio/link', { app: 'outlook' }); try { sessionStorage.setItem('cn-open', 'outlook'); } catch (e) { /* the row just opens closed */ } location.href = r.to; } catch (e) { toast(e.message, 'bad'); } };
ACT['h.outlookOn'] = () => { try { sessionStorage.setItem('cn-open', 'outlook'); } catch (e) { /* fine */ } return hostedCall(() => api('POST', '/api/connect/outlook'), 'Outlook is now your email'); };
ACT['h.outlookOff'] = () => hostedCall(() => api('DELETE', '/api/connect/outlook'), 'Outlook turned off');
ACT['h.cmpLink'] = async d => { try { const r = await api('POST', '/api/composio/link', { app: d.app }); try { sessionStorage.setItem('cn-open', 'composio'); } catch (e) { /* the row just opens closed */ } location.href = r.to; } catch (e) { toast(e.message, 'bad'); } };
ACT['h.cmpDrop'] = d => confirmModal(d.id === '-' ? `Remove ${d.n}?` : `Disconnect ${d.n}?`, d.id === '-' ? 'Nobody has signed in to it yet.' : `Workflows and bookings that use this ${d.an} account stop using it.`, 'h.cmpDrop2', { id: d.id, slot: d.slot }, d.id === '-' ? 'Remove' : 'Disconnect');
ACT['h.cmpDrop2'] = async d => { closeModal(); try { await api('DELETE', '/api/composio/account/' + encodeURIComponent(d.id) + (d.slot ? '?slot=' + encodeURIComponent(d.slot) : '')); toast('Disconnected'); await cmpFresh(); } catch (e) { toast(e.message, 'bad'); } };
// The names of extra accounts are kept with the studio's settings, which the server just changed: read both again.
const cmpFresh = async () => { await flushNow(); await cmpLoad(); cmpShow(); };
/* A second account of the same app. Its sign-in page opens in a new tab, or its link goes to the person whose account it is, because a browser that is
   already signed in to the first account would connect that one again. */
ACT['h.cmpMore'] = d => openModal(`Add another ${d.an} account`, `<form data-form="h.cmpMore" class="stack"><input type="hidden" name="app" value="${esc(d.app)}"><input type="hidden" name="an" value="${esc(d.an)}">${fld('Whose account is it?', 'name', '', { id: 'cmp-name', req: 1, attrs: 'maxlength="40" placeholder="For example, Sam"', help: 'You pick the account by this name in workflows and event types.' })}<div class="modal-foot"><button type="button" class="btn" data-act="modal.close">Cancel</button><button class="btn primary">Next</button></div></form>`);
const cmpSign = (to, an, name) => openModal(`Sign in to ${an}`, `<div class="stack"><p>Sign in with <b>${esc(name)}</b>. If this browser is already signed in to a different ${esc(an)} account, sign out of it first, or send the link to the person whose account it is. They do not need an Elevate login.</p><label class="field"><span>Sign-in link</span><input class="inp" id="cmp-to" readonly value="${esc(to)}"></label><div class="row"><a class="btn primary" href="${esc(to)}" target="_blank" rel="noopener" id="cmp-go">Sign in here</a><button type="button" class="btn" data-act="copy" data-from="cmp-to">Copy the link</button></div><p class="small muted">When the sign-in is finished, press Done.</p><div class="modal-foot"><button type="button" class="btn primary" data-act="h.cmpDone">Done</button></div></div>`);
FORM['h.cmpMore'] = async v => { try { const r = await api('POST', '/api/composio/link', { app: v.app, name: v.name }); cmpSign(r.to, v.an, v.name); } catch (e) { toast(e.message, 'bad'); } };
ACT['h.cmpAgain'] = async d => { try { const r = await api('POST', '/api/composio/link', { app: d.app, slot: d.slot }), a = (CMP.apps || []).find(x => x.slug === d.app); cmpSign(r.to, a ? a.name : d.app, d.n); } catch (e) { toast(e.message, 'bad'); } };
ACT['h.cmpDone'] = async () => { closeModal(); await cmpFresh(); };
ACT['h.cmpName'] = d => openModal('Name this account', `<form data-form="h.cmpName" class="stack"><input type="hidden" name="app" value="${esc(d.app)}"><input type="hidden" name="slot" value="${esc(d.slot)}">${fld('Name', 'name', d.n === 'Main account' ? '' : d.n, { id: 'cmp-name', req: 1, attrs: 'maxlength="40"' })}<div class="modal-foot"><button type="button" class="btn" data-act="modal.close">Cancel</button><button class="btn primary">Save</button></div></form>`);
FORM['h.cmpName'] = async v => { const n = String(v.name).trim().slice(0, 40); if (!n) return; if (v.slot) { const y = (S.settings.appAccts || []).find(q => q.id === v.slot); if (y) y.name = n; } else (S.settings.appMain = S.settings.appMain || {})[v.app.toLowerCase()] = n; closeModal(); commit(); await flushNow(); await cmpLoad(); cmpShow(); };
FORM['h.cmpFind'] = async v => { CMP.find = String(v.q || '').trim(); CMP.apps = null; render(); await cmpLoad(); cmpShow(); };
CHG['h.cmpRecipe'] = async (on, d, el) => { try { await api('POST', '/api/composio/recipe', { id: d.id, on: !!on }); setMe(await api('GET', '/api/me')); toast(on ? 'Switched on' : 'Switched off'); } catch (e) { el.checked = !on; toast(e.message, 'bad'); } cmpShow(); };
// Claude: whether the owner's Claude app is connected, asked once each time the Integrations page opens fresh.
async function claudeLoad() { if (ME.claude) return; ME.claude = { loading: true }; try { ME.claude = await api('GET', '/api/connect/claude'); } catch (e) { ME.claude = { on: false }; } if (V.route === 'connections' || location.hash === '#connections') render(); }
ACT['h.claudeOff'] = () => confirmModal('Disconnect Claude?', 'Claude will no longer be able to read or change anything in this CRM. You can connect it again any time.', 'h.claudeOff2', {}, 'Disconnect');
ACT['h.claudeOff2'] = async () => { closeModal(); try { const ids = ((ME.claude || {}).list || []).filter(x => x.app === 'Claude').map(x => x.id); if (!ids.length) ME.claude = await api('DELETE', '/api/connect/claude'); for (const id of ids) ME.claude = await api('DELETE', '/api/connect/claude?grant=' + encodeURIComponent(id)); toast('Claude disconnected'); render(); } catch (e) { toast(e.message, 'bad'); } };
ACT['h.aiOff'] = d => confirmModal('Disconnect ' + (d.app || 'this assistant') + '?', 'It will no longer be able to read or change anything in this CRM. You can connect it again any time.', 'h.aiOff2', { id: d.id, app: d.app }, 'Disconnect');
ACT['h.aiOff2'] = async d => { closeModal(); try { ME.claude = await api('DELETE', '/api/connect/claude?grant=' + encodeURIComponent(d.id)); toast((d.app || 'Assistant') + ' disconnected'); render(); } catch (e) { toast(e.message, 'bad'); } };
CHG['h.calWho'] = async (on, d, el) => { try { setMe(await api('POST', '/api/connect/calendly/who', { all: !!on })); toast(on ? "Your whole team's calls now come in" : 'Only calls you host come in'); } catch (e) { if (el) el.checked = !on; toast(e.message, 'bad'); } if (V.route === 'connections') render(); };
ACT['h.calendlyOff'] = () => hostedCall(() => api('DELETE', '/api/connect/calendly'), 'Calendly disconnected');
FORM['h.ai'] = v => hostedCall(() => api('POST', '/api/secrets', { ai_provider: v.ai_provider, ai_key: v.ai_key || '', ai_model: v.ai_model || '' }), 'AI drafting is on');
ACT['h.draftOff'] = () => hostedCall(() => api('POST', '/api/secrets', { ai_provider: '' }), 'AI drafting is off');
async function hostedAi(prompt) { return api('POST', '/api/ai/draft', { prompt }); }

/* A photo for a proposal page: shrunk in the browser to a sensible size, then stored by the server. Returns its address. */
// A logo or a tab icon. Kept as a PNG so a see-through background stays see-through; an icon is fitted into a square.
async function brandUpload(file, square) {
  if (!/^image\//.test(file.type)) throw new Error('Choose an image file (PNG, JPEG, WebP or SVG).');
  const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result || '')); fr.onerror = () => r(''); fr.readAsDataURL(file); });   // read in place: the page may only show images from itself
  const img = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = url; });
  if (!img || !img.naturalWidth) throw new Error('That image could not be opened. Try a PNG.');
  const c = document.createElement('canvas'), w = img.naturalWidth, h = img.naturalHeight;
  if (square) { c.width = c.height = 192; const k = Math.min(192 / w, 192 / h); c.getContext('2d').drawImage(img, (192 - w * k) / 2, (192 - h * k) / 2, w * k, h * k); }
  else { const k = Math.min(1, 720 / w, 320 / h); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); }
  const blob = await new Promise(r => c.toBlob(r, 'image/png')); if (!blob || blob.size >= 1.5e6) throw new Error('That image is too large to store. Try a smaller copy.');
  const r = await fetch('/api/assets', { method: 'POST', headers: { 'Content-Type': 'image/png', 'X-CRM': '1' }, credentials: 'same-origin', body: blob }), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'That image could not be uploaded.'); return j.url;
}
// An image for an email or a signature. Kept small so it opens fast in a mail app; a PNG keeps its see-through background.
async function mailUpload(file) {
  if (!/^image\//.test(file.type)) throw new Error('Choose an image (JPEG, PNG or WebP).');
  const bmp = await createImageBitmap(file).catch(() => null); if (!bmp) throw new Error('That image could not be opened. Try a JPEG or PNG.');
  const png = file.type === 'image/png'; let blob = null;
  for (const [edge, quality] of [[1200, 0.86], [900, 0.8], [640, 0.74]]) { const s = Math.min(1, edge / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s)); const g = c.getContext('2d'); if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(bmp, 0, 0, c.width, c.height); blob = await new Promise(r => c.toBlob(r, png ? 'image/png' : 'image/jpeg', quality)); if (blob && blob.size < 1.2e6) break; }
  if (bmp.close) bmp.close(); if (!blob || blob.size >= 1.5e6) throw new Error('That image is too large to store. Try a smaller copy.');
  const r = await fetch('/api/assets', { method: 'POST', headers: { 'Content-Type': png ? 'image/png' : 'image/jpeg', 'X-CRM': '1' }, credentials: 'same-origin', body: blob }), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'That image could not be uploaded.'); return /^https:/.test(j.url) ? j.url : PORTAL_BASE + j.url;   // an email needs the full address
}
// A studio's own font file. It is sent as it is; the server checks that the bytes really are a font before it keeps them.
async function fontUpload(file) {
  const ext = (/\.(woff2|woff|ttf|otf)$/i.exec(file.name || '') || [])[1]; if (!ext) throw new Error('Choose a font file: .woff2, .woff, .ttf or .otf.');
  if (file.size > 1.5e6) throw new Error('That font file is over 1.5 MB. A .woff2 copy of the same font is much smaller.');
  const r = await fetch('/api/assets', { method: 'POST', headers: { 'Content-Type': 'font/' + ext.toLowerCase(), 'X-CRM': '1' }, credentials: 'same-origin', body: file }), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'That font could not be uploaded.'); return j.url;
}
const seeThrough = bmp => { const c = document.createElement('canvas'), k = Math.min(1, 200 / Math.max(bmp.width, bmp.height)); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k)); const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false; };
async function pbUpload(file) {
  if (!/^image\//.test(file.type)) throw new Error('Choose a photo (JPEG, PNG or WebP).');
  const bmp = await createImageBitmap(file).catch(() => null); if (!bmp) throw new Error('That photo could not be opened. Try a JPEG.');
  // A logo or cut-out with a see-through background is kept as a PNG. As a JPEG the empty parts would turn black.
  const clear = /png|webp|gif|svg/.test(file.type) && seeThrough(bmp); let blob = null; for (const [edge, quality] of clear ? [[2000, 1], [1400, 1], [1000, 1], [700, 1], [480, 1]] : [[2200, 0.86], [1800, 0.8], [1400, 0.74]]) { const s = Math.min(1, edge / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s)); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); blob = await new Promise(r => c.toBlob(r, clear ? 'image/png' : 'image/jpeg', quality)); if (blob && blob.size < 1.5e6) break; }
  if (bmp.close) bmp.close(); if (!blob || blob.size >= 1.6e6) throw new Error('That photo is too detailed to store. Try a smaller copy.');
  const r = await fetch('/api/assets', { method: 'POST', headers: { 'Content-Type': blob.type || 'image/jpeg', 'X-CRM': '1' }, credentials: 'same-origin', body: blob }), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'That photo could not be uploaded.'); return j.url;
}

ACT['bs.look'] = () => { closeModal(); ACT['book.look'](); setTimeout(() => { const s = [...document.querySelectorAll('#lk-main .lk-sec')].find(x => x.querySelector('.lk-match')); if (s) { s.open = true; s.scrollIntoView({ block: 'start' }); } if (SPV && !SPV.emb) ACT['spv.emb']({ v: '1' }); }, 80); };
/* Links and website code for the booking page, or for one event type. */
function hostedBookShare(t) {
  // The button that opens the calendar wears the booking page's own button color.
  const L = bookEm(bookLook(t)), look = L.color ? ` data-style="font:600 16px/1 ${L.font ? `'${L.font}',` : ''}system-ui,sans-serif;padding:14px 22px;border-radius:${L.rad === 'square' ? '4px' : L.rad === 'round' ? '999px' : '12px'};border:0;background:${L.color};color:${L.btnText || bkInk(L.color)};cursor:pointer"` : '';
  const url = PORTAL_BASE + '/book/' + STUDIO_SLUG + (t ? '/' + t.slug : ''), id = t ? t.id : 'all', attrs = `data-booking="${STUDIO_SLUG}"${t ? ` data-type="${t.slug}"` : ''}`;
  const code = `<script src="${PORTAL_BASE}/embed.js" ${attrs}><` + `/script>`, button = `<script src="${PORTAL_BASE}/embed.js" ${attrs} data-button="Book a time"${look}><` + `/script>`, frame = `<iframe src="${url}?embed=1" style="width:100%;height:900px;border:0" title="Book a time"></iframe>`;
  const box = (label, key, val, btn, help) => `<label class="field"><span>${label}</span><textarea readonly id="bs-${key}-${id}" style="min-height:${val.length > 90 ? 62 : 44}px;font:12px/1.4 ui-monospace,monospace">${esc(val)}</textarea>${help ? `<small>${help}</small>` : ''}</label><div class="row"><button type="button" class="btn sm" data-act="copy" data-from="bs-${key}-${id}">${btn}</button></div>`;
  return `<div class="stack tight"><div class="note"><span>Colors, see-through background, spacing and layout are set in one place, and change on your website when you save. <button type="button" class="btn sm" data-act="bs.look">Design it</button></span></div>${box('Link', 'link', url, 'Copy link', 'Send it in an email or a text, or put it in your Instagram bio. Add ?name=Sam&email=sam@example.com to fill those in for someone.')}
    ${box('On a page of your website', 'code', code, 'Copy website code', 'Paste this where the calendar should appear. It fits its height by itself, works on phones, and passes ad tracking through.')}
    ${box('As a button that opens the calendar', 'button', button, 'Copy button code', 'Paste this where the button should appear. Change "Book a time" to any words you like.')}
    <details class="small"><summary>For site builders that do not allow scripts</summary><div class="stack tight" style="margin-top:10px">${box('Plain frame', 'frame', frame, 'Copy frame code', 'Set the height yourself.')}</div></details>
    <div class="row"><a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">Open the live page</a></div></div>`;
}

/* ---------- settings: payments, email, integrations, account ---------- */
function hostedSettingsCards() {
  if (ME.user.role !== 'owner') return `<!--s:payments--><div class="card"><div class="card-head"><h2>Payments, email and connected apps</h2></div><p class="small muted">Only the account owner can change these.</p></div>` + accountCard();
  const c = ME.config, s = S.settings, hookUrl = `${PORTAL_BASE}/api/stripe/webhook/${STUDIO_ID}`, cal = ME.calendar;
  return `
    <!--s:payments--><div class="card"><div class="card-head"><h2>Card payments</h2>${pill(c.stripe ? 'Stripe connected' : c.test ? 'Test mode' : 'Not set up', c.stripe ? 'good' : 'warn')}</div>
      <p class="small" style="margin-bottom:10px">${c.stripe ? 'Clients pay by card from their portal. Money goes straight to your Stripe account and the invoice is marked paid automatically.' : 'Connect your Stripe account so clients can pay by card from their portal. Money goes straight to you.'}</p>
      ${c.stripe ? '' : `<ol class="howto" id="stripe-how">
          <li><b>Open Stripe.</b> <a href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noopener">Open your Stripe keys page</a> and sign in. No Stripe account yet? <a href="https://dashboard.stripe.com/register" target="_blank" rel="noopener">Create one</a> first. It is free to open and asks for your bank details so it can pay you.</li>
          <li><b>Check you are in live mode.</b> If the page says sandbox or test mode, switch it to live.</li>
          <li><b>Create a new secret key.</b> Press <b>Create secret key</b>. Do not look for a key to reveal: Stripe does not show old ones, so you always make a new one for Elevate. When Stripe asks how you will use it, choose <b>Building your own integration</b>. Stripe may send you a code to confirm it is you.</li>
          <li><b>Give it permissions.</b> Choose <b>Full access (except sensitive permissions)</b>. It lets Elevate take payments, and it cannot send money out of your account.<details class="small muted" style="margin-top:4px" id="stripe-make"><summary>I want to pick the permissions myself</summary>Choose custom permissions and set these five to <b>Write</b>: Checkout Sessions, PaymentIntents, SetupIntents, Customers and PaymentMethods. If a payment is refused later, the message names the permission to add.</details></li>
          <li><b>Name it Elevate and press Create key.</b> Copy it right away. Stripe shows it only once. If you lose it, make a new one.</li>
          <li><b>Paste it below</b> and press Save. Clients can then pay by card.</li>
        </ol>`}
      <form data-form="h.stripe" class="stack">${fld(c.stripe ? 'Replace your Stripe key' : 'Paste your Stripe key here', 'stripe_key', '', { type: 'password', attrs: 'autocomplete="off" placeholder="' + (c.stripe ? 'Saved. Paste a new key to replace it' : 'rk_live_… or sk_live_…') + '"', help: 'Kept locked and never shown again. Do not send this key to anyone or paste it into a chat.' })}
        <details class="more-fields"><summary>Extra options</summary><div class="stack" style="margin-top:10px"><p class="small muted">You can skip these. Payments work without them.</p>
        ${fld('Backup signal from Stripe', 'stripe_wh', '', { type: 'password', attrs: 'autocomplete="off" placeholder="' + (c.stripeWebhook ? 'Saved' : 'whsec_…') + '"', help: 'Optional. Elevate already checks each payment itself. For a second check, add a webhook in Stripe for the event checkout.session.completed, pointed at ' + hookUrl + ', and paste its signing secret here.' })}</div></details>
        <div class="row"><button class="btn primary">Save</button>${c.stripe ? '<button type="button" class="btn danger" data-act="h.secretClear" data-k="stripe_key">Disconnect Stripe</button>' : ''}</div></form>
      ${c.stripe ? stripeMore(c, hookUrl) : ''}
      <details class="more-fields" id="pay-more" style="margin-top:14px" ${c.paypal || c.square || s.payments.link || s.payments.wise || s.payments.bank || c.test ? 'open' : ''}><summary>Other ways to get paid, and test payments</summary><div class="stack" style="margin-top:10px">
      <details style="margin-top:14px"><summary><b>PayPal</b> ${c.paypal ? pill('Connected', 'good') : ''}</summary>${payTakes('paypal') ? '' : `<p class="note small" id="no-paypal" style="margin-top:10px">PayPal does not take ${esc(curNow())}, so its button is not shown to clients.</p>`}<form data-form="h.paypal" class="stack" style="margin-top:10px">${fld('PayPal client ID', 'paypal_id', '', { attrs: 'autocomplete="off" placeholder="' + (c.paypal ? 'Saved' : 'From developer.paypal.com, Apps and Credentials') + '"' })}${fld('PayPal secret', 'paypal_secret', '', { type: 'password', attrs: 'autocomplete="off" placeholder="' + (c.paypal ? 'Saved' : '') + '"' })}${chk('These are sandbox (test) keys', 'paypal_sandbox', c.paypalSandbox)}<div class="row"><button class="btn primary">Save PayPal</button>${c.paypal ? '<button type="button" class="btn danger" data-act="h.secretClear" data-k="paypal_id">Disconnect</button>' : ''}</div></form></details>
      <details style="margin-top:10px"><summary><b>Square</b> ${c.square ? pill('Connected', 'good') : ''}</summary>${payTakes('square') ? '' : `<p class="note small" id="no-square" style="margin-top:10px">Square does not take ${esc(curNow())}, so its button is not shown to clients.</p>`}<form data-form="h.square" class="stack" style="margin-top:10px">${fld('Square access token', 'square_token', '', { type: 'password', attrs: 'autocomplete="off" placeholder="' + (c.square ? 'Saved' : 'From developer.squareup.com') + '"' })}${fld('Square location ID', 'square_location', '', { attrs: 'autocomplete="off" placeholder="' + (c.square ? 'Saved' : '') + '"' })}${chk('These are sandbox (test) keys', 'square_sandbox', c.squareSandbox)}<div class="row"><button class="btn primary">Save Square</button>${c.square ? '<button type="button" class="btn danger" data-act="h.secretClear" data-k="square_token">Disconnect</button>' : ''}</div></form></details>
      <p class="small muted" style="margin-top:10px">Autopay (saving a card and charging later installments automatically) works through Stripe. PayPal and Square take one payment at a time.</p>
      <details style="margin-top:10px" id="pay-wise" ${s.payments.wise ? 'open' : ''}><summary><b>Wise</b> ${s.payments.wise ? pill('On', 'good') : ''}</summary><form data-form="set.wise" class="stack" style="margin-top:10px">${fld('Your Wise payment link', 'wise', s.payments.wise || '', { id: 'pay-wise-link', attrs: 'placeholder="https://wise.com/pay/business/yourname" autocomplete="off"', help: `In Wise, open Payments, then Quick Pay, and copy your link. Clients see "Pay with Wise" with the amount and ${esc(s.currency || 'USD')} already filled in, and they pay from their own currency.` })}<p class="small muted">Wise does not tell Elevate when the money lands. Your client presses "I have sent it", you get a task to check, and you record the payment.</p><div class="row"><button class="btn primary">Save</button></div></form></details>
      <details style="margin-top:10px" id="pay-bank" ${s.payments.bank ? 'open' : ''}><summary><b>Zelle, Venmo, check or bank transfer</b> ${s.payments.bank ? pill('On', 'good') : ''}</summary><form data-form="set.bank" class="stack" style="margin-top:10px">${area('How clients pay you without a card', 'bank', s.payments.bank || '', { h: 90, id: 'pay-bank-text', help: 'Type it the way you want clients to see it. It shows on their invoice, with the invoice number to use as the reference. Leave it empty to turn this off.' })}<div class="row"><button class="btn primary">Save</button></div></form></details>
      <form data-form="set.pay" class="stack" style="margin-top:4px">${fld('Other payment link (optional)', 'link', s.payments.link || '', { attrs: 'placeholder="https://"', help: 'Any other link shown as a second way to pay, such as Venmo.' })}<div><button class="btn">Save link</button></div></form>
      ${c.stripe ? '' : `<label class="check" style="margin-top:4px"><input type="checkbox" data-chg="h.testpay" ${c.test ? 'checked' : ''}><span>Allow test payments <span class="muted">(a test card button so you can try the flow; turn off before real clients use it)</span></span></label>`}
      </div></details>
      ${c.stripe ? `<div class="stack tight" style="margin-top:14px"><label class="check"><input type="checkbox" data-chg="set.payopt" data-k="later" ${s.payments.later ? 'checked' : ''}><span><b>Tell clients they can pay over time</b> <span class="muted">Adds one line to the pay screen. First switch on Affirm, Klarna or Afterpay in Stripe (Settings, then Payment methods). Stripe pays you in full up front and charges you a higher fee on those payments. Clients see the choice on Stripe's checkout when their payment qualifies, and not when they tick automatic payments.</span></span></label></div>` : ''}${tipSettings(c)}</div>
    <!--s:email--><div class="card"><div class="card-head"><h2>Connect Gmail</h2>${c.gmail && mailBroken() ? pill('Not sending', 'bad') : pill(c.gmail ? 'Connected' : 'Not connected', c.gmail ? 'good' : 'warn')}</div>${c.gmail && mailBroken() ? `<div class="note bad" style="margin-bottom:10px">The last email did not go out. ${esc(mailBroken())}</div>` : ''}
      ${c.gmail ? `<p>Emails send from <b>${esc(c.gmailUser)}</b>. When a client replies, the email appears in that project's Messages tab.${c.mailAt ? ` <span class="muted">Last checked ${esc(fmtDT(c.mailAt))}.</span>` : ''}</p>
        ${c.mailNote ? `<div class="note" style="margin-top:8px;border-color:var(--warn);color:var(--warn)">${esc(c.mailNote)}</div>` : ''}
        <div class="row" style="margin-top:12px"><button class="btn" data-act="st.testmail">Send me a test</button><button class="btn" data-act="h.mailCheck">Check for replies now</button><button class="btn danger" data-act="h.gmailOff">Disconnect Gmail</button></div>`
      : `<p style="margin-bottom:10px">Send from your own Gmail address. Client replies show up here. Takes about 5 minutes.</p>
        <ol class="howto" id="gmail-how">
          <li><b>Turn on 2-Step Verification.</b> <a href="https://myaccount.google.com/signinoptions/two-step-verification" target="_blank" rel="noopener">Open Google's 2-Step page</a>. If it says On, go to step 2. If it says Off, turn it on. Google asks for your phone number.</li>
          <li><b>Make a password just for Elevate.</b> <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">Open Google's app passwords page</a>. Type Elevate as the name and press Create.</li>
          <li><b>Copy the 16 letters</b> Google shows you.</li>
          <li><b>Paste them below</b> with your Gmail address and press Connect Gmail.</li>
        </ol>
        <form data-form="h.gmail" class="stack" style="margin-top:12px"><div class="fgrid">${fld('Your Gmail address', 'gmail_user', '', { type: 'email', req: 1, attrs: 'autocomplete="off"' })}${fld('The 16 letters from Google', 'gmail_pass', '', { type: 'password', req: 1, attrs: 'autocomplete="off"' })}</div>
          <div><button class="btn primary">Connect Gmail</button></div></form>
        <p class="small muted" style="margin-top:10px">This is not your normal Gmail password. It only lets Elevate send and read mail, and you can remove it in Google at any time.</p>
        <p class="small muted">Google says "not available for your account"? 2-Step Verification is still off. Do step 1 again. Use a work Google account? Your admin may need to allow app passwords.</p>`}</div>
    <!--s:email--><div class="card"><div class="card-head"><h2>Notifications</h2></div>
      <p class="small muted" style="margin-bottom:8px">How should Elevate tell you?</p>
      <div class="stack tight" id="alert-how" style="margin-bottom:14px"><label class="check"><input type="checkbox" data-chg="h.alertHow" data-k="byEmail" ${(s.alerts || {}).byEmail !== false ? 'checked' : ''}><span><b>By email</b>, to ${esc(s.studio.email || 'your studio address')}${c.email ? '' : '. Starts once email is connected'}</span></label><label class="check"><input type="checkbox" data-chg="h.alertHow" data-k="byPush" ${(s.alerts || {}).byPush !== false ? 'checked' : ''}><span><b>On my devices</b>, as a notification. Each phone or computer is switched on below</span></label></div>
      <p class="small muted" style="margin-bottom:8px">Tell me when:</p>
      <div class="stack tight">${[['inquiry', 'A new lead arrives'], ['booked', 'Someone books a call'], ['signed', 'A contract is signed'], ['paid', 'A payment is received'], ['message', 'A client sends a message'], ['task', 'A task reminder is due'], ['brief', 'Each morning: a short briefing on what is new and what needs you']].map(([k, l]) => `<label class="check"><input type="checkbox" data-chg="h.alert" data-k="${k}" ${(s.alerts || {})[k] !== false ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      ${typeof pushCard === 'function' ? pushCard() : ''}</div>
    ${c.gmail ? '' : `<!--s:email--><div class="card"><div class="card-head"><h2>Or send from your own domain (advanced)</h2>${pill(c.email ? 'On' : 'Not set up', c.email ? 'good' : 'warn')}</div>
      <p class="small" style="margin-bottom:10px">${c.email ? `Emails go out from ${esc(c.fromEmail)}. Replies come to ${esc(s.studio.email)}. Workflow emails send automatically unless a step requires your approval.` : 'Until this is set up, emails are saved on each client\'s timeline but not delivered.'}</p>
      <form data-form="h.email" class="stack">${fld('Resend API key', 'resend_key', '', { type: 'password', attrs: 'autocomplete="off" placeholder="' + (c.email ? 'Saved. Paste a new key to replace it' : 're_…') + '"', help: 'From resend.com after you verify your domain there.' })}${fld('Send from this address', 'from_email', c.fromEmail || '', { type: 'email', help: 'Must be on the domain you verified, for example hello@yourstudio.com.' })}
        <div class="row"><button class="btn primary">Save</button>${c.email ? '<button type="button" class="btn danger" data-act="h.secretClear" data-k="resend_key">Turn off</button>' : ''}</div></form>
      </div>`}
    <!--s:email--><div class="card"><div class="card-head"><h2>Payment reminders</h2></div>
      ${reminderForm(s.reminders)}</div>
    <!--s:calendar--><div class="card"><div class="card-head"><h2>Add the CRM to your calendar</h2></div>
      <p class="small muted" style="margin-bottom:12px">Pick the calendar you use. Your CRM dates appear there and update automatically.</p>
      <div class="row">${(() => { const web = cal.feedUrl.replace(/^https?:/, 'webcal:'); return `<a class="btn" target="_blank" rel="noopener" href="https://calendar.google.com/calendar/render?cid=${encodeURIComponent(web)}">Google Calendar</a><a class="btn" href="${esc(web)}">Apple Calendar</a><button type="button" class="btn" data-act="cal.outlook">Outlook</button>`; })()}</div>
      <h4 style="margin:16px 0 6px">What to show</h4>
      <div class="stack tight">${[['weddings', 'Event dates'], ['calls', 'Booked calls and sessions'], ['due', 'Delivery deadlines'], ['tasks', 'Tasks (a task with a reminder shows at its reminder time)']].map(([k, l]) => `<label class="check"><input type="checkbox" data-chg="h.calshow" data-k="${k}" ${(k === 'tasks' ? (s.calFeed || {})[k] === true : (s.calFeed || {})[k] !== false) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      <p class="small muted" style="margin-top:10px">Each calendar app refreshes on its own schedule. Google can take a few hours to show a change.</p></div>
    <!--s:calendar--><div class="card"><div class="card-head"><h2>Calendar sync</h2>${s.availability.gcalOn ? pill('Both ways', 'good') : pill(cal.connected ? 'Busy times' : 'Not connected', cal.connected ? 'good' : '')}</div>${s.availability.gcalOn ? '<div class="note good" style="margin-bottom:12px">Google Calendar is connected both ways, so you do not need either of these.</div>' : `<div class="note" style="margin-bottom:12px"><span><b>Using Google?</b> Connect it both ways with one sign-in. <button type="button" class="btn sm primary" data-act="gcal.open">Connect Google Calendar</button></span></div>`}
      <label class="field"><span>1. Show CRM dates in your calendar</span><input readonly id="cal-feed" value="${esc(cal.feedUrl)}"><small>Events, calls, sessions and delivery deadlines. In Google Calendar: Other calendars, +, From URL. In Apple Calendar: File, New Calendar Subscription.</small></label>
      <div class="row" style="margin:6px 0 14px"><button class="btn sm" data-act="copy" data-from="cal-feed">Copy address</button></div>
      <form data-form="h.cal" class="stack">${fld('2. Block times you are busy elsewhere', 'ics_in', '', { attrs: 'placeholder="' + (cal.connected ? 'Saved. Paste a new address to replace it' : 'Your calendar\'s private iCal address (https://…)') + '"', help: 'For Apple, Outlook and others. Google often hides this address on work accounts, so connect Google with the button above instead.' })}
        <div class="row"><button class="btn primary">Save</button>${cal.connected ? '<button type="button" class="btn danger" data-act="h.secretClear" data-k="ics_in">Disconnect</button>' : ''}</div></form>
      <p class="small muted" style="margin-top:10px">${cal.connected ? `Last checked ${cal.lastSync ? esc(fmtDT(cal.lastSync)) : 'not yet'}: ${esc(cal.note || '')}. ` : ''}Your busy times are read every 10 minutes. Google decides how often it refreshes a subscribed calendar, which can take several hours.</p></div>
    <!--s:team-->${teamCard()}${rolesCard()}
    ${accountCard()}`;
}
function accountCard() {
  const own = ME.user.role === 'owner';
  return `<!--s:team--><div class="card"><div class="card-head"><h2>Businesses and your login</h2></div>
    <div class="list">${ME.brands.map(b => `<div class="item"><div class="grow"><b>${esc(b.name)}</b><div class="small muted">${esc({ owner: 'Owner', manager: 'Manager', crew: 'Crew' }[b.role] || b.role)}</div></div>${b.id === STUDIO_ID ? pill('Open now', 'good') : `<button class="btn sm" data-act="h.switch" data-id="${esc(b.id)}">Switch</button>`}</div>`).join('')}</div>
    ${own ? `<form data-form="h.brandAdd" class="row nowrap" style="margin-top:10px;align-items:flex-end"><label class="field grow"><span>Add another business</span><input name="name" id="brand-name-new" placeholder="Name of the business" required></label><button class="btn">Add business</button></form><p class="small muted" style="margin-top:6px">Each business has its own clients, templates, forms, payment and email settings.</p>` : ''}
    <div class="row" style="margin-top:16px"><span class="small muted">Signed in as ${esc(ME.user.email)}</span><span class="grow"></span><button type="button" class="btn" data-act="set.tab" data-s="security">Password and 2-step sign-in</button><button type="button" class="btn" data-act="h.logout">Log out</button></div></div>` + securityCard();
}
async function hostedCall(fn, okText) { try { const me = await fn(); setMe(me); if (okText) toast(okText); render(); return me; } catch (e) { toast(e.message, 'bad'); return null; } }
// More than one Stripe account. The first is where clients pay unless another is picked for them, on the proposal or the invoice.
function stripeMore(c, hookUrl) {
  const l = c.stripeAccts || [];
  return `<div class="cn-sub" id="stripe-accts"><b>Stripe accounts</b><p class="small muted" style="margin:4px 0 8px">${l.length ? 'When you send a proposal or an invoice, you pick which account that client pays into. The first one is used if you do not pick.' : 'Do you have more than one Stripe account? Add the others here, then pick one for each client.'}</p>
    ${l.map(a => `<div class="cn-ac"><span class="grow">${esc(a.name)}${a.id ? '' : ' <span class="muted">(used by default)</span>'}</span><button type="button" class="linkbtn small" data-act="h.stEdit" data-id="${esc(a.id)}">${a.id ? 'Change' : 'Rename'}</button>${a.id ? `<button type="button" class="linkbtn small bad" data-act="h.stOff" data-id="${esc(a.id)}">Disconnect</button>` : ''}</div>`).join('')}
    <button type="button" class="btn sm" data-act="h.stEdit" data-id="new" id="stripe-add" style="margin-top:8px">+ Add another Stripe account</button></div>`; }
ACT['h.stEdit'] = d => { const isNew = d.id === 'new', main = !d.id, a = isNew ? {} : (ME.config.stripeAccts || []).find(x => x.id === d.id) || {}, hook = `${PORTAL_BASE}/api/stripe/webhook/${STUDIO_ID}`;
  openModal(isNew ? 'Add a Stripe account' : main ? 'Name this account' : 'Change ' + a.name, `<form data-form="h.stSave" class="stack"><input type="hidden" name="id" value="${isNew ? '' : main ? 'main' : esc(a.id)}">${fld('Name', 'name', a.name && a.name !== 'Main account' ? a.name : '', { id: 'st-name', req: 1, attrs: 'maxlength="40" placeholder="For example, Coaching"', help: 'Only your team sees this.' })}
    ${main && !isNew ? '' : `${isNew ? '<p class="small muted">Sign in to that account in Stripe, open API keys, and make a new secret key the same way you did for the first one.</p>' : ''}${fld(isNew ? 'Secret key of that account' : 'New secret key (optional)', 'key', '', { id: 'st-key', type: 'password', attrs: `autocomplete="off" placeholder="${isNew ? 'rk_live_… or sk_live_…' : 'Saved. Paste a new key to replace it'}"`, help: 'Kept locked and never shown again. Do not paste it into a chat.' })}<details class="more-fields"><summary>Extra options</summary><div class="stack" style="margin-top:10px">${fld('Backup signal from Stripe', 'wh', '', { id: 'st-wh', type: 'password', attrs: `autocomplete="off" placeholder="${a.wh ? 'Saved' : 'whsec_…'}"`, help: 'Optional. A webhook in that account for checkout.session.completed, pointed at ' + hook + '.' })}</div></details>`}
    <div class="modal-foot"><button type="button" class="btn" data-act="modal.close">Cancel</button><button class="btn primary">Save</button></div></form>`); };
FORM['h.stSave'] = async v => { const me = await hostedCall(() => api('POST', '/api/connect/stripe', { id: v.id, name: v.name, key: v.key, wh: v.wh }), v.id ? 'Saved' : 'Stripe account added'); if (me) closeModal(); };
ACT['h.stOff'] = d => { const a = (ME.config.stripeAccts || []).find(x => x.id === d.id) || {}, n = S.projects.filter(p => p.stripeAcct === d.id && p.autopay && p.autopay.on).length; confirmModal(`Disconnect ${a.name}?`, `Clients who pay into it will pay into your first account instead.${n ? ` ${n} client${n === 1 ? ' has a card' : 's have cards'} saved in it, and those automatic payments stop.` : ''} Money already paid is not affected.`, 'h.stOff2', { id: d.id }, 'Disconnect'); };
ACT['h.stOff2'] = d => { closeModal(); return hostedCall(() => api('POST', '/api/connect/stripe', { id: d.id, off: true }), 'Disconnected'); };
FORM['h.stripe'] = v => { const b = {}; if (v.stripe_key) b.stripe_key = v.stripe_key; if (v.stripe_wh) b.stripe_wh = v.stripe_wh; if (!Object.keys(b).length) return toast('Paste a key first.', 'bad'); hostedCall(() => api('POST', '/api/secrets', b), 'Card payment settings saved'); };
FORM['h.gmail'] = v => hostedCall(() => api('POST', '/api/secrets', { gmail_user: v.gmail_user, gmail_pass: v.gmail_pass }), 'Gmail connected').then(() => flush());
ACT['h.gmailOff'] = () => confirmModal('Disconnect Gmail?', 'Emails will stop sending from your Gmail address and replies will stop appearing in the CRM. Nothing in your Gmail changes.', 'h.gmailOff2', {}, 'Disconnect');
ACT['h.gmailOff2'] = () => { closeModal(); hostedCall(() => api('POST', '/api/secrets', { gmail_off: true }), 'Gmail disconnected').then(() => flush()); };
ACT['h.mailCheck'] = async () => { await hostedCall(() => api('POST', '/api/mail/check', {}), 'Checked'); await flush(); };
CHG['h.alertHow'] = (v, d) => { if (d.k !== 'byEmail' && d.k !== 'byPush') return; S.settings.alerts = Object.assign({ on: true }, S.settings.alerts); if (v) delete S.settings.alerts[d.k]; else S.settings.alerts[d.k] = false; commit(); };
CHG['h.alert'] = (v, d) => { S.settings.alerts = Object.assign({ on: true }, S.settings.alerts); S.settings.alerts[d.k] = !!v; commit(); };
CHG['h.calshow'] = (v, d) => { S.settings.calFeed = Object.assign({}, S.settings.calFeed); S.settings.calFeed[d.k] = !!v; commit(); };
FORM['h.email'] = v => { const b = { from_email: v.from_email }; if (v.resend_key) b.resend_key = v.resend_key; hostedCall(() => api('POST', '/api/secrets', b), 'Email settings saved').then(() => flush()); };
ACT['h.secretClear'] = d => hostedCall(() => api('POST', '/api/secrets', { [d.k]: '' }), 'Disconnected').then(() => flush());
CHG['h.testpay'] = on => hostedCall(() => api('POST', '/api/secrets', { test_pay: !!on }), on ? 'Test payments on' : 'Test payments off');
FORM['h.hookAdd'] = v => hostedCall(() => api('POST', '/api/hooks', { url: v.url }), 'Webhook added');
ACT['h.hookDel'] = d => hostedCall(() => api('DELETE', '/api/hooks/' + encodeURIComponent(d.id)), 'Webhook removed');
ACT['h.hookTest'] = async d => { const me = await hostedCall(() => api('POST', '/api/hooks/' + encodeURIComponent(d.id) + '/test', {})); if (me) toast(me.testStatus >= 200 && me.testStatus < 300 ? 'Test delivered' : 'The address did not accept the test' + (me.testStatus ? ' (HTTP ' + me.testStatus + ')' : ''), me.testStatus >= 200 && me.testStatus < 300 ? '' : 'bad'); };
FORM['h.keyAdd'] = async v => { const me = await hostedCall(() => api('POST', '/api/keys', { label: v.label })); if (me && me.newKey) openModal('Your new API key', `<p class="small" style="margin-bottom:8px">Copy it now. For your security it is not shown again.</p><input class="inp" id="new-key" readonly value="${esc(me.newKey)}" style="font-family:ui-monospace,monospace"><div class="modal-foot"><button class="btn primary" data-act="copy" data-from="new-key">Copy key</button></div>`, { noFocus: true }); };
ACT['h.keyDel'] = d => hostedCall(() => api('DELETE', '/api/keys/' + encodeURIComponent(d.id)), 'Key deleted');
ACT['h.logout'] = async () => { try { await flushNow(); await api('POST', '/api/logout', {}); } catch (e) { } location.href = '/login'; };
FORM['h.paypal'] = v => { const b = { paypal_sandbox: !!v.paypal_sandbox }; if (v.paypal_id) b.paypal_id = v.paypal_id; if (v.paypal_secret) b.paypal_secret = v.paypal_secret; hostedCall(() => api('POST', '/api/secrets', b), 'PayPal settings saved'); };
FORM['h.square'] = v => { const b = { square_sandbox: !!v.square_sandbox }; if (v.square_token) b.square_token = v.square_token; if (v.square_location) b.square_location = v.square_location; hostedCall(() => api('POST', '/api/secrets', b), 'Square settings saved'); };
FORM['h.cal'] = v => { if (!v.ics_in) return toast('Paste your calendar address first.', 'bad'); hostedCall(() => api('POST', '/api/secrets', { ics_in: v.ics_in }), 'Calendar connected').then(() => flush()); };
/* ---------- team logins and roles ---------- */
const ROLE_PAGES = () => NAV.filter(g => g[0] !== 'tools' && g[0] !== 'clients').map(g => [g[0], g[0] === 'setup' ? 'Tools and Setup' : g[0] === 'pipeline' ? 'Pipeline and Clients' : g[1]]);
// A third entry marks a sales role: it starts on "only their own leads", with every extra switched on.
const ROLE_PRESETS = [['Assistant', ['home', 'pipeline', 'calendar', 'messages', 'hub']], ['Closer', ['home', 'pipeline', 'calendar', 'messages', 'money', 'hub'], 'own'], ['Setter', ['home', 'pipeline', 'messages', 'hub'], 'own']];
// Which leads a role sees, and the three extras that go with "only their own". Each extra is on unless the owner unticks it. The server enforces all of it (seeFor in src/ctx-extra.js).
const ROLE_OWN = [['unowned', 'Also leads with no owner yet'], ['reassign', 'Can give a lead to someone else'], ['calendar', 'Sees everyone on the calendar']];
const roleLeads = (r, i) => `<div class="role-leads"><label class="field"><span>Leads they see</span><select class="inp" data-chg="h.roleLeads" data-i="${i}" id="role-leads-${i}">${opts([['', 'Every lead'], ['own', 'Only their own leads']], r.leads === 'own' ? 'own' : '')}</select></label>${r.leads === 'own' ? `<div class="role-own">${ROLE_OWN.map(x => `<label class="check"><input type="checkbox" data-chg="h.roleOwn" data-i="${i}" data-k="${x[0]}" ${r[x[0]] !== false ? 'checked' : ''}><span>${x[1]}</span></label>`).join('')}</div><p class="small muted">A lead is theirs when they are its owner. They see its emails, texts, tasks and documents, and nothing from anyone else's leads. Untick Numbers above to hide prices and payments too. A role kept to its own leads cannot open Tools and Setup.</p>` : ''}</div>`;
const rolesNow = () => (S.settings.roles = S.settings.roles || []);
const roleName = r => ({ owner: 'Owner', manager: 'Manager', crew: 'Crew' }[r] || (rolesNow().find(x => 'role:' + x.id === r) || { name: 'Role removed' }).name);
// The ready-made roles are offered before they exist. Picking one makes it, so nobody has to find the Roles card first.
const rolesToMake = () => ROLE_PRESETS.map((p, k) => [p, k]).filter(([p]) => !rolesNow().some(r => r.name.toLowerCase() === p[0].toLowerCase())).map(([p, k]) => ['new:' + k, `${p[0]}: ${ROLE_PAGES().filter(x => p[1].includes(x[0])).map(x => x[1]).join(', ')}${p[2] === 'own' ? ', own leads only' : ''}`]);
async function roleMade(v) { const k = /^new:(\d)$/.exec(v || ''); if (!k) return v; const n = rolesNow().length; ACT['h.roleAdd']({ k: k[1] }); if (rolesNow().length === n) return ''; const id = rolesNow()[n].id; await flushNow(); return 'role:' + id; }
/* A crew login shows the jobs of the person on the Team list with the same email. Inviting someone fills that in, so their first look is never an empty page. */
function crewLink(email, name) {
  email = String(email || '').trim().toLowerCase(); if (!email) return; const l = S.settings.team = S.settings.team || [], low = s => String(s || '').trim().toLowerCase(); if (l.some(t => low(t.email) === email)) return;
  const same = name && l.filter(t => low(t.name) === low(name) && !t.email); if (same && same.length === 1) same[0].email = email; else l.push({ id: uid('tm'), name: name || email.split('@')[0], role: 'Crew', email }); commit();
}
const crewLoose = () => (ME.team || []).filter(t => t.role === 'crew' && !(S.settings.team || []).some(x => String(x.email || '').trim().toLowerCase() === String(t.email || '').toLowerCase()));
ACT['h.crewLink'] = d => { const t = (ME.team || []).find(x => x.id === d.id); if (t) { crewLink(t.email, t.name); toast(`${t.name || t.email} is linked. Jobs you put them on show in their login.`); } };
const roleChoices = () => [['crew', 'Crew: only their assigned projects, no prices'], ['manager', 'Manager: everything except keys, team and brands']].concat(rolesNow().map(r => ['role:' + r.id, r.name + ': ' + (ROLE_PAGES().filter(p => r.pages.includes(p[0])).map(p => p[1]).join(', ') || 'Home only') + (r.leads === 'own' ? ', own leads only' : '')]));
function teamCard() {
  return `<div class="card" id="team-card"><div class="card-head"><h2>People who can sign in</h2></div><p class="small muted" style="margin-bottom:8px">Each person gets their own login and sees only what their role allows. Invite someone with the form below.</p>
    <div class="list">${ME.team.map(t => `<div class="item"><div class="grow"><b>${esc(t.name || t.email)}</b><div class="small muted">${esc(t.email)}</div></div>${t.role === 'owner' ? pill('Owner', 'accent') : `<select class="inp sm" data-chg="h.teamRole" data-id="${esc(t.id)}" aria-label="Role for ${esc(t.name || t.email)}" style="max-width:190px">${opts(roleChoices().concat(rolesToMake()).map(c => [c[0], c[1].split(':')[0]]), t.role)}</select><button class="btn sm ghost" data-act="h.teamInvite" data-id="${esc(t.id)}">New invite link</button><button class="btn sm ghost" data-act="h.teamDel" data-id="${esc(t.id)}" aria-label="Remove login">✕</button>`}</div>`).join('')}</div>
    ${crewLoose().map(t => `<div class="note warn dr-row" style="margin-top:10px"><span class="grow"><b>${esc(t.name || t.email)}</b> can sign in but sees no jobs, because the login is not linked to your Team list.</span><button type="button" class="btn sm" data-act="h.crewLink" data-id="${esc(t.id)}">Link it</button></div>`).join('')}
    <form data-form="h.teamAdd" class="fgrid" style="margin-top:12px">${fld('Name', 'name', '', { req: 1, id: 'team-name' })}${fld('Email', 'email', '', { type: 'email', req: 1, id: 'team-email' })}${sel('Role', 'role', roleChoices().concat(rolesToMake()), 'crew', { full: 1, id: 'team-role' })}<div class="full"><button class="btn primary">Invite</button></div></form>
    <p class="small muted" style="margin-top:8px">They get a link to choose their own password. You never see it.</p></div>`;
}
function rolesCard() {
  return `<div class="card" id="roles-card"><div class="card-head"><h2>Roles</h2></div><p class="small muted" style="margin-bottom:10px">A role is a manager who only gets the parts of the menu you tick. Without Numbers they see no invoices, payments or expenses. Without Setup they cannot change templates, workflows or settings. A sales role can also be kept to its own leads.</p>
    ${rolesNow().map((r, i) => `<div class="role-row" data-i="${i}"><input class="inp" value="${esc(r.name)}" data-chg="h.roleName" data-i="${i}" aria-label="Role name" maxlength="40"><div class="role-pages">${ROLE_PAGES().map(p => `<label class="check"><input type="checkbox" data-chg="h.rolePage" data-i="${i}" data-p="${p[0]}" ${r.pages.includes(p[0]) && !(p[0] === 'setup' && r.leads === 'own') ? 'checked' : ''} ${p[0] === 'home' || (p[0] === 'setup' && r.leads === 'own') ? 'disabled' : ''}><span>${esc(p[1])}</span></label>`).join('')}</div>${roleLeads(r, i)}<button class="btn sm ghost" data-act="h.roleDel" data-i="${i}">Remove role</button></div>`).join('') || '<p class="small muted">No roles yet.</p>'}
    <div class="row" style="margin-top:10px"><span class="small muted">Add a role:</span>${ROLE_PRESETS.map((p, k) => `<button class="btn sm" data-act="h.roleAdd" data-k="${k}">${p[0]}</button>`).join('')}<button class="btn sm" data-act="h.roleAdd" data-k="-1">Blank role</button></div></div>`;
}
ACT['h.roleAdd'] = d => { const p = ROLE_PRESETS[Number(d.k)], have = NAV.map(g => g[0]); if (rolesNow().length >= 12) return toast('That is the most roles a studio can have.', 'bad'); const r = { id: uid('r').replace(/[^A-Za-z0-9_-]/g, ''), name: p ? p[0] : 'New role', pages: (p ? p[1] : ['home']).filter(x => have.includes(x)) }; if (p && p[2] === 'own') r.leads = 'own'; rolesNow().push(r); commit(); };
ACT['h.roleDel'] = d => { const r = rolesNow()[Number(d.i)]; if (r && ME.team.some(t => t.role === 'role:' + r.id)) return toast('Someone still has this role. Change their role first.', 'bad'); rolesNow().splice(Number(d.i), 1); commit(); };
CHG['h.roleName'] = (v, d) => { const r = rolesNow()[Number(d.i)]; if (r && v.trim()) { r.name = v.trim().slice(0, 40); commit(); } };
CHG['h.roleLeads'] = (v, d) => { const r = rolesNow()[Number(d.i)]; if (!r) return; if (v === 'own') { r.leads = 'own'; r.pages = r.pages.filter(x => x !== 'setup'); } else { delete r.leads; ROLE_OWN.forEach(x => delete r[x[0]]); } commit(); };
CHG['h.roleOwn'] = (v, d, el) => { const r = rolesNow()[Number(d.i)]; if (!r || !ROLE_OWN.some(x => x[0] === d.k)) return; if (el.checked) delete r[d.k]; else r[d.k] = false; commit(); };
CHG['h.rolePage'] = (v, d, el) => { const r = rolesNow()[Number(d.i)]; if (!r) return; r.pages = r.pages.filter(x => x !== d.p); if (el.checked) r.pages.push(d.p); if (!r.pages.includes('home')) r.pages.unshift('home'); commit(); };
CHG['h.teamRole'] = async (v, d) => { v = await roleMade(v); if (!v) return render(); const me = await hostedCall(() => api('POST', '/api/team/' + encodeURIComponent(d.id) + '/role', { role: v }), 'Role changed'); if (me && v === 'crew') { const t = me.team.find(x => x.id === d.id); if (t) crewLink(t.email, t.name); } };
const inviteShow = me => openModal(me.emailed ? 'Invite sent' : 'Invite link', `<p class="small" style="margin-bottom:8px">${me.emailed ? `We emailed ${esc(me.invited)} a link to choose their password. You can also send it yourself:` : `Send ${esc(me.invited)} this link. They open it and choose their own password.`} It works once and for 7 days.</p><input class="inp" id="invite-link" readonly value="${esc(me.inviteLink)}"><div class="modal-foot"><button class="btn primary" data-act="copy" data-from="invite-link">Copy link</button></div>`, { noFocus: true });
FORM['h.teamAdd'] = async v => { v.role = await roleMade(v.role); if (!v.role) return; await flushNow(); const me = await hostedCall(() => api('POST', '/api/team', v)); if (!me) return; if (v.role === 'crew') crewLink(v.email, v.name); if (me.inviteLink) inviteShow(me); else toast('They already have a login, so this brand was added to it.'); };
ACT['h.teamInvite'] = async d => { const me = await hostedCall(() => api('POST', '/api/team/' + encodeURIComponent(d.id) + '/invite')); if (me && me.inviteLink) inviteShow(me); };
ACT['h.teamDel'] = async d => { const me = await hostedCall(() => api('DELETE', '/api/team/' + encodeURIComponent(d.id)), 'Login removed'); if (me) { const n = S.projects.filter(p => p.ownerId === d.id).length, rest = peopleNow().filter(x => x.id !== d.id); if (n && rest.length) return openModal('Who gets their leads?', `<form data-form="team.drop" class="stack"><input type="hidden" name="id" value="${esc(d.id)}"><p>The login is removed. They had ${n} ${n === 1 ? 'lead' : 'leads'}. Choose who takes them.</p>${sel('Give them to', 'to', [['', 'Nobody']].concat(rest.map(x => [x.id, x.name])), meId(), { id: 'td-to' })}${foot('Save')}</form>`); personGone(d.id); commit(); } };
// The business switcher under the logo. Every business lives in this one CRM, so an update to the CRM reaches all of them at once.
function bizMenu() {
  const own = ME.brands.some(b => b.role === 'owner'), spare = ME.brands.filter(b => b.role === 'owner').length > 1;
  return `<div class="list" id="biz-list">${ME.brands.map(b => `<div class="item"><div class="grow"><b>${esc(b.name)}</b><div class="small muted">${esc({ owner: 'Owner', manager: 'Manager', crew: 'Crew' }[b.role] || b.role)}</div></div>${b.id === STUDIO_ID ? pill('Open now', 'good') : `<button type="button" class="btn sm primary" data-act="h.switch" data-id="${esc(b.id)}">Open</button>`}${spare && b.role === 'owner' ? `<button type="button" class="btn sm ghost" data-act="biz.del" data-id="${esc(b.id)}" aria-label="Delete ${esc(b.name)}">Delete</button>` : ''}</div>`).join('')}</div>
    ${own ? `<form data-form="h.brandAdd" class="row nowrap" style="margin-top:14px;align-items:flex-end"><label class="field grow"><span>Add a business</span><input name="name" id="biz-new" placeholder="Name of the business" required minlength="2" maxlength="80"></label><button class="btn">Add</button></form>` : ''}
    <p class="small muted" style="margin-top:8px">Each business has its own leads, pipeline, numbers, templates, forms, and payment and email settings. Your login and any update to Elevate cover all of them.</p>`;
}
ACT['biz.menu'] = () => openModal('Your businesses', bizMenu());
// Deleting a business: what goes with it, a copy to keep, and its name typed out. The server checks the name and the owner again.
ACT['biz.del'] = async d => {
  let b; try { await flushNow(); b = await api('GET', `/api/brands/${encodeURIComponent(d.id)}/holds`); } catch (e) { return toast(e.message, 'bad'); }
  const n = (x, one, many) => (x ? `<li><b>${x}</b> ${x === 1 ? one : many}</li>` : ''), list = n(b.clients, 'lead or client', 'leads and clients') + n(b.invoices, 'invoice', 'invoices') + n(b.signed, 'signed contract', 'signed contracts') + n(b.galleries, 'gallery, with its photos and films', 'galleries, with their photos and films') + n(b.calls, 'upcoming call or session', 'upcoming calls and sessions');
  openModal(`Delete ${b.name}?`, `<form data-form="biz.del" id="biz-del" data-nowords><input type="hidden" name="id" value="${esc(b.id)}">
    ${list ? `<p>This goes with it:</p><ul class="biz-goes">${list}</ul>` : '<p>There are no clients, invoices or galleries in it.</p>'}
    ${b.autopay ? `<div class="note warn" id="biz-pay"><span><b>${b.autopay} ${b.autopay === 1 ? 'client pays' : 'clients pay'} by saved card.</b> Those payments stop.</span></div>` : ''}
    <p>Its website, forms, booking page and client links stop working${b.domains.length ? `, and so does <b>${esc(b.domains.join(', '))}</b>` : ''}.${b.team ? ` ${b.team} ${b.team === 1 ? 'person on its team loses' : 'people on its team lose'} access.` : ''} Your other businesses stay as they are.</p>
    <p><a href="/api/brands/${encodeURIComponent(b.id)}/backup" download id="biz-copy">Download a copy first</a> <span class="small muted">Leads, clients, invoices and settings. Not photos or files.</span></p>
    <label class="field"><span>Type <b>${esc(b.name)}</b> to delete it. This cannot be undone.</span><input class="inp" name="name" id="biz-name" autocomplete="off" autocapitalize="off" spellcheck="false" required></label>
    <div class="modal-foot"><button type="button" class="btn" data-act="biz.menu">Keep it</button><button class="btn danger" id="biz-go" disabled>Delete for good</button></div></form>`, { noFocus: true });
  const name = document.getElementById('biz-name'), go1 = document.getElementById('biz-go'), flat = t => String(t || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase(); if (name) name.addEventListener('input', () => { go1.disabled = flat(name.value) !== flat(b.name); });
};
FORM['biz.del'] = async v => {
  const go1 = document.getElementById('biz-go'); if (go1) go1.disabled = true;
  try { const r = await api('POST', `/api/brands/${encodeURIComponent(v.id)}/delete`, { name: v.name }); if (r.open) { location.href = '/app'; return; } ME.brands = ME.brands.filter(b => b.id !== v.id); openModal('Your businesses', bizMenu()); toast('Business deleted'); }
  catch (e) { toast(e.message, 'bad'); if (go1) go1.disabled = false; }
};
ACT['h.switch'] = async d => { try { await flushNow(); await api('POST', '/api/switch', { studio: d.id }); location.href = '/app'; } catch (e) { toast(e.message, 'bad'); } };
FORM['h.brandAdd'] = async v => { try { await flushNow(); await api('POST', '/api/brands', { name: v.name, tz: (S.settings.studio && S.settings.studio.tz) || '', look: (S.settings.studio && S.settings.studio.look) || '' }); location.href = '/app'; } catch (e) { toast(e.message, 'bad'); } };
FORM['h.password'] = async (v, f) => { try { await api('POST', '/api/password', v); toast('Password changed'); f.reset(); } catch (e) { toast(e.message, 'bad'); } };
