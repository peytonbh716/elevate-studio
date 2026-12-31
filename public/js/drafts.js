'use strict';
/* Half-finished work is kept. While the form builder or the workflow builder has changes that are not saved, and while an email to a client
   (or the one that goes with a contract, invoice, proposal or questionnaire) is being written, a copy is kept on this device every second or so and when the page closes. Coming back offers it again.
   Nothing here goes live or is sent: a form or workflow still changes only on Save. Copies are per business and per login, older than 30 days are dropped,
   and signing out clears the emails, since they hold client details. */
const DR = { last: {}, off: false, days: 30 };
const drPre = () => `el-draft:${typeof STUDIO_ID === 'string' ? STUDIO_ID : ''}:${typeof ME !== 'undefined' && ME && ME.user ? ME.user.id || ME.user.email || '' : ''}:`;
const drKey = (kind, id) => drPre() + kind + ':' + (id || 'new');
function drGet(kind, id) { try { const x = JSON.parse(localStorage.getItem(drKey(kind, id)) || 'null'); if (x && Date.now() - x.at > DR.days * 864e5) { drDrop(kind, id); return null; } return x; } catch (e) { return null; } }
function drDrop(kind, id) { const k = drKey(kind, id); delete DR.last[k]; try { localStorage.removeItem(k); } catch (e) { /* nothing was kept */ } }
function drPut(kind, id, data, name) { const k = drKey(kind, id), j = JSON.stringify(data); if (DR.last[k] === j) return true; try { localStorage.setItem(k, JSON.stringify({ at: Date.now(), id: id || '', name, data })); DR.last[k] = j; DR.off = false; return true; } catch (e) { DR.off = true; return false; } }
function drAll(kind) { const pre = drPre() + kind + ':', out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf(pre) === 0) { const x = drGet(kind, k.slice(pre.length)); if (x) out.push(x); } } } catch (e) { /* private window */ } return out.sort((a, b) => b.at - a.at); }
const drAgo = x => ago(new Date(x.at).toISOString());
const drSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- keeping ---------- */
function drKeep() {
  if (typeof S === 'undefined' || !S || !S.settings) return;
  if (typeof FB !== 'undefined' && FB && FBX.dirty) drPut('form', FB.id, FB, FB.name);
  if (typeof WFC !== 'undefined' && WFC && WFC_DIRTY) drPut('flow', WFC.id, WFC, WFC.name);
  const f = drMailForm(); if (f && f.dataset.typed) { const v = formVals(f); if (String(v.body || '').trim() || (String(v.subject || '').trim() && v.subject !== f.dataset.subj)) drPut('mail', v.id, { subject: v.subject || '', body: v.body || '', to: v.to || '', files: attOf('m:' + v.id) }, ''); else drDrop('mail', v.id); }
  drDocKeep();
}
/* The email that goes with a contract, invoice, proposal or questionnaire. One draft per document, so words meant for one client never show on another's.
   It starts with words already in it, so it is only kept once they were changed. dataset.going is set while it is being sent. */
const drDocForm = () => { const f = document.getElementById('doc-send'); return f && f.querySelector('textarea[name=body]') ? f : null; };
const drDocId = f => [f.elements.kind.value, f.elements.id.value, f.elements.pid.value].join('-');
const drDocNow = f => { const v = formVals(f); return { subject: v.subject || '', body: v.body || '', to: v.to || '' }; };
function drDocKeep() {
  const f = drDocForm(); if (!f || !f._was || !f.dataset.typed || f.dataset.going) return false; const v = drDocNow(f), id = drDocId(f);
  if (drSame(v, f._was)) { drDrop('doc', id); return false; } return drPut('doc', id, Object.assign(v, { was: f._was }), '');
}
// What was written comes back. If the usual words changed since (a new price or date), it says so, because the draft still has the old ones.
function drDocBack() {
  const f = drDocForm(); if (!f || f._was) return; f._was = drDocNow(f); const d = drGet('doc', drDocId(f)); if (!d) return;
  const x = d.data, stale = x.was && !drSame(x.was.body, f._was.body), b = f.querySelector('textarea[name=body]'); f.elements.subject.value = x.subject; if (f.elements.to && x.to) { f.elements.to.value = x.to; docWhoSync(f); } b.value = x.body; rtPull(b.id); f.dataset.typed = '1';
  f.insertAdjacentHTML('afterbegin', `<p class="small muted dr-line" id="dr-doc">Your unsent draft from ${esc(drAgo(d))} is back.${stale ? ' <b>The usual words have changed since, so check any amounts and dates.</b>' : ''} <button type="button" class="linkbtn" data-act="dr.docClear">Start over</button></p>`);
}
ACT['dr.docClear'] = () => { const f = drDocForm(); if (!f || !f._was) return; drDrop('doc', drDocId(f)); const b = f.querySelector('textarea[name=body]'); f.elements.subject.value = f._was.subject; if (f.elements.to) f.elements.to.value = f._was.to; b.value = f._was.body; rtPull(b.id); delete f.dataset.typed; LEAVE_W.typed = false; const l = document.getElementById('dr-doc'); if (l) l.remove(); };
{ const was = ACT['doc.send']; ACT['doc.send'] = function () { const r = was.apply(this, arguments); drDocBack(); return r; }; }
// Sent, shared or marked as sent: the draft has done its job. Stopped by a missing address or a dead button: it stays.
{ const was = FORM['doc.send']; FORM['doc.send'] = async (v, f, sub) => { const id = f._was ? drDocId(f) : ''; f.dataset.going = '1'; try { return await was(v, f, sub); } finally { if (f.isConnected) delete f.dataset.going; else if (id) drDrop('doc', id); } }; }
// True when what is typed in the open window is safe in a draft, so it can close without asking.
const drHolds = () => { drKeep(); if (DR.off) return false; if (document.querySelector('#modal-root form.mail-new')) return true; return !!drDocForm(); };
const drMailForm = () => document.querySelector('#modal-root form.mail-new') || document.querySelector('#content form[data-form="email.send"]');
{ const was = closeModal; closeModal = function () { if (drDocKeep()) toast('Kept as a draft. Press Send on it to carry on.'); if (document.querySelector('#modal-root form.mail-new')) { drKeep(); const f = drMailForm(), left = f && f.dataset.typed && drGet('mail', (f.querySelector('[name=id]') || {}).value); if (left && String(left.data.body || '').trim()) toast('Kept as a draft. Press Email to carry on.'); } return was.apply(this, arguments); }; ACT['modal.close'] = closeModal; }
setInterval(drKeep, 1500); window.addEventListener('pagehide', drKeep); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') drKeep(); });
document.addEventListener('input', e => { const f = e.target.closest && e.target.closest('form[data-form="email.send"],#doc-send'); if (f) f.dataset.typed = '1'; }, true);
document.addEventListener('change', e => { const f = e.target.closest && e.target.closest('form[data-form="email.send"],#doc-send'); if (f) f.dataset.typed = '1'; }, true);
{ const was = render; render = function () { drKeep(); const r = was.apply(this, arguments); drMailBack(); return r; }; }

/* ---------- an email to a client ---------- */
// What was half written is put back in its boxes, with one line saying so.
function drMailBack() {
  const f = drMailForm(); if (!f || f.dataset.back) return; f.dataset.back = '1'; const id = (f.querySelector('[name=id]') || {}).value, sub = f.querySelector('[name=subject]'), body = f.querySelector('textarea[name=body]'), to = f.querySelector('[name=to]'), d = drGet('mail', id); f.dataset.subj = sub ? sub.value : '';
  if (!d || !sub || !body || body.value.trim()) return; sub.value = d.data.subject; body.value = d.data.body; if ((d.data.files || []).length && !attOf('m:' + id).length) { attSet('m:' + id, d.data.files); attDraw('m:' + id); } if (to && d.data.to && to.type !== 'hidden') to.value = d.data.to; rtPull(body.id); f.dataset.typed = '1';
  if (Date.now() - d.at > 15000) f.insertAdjacentHTML('afterbegin', `<p class="small muted dr-line" id="dr-mail">Your unsent draft from ${esc(drAgo(d))} is back. <button type="button" class="linkbtn" data-act="dr.mailClear" data-id="${esc(id)}">Clear it</button></p>`);
}
ACT['dr.mailClear'] = d => { drDrop('mail', d.id); attSet('m:' + d.id, []); attDraw('m:' + d.id); const f = drMailForm(); if (f) { delete f.dataset.typed; const b = f.querySelector('textarea[name=body]'); if (b) b.value = ''; if (f.closest('#modal-root')) { const s = f.querySelector('[name=subject]'); if (s) s.value = f.dataset.subj || ''; if (b) rtPull(b.id); const l = document.getElementById('dr-mail'); if (l) l.remove(); return; } } render(); };
let DR_OWN = false;   // true while the email being written is the one going out. Any other email to them (a contract, an invoice, one to many) leaves the draft alone.
{ const was = FORM['email.send']; FORM['email.send'] = async (v, f) => { const n = S.messages.length; let r; DR_OWN = true; try { r = was(v, f); } finally { DR_OWN = false; } r = await r; if (S.messages.length > n) { drDrop('mail', v.id); const g = drMailForm(); if (g && String((g.querySelector('textarea[name=body]') || {}).value || '') === v.body) { delete g.dataset.typed; render(); } } return r; }; }
{ const was = sendEmail; sendEmail = function (p, m, o) { const r = was.apply(this, arguments); if (DR_OWN && !(o || {}).auto) { drDrop('mail', p.id); const f = drMailForm(); if (f && (f.querySelector('[name=id]') || {}).value === p.id) delete f.dataset.typed; } return r; }; }
{ const was = ACT['h.logout']; if (was) ACT['h.logout'] = d => { ['mail', 'doc'].forEach(k => drAll(k).forEach(x => drDrop(k, x.id))); return was(d); }; }

/* ---------- forms and workflows ---------- */
const DR_KIND = {
  form: { word: 'form', saved: id => S.forms.find(x => x.id === id), open: id => fbOpen(id), use: d => { FB = clone(d.data); FBX.dirty = true; } },
  flow: { word: 'workflow', saved: id => S.workflows.find(x => x.id === id), open: id => DR.open({ id }), use: d => { WFC = clone(d.data); WFC_DIRTY = true; } }
};
DR.open = ACT['wf.open'];
// Work left behind, at the top of the list it belongs to.
function draftStrip(kind) {
  const k = DR_KIND[kind], l = drAll(kind).filter(x => { if (!x.id || k.saved(x.id)) return true; drDrop(kind, x.id); return false; }); if (!l.length) return '';
  return `<div class="dr-strip">${l.slice(0, 3).map(x => `<div class="note dr-row"><span class="grow"><b>Pick up where you left off?</b> "${esc(x.name || 'Untitled')}" has changes from ${esc(drAgo(x))} that are not saved.</span><span class="row"><button type="button" class="btn sm primary" data-act="dr.use" data-k="${kind}" data-id="${esc(x.id)}">Continue</button><button type="button" class="btn sm ghost" data-act="dr.drop" data-k="${kind}" data-id="${esc(x.id)}">Throw away</button></span></div>`).join('')}</div>`;
}
ACT['dr.use'] = d => { const k = DR_KIND[d.k], x = drGet(d.k, d.id); closeModal(); if (!x) return render(); k.open(d.id); k.use(x); render(); toast('Your changes are back. Press Save when you are happy.'); };
// The copy in memory goes too, or it would be kept again a second later.
const drForget = (k, id) => { if (k === 'form' && FB && FB.id === id) { FB = null; FBX.dirty = false; } if (k === 'flow' && WFC && (WFC.id || '') === (id || '')) { WFC = null; WFC_DIRTY = false; } drDrop(k, id); };
ACT['dr.drop'] = d => { drForget(d.k, d.id); closeModal(); toast('Thrown away'); render(); };
const drAsk = (kind, id) => { const x = drGet(kind, id), k = DR_KIND[kind]; if (!x) return false; const s = k.saved(id); if (s && drSame(s, x.data)) { drDrop(kind, id); return false; }
  openModal('Pick up where you left off?', `<p>You have changes to this ${k.word} from ${esc(drAgo(x))} that were not saved.</p><div class="modal-foot"><button type="button" class="btn" data-act="dr.fresh" data-k="${kind}" data-id="${esc(id || '')}">${s ? 'Open the saved one' : 'Start again'}</button><button type="button" class="btn primary" data-act="dr.use" data-k="${kind}" data-id="${esc(id || '')}">Continue</button></div>`, { noFocus: true }); return true; };
ACT['dr.fresh'] = d => { drForget(d.k, d.id); closeModal(); DR_KIND[d.k].open(d.id); };
ACT['form.edit'] = d => { if (!drAsk('form', d.id)) fbOpen(d.id); };
ACT['wf.open'] = d => { if (!drAsk('flow', d.id)) DR.open(d); };
{ const was = ACT['fb.save']; ACT['fb.save'] = d => { const id = FB && FB.id, r = was(d); if (!FBX.dirty) drDrop('form', id); return r; }; }
{ const was = wfcSaveNow; wfcSaveNow = function () { const id = WFC && WFC.id, ok = was.apply(this, arguments); if (ok) { drDrop('flow', id); drDrop('flow', ''); } return ok; }; }
// Leaving no longer loses anything, so it no longer asks. It only asks where this browser cannot keep a copy.
{ const was = ACT['fb.back']; ACT['fb.back'] = d => { drKeep(); if (FBX.dirty && !DR.off) { toast('Kept as a draft. The form itself has not changed.'); return ACT['fb.leave'](); } return was(d); }; }
{ const was = ACT['wfc.back']; ACT['wfc.back'] = d => { drKeep(); if (WFC_DIRTY && !DR.off) { toast('Kept as a draft. The workflow itself has not changed.'); return ACT['wfc.leave'](); } return was(d); }; }
