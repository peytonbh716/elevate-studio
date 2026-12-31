'use strict';
/* The lead page, on one screen: what to do, the sale, documents, contact and details on the left; a box to write in and everything that has
   happened, in one timeline, on the right. It draws from the same records and uses the same windows as the tabs do, so both layouts always agree.
   Which layout someone sees is their own choice (leadLook), made with the small switch at the top of the page. The tabs are VIEWS.project in views-a.js. */

/* ---------- which layout ---------- */
const lkKey = () => `el-lead-look:${typeof STUDIO_ID === 'string' ? STUDIO_ID : ''}`;
function leadLook() {
  const m = (S.settings.meta || {}).leadLook || {}, me = typeof meId === 'function' ? meId() : ''; let k = m[me || 'me'];
  if (!k) try { k = localStorage.getItem(lkKey()); } catch (e) { /* private window */ }
  return k === 'tabs' ? 'tabs' : 'one';
}
ACT['lead.look'] = d => {
  if (d.v === leadLook()) return; const m = S.settings.meta, me = (typeof meId === 'function' && meId()) || 'me'; m.leadLook = Object.assign({}, m.leadLook, { [me]: d.v }); try { localStorage.setItem(lkKey(), d.v); } catch (e) { /* kept in settings */ }
  V.tab = 'overview'; commit();
};
const lookSwitch = () => { const k = leadLook(); return `<div class="seg lead-look" role="group" aria-label="Layout of this page">${[['one', 'One page'], ['tabs', 'Tabs']].map(([v, l]) => `<button type="button" class="${k === v ? 'on' : ''}" aria-pressed="${k === v}" data-act="lead.look" data-v="${v}" id="look-${v}">${l}</button>`).join('')}</div>`; };

/* ---------- shared by both layouts ---------- */
// Everything that can be sent to a client, in one menu. A press outside, or Escape, closes it.
function sendMenu(p) {
  const it = (act, name, say, more = '') => `<button type="button" data-act="${act}" data-id="${p.id}" ${more}><b>${name}</b><span>${say}</span></button>`;
  return `<details class="send-menu" id="send-menu"><summary class="btn primary">Send</summary><div class="send-pop">
    ${it('contract.new', 'Contract', 'Filled in and ready to sign', 'id="send-contract"')}${it('invoice.new', 'Invoice', 'In full, or as a payment plan', 'id="send-invoice"')}${it('pay.link', 'Payment link', 'One link they can pay from', 'id="send-pay"')}
    ${it('proposal.new', 'Proposal', kw('Packages, contract and payment in one', 'Offer, contract and payment in one'), 'id="send-proposal"')}${it('formsend.new', 'Form or questionnaire', 'Their answers save to this page', 'id="send-form"')}${HOSTED && p.portalToken ? it('portal.share', 'Client portal', 'Their link to everything', 'id="send-portal"') : ''}</div></details>`;
}
document.addEventListener('click', e => { document.querySelectorAll('details.send-menu[open]').forEach(m => { if (!m.contains(e.target) || (e.target.closest && e.target.closest('.send-pop [data-act]'))) m.removeAttribute('open'); }); });
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; const m = document.querySelector('details.send-menu[open]'); if (m) { m.removeAttribute('open'); m.querySelector('summary').focus(); } });
const autoOff = p => (p.noAuto ? `<p class="small muted auto-off" id="auto-off">Automatic emails are off${p.imp && !p.autoOff ? ', because they were imported' : ''}. <button type="button" class="linkbtn" data-act="proj.autoOn" data-id="${p.id}">Turn on</button></p>` : '');
const dateClash = (p, conf) => (conf.length && stage(p.stage).kind === 'lead' ? `<div class="note" style="margin-bottom:12px;border-color:var(--warn);color:var(--warn)"><b>Date already taken.</b> You have ${esc(conf.map(o => projLabel(o)).join(', '))} booked on ${esc(fmtD(p.eventDate))}.</div>` : '');

/* A link that opens straight on one invoice, to pay. */
const payOpen = p => S.invoices.filter(i => i.projectId === p.id && i.status !== 'draft' && !invShut(i) && !i.held && i.schedule.some(x => !x.paidAt && x.amount > 0));
const payUrl = (p, inv) => (portalUrl(p) ? `${portalUrl(p)}#invoice-${inv.id}` : '');
const canPayOnline = () => { const c = (typeof ME === 'object' && ME && ME.config) || {}; return !!(c.stripe || c.paypal || c.square || (S.settings.payments || {}).link); };
ACT['pay.link'] = d => {
  const p = proj(d.id); if (!p) return; if (!HOSTED || !portalUrl(p)) return toast('Payment links work once Elevate is online.', 'bad');
  const c = contactOf(p), open = d.fresh ? [] : payOpen(p), inv = open.find(i => i.id === d.inv) || open[0], tel = String(c.phone || '').replace(/[^+\d]/g, ''), mm = projMoney(p);
  const warn = canPayOnline() ? '' : '<div class="note warn" style="margin-top:4px"><b>Card payments are not connected.</b><span>The link shows what they owe and your payment instructions. Connect Stripe, PayPal or Square under Integrations to take cards.</span></div>';
  if (inv) {
    const due = inv.schedule.filter(x => !x.paidAt && x.amount > 0), nx = due[0];
    return openModal('Payment link', `<div class="stack" id="pay-link-win">${open.length > 1 ? `<label class="field full"><span>For</span><select class="inp" data-chg="pay.linkFor" data-id="${p.id}" id="pl-for">${opts(open.map(i => [i.id, `${i.number} · ${i.title} · ${money(invTotals(i).balance)} left`]), inv.id)}</select></label>` : `<p><b>${esc(inv.title)}</b> <span class="muted">${esc(inv.number)}</span></p>`}
      <p>${esc(nx.label)}: <b>${money(nx.amount)}</b>${nx.due ? ', due ' + esc(fmtD(nx.due)) : ''}.${due.length > 1 ? ` ${due.length - 1} more after that.` : ''}</p>${warn}
      <label class="field full"><span>Their link</span><input readonly class="inp" id="pl-url" value="${esc(payUrl(p, inv))}"></label>
      <div class="modal-foot"><button type="button" class="btn ghost" data-act="pay.link" data-id="${p.id}" data-fresh="1">Ask for a new amount</button><span class="grow"></span>${tel ? `<button type="button" class="btn" data-act="lead.textLink" data-id="${p.id}" data-k="pay" data-inv="${inv.id}">Text it</button>` : ''}<button type="button" class="btn" data-act="doc.send" data-kind="invoice" data-id="${inv.id}">Email it</button><button type="button" class="btn primary" data-act="copy" data-from="pl-url" id="pl-copy">Copy link</button></div></div>`, { noFocus: true });
  }
  const left = mm.est ? mm.total : 0, pk = pkg(p.packageId), draft = S.invoices.find(i => i.projectId === p.id && i.status === 'draft' && !i.held && invTotals(i).total > 0);
  openModal('Payment link', `<form data-form="pay.link" class="stack"><input type="hidden" name="id" value="${p.id}"><p class="small muted">Type an amount and get a link they can pay from. It is saved as an invoice, so your numbers stay right.</p>
    ${draft && !d.fresh ? `<div class="note"><span class="grow">You have a draft invoice for <b>${money(invTotals(draft).total)}</b>.</span><button type="button" class="btn sm" data-act="invoice.open" data-id="${draft.id}">Use that one</button></div>` : ''}
    <div class="fgrid">${fld('What it is for', 'title', pk ? pk.name : kw('Services', 'Payment'), { req: 1, id: 'pl-title' })}${fld('Amount', 'amount', left || '', { type: 'number', req: 1, id: 'pl-amount', attrs: 'min="0.5" step="0.01" inputmode="decimal"', help: 'Exactly what they pay. No tax is added.' })}${fld('Due', 'due', today(), { type: 'date', id: 'pl-due' })}</div>${warn}
    <div class="modal-foot"><button type="button" class="btn" data-act="modal.close">Cancel</button><button class="btn primary" id="pl-make">Make the link</button></div></form>`);
};
CHG['pay.linkFor'] = (v, d) => ACT['pay.link']({ id: d.id, inv: v });
FORM['pay.link'] = v => {
  const p = proj(v.id), n = r2(Number(v.amount) || 0); if (!p) return; if (!(n > 0)) return toast('Type the amount.', 'bad');
  const inv = newInvoice(p, { title: String(v.title || '').trim().slice(0, 120) || 'Payment', items: [{ desc: String(v.title || '').trim().slice(0, 200) || 'Payment', qty: 1, price: n }], taxRate: 0, planTplId: (S.planTpls.find(x => x.parts.length === 1 && !Number(x.adj)) || {}).id });
  // One payment, on the day that was typed, whatever the usual plan is.
  inv.items = inv.items.slice(0, 1); inv.schedule = [{ id: uid('pp'), label: 'Payment', amount: n, due: v.due || today(), paidAt: null, method: '' }]; inv.custom = true; sendInvoice(inv, { word: 'shared by link' }); inv.via = 'link'; commit(); ACT['pay.link']({ id: p.id, inv: inv.id });
};
// A link into a text: the box on this page when a texting number is connected, the phone's own messages otherwise.
ACT['lead.textLink'] = d => {
  const p = proj(d.id), c = p && contactOf(p); if (!p) return; const inv = d.inv && S.invoices.find(i => i.id === d.inv), url = d.k === 'pay' && inv ? payUrl(p, inv) : portalUrl(p), body = d.k === 'pay' ? `Hi ${first(c.name)}, here is your payment link: ${url}` : `Hi ${first(c.name)}, here is your page with everything in one place: ${url}`;
  closeModal(); if (!textsHere()) { location.href = `sms:${String(c.phone || '').replace(/[^+\d]/g, '')}?&body=${encodeURIComponent(body)}`; return; }
  if (leadLook() === 'one') { lcFor(p); LC.mode = 'text'; LC.t.text = body; V.tab = 'overview'; render(); lcFocus(); } else { ACT['reach.text'](); const b = document.getElementById('f-text-body'); if (b) b.value = body; } toast('Read it, then press Send.');
};

/* Closing from the page. With several closed stages (one for each thing you sell) it asks which one. */
const wonStages = p => stagesIn(pipeOf(p)).filter(isSale);
ACT['lead.close'] = d => {
  const p = proj(d.id), l = p ? wonStages(p) : []; if (!l.length) return; if (l.length === 1) return stageMove(p, l[0].id, p.pipe || '');
  openModal(kw('What did they book?', 'What did they buy?'), `<div class="stack tight" id="close-as">${l.map(st => `<button type="button" class="btn block" data-act="lead.close2" data-id="${p.id}" data-v="${st.id}">${esc(st.name)}</button>`).join('')}</div>`, { noFocus: true });
};
ACT['lead.close2'] = d => { const p = proj(d.id); closeModal(); if (p) stageMove(p, d.v, p.pipe || ''); };

/* ---------- the page ---------- */
let LC = { pid: '', mode: 'note', f: 'all', n: 30, t: {}, fresh: null, pane: 'feed' };   // the writing box and the timeline of the lead on screen
function lcFor(p) { if (LC.pid !== p.id) LC = { pid: p.id, mode: 'note', f: 'all', n: 30, t: {}, fresh: new Set(), pane: LC.pane === 'info' ? 'info' : 'feed', open: new Set() }; return LC; }
const lcFocus = () => { LC.pane = 'feed'; const pg = document.getElementById('lead-one'); if (pg) pg.dataset.pane = 'feed'; const b = document.querySelector('#lc-card textarea:not(.rt-src), #lc-card input:not([type=hidden])'); if (b) { b.scrollIntoView({ block: 'center' }); try { b.focus({ preventScroll: true }); } catch (e) { /* it can be pressed */ } } };
ACT['lc.mode'] = d => { LC.mode = d.v; render(); lcFocus(); };
ACT['lc.filter'] = d => { LC.f = d.v; LC.n = 30; render(); };
ACT['lc.more'] = () => { LC.n += 40; render(); };
ACT['lc.pane'] = d => { LC.pane = d.v; const pg = document.getElementById('lead-one'); if (!pg) return; pg.dataset.pane = d.v; document.querySelectorAll('.lead-panes button').forEach(b => { const on = b.dataset.v === d.v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); };
ACT['lc.open'] = d => { LC.open.has(d.id) ? LC.open.delete(d.id) : LC.open.add(d.id); render(); };
// What is half typed stays through a redraw. (The email has its own drafts, in drafts.js.)
document.addEventListener('input', e => { const b = e.target.closest && e.target.closest('#lc-card [data-keep]'); if (b) LC.t[b.dataset.keep] = b.value; });
{ const was = FORM['proj.note']; FORM['proj.note'] = async (v, f, btn) => { const mine = !!(f && f.getAttribute('id') === 'lc-note'), k = LC.mode, pid = LC.pid, txt = LC.t[k]; if (mine) { LC.t[k] = ''; } const p = proj(v.id), n = p ? (p.activity || []).length : 0; await was(v, f, btn); if (mine && LC.pid === pid && p && (p.activity || []).length === n && txt) { LC.t[k] = txt; render(); } }; }
{ const was = FORM['text.send']; FORM['text.send'] = v => { const n = (S.texts || []).length, r = was(v); if ((S.texts || []).length > n && LC.pid === v.id && LC.t.text) { LC.t.text = ''; render(); } return r; }; }
{ const was = FORM['dm.send']; FORM['dm.send'] = v => { const n = (S.texts || []).length, r = was(v); if ((S.texts || []).length > n && LC.t.ig) { LC.t.ig = ''; render(); } return r; }; }
CHG['lc.tpl'] = (v, d) => { const t = S.emailTpls.find(x => x.id === v), p = proj(d.id), s = document.getElementById('f-lc-subject'), b = document.getElementById('f-lc-body'); if (!s || !b || !p) return; s.value = t ? fill(t.subject, p) : ''; b.value = t ? fill(t.body, p) : ''; rtPull('f-lc-body'); const f = s.closest('form'); if (f) f.dataset.typed = '1'; };

function leadWrite(p, c) {
  const ds = dmsOf(p.id), modes = [['note', 'Note'], ['email', 'Email'], ['text', 'Text'], ...(ds.length ? [['ig', 'Instagram']] : []), ['call', 'Call']]; if (!modes.some(m => m[0] === LC.mode)) LC.mode = 'note';
  const k = LC.mode, who = esc(first(c.name) || 'them'), keep = (id, ph, h, more = '') => `<textarea class="lc-text" id="${id}" name="text" data-keep="${k}" placeholder="${ph}" aria-label="${ph}" style="min-height:${h}px" ${more}>${esc(LC.t[k] || '')}</textarea>`;
  let body = '';
  if (k === 'note' || k === 'call') body = `<form data-form="proj.note" id="lc-note"><input type="hidden" name="id" value="${p.id}">${keep('lc-' + k, k === 'note' ? `Write a note about ${who}` : `What was said on the call with ${who}?`, 74, 'required')}<div class="lc-foot"><span class="small muted">${k === 'note' ? 'Only your team sees notes.' : 'Adds a call to the timeline.'}</span><button class="btn primary" value="${k}">${k === 'note' ? 'Save note' : 'Log call'}</button></div></form>`;
  else if (k === 'email') { const mode = S.settings.email.mode, real = mode === 'live' || mode === 'gmail', lastIn = S.messages.filter(m => m.projectId === p.id && m.dir === 'in').sort((a, b) => b.ts.localeCompare(a.ts))[0];
    body = `<form data-form="email.send" id="lc-email" class="stack tight"><input type="hidden" name="id" value="${p.id}"><input type="hidden" name="to" value="${esc(c.email || '')}"><div class="lc-mail"><label class="grow"><span class="sr-only">Subject</span><input class="inp" name="subject" id="f-lc-subject" required maxlength="200" placeholder="Subject" autocomplete="off"></label><select class="inp" data-chg="lc.tpl" data-id="${p.id}" id="lc-tpl" aria-label="Start from a template"><option value="">Use a template</option>${opts(S.emailTpls.filter(t => !t.key || EVERYDAY_EMAILS.includes(t.key)).map(t => [t.id, t.name]), '')}</select></div>${rich('', 'body', '', { h: 130, req: 1, id: 'lc-body' })}
      <div class="lc-foot"><span class="small muted">${!c.email ? 'No email address on file yet.' : real ? 'Goes to ' + esc(c.email) : '<b>Your email is not connected.</b> This is saved here, not sent.'}</span><span class="row nowrap">${lastIn ? `<button type="button" class="btn" data-act="mail.new" data-id="${p.id}" data-to="${lastIn.id}" id="lc-reply">Reply to their last</button>` : ''}<button class="btn primary" ${c.email || !real ? '' : 'disabled'}>${real ? 'Send email' : 'Save'}</button></span></div></form>`; }
  else if (k === 'text') { const tel = String(c.phone || '').replace(/[^+\d]/g, '');
    body = c.noText ? '<p class="small" style="color:var(--bad)">They replied STOP. Texts to them are off until they text START.</p>' : !textsHere() ? `<p class="small muted">Connect a texting number to send and read texts here.</p><div class="lc-foot"><a class="small" href="#connections" data-act="go" data-to="connections">Connect one</a>${tel ? `<a class="btn primary" href="sms:${esc(tel)}">Text from my phone</a>` : ''}</div>`
      : `<form data-form="text.send" id="lc-textf"><input type="hidden" name="id" value="${p.id}">${keep('f-text-body', `Write a text to ${who}`, 74, `${TXM[p.id] ? '' : 'required'} maxlength="1200"`).replace('name="text"', 'name="body"')}${txChip(p)}<div class="lc-foot"><span class="small muted">${tel ? 'Goes to ' + esc(c.phone) : 'No mobile number on file yet.'}</span><span class="row nowrap">${waPick(p)}${txAttach(p)}${txRec(p)}<button class="btn primary" ${tel ? '' : 'disabled'}>Send text</button></span></div></form>`; }
  else body = `<form data-form="dm.send" id="lc-ig"><input type="hidden" name="sub" value="${esc(ds[ds.length - 1].igSub)}">${keep('f-dm-body', `Write to ${who} on Instagram`, 74, 'required maxlength="1000"').replace('name="text"', 'name="body"')}<div class="lc-foot"><button type="button" class="linkbtn small" data-act="ig.open" data-sub="${esc(ds[ds.length - 1].igSub)}">Open the chat</button><button class="btn primary">Send on Instagram</button></div></form>`;
  return `<div class="card lc-card" id="lc-card"><div class="lc-modes" role="group" aria-label="What to write">${modes.map(([v, l]) => `<button type="button" class="${v === k ? 'on' : ''}" aria-pressed="${v === k}" data-act="lc.mode" data-v="${v}">${l}</button>`).join('')}</div>${body}</div>`;
}

/* ---------- the timeline ---------- */
const LF_IC = { email: 'M3 6h18v12H3zM3 7l9 7 9-7', text: 'M4 5h16v11H9l-5 4z', call: 'M5 4h4l2 5-3 2c1 3 3 5 5 6l2-3 5 2v4c-9 2-17-7-15-16z', note: 'M6 3h9l4 4v14H6zM9 11h7M9 15h5' };
const LF_NAMES = [['all', 'All'], ['email', 'Emails'], ['text', 'Texts'], ['call', 'Calls'], ['note', 'Notes']];
const lfIcon = k => `<span class="lf-ic ic-${k}" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${LF_IC[k]}"/></svg></span>`;
const lfCard = (k, title, at, body, o = {}) => `<article class="card lf${o.fresh ? ' fresh' : ''}" ${o.attr || ''}>${lfIcon(k)}<div class="grow"><div class="lf-head"><b>${title}</b>${o.pill || ''}${o.fresh ? pill('New', 'good') : ''}<time title="${esc(fmtDT(at))}">${esc(lfWhen(at))}</time></div>${body}</div></article>`;
const lfWhen = iso => { const n = dayDiff(today(), dayOf(iso)); return n === 0 ? fmtDT(iso).replace(/^.*?(\d{1,2}:\d{2}.*)$/, '$1') : fmtDT(iso); };
function leadFeed(p) {
  const out = [], id = p.id, now = (() => { const d = new Date(); return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; })(), near = (a, b, s) => Math.abs(Date.parse(a) - Date.parse(b)) < s * 1000;
  const mails = S.messages.filter(m => m.projectId === id), texts = (S.texts || []).filter(t => t.projectId === id);
  // Reading them here counts as reading them. What was new stays marked until the page is left.
  let seen = false; mails.concat(texts).forEach(m => { if (m.dir === 'in' && !m.read) { m.read = true; LC.fresh.add(m.id); seen = true; } }); if (seen) save();
  mails.forEach(m => { const whole = String(m.body || ''), plain = (m.dir === 'out' ? emailPlain(whole) : whole).replace(/\s+/g, ' ').trim(), peek = plain.replace(/:?\s*https?:\/\/\S+/g, '').trim(), long = plain.length > 220, open = LC.open.has(m.id);
    out.push({ ts: m.ts, k: 'email', html: lfCard('email', esc(m.subject || 'No subject'), m.ts, `<div class="small muted">${m.dir === 'in' ? 'From ' + esc(first(contactOf(p).name) || m.from) : m.auto ? 'Sent automatically' : 'From you'}</div>${open || !long ? `<div class="mail-body" style="${m.dir === 'out' ? '' : 'white-space:pre-wrap'}">${m.dir === 'out' ? emailHtml(whole) : esc(whole)}</div>${open ? mailOpens(m) : ''}` : `<p class="lf-peek">${esc(peek.slice(0, 220))}${peek.length > 220 ? '…' : ''}</p>`}<div class="row lf-acts">${long ? `<button type="button" class="linkbtn" data-act="lc.open" data-id="${m.id}" aria-expanded="${open}">${open ? 'Show less' : 'Read all'}</button>` : ''}${msgActs(m, p, true, true)}</div>`, { fresh: LC.fresh.has(m.id), pill: m.dir === 'out' && m.status === 'sent' ? mailState(m) : m.dir === 'out' ? statusPill(m.status) : '', attr: `data-mail="${m.id}"` }) }); });
  // Texts close together read as one conversation.
  { const l = texts.slice().sort((a, b) => a.ts.localeCompare(b.ts)); let g = null; const push = () => { if (!g) return; const last = g.l[g.l.length - 1], ig = g.ch === 'ig'; out.push({ ts: last.ts, k: 'text', html: lfCard('text', ig ? 'Instagram messages' : g.l.length > 1 ? 'Texts' : last.dir === 'in' ? `Text from ${esc(first(contactOf(p).name))}` : 'Text from you', last.ts, `<div class="tx-list lf-tx">${g.l.slice(-12).map(textBubble).join('')}</div>${g.l.length > 12 ? `<p class="small muted">${g.l.length - 12} earlier in this conversation. <button type="button" class="linkbtn" data-act="tab" data-tab="alltexts">See them all</button></p>` : ''}`, { fresh: g.l.some(t => LC.fresh.has(t.id)) }) }); };
    l.forEach(t => { const ch = t.ch === 'ig' ? 'ig' : 'sms'; if (g && g.ch === ch && Date.parse(t.ts) - Date.parse(g.l[g.l.length - 1].ts) < 12 * 36e5) g.l.push(t); else { push(); g = { ch, l: [t] }; } }); push(); }
  const appts = S.appts.filter(a => a.projectId === id), soon = appts.filter(a => a.start > now && a.status !== 'cancelled').sort((a, b) => a.start.localeCompare(b.start));
  appts.filter(a => !soon.includes(a)).forEach(a => { const st = new Date(a.start).toISOString(); out.push({ ts: st, k: 'call', html: lfCard('call', esc(a.title), st, `${a.location && !/^https?:/i.test(a.location) ? `<div class="small muted">${esc(a.location)}</div>` : ''}<div class="row lf-acts">${apptActs(a, now)}</div>`, { pill: a.status === 'cancelled' ? statusPill('cancelled') : a.outcome ? pill(a.outcome === 'showed' ? 'Showed up' : 'No-show', a.outcome === 'showed' ? 'good' : 'warn') : '' }) }); });
  const N = (typeof NOTES === 'object' && NOTES[id]) || {}; if (HOSTED && !N.list && !N.busy && typeof notesLoad === 'function') notesLoad(id);
  (N.calls || []).filter(c => !appts.some(a => a.callId === c.id)).forEach(c => out.push({ ts: c.at, k: 'call', html: lfCard('call', 'Recorded call', c.at, `<div class="list">${callRow(c)}</div>`) }));
  (N.list || []).forEach(x => out.push({ ts: x.up, k: 'note', html: lfCard('note', esc(x.title || 'Untitled note'), x.up, `${x.peek ? `<p class="lf-peek">${esc(x.peek)}</p>` : ''}<div class="row lf-acts"><button type="button" class="linkbtn" data-act="note.open" data-id="${esc(x.id)}" data-pid="${id}">Open the note</button></div>`) }));
  (p.activity || []).forEach((a, i) => {
    if (a.type === 'email' && !/^Not (sent|delivered)/.test(a.text) && mails.some(m => near(m.ts, a.ts, 90))) return; if (a.type === 'text' && texts.some(t => near(t.ts, a.ts, 90))) return; if ((/^Call recording/.test(a.text) && (N.calls || []).length) || (/\(the rest is in Notes and calls\)$/.test(a.text) && (N.list || []).length)) return;   // the recording or the full note is in the timeline itself
    const k = a.type === 'note' ? 'note' : ['call', 'call notes', 'meeting'].includes(a.type) ? 'call' : 'sys';
    if (k === 'sys') return out.push({ ts: a.ts, k, i, row: `<div class="lf-row"><span class="grow">${esc(a.text)}${actConnect(a)}</span><time title="${esc(fmtDT(a.ts))}">${esc(lfWhen(a.ts))}</time></div>` });
    const text = String(a.text || '').replace(/^Call: /, ''); out.push({ ts: a.ts, k, i, html: lfCard(k, k === 'note' ? 'Note' : a.type === 'meeting' ? 'Meeting' : 'Call', a.ts, `<p style="white-space:pre-wrap">${esc(text)}</p>`) }); });
  out.sort((a, b) => String(b.ts || '').localeCompare(String(a.ts || '')) || (a.i || 0) - (b.i || 0)); return { all: out, soon };
}
function leadTimeline(p) {
  const { all, soon } = leadFeed(p), has = k => all.some(x => x.k === k) || (k === 'call' && soon.length), names = LF_NAMES.filter(([k]) => k === 'all' || has(k)); if (!names.some(x => x[0] === LC.f)) LC.f = 'all';
  const l = all.filter(x => LC.f === 'all' || x.k === LC.f), show = l.slice(0, LC.n); let html = '', rows = []; const flush2 = () => { if (rows.length) html += `<div class="lf-sys">${rows.join('')}</div>`; rows = []; };
  show.forEach(x => { if (x.row) rows.push(x.row); else { flush2(); html += x.html; } }); flush2();
  const now = `${today()}T00:00`;
  return `<div class="lf-top"><h2>Timeline</h2>${names.length > 2 ? `<div class="lf-filter" role="group" aria-label="Show">${names.map(([k, n]) => `<button type="button" class="${LC.f === k ? 'on' : ''}" aria-pressed="${LC.f === k}" data-act="lc.filter" data-v="${k}">${n}</button>`).join('')}</div>` : ''}</div>
  ${soon.length && (LC.f === 'all' || LC.f === 'call') ? soon.map(a => `<article class="card lf soon">${lfIcon('call')}<div class="grow"><div class="lf-head"><b>${esc(a.title)}</b>${pill('Coming up', 'good')}<time>${esc(fmtD(a.start.slice(0, 10), { weekday: 'short', month: 'short', day: 'numeric' }))} at ${hm12(hm(a.start.slice(11)))}</time></div><div class="row lf-acts">${apptActs(a, now)}</div></div></article>`).join('') : ''}
  ${html || `<div class="card">${empty('Nothing here yet', 'Emails, texts, calls and notes show up here as they happen.')}</div>`}${l.length > show.length ? `<button type="button" class="btn block" data-act="lc.more" id="lc-older">Show older (${l.length - show.length})</button>` : ''}`;
}

/* ---------- the left side ---------- */
function leadTasks(p) {
  const ts = S.tasks.filter(t => t.projectId === p.id && !t.hidden && !t.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')), td = today(), show = LC.allTasks ? ts : ts.slice(0, 5), st = nextStep(p), nx = leadViewNow().cards.next !== false && !st[2] && p.nextOff !== st[0] ? st : null;
  return `<section class="card" id="lead-tasks"><div class="card-head"><h2>Tasks</h2></div>${nx ? `<div class="lead-next" id="lead-next"><p>${esc(nx[0])}</p><div class="row">${nx[1]}<button type="button" class="btn sm ghost" data-act="proj.nextOff" data-id="${p.id}">Dismiss</button></div></div>` : ''}
    ${show.length ? `<div class="list lead-todo">${show.map(t => `<div class="item"><label class="check"><input type="checkbox" data-chg="task.toggle" data-id="${t.id}" aria-label="Done: ${esc(t.title)}"><span></span></label><button type="button" class="linkish grow task-title" data-act="task.edit" data-id="${t.id}">${esc(t.title)}</button>${t.due ? `<span class="small nowrap ${t.due < td ? 'due-late' : t.due === td ? 'due-now' : 'muted'}">${t.due === td ? 'Today' : t.due === addDays(td, -1) ? 'Yesterday' : t.due === addDays(td, 1) ? 'Tomorrow' : esc(fmtD(t.due))}</span>` : ''}</div>`).join('')}</div>` : ''}${ts.length > show.length ? `<button type="button" class="linkbtn" data-act="lc.tasks">${ts.length - show.length} more</button>` : ''}
    <form data-form="task.add" class="row nowrap task-quick"><input type="hidden" name="projectId" value="${p.id}"><input class="inp" name="title" id="lt-title" data-smartdue required placeholder="Add a task, like: call Friday" aria-label="Add a task" autocomplete="off"><button class="btn sm">Add</button>${sdBits}</form></section>`;
}
ACT['lc.tasks'] = () => { LC.allTasks = true; render(); };
function leadSale(p, c, mm) {
  const st = stage(p.stage), lead = st.kind === 'lead' && p.status !== 'lost', won = lead ? wonStages(p) : [], pk = pkg(p.packageId), row = (l, v) => `<div class="kv"><span>${l}</span><b>${v}</b></div>`;
  return `<section class="card" id="lead-sale"><div class="card-head"><h2>${kw(lead ? 'Booking' : 'Money', 'Sale')}</h2>${p.bookedAt && !lead ? `<span class="small muted">${kw('Booked', 'Closed')} ${esc(fmtD(dayOf(p.bookedAt)))}</span>` : ''}</div>
    <div class="lead-value">${mm.est ? `<button type="button" class="kv-edit" data-act="lv.edit" data-id="${p.id}" data-k="value" title="Press to change">${mm.total ? money(mm.total) : '<span class="muted">Add a value</span>'}</button>` : `<b>${money(mm.total)}</b>`}<span class="small muted">${mm.est ? 'Estimated value' : 'Billed'}</span></div>
    <div class="kvs">${pk ? row(kw('Package', 'Offer'), esc(pk.name)) : ''}${mm.est ? '' : row('Paid', money(mm.paid)) + row('Still owed', money(mm.balance))}</div>
    ${won.length ? `<button type="button" class="btn primary block" data-act="lead.close" data-id="${p.id}" id="lead-close">${kw('Mark as booked', 'Mark as closed')}</button>` : ''}</section>`;
}
/* The documents, the ones that need something first. Everything else, and every detail, is one press away on the full page. */
function leadDocs(p) {
  const L2 = [], add = (o, kind, x, say, act, tone) => L2.push({ o, kind, x, say, act, tone, ts: x.sentAt || x.created || '' }), b = (l, act, id, more = '', cls = '') => `<button type="button" class="btn sm ${cls}" data-act="${act}" data-id="${id}" ${more}>${l}</button>`;
  S.contracts.filter(x => x.projectId === p.id).forEach(x => { const n = signersOf(x) || []; x.status === 'signed' ? add(0, 'contract', x, 'Signed. Waiting for your signature', b('Countersign', 'contract.open', x.id, '', 'primary'), 'warn') : x.status === 'countersigned' ? add(6, 'contract', x, 'Signed by everyone', b('Open', 'contract.open', x.id), 'good') : x.status === 'draft' ? add(4, 'contract', x, 'Draft', b('Finish', 'contract.open', x.id)) : docFailed(x) ? add(0, 'contract', x, 'The email did not go out', b('Fix', 'contract.open', x.id), 'bad') : add(2, 'contract', x, n.some(g => g.sig) ? `${n.filter(g => g.sig).length} of ${n.length} have signed` : x.viewedAt ? 'Opened, not signed yet' : 'Sent, not opened yet', b('Open', 'contract.open', x.id)); });
  S.invoices.filter(x => x.projectId === p.id && !x.held).forEach(x => { const s = invStatus(x), t = invTotals(x), nx = x.schedule.find(y => !y.paidAt && y.amount > 0); s === 'draft' ? add(3, 'invoice', x, `${money(t.total)}. Not sent yet`, b('Send', 'invoice.open', x.id)) : s === 'paid' || s === 'refunded' || !nx ? add(6, 'invoice', x, s === 'refunded' ? 'Refunded' : `${money(t.total)} paid`, b('Open', 'invoice.open', x.id), 'good') : add(s === 'overdue' ? 0 : 1, 'invoice', x, `${money(nx.amount)} ${s === 'overdue' ? 'late, was due' : 'due'} ${nx.due ? esc(fmtD(nx.due)) : ''}`, b('Payment link', 'pay.link', p.id, `data-inv="${x.id}"`), s === 'overdue' ? 'bad' : ''); });
  S.proposals.filter(x => x.projectId === p.id).forEach(x => (x.status === 'draft' ? add(3, 'proposal', x, 'Draft', b('Send', 'proposal.open', x.id)) : x.status === 'accepted' ? add(7, 'proposal', x, 'Accepted', b('Open', 'proposal.open', x.id), 'good') : add(2, 'proposal', x, x.viewedAt ? 'Opened ' + ago(x.viewedAt) : 'Sent, not opened yet', b('Open', 'proposal.open', x.id))));
  S.formSends.filter(x => x.projectId === p.id).forEach(x => add(x.submittedAt ? 5 : 2, 'form', Object.assign({ title: (S.forms.find(f => f.id === x.formId) || {}).name || 'Form' }, x), x.submittedAt ? 'Answered ' + ago(x.submittedAt) : 'Waiting for their answers', b(x.submittedAt ? 'Read' : 'Open', 'formsend.open', x.id), x.submittedAt ? 'good' : ''));
  L2.sort((a, z) => a.o - z.o || String(z.ts).localeCompare(String(a.ts))); const seen = {}, l = L2.filter(x => { if (x.o !== 4 && x.o !== 3) return true; const k = x.kind + x.x.title; if (seen[k]) return false; return (seen[k] = 1); }), show = l.slice(0, 4), url = HOSTED ? portalUrl(p) : '', tel = String(contactOf(p).phone || '').replace(/[^+\d]/g, '');
  return `<section class="card" id="lead-docs"><div class="card-head"><h2>Documents and payments</h2></div>${awayNote(p)}
    ${show.length ? `<div class="list">${show.map(x => `<div class="item" data-doc="${x.kind}"><div class="grow"><b>${esc(x.x.title || x.kind)}</b><div class="small ${x.tone ? 'say-' + x.tone : 'muted'}">${x.say}</div></div>${x.act}</div>`).join('')}</div>` : `<p class="small muted">Nothing sent yet. Press Send at the top.</p>`}
    <button type="button" class="linkbtn" data-act="tab" data-tab="files" id="docs-all">${L2.length > show.length ? `See all ${L2.length}` : 'Open'}, record a payment or add files</button>
    ${url ? `<div class="lead-portal"><b>Client portal</b><p class="small muted">Their own page: contract, invoices and files.</p><div class="row"><button type="button" class="btn sm" data-act="portal.copy" data-id="${p.id}" id="proj-copy">Copy link</button>${tel ? `<button type="button" class="btn sm" data-act="lead.textLink" data-id="${p.id}" data-k="portal">Text it</button>` : ''}<button type="button" class="btn sm" data-act="portal.open" data-id="${p.id}">Open</button></div></div>` : ''}</section>`;
}
// The rest of the page's parts, each with one line about where it stands. They open full size, with a way back.
function leadRest(p) {
  const say = { day: () => ((p.timeline || []).length ? `${p.timeline.length} in the timeline` : 'Timeline, photo list, vendors'), deliverables: () => { const d = p.deliverables || []; return d.length ? `${d.filter(x => x.done).length} of ${d.length} done` : 'What you owe them'; }, team: () => ((p.team || []).length ? `${p.team.length} on this` : 'Nobody yet'), notes: () => 'Long notes and call recordings', tasks: () => 'Finished tasks, hours, full history' };
  const l = tabsNow().filter(t => !['overview', 'emails', 'texts', 'files'].includes(t[0])); if (!l.length) return '';
  return `<section class="card" id="lead-rest"><div class="list">${l.map(([k, n]) => `<button type="button" class="item click" data-act="tab" data-tab="${k}"><span class="grow"><b>${n === 'Tasks and activity' ? 'Time and history' : n}</b><span class="small muted" style="display:block">${say[k] ? say[k]() : ''}</span></span><span class="muted" aria-hidden="true">›</span></button>`).join('')}</div></section>`;
}
// The top of the page, the same in both layouts: who, which stage, and the few buttons used every day.
function leadHead(p, c, conf, walkBar, one) {
  const tel = String(c.phone || '').replace(/[^+\d]/g, '');
  const sub = [projWho(p) ? 'Contact: ' + esc(projWho(p)) : '', p.eventDate ? esc(fmtLong(p.eventDate)) : S.settings.studio.kind !== 'other' ? 'No date yet' : '', p.venue ? esc(p.venue) : ''].filter(Boolean).join(' · ');
  const email = `<button type="button" class="btn" ${one ? 'data-act="lc.mode" data-v="email"' : `data-act="mail.new" data-id="${p.id}"`} id="reach-email">Email</button>`;
  const text = !tel ? '' : textsHere() ? `<button type="button" class="btn" ${one ? 'data-act="lc.mode" data-v="text"' : 'data-act="reach.text"'} id="reach-text">Text</button>` : `<a class="btn" href="sms:${esc(tel)}" id="reach-text">Text</a>`;
  const ways = msgWay(p) === 'text' ? [text, email] : [email, text];   // the usual way to write to clients comes first
  return `<div class="row between lead-bar">${wayBack(p.bookedAt ? 'projects' : 'pipeline')}<div class="row">${walkBar}${lookSwitch()}</div></div>
  <div class="row between top lead-headrow"><div style="min-width:0"><div class="row lead-top"><h1>${esc(projLabel(p))}</h1>${stagePick(p, 'lead-stage')}${keptAll(p).map(x => `<span class="tag k-now">${esc(stage(x.stage).name)} in ${esc(x.pipe.name)}</span>`).join('')}${p.status === 'lost' ? pill('Lost', 'bad') : ''}</div>${sub ? `<p class="small muted lead-sub">${sub}</p>` : ''}</div>
    <div class="row proj-acts">${sendMenu(p)}${ways.join('')}${tel ? `<a class="btn" href="tel:${esc(tel)}" id="reach-call">Call</a>` : ''}${one && (S.settings.sessionTypes || []).some(t => !t.off) && p.status !== 'lost' && typeof ACT['sched.public'] === 'function' ? `<button type="button" class="btn" data-act="sched.public" data-pid="${p.id}" id="reach-book" data-wide>Book a time</button>` : ''}<button type="button" class="btn" data-act="proj.more" data-id="${p.id}" id="lead-more">More</button></div></div>${autoOff(p)}${dateClash(p, conf)}`;
}
function leadOne(p, c, mm, conf, walkBar, body) {
  lcFor(p); if (V.tab === 'emails') { V.tab = 'overview'; LC.mode = 'email'; } else if (V.tab === 'texts') { V.tab = 'overview'; LC.mode = dmsOf(p.id).length && !textsOf(p.id).length ? 'ig' : 'text'; }
  const lv = leadViewNow(), show = k => lv.cards[k] !== false, runs = S.runs.filter(r => r.projectId === p.id), head = leadHead(p, c, conf, walkBar, true);
  if (V.tab !== 'overview') { const n = V.tab === 'alltexts' ? 'Texts' : (tabsNow(true).find(x => x[0] === V.tab) || [])[1] || '', t = n === 'Tasks and activity' ? 'Time and history' : n; return `${head}<div class="lead-full"><button type="button" class="linkbtn lead-back" data-act="tab" data-tab="overview" id="lead-back">‹ Back to ${esc(projLabel(p))}</button><h2>${t}</h2>${V.tab === 'alltexts' ? PT.texts(p) : body()}</div>`; }
  return `${head}<div class="seg lead-panes" role="group" aria-label="Show">${[['feed', 'Timeline'], ['info', 'Details']].map(([v, l]) => `<button type="button" class="${LC.pane === v ? 'on' : ''}" aria-pressed="${LC.pane === v}" data-act="lc.pane" data-v="${v}">${l}</button>`).join('')}</div>
  <div class="lead-one" id="lead-one" data-pane="${LC.pane}"><div class="lead-info stack">${leadTasks(p)}${show('pay') ? leadSale(p, c, mm) : ''}${leadDocs(p)}${show('client') ? leadContact(p, c, true) : ''}${leadDetails(p, c, lv, show('pay') ? ['value', 'package', 'stage'] : ['stage'])}${show('team') && runs.some(r => r.status === 'active') ? leadRuns(p, runs) : ''}${leadRest(p)}</div>
  <div class="lead-feed stack">${leadWrite(p, c)}${leadTimeline(p)}</div></div>`;
}
