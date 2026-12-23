/* Notes and calls on a project, opening a file without downloading it, and a copy of a project to read with no signal.
   A note is titled, formatted and long enough for a whole call transcript. It lives on the server (src/notes.js), not in the
   app's own lists. Its body is simple HTML: noteClean keeps a short list of plain tags and drops everything else, and it runs
   on what is pasted, on what is saved and again on everything that is drawn, whoever wrote it. */
const NOTES = {};   // project id -> { list, err }
const NOTE_TAGS = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', H1: 'h3', H2: 'h3', H3: 'h3', H4: 'h3', H5: 'h3', H6: 'h3', UL: 'ul', OL: 'ol', LI: 'li', P: 'p', DIV: 'p', TR: 'p', BLOCKQUOTE: 'p', SECTION: 'p', ARTICLE: 'p', PRE: 'p' }, NOTE_DROP = /^(SCRIPT|STYLE|TEMPLATE|IFRAME|OBJECT|EMBED|SVG|MATH|HEAD|TITLE|NOSCRIPT|SELECT|BUTTON|TEXTAREA|META|LINK)$/i, NOTE_BLOCK = /^(p|h3|ul|ol|li)$/;
function noteClean(html) {
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  const walk = (el, deep) => { let out = ''; for (const n of el.childNodes) {
    if (n.nodeType === 3) { out += esc(n.nodeValue.replace(/[ \t\n\r]+/g, ' ')); continue; } if (n.nodeType !== 1 || deep > 40 || NOTE_DROP.test(n.nodeName)) continue; const tag = n.nodeName.toUpperCase(); if (tag === 'BR') { out += '<br>'; continue; }
    let inner = walk(n, deep + 1), t = NOTE_TAGS[tag]; const st = n.getAttribute('style') || '';
    if (tag === 'A') { const h = n.getAttribute('href') || ''; out += /^(https?:\/\/|mailto:|tel:)[^\s"'<>]+$/i.test(h) ? `<a href="${esc(h)}" target="_blank" rel="noopener noreferrer">${inner}</a>` : inner; continue; }
    if (tag === 'TD' || tag === 'TH') { out += inner.replace(/<\/?p>/g, ' ') + ' &nbsp; '; continue; }
    if (!t && /font-weight:\s*(bold|[6-9]00)/i.test(st) && inner.trim()) inner = `<b>${inner}</b>`; if (!t && /font-style:\s*italic/i.test(st) && inner.trim()) inner = `<i>${inner}</i>`;
    if (!t) { out += inner; continue; }
    if (t === 'p' && /<(p|h3|ul|ol)>/.test(inner)) { out += inner; continue; }   // a box round other boxes adds nothing
    if ((t === 'b' || t === 'i' || t === 'u') && /<(p|h3|ul|ol|li)>/.test(inner)) { out += inner; continue; }   // Google Docs wraps a whole page in one <b>
    if (t === 'li') inner = inner.replace(/^<p>([\s\S]*?)<\/p>/, '$1'); if (t !== 'p' && NOTE_BLOCK.test(t) && !inner.replace(/<br>|&nbsp;|\s/g, '')) continue;
    out += `<${t}>${inner || '<br>'}</${t}>`;
  } return out; };
  return walk(doc.body, 0).trim();
}
const noteText = html => { const b = new DOMParser().parseFromString(String(html || '').replace(/<\/(p|h3|li)>|<br>/g, ' '), 'text/html').body; return b.textContent.replace(/\s+/g, ' ').trim(); };
const noteFrom = text => String(text || '').replace(/\r/g, '').split('\n').map(l => `<p>${esc(l.trim()) || '<br>'}</p>`).join('');
async function notesLoad(pid) { if ((NOTES[pid] || {}).busy) return; const n = NOTES[pid] = Object.assign(NOTES[pid] || {}, { busy: true }); try { const [a, b] = await Promise.all([api('GET', '/api/notes?project=' + encodeURIComponent(pid)), typeof callsOf === 'function' ? callsOf(pid) : []]); n.list = a.notes; n.calls = b; n.err = ''; } catch (e) { n.err = e.message; n.list = n.list || []; n.calls = n.calls || []; } n.busy = false; if (V.route === 'project' && V.id === pid) render(); }
const noteDay = at => esc(fmtD(dayOf(at)));

P_TABS.splice(1, 0, ['notes', 'Notes and calls']);
PT.notes = p => {
  const n = NOTES[p.id]; if (!n || !n.list) { if (!n) notesLoad(p.id); return '<div class="card"><p class="small muted">Loading…</p></div>'; }
  const off = offHas(p.id);
  return `<div class="card" id="notes-card"><div class="card-head"><h2>Notes</h2><button class="btn primary" data-act="note.open" data-pid="${p.id}" id="note-add">New note</button></div>
    ${n.err ? `<div class="note" style="margin-bottom:10px">${esc(n.err)}</div>` : ''}
    ${n.list.length ? `<div class="list">${n.list.map(x => `<button type="button" class="item click note-row" data-act="note.open" data-id="${esc(x.id)}" data-pid="${p.id}"><span class="grow"><b>${esc(x.title || 'Untitled')}</b><span class="small muted note-peek">${esc(x.peek)}</span></span><span class="small muted nowrap">${noteDay(x.up)}</span></button>`).join('')}</div>` : '<p class="small muted">Discovery call, wedding day, editing: keep as many as you like, each with its own title. There is room for a full call transcript.</p>'.replace('wedding day', S.settings.studio.kind === 'other' ? 'kickoff' : 'wedding day').replace('editing', S.settings.studio.kind === 'other' ? 'follow-up' : 'editing')}</div>
  ${typeof callsCard === 'function' ? callsCard(p, n.calls || []) : ''}
  ${offCan() ? `<div class="card" id="off-card"><div class="card-head"><h2>Read this with no signal</h2>${off ? '<span class="pill good">Saved here</span>' : ''}</div><p class="small muted">Saves the notes, timeline, shot list, vendors and phone numbers on this device. With no internet, open Elevate and it is there to read. Anyone who can unlock this device can read it.</p><div class="row" style="margin-top:10px">${off ? `<a class="btn" href="/offline/${esc(p.id)}" id="off-open">Open the saved copy</a><button class="btn" data-act="off.save" data-id="${p.id}">Save again</button><button class="btn ghost" data-act="off.drop" data-id="${p.id}">Remove</button><span class="small muted">Saved ${esc(ago(off.at))}</span>` : `<button class="btn" data-act="off.save" data-id="${p.id}" id="off-save">Save on this device</button>`}</div></div>` : ''}`;
};

/* ---------- the editor: a window of its own, saved while typing ---------- */
let NOTE = null;
const noteSay = t => { const s = document.getElementById('note-state'); if (s) s.textContent = t; };
const NOTE_TOOLS = [['bold', '<b>B</b>', 'Bold'], ['italic', '<i>I</i>', 'Italic'], ['h3', 'Heading', 'Heading'], ['insertUnorderedList', 'List', 'Bulleted list'], ['insertOrderedList', '1. 2. 3.', 'Numbered list']];
ACT['note.open'] = async d => {
  let x = { id: '', title: '', body: '', rev: 0 }; if (d.id) try { x = (await api('GET', '/api/notes/' + encodeURIComponent(d.id))).note; } catch (e) { return toast(e.message, 'bad'); }
  openModal(d.id ? 'Note' : 'New note', `<div class="note-ed"><input class="inp note-title" id="note-title" value="${esc(x.title)}" placeholder="Title" maxlength="160" aria-label="Title"><div class="row note-tools" role="toolbar" aria-label="Formatting">${NOTE_TOOLS.map(t => `<button type="button" class="btn sm" data-cmd="${t[0]}" title="${t[2]}" aria-label="${t[2]}">${t[1]}</button>`).join('')}</div><div class="inp note-body" id="note-body" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Note">${noteClean(x.body)}</div></div><div class="modal-foot"><span class="small muted grow" id="note-state">${d.id ? 'Saved' : ''}</span>${d.id ? `<button type="button" class="btn ghost danger" data-act="note.del" data-id="${esc(d.id)}" data-pid="${esc(d.pid)}">Delete</button>` : ''}<button type="button" class="btn primary" data-act="note.done" id="note-done">Done</button></div>`, { wide: true, noFocus: true });
  NOTE = { id: x.id, pid: d.pid, title: x.title, body: x.body, rev: x.rev, dirty: false, t: 0 }; const b = document.getElementById('note-body'); if (d.id) b.focus({ preventScroll: true }); else document.getElementById('note-title').focus();
};
function noteRead() { const b = document.getElementById('note-body'), t = document.getElementById('note-title'); if (!NOTE || !b || !t) return; NOTE.title = t.value; NOTE.body = b.innerHTML; NOTE.dirty = true; noteSay('Saving…'); clearTimeout(NOTE.t); NOTE.t = setTimeout(noteSave, 900); }
/* One save at a time, in order. A note changed elsewhere in the meantime is not written over: what was typed here is kept as a second note. */
async function noteSave(n) {
  n = n && n.pid ? n : NOTE; if (!n || !n.dirty) return n && n.busy; clearTimeout(n.t); if (n.busy) { await n.busy; return noteSave(n); }
  n.dirty = false; const body = noteClean(n.body), send = { project: n.pid, title: n.title, body, peek: noteText(body.slice(0, 1500)).slice(0, 180), rev: n.rev }; if (!n.id && !send.title.trim() && !send.peek) return;
  n.busy = (async () => {
    try { if (!n.id) { const r = await api('POST', '/api/notes', send); n.id = r.note.id; n.rev = r.note.rev; } else { const r = await api('POST', '/api/notes/' + n.id, send); n.rev = r.rev; } n.wrote = true; if (NOTE === n && !n.dirty) noteSay('Saved'); }
    catch (e) { if (/somewhere else/.test(e.message)) { try { const r = await api('POST', '/api/notes', Object.assign({}, send, { title: (send.title || 'Note') + ' (second copy)' })); n.id = r.note.id; n.rev = r.note.rev; n.wrote = true; toast('Someone else changed this note. Yours is saved as a second copy.'); } catch (e2) { n.dirty = true; } } else { n.dirty = true; if (NOTE === n) { noteSay('Not saved yet. Trying again…'); n.t = setTimeout(noteSave, 5000); } else toast('A note was not saved: ' + e.message, 'bad'); } }
  })(); await n.busy; n.busy = null;
}
async function noteLeave() { const n = NOTE; if (!n) return; noteReadNow(); NOTE = null; if (n.dirty) await noteSave(n); else if (n.busy) await n.busy; if (n.wrote) { await notesLoad(n.pid); if (offHas(n.pid)) offSave(n.pid).catch(() => { }); } }
const noteReadNow = () => { const b = document.getElementById('note-body'), t = document.getElementById('note-title'); if (NOTE && b && t && NOTE.dirty) { NOTE.title = t.value; NOTE.body = b.innerHTML; } };
{ const shut = closeModal, open = openModal; closeModal = function () { noteLeave(); shut(); }; openModal = function (a, b, c) { noteLeave(); open(a, b, c); }; ACT['modal.close'] = () => closeModal(); }
ACT['note.done'] = () => closeModal();
ACT['note.del'] = d => { if (NOTE) { NOTE.dirty = false; clearTimeout(NOTE.t); NOTE = null; } confirmModal('Delete this note', 'It is removed for good.', 'note.del2', { id: d.id, pid: d.pid }, 'Delete'); };
ACT['note.del2'] = async d => { closeModal(); try { await api('DELETE', '/api/notes/' + encodeURIComponent(d.id)); toast('Note deleted'); } catch (e) { toast(e.message, 'bad'); } notesLoad(d.pid); };
document.addEventListener('input', e => { if (NOTE && e.target.closest && e.target.closest('#note-body,#note-title')) noteRead(); });
document.addEventListener('mousedown', e => { const b = e.target.closest && e.target.closest('.note-tools [data-cmd]'); if (b) e.preventDefault(); });   // keep what is selected
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.note-tools [data-cmd]'); if (!b) return; const box = document.getElementById('note-body'); box.focus(); if (b.dataset.cmd === 'h3') { const on = /^h3$/i.test(document.queryCommandValue('formatBlock')); document.execCommand('formatBlock', false, on ? 'p' : 'h3'); } else document.execCommand(b.dataset.cmd, false); noteRead(); });
document.addEventListener('paste', e => { const box = e.target.closest && e.target.closest('#note-body'); if (!box) return; e.preventDefault(); const h = e.clipboardData.getData('text/html'), t = e.clipboardData.getData('text/plain'), html = h ? noteClean(h) : noteFrom(t); if (!box.textContent.trim()) box.innerHTML = html; else document.execCommand('insertHTML', false, html); noteRead(); });
window.addEventListener('beforeunload', e => { if (NOTE && (NOTE.dirty || NOTE.busy)) { noteReadNow(); noteSave(); e.preventDefault(); } });
// The quick box on a lead's page: Enter saves it, and anything long becomes a note of its own instead of being cut off.
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.id === 'note-text') { e.preventDefault(); e.target.form.querySelector('button[value="note"]').click(); } });
{ const quick = FORM['proj.note']; FORM['proj.note'] = async (v, f, btn) => { const text = String(v.text || '').trim(), p = proj(v.id); if (!HOSTED || !p || (text.length <= 600 && text.split('\n').length < 5)) return quick(v, f, btn); const call = !!btn && btn.value === 'call', title = `${call ? 'Call' : 'Note'}, ${fmtD(today())}`;
  try { const body = noteFrom(text); await api('POST', '/api/notes', { project: p.id, title, body, peek: noteText(body.slice(0, 1500)).slice(0, 180) }); } catch (e) { return toast(e.message, 'bad'); } quick({ id: v.id, text: text.replace(/\s+/g, ' ').slice(0, 140) + '… (the rest is in Notes and calls)' }, f, btn); toast('Saved in Notes and calls'); notesLoad(p.id); }; }

/* ---------- opening a file here ----------
   The file is fetched, read and drawn by our own code: PDF pages become pictures, Word and Excel become plain text and tables.
   Nothing in an uploaded file is ever run or shown as a page of its own. */
const SEE = { pic: /\.(jpe?g|png|webp|gif|heic|avif)$/i, film: /\.(mp4|mov|m4v|webm)$/i, sound: /\.(mp3|m4a|wav)$/i, text: /\.(txt|md|srt|vtt|log)$/i };
const fileSees = n => SEE.pic.test(n) || SEE.film.test(n) || SEE.sound.test(n) || SEE.text.test(n) || /\.(pdf|docx|xlsx|csv)$/i.test(n);
async function docxHtml(buf) {
  const x = await zipOpen(buf)('word/document.xml'); if (!x) throw new Error('That Word file could not be read. Download it instead.'); const doc = new DOMParser().parseFromString(x, 'application/xml'), kids = (el, n) => Array.from(el.childNodes).filter(c => c.localName === n), one = (el, n) => kids(el, n)[0];
  const run = r => { const pr = one(r, 'rPr'), on = k => { const t = pr && one(pr, k); return t && !/^(0|false|none)$/.test(t.getAttribute('w:val') || ''); }; let t = ''; r.childNodes.forEach(c => { if (c.localName === 't') t += esc(c.textContent); else if (c.localName === 'tab') t += '&emsp;'; else if (c.localName === 'br' || c.localName === 'cr') t += '<br>'; }); if (!t) return ''; if (on('b')) t = `<b>${t}</b>`; if (on('i')) t = `<i>${t}</i>`; if (on('u')) t = `<u>${t}</u>`; return t; };
  const inside = el => Array.from(el.childNodes).map(c => (c.localName === 'r' ? run(c) : ['hyperlink', 'ins', 'smartTag', 'sdt', 'sdtContent'].includes(c.localName) ? inside(c) : '')).join('');
  const block = el => Array.from(el.childNodes).map(c => { if (c.localName === 'p') { const pr = one(c, 'pPr'), st = pr && one(pr, 'pStyle'), s = st ? st.getAttribute('w:val') || '' : '', t = inside(c); return /^(Heading|Title)/i.test(s) ? `<h3>${t}</h3>` : pr && one(pr, 'numPr') ? `<p class="see-li">${t}</p>` : `<p>${t || '<br>'}</p>`; } if (c.localName === 'tbl') return `<table>${kids(c, 'tr').map(r => `<tr>${kids(r, 'tc').map(d => `<td>${block(d)}</td>`).join('')}</tr>`).join('')}</table>`; if (c.localName === 'sdt') { const k = one(c, 'sdtContent'); return k ? block(k) : ''; } return ''; }).join('');
  return block(doc.getElementsByTagName('w:body')[0] || doc.documentElement);
}
const seeTable = rows => `<div class="see-scroll"><table>${rows.slice(0, 1000).map((r, i) => `<tr>${r.slice(0, 60).map(c => `<${i ? 'td' : 'th'}>${esc(c)}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table></div>${rows.length > 1000 ? '<p class="small muted">The first 1,000 rows. Download it for the rest.</p>' : ''}`;
ACT['file.see'] = async d => {
  const url = '/api/files/' + encodeURIComponent(d.id), n = d.name || 'File', see = url + '?see=1'; openModal(n, `<div class="see" id="see" aria-busy="true"><p class="small muted">Opening…</p></div><div class="modal-foot"><a class="btn" href="${url}" download>Download</a><button type="button" class="btn primary" data-act="modal.close">Close</button></div>`, { wide: true, noFocus: true }); const box = document.getElementById('see'); box.closest('.modal').classList.add('see-win');
  const put = h => { if (box.isConnected) { box.innerHTML = h; box.removeAttribute('aria-busy'); } }, no = t => put(`<p class="muted">${esc(t || 'This kind of file cannot be shown here. Download it to open it.')}</p>`), get = async () => { const r = await fetch(url, { credentials: 'same-origin' }); if (!r.ok) throw new Error('That file is not available.'); return r; };
  try {
    if (SEE.pic.test(n)) { put(`<img src="${see}" alt="${esc(n)}">`); box.firstElementChild.addEventListener('error', () => no('This browser cannot show that kind of photo. Download it to open it.')); }
    else if (SEE.film.test(n)) { put(`<video src="${see}" controls playsinline></video>`); box.firstElementChild.addEventListener('error', () => no('This browser cannot play that video. Download it to watch it.')); }
    else if (SEE.sound.test(n)) put(`<audio src="${see}" controls></audio>`);
    else if (/\.pdf$/i.test(n)) await seePdf(new Uint8Array(await (await get()).arrayBuffer()), box, put);
    else if (/\.docx$/i.test(n)) put(`<div class="see-page">${await docxHtml(await (await get()).arrayBuffer())}</div>`);
    else if (/\.xlsx$/i.test(n)) put(seeTable(await xlsxRows(await (await get()).arrayBuffer())));
    else if (/\.csv$/i.test(n)) put(seeTable(csvParse(await (await get()).text())));
    else if (SEE.text.test(n)) put(`<div class="see-page"><pre>${esc((await (await get()).text()).slice(0, 1000000))}</pre></div>`); else no();
  } catch (e) { no(e.message); }
};
async function seePdf(data, box, put) {
  if (!PDFJS) { PDFJS = await import('/vendor/pdf.min.js'); PDFJS.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.js'; }
  const pdf = await PDFJS.getDocument({ data, isEvalSupported: false }).promise, first = await pdf.getPage(1), v1 = first.getViewport({ scale: 1 }); put(Array.from({ length: Math.min(pdf.numPages, 300) }, (_, i) => `<canvas class="see-pdf" data-n="${i + 1}" style="aspect-ratio:${v1.width}/${v1.height}" aria-label="Page ${i + 1}"></canvas>`).join(''));
  const eye = new IntersectionObserver(es => es.forEach(async x => { if (!x.isIntersecting) return; eye.unobserve(x.target); const c = x.target, pg = await pdf.getPage(Number(c.dataset.n)), b = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: Math.min(3, (c.clientWidth || 800) * Math.min(2, devicePixelRatio || 1) / b.width) }); c.width = vp.width; c.height = vp.height; c.style.aspectRatio = `${vp.width}/${vp.height}`; await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; }), { root: null, rootMargin: '600px' });
  box.querySelectorAll('canvas').forEach(c => eye.observe(c));
}

/* ---------- a copy to read with no signal ----------
   A plain page with no code in it, kept in this browser only. sw.js shows it when the internet is gone. Signing out removes every copy. */
const OFF = 'elevate-offline', offCan = () => HOSTED && typeof caches !== 'undefined' && 'serviceWorker' in navigator;
const offAll = () => { try { return JSON.parse(localStorage.getItem(OFF) || '{}'); } catch (e) { return {}; } }, offHas = id => offAll()[id];
const offKeep = o => { try { localStorage.setItem(OFF, JSON.stringify(o)); } catch (e) { /* the list is only a convenience */ } };
const offPage = (title, body) => new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>:root{color-scheme:light dark}body{font:17px/1.55 -apple-system,system-ui,sans-serif;max-width:680px;margin:0 auto;padding:22px 18px 60px}h1{font-size:26px;line-height:1.2;margin:14px 0 4px}h2{font-size:19px;margin:30px 0 8px;padding-top:14px;border-top:1px solid #8884}h3{font-size:17px;margin:16px 0 4px}p{margin:0 0 10px}.m{opacity:.65;font-size:15px}a{color:inherit}ul{padding-left:20px}table{border-collapse:collapse;width:100%}td{padding:7px 8px 7px 0;vertical-align:top;border-bottom:1px solid #8883}td:first-child{white-space:nowrap;font-weight:600}</style></head><body>${body}</body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'" } });
const offTel = v => { const t = String(v || '').replace(/[^+\d]/g, ''); return t ? `<a href="tel:${esc(t)}">${esc(v)}</a>` : ''; };
async function offIndex() { const all = offAll(), ids = Object.keys(all), c = await caches.open(OFF); if (!ids.length) { await c.delete('/offline'); return; } await c.put('/offline', offPage('Saved on this device', `<h1>You are offline</h1><p class="m">These are saved on this device to read. <a href="/app">Try Elevate again</a></p><ul>${ids.map(i => `<li><p><a href="/offline/${esc(i)}"><b>${esc(all[i].name)}</b></a><br><span class="m">Saved ${esc(fmtDT(all[i].at))}</span></p></li>`).join('')}</ul>`)); }
async function offSave(id) {
  const p = proj(id); if (!p) return; const c = contactOf(p), notes = (await api('GET', '/api/notes?full=1&project=' + encodeURIComponent(id))).notes, sec = (t, b) => (b ? `<h2>${t}</h2>${b}` : ''), rows = l => (l.length ? `<table>${l.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</table>` : '');
  const vend = (p.vendors || []).map(v => [esc(v.role || ''), esc(v.name || '') + (v.contact ? '<br>' + (/^[+\d()\s.-]{7,}$/.test(v.contact) ? offTel(v.contact) : esc(v.contact)) : '')]), shots = (p.shots || []).map(s => `<li>${esc(s.text || s.name || s.title || '')}</li>`).join('');
  const body = `<p class="m"><a href="/offline">All saved projects</a></p><h1>${esc(projLabel(p))}</h1><p class="m">${[p.eventDate ? esc(fmtLong(p.eventDate)) : '', esc(p.venue || ''), esc(p.city || '')].filter(Boolean).join('<br>')}</p>${sec('Contact', rows([[esc(c.name), offTel(c.phone)], c.partnerName ? [esc(c.partnerName), offTel(c.partnerPhone)] : null].filter(Boolean)))}${sec('Timeline', rows((p.timeline || []).slice().sort((a, b) => String(a.time).localeCompare(String(b.time))).map(t => [esc(t.time ? hm12(hm(t.time)) : ''), `<b>${esc(t.title || '')}</b>${t.notes ? '<br>' + esc(t.notes) : ''}`])))}${sec('Shot list', shots && `<ul>${shots}</ul>`)}${sec('Vendors', rows(vend))}${sec('Details', p.notes ? noteFrom(p.notes) : '')}${notes.map(n => sec(esc(n.title || 'Note'), noteClean(n.body))).join('')}<p class="m" style="margin-top:34px">Saved ${esc(fmtDT(nowISO()))}. Changes made since then are not here.</p>`;
  await navigator.serviceWorker.register('/sw.js'); const box = await caches.open(OFF); await box.put('/offline/' + id, offPage(projLabel(p), body)); const all = offAll(); all[id] = { name: projLabel(p), at: nowISO() }; offKeep(all); await offIndex();
}
ACT['off.save'] = async d => { try { await offSave(d.id); toast('Saved on this device'); } catch (e) { toast('That did not save: ' + e.message, 'bad'); } render(); };
ACT['off.drop'] = async d => { const all = offAll(); delete all[d.id]; offKeep(all); try { await (await caches.open(OFF)).delete('/offline/' + d.id); await offIndex(); } catch (e) { /* nothing was kept */ } toast('Removed from this device'); render(); };
{ const out = ACT['h.logout']; ACT['h.logout'] = async () => { try { localStorage.removeItem(OFF); await caches.delete(OFF); } catch (e) { /* nothing was kept */ } return out(); }; }
// A saved project is saved again when it is opened with a signal, at most every ten minutes, so the copy is never far behind.
{ const base = VIEWS.project; VIEWS.project = () => { const x = offHas(V.id); if (x && navigator.onLine && Date.now() - Date.parse(x.at) > 6e5 && proj(V.id)) { x.at = nowISO(); const all = offAll(); all[V.id] = x; offKeep(all); offSave(V.id).catch(() => { }); } return base(); }; }
