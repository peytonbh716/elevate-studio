'use strict';
/* Final proposals (3.4.0): the pages a client goes through, and the studio's window for them. The rules (what is made, when it is owed) are in
   engine.js under "Final proposals"; the server's checks are portalOp and payable in src/ctx-extra.js. Every page reads the one invoice, so the
   invoice, the agreement and the payment can never show different numbers. */
const FP_PAGES = [['cover', 'Welcome', 'See the details'], ['invoice', 'Your invoice', 'Continue to the agreement'], ['sign', 'Read and sign', ''], ['pay', 'Payment', ''], ['done', 'Thank you', '']];
// The words of a page: the ones on this proposal, else the studio's usual ones, else plain ones.
const fpCfg = (pr, k) => Object.assign({}, (S.settings.finalPages || {})[k], (pr && pr.pg || {})[k]);
const fpLink = v => (/^(https?:\/\/|mailto:|tel:)[^\s"'<>]+$/i.test(String(v || '').trim()) ? String(v).trim() : '');
function fpTop(pr, p, k, title, words) {
  const c = fpCfg(pr, k), img = ppUrl(c.img), t = c.t ? fill(c.t, p) : title, w = c.w ? fill(c.w, p) : words || '', u = fpLink(c.url);
  return `${img ? `<img class="fp-img" src="${esc(img)}" alt="">` : ''}${t ? `<h2 class="fp-h">${esc(t)}</h2>` : ''}${w ? `<p class="fp-w">${esc(w).replace(/\n/g, '<br>')}</p>` : ''}${c.b2 && u ? `<p><a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${esc(c.b2)}</a></p>` : ''}`;
}
/* The invoice as a page: who it is from and for, its number and date, every line, tax, total, and every payment with its date. */
function invPaper(inv, p) {
  const t = invTotals(inv), st = S.settings.studio, c = contactOf(p), br = (S.settings.custom || {}).brand || st.brand || {}, logo = brandImg(br.logo), li = l => l.filter(Boolean).map(x => `<div>${esc(x)}</div>`).join('');
  return `<div class="ivp" id="inv-paper"><div class="ivp-top"><div>${logo ? `<img class="ivp-logo" src="${esc(logo)}" alt="${esc(st.name)}">` : `<b class="ivp-name">${esc(st.name)}</b>`}<div class="small muted">${li([logo ? st.name : '', st.owner !== st.name ? st.owner : '', st.email, st.phone, String(st.website || '').replace(/^https?:\/\//, '')])}</div></div>
    <div class="ivp-no"><b>Invoice</b><div class="small muted">${li([inv.number, plainDate(dayOf(inv.sentAt || inv.created))])}</div></div></div>
  <div class="ivp-for"><span class="small muted">For</span><b>${esc(coupleName(c))}</b><div class="small muted">${li([c.email, c.phone, p.eventDate ? evLong(p) : '', p.venue])}</div></div>
  <div class="tblwrap"><table class="tbl ivp-t"><tbody>${inv.items.filter(x => x.desc).map(x => `<tr><td><b>${esc(x.desc)}</b>${x.qty !== 1 ? ` <span class="muted">× ${esc(x.qty)}</span>` : ''}${incList(x)}</td><td class="num">${money(x.qty * x.price)}</td></tr>`).join('')}
    ${t.disc || t.tax ? `<tr class="ivp-s"><td>Subtotal</td><td class="num">${money(t.sub)}</td></tr>` : ''}${t.disc ? `<tr class="ivp-s"><td>Discount</td><td class="num">−${money(t.disc)}</td></tr>` : ''}${t.tax ? `<tr class="ivp-s"><td>Sales tax (${esc(Number(inv.taxRate))}%)</td><td class="num">${money(t.tax)}</td></tr>` : ''}<tr class="ivp-tot"><td><b>Total</b></td><td class="num"><b>${money(t.total)}</b></td></tr></tbody></table></div>
  <h3 class="fp-sub">${inv.schedule.length > 1 ? 'Your payments' : 'Payment'}</h3><div class="list" id="ivp-pays">${inv.schedule.map(x => `<div class="item"><div class="grow"><b>${esc(x.label)}</b><div class="small muted">${x.paidAt ? 'Paid' + refundSay(x) : x.due ? 'Due ' + esc(fmtD(x.due)) : ''}</div></div><span class="num">${money(x.amount)}</span></div>`).join('')}</div>${inv.monthly ? `<p class="small muted" style="margin-top:8px">Then ${money(inv.monthly)} every month, month to month.</p>` : ''}
  ${inv.autopayMust && inv.schedule.length > 1 ? '<p class="small muted" style="margin-top:8px">Paid by card. After the first payment, the rest are charged automatically on the dates above.</p>' : ''}${inv.notes ? `<p class="small muted" style="margin-top:8px">${esc(inv.notes).replace(/\n/g, '<br>')}</p>` : ''}</div>`;
}
const ddSlugs = doc => (ddHas(doc) && (ddStyleOf(doc) || {}).slugs) || [];

function finalFlow(pr, p) {
  const inv = finalInv(pr), c = S.contracts.find(x => x.id === pr.contractId), done = pr.status === 'accepted'; if (!inv) return empty('Invoice missing', '');
  const list = FP_PAGES.map((x, i) => i).filter(i => i !== 2 || c), pages = ddSlugs(pr), next = inv.schedule.find(x => !x.paidAt), paid1 = inv.schedule.some(x => x.paidAt);
  if (!list.includes(PD.step)) PD.step = 0; if (PD.step === 3 && (!done || (paid1 && !PD.stay) || !next)) PD.step = done ? 4 : c ? 2 : 1; if (PD.step === 4 && !done) PD.step = 0;
  const at = list.indexOf(PD.step), name = k => (fpCfg(pr, FP_PAGES[k][0]).t ? fill(fpCfg(pr, FP_PAGES[k][0]).t, p) : FP_PAGES[k][1]), go = (n, l) => `<button class="btn primary" data-act="pp.step" data-s="${n}">${esc(l)}</button>`, back = n => `<button class="btn" data-act="pp.step" data-s="${n}">Back</button>`;
  const steps = `<div class="stepbar" role="group" aria-label="Step ${at + 1} of ${list.length}: ${esc(FP_PAGES[PD.step][1])}"><div class="stepbar-top"><b>${esc(FP_PAGES[PD.step][1])}</b><span>Step ${at + 1} of ${list.length}</span></div><div class="stepbar-track" aria-hidden="true">${list.map((n, i) => `<i class="${i < at ? 'done' : i === at ? 'on' : ''}"></i>`).join('')}</div></div>`;
  const lab = fpCfg(pr, 'cover').btn || FP_PAGES[0][2], look = ddHas(pr) ? ddStyleOf(pr) : null; let body = '';
  if (PD.step === 0) {
    if (look) { ppFonts(look); const n = Math.min(PD.pgn || 0, Math.max(0, pages.length - 1)), last = n >= pages.length - 1; return `<div class="dd-wrap">${ddFrame('proposal', pr)}<div class="dd-bar" id="dd-bar"><span class="grow">${pages.length > 1 ? `<span class="small muted">Page ${n + 1} of ${pages.length}</span>` : ''}</span>${n ? `<button class="btn" data-act="pp.page" data-n="${n - 1}">Back</button>` : ''}${last ? go(1, lab) : `<button class="btn primary" data-act="pp.page" data-n="${n + 1}">Next</button>`}</div></div>`; }
    body = `<div class="fp-cover">${fpTop(pr, p, 'cover', pr.title, pr.message)}<div class="fp-go">${go(1, lab)}</div></div>`;
  } else if (PD.step === 1) body = `${fpTop(pr, p, 'invoice', '', '')}${invPaper(inv, p)}<div class="modal-foot">${back(0)}${done ? go(3, 'Go to payment') : c ? go(2, fpCfg(pr, 'invoice').btn || FP_PAGES[1][2]) : `<button class="btn primary" data-act="pp.finYes" data-id="${pr.id}">${esc(fpCfg(pr, 'invoice').btn || 'Looks good, continue')}</button>`}</div>`;
  else if (PD.step === 2) body = `${fpTop(pr, p, 'sign', '', '')}${bundleView(c, p, true)}${done ? '' : `<div class="modal-foot">${back(1)}</div>`}`;
  else if (PD.step === 3) body = `${fpTop(pr, p, 'pay', '', '')}${payBlock(inv, p, true)}`;
  else body = `<div class="fp-cover">${fpTop(pr, p, 'done', p.eventDate && (S.settings.studio || {}).kind !== 'other' ? 'You are booked' : 'You are in', p.eventDate && (S.settings.studio || {}).kind !== 'other' ? `Thank you. ${evLong(p)} ${lastDay(p) > p.eventDate ? 'are' : 'is'} officially yours.` : 'Thank you. Everything is signed and your payment is recorded.')}<div class="fp-go">${fpLink(fpCfg(pr, 'done').burl) && fpCfg(pr, 'done').btn ? `<a class="btn primary" href="${esc(fpLink(fpCfg(pr, 'done').burl))}" target="_blank" rel="noopener">${esc(fpCfg(pr, 'done').btn)}</a>` : `<button class="btn primary" data-act="portal.home">Go to your page</button>`}${next && !paid1 ? go(3, 'Make a payment') : ''}</div></div>`;
  if (look) return `<div class="pp pp-doc" style="${esc(ppVars(look))}"><div class="pp-in"><div class="pp-b pp-top">${steps}</div><div class="pp-b"><div class="pp-card">${body}</div></div></div></div>`;
  return `<div class="doc fp" style="max-width:820px">${steps}${body}</div>`;
}
ACT['pp.finYes'] = d => { const pr = S.proposals.find(x => x.id === d.id); acceptProposal(pr); PD.step = 3; commit(); ppTop(); };
ACT['pp.page'] = d => { PD.pgn = Math.max(0, Number(d.n) || 0); render(); setTimeout(() => { const e = document.querySelector('.dd-doc'); if (e && e.getBoundingClientRect().top < 0) e.scrollIntoView({ block: 'start' }); }, 60); };

/* ---------- a contract and everything that goes with it ----------
   One person signs all of theirs, one after another, then the next person. The payment waits until every one is signed. */
const bundleList = c => [c].concat(extrasOf(c)).filter(x => x.status !== 'draft');
// Who may still sign on this page: the clients in their own portal, the other person on their own link. Nobody sees a box for someone else's link.
const sigMine = c => { if (!c || c.clientSig || c.who === 'studio') return []; const me = S.settings.payerId || '', l = signersOf(c); if (!l) return [{ id: '', name: contactOf(proj(c.projectId)).name || 'Client', sig: null, role: 'client' }]; return l.filter(g => !g.sig && (me && c.otherId === me ? g.py === me : !g.py)); };
const needsMe = (x, who) => sigMine(x).some(g => !who || g.name === who);
function bundleNow(c) { const l = bundleList(c), seen = PD.docId && l.find(x => x.id === PD.docId); if (seen) return seen; return (SIG.me && l.find(x => needsMe(x, SIG.me))) || l.find(x => needsMe(x, '')) || l[0]; }
function bundleView(c, p, inFlow) {
  const l = bundleList(c), cur = bundleNow(c), left = l.filter(x => needsMe(x, '')).length;
  const tabs = l.length > 1 ? `<div class="bdl" id="bdl"><div class="small muted">${left ? `${left} of ${l.length} documents still to sign` : 'Every document is signed'}</div><div class="row">${l.map((x, i) => `<button type="button" class="btn sm${x === cur ? ' primary' : ''}" data-act="pp.doc" data-id="${x.id}" aria-pressed="${x === cur}">${!needsMe(x, '') ? '✓ ' : ''}${esc(x.title)}</button>`).join('')}</div></div>` : '';
  const read = cur.who === 'studio' ? `<div class="doc-read"><div class="body">${contractBody(cur.bodyFinal, false, cur)}</div><p class="small muted" style="margin-top:12px">Signed by ${esc(endDot(S.settings.studio.owner || S.settings.studio.name))} This one is for you to read. You do not sign it.</p></div>` : signBlock(cur, p, inFlow);
  return tabs + (inFlow ? read : `<div class="doc">${read}</div>`) + (!needsMe(cur, '') ? (left ? `<div class="modal-foot"><button class="btn primary" data-act="pp.doc" data-id="${(l.find(x => needsMe(x, SIG.me)) || l.find(x => needsMe(x, ''))).id}" id="bdl-next">Next document</button></div>` : inFlow ? '<div class="modal-foot"><button class="btn primary" data-act="pp.step" data-s="3">Continue to payment</button></div>' : '') : '');
}
ACT['pp.doc'] = d => { PD.docId = d.id; SIG.p = {}; SIG.spots = {}; SIG.fills = {}; render(); ppTop(); };

/* ---------- places to sign, and boxes to type in, inside the text ----------
   Everyone who may sign here signs on the same page. SIG.p holds what each person has done so far, by signer: name, mode, strokes, agree.
   SIG.spots holds the places they have pressed, SIG.fills what was typed in the boxes. */
let CLIVE = false;   // true while the page a client signs on is drawn: only there are the boxes and buttons real
const cLive = fn => { const w = CLIVE; CLIVE = true; try { return fn(); } finally { CLIVE = w; } };
const sigOf = g => { const k = g.id || 'one'; return (SIG.p = SIG.p || {})[k] || (SIG.p[k] = { name: g.name, mode: 'typed', strokes: [], agree: false }); };
const spotKey = (c, i, g) => c.id + ':' + i + ':' + (g.id || 'one');
const spotsLeft = (c, g) => (g ? [g] : sigMine(c)).flatMap(x => spotsFor(c, x.id).filter(i => !(SIG.spots || {})[spotKey(c, i, x)]).map(i => [i, x]));
const blinNow = (c, b) => ((SIG.fills || {})[b.id] != null ? SIG.fills[b.id] : (c.vals || {})[b.id] || '');
const blanksMine = c => { const seen = new Set(); return sigMine(c).flatMap(g => blanksFor(c, g)).filter(b => !seen.has(b.id) && seen.add(b.id)); };
const blanksLeft = c => blanksMine(c).filter(b => b.req && !blankVal(blinNow(c, b)));
const spotMark = (g, s) => (s && s.mode === 'drawn' && s.strokes ? sigView(s).split('</svg>')[0] + '</svg>' : `<span class="sig-typed">${esc((s || g).name)}</span>`);
function spotView(i, who, c) {
  const list = (c && signersOf(c)) || [{ id: '', name: 'Client', sig: c && c.clientSig, role: 'client' }], can = CLIVE && c && c.status === 'sent' ? sigMine(c) : [], mine = list.filter((g, n) => !who || signerRole(g, n) === who);
  return `<div class="spots">${mine.map(g => { const at = g.sig && g.sig.spots && g.sig.spots[i], on = !g.sig && can.some(x => x.id === g.id), tap = on && (SIG.spots || {})[spotKey(c, i, g)];
    return `<div class="spot${at || tap ? ' ok' : ''}${on && !tap ? ' todo' : ''}">${at ? `${spotMark(g, g.sig)}<small>${esc(g.name)}, ${esc(fmtD(String(at).slice(0, 10)))}</small>` : tap ? `<span class="sig-typed">${esc(sigOf(g).name || g.name)}</span><small>${esc(g.name)}, today</small>` : on ? `<button type="button" class="btn sm primary" data-act="sig.spot" data-spot="${i}" data-c="${c.id}" data-g="${esc(g.id)}">Sign here</button><small>${esc(g.name)}</small>` : `<span class="spot-line"></span><small>${esc(g.name)}</small>`}</div>`; }).join('')}</div>`;
}
// Pressing one marks it in place: the page does not jump, also inside a designed agreement.
ACT['sig.spot'] = d => { const c = S.contracts.find(x => x.id === d.c), g = c && sigMine(c).find(x => x.id === (d.g || '')); if (!g) return; SIG.spots = Object.assign({}, SIG.spots, { [spotKey(c, d.spot, g)]: true }); const s = spotsOf(c)[Number(d.spot)];
  signDocs().forEach(w => { const b = w.querySelector(`button[data-spot="${d.spot}"][data-g="${d.g || ''}"]`), box = b && b.closest('.spots'); if (box) box.outerHTML = cLive(() => spotView(Number(d.spot), s ? s.who : '', c)); }); jumpDraw(c); };
const signDocs = () => [document].concat([...document.querySelectorAll('.dd-doc iframe')].map(f => { try { return f.contentDocument; } catch (e) { return null; } }).filter(Boolean));
// The next thing left to do, in the order of the text: an empty box, or a place to sign.
const spotGo = (c, only) => { for (const w of signDocs()) { const l = [...w.querySelectorAll('input[data-blin], button[data-spot]')].filter(x => x.offsetParent && (x.dataset.spot ? !only || x.dataset.g === (only.id || '') : x.dataset.req && !x.value.trim())); if (l.length) { l[0].scrollIntoView({ behavior: 'smooth', block: 'center' }); l[0].focus({ preventScroll: true }); return true; } } return false; };
function jumpHTML(c) { const ppl = sigMine(c), all = ppl.reduce((n, g) => n + spotsFor(c, g.id).length, 0) + blanksMine(c).filter(b => b.req).length, left = spotsLeft(c).length + blanksLeft(c).length; return all ? `<span class="small muted">${left ? `${all - left} of ${all} places inside done` : 'Every place inside is done'}</span><button type="button" class="btn sm" data-act="portal.toSign">${left ? 'Next place' : 'Go to the signature'}</button>` : '<span class="small muted">Read it through, then sign at the end.</span><button type="button" class="btn sm" data-act="portal.toSign">Go to the signature</button>'; }
const jumpDraw = c => { const bar = document.getElementById('sign-jump'); if (bar) bar.innerHTML = jumpHTML(c); };
// Typing in one box fills every other spot the same blank has, also inside a designed agreement.
function blType(el) { const id = el.dataset && el.dataset.blin; if (!id) return; SIG.fills = Object.assign({}, SIG.fills, { [id]: el.value }); el.style.width = blWide(el.value || el.placeholder); el.classList.toggle('on', !!el.value.trim());
  signDocs().forEach(w => { w.querySelectorAll(`input[data-blin="${id}"]`).forEach(x => { if (x !== el) { x.value = el.value; x.style.width = el.style.width; x.classList.toggle('on', !!el.value.trim()); } }); }); const f = document.getElementById('sign-form'), c = f && S.contracts.find(x => x.id === f.elements.id.value); if (c) jumpDraw(c); }
const blWide = v => Math.min(34, Math.max(12, String(v || '').length + 3)) + 'ch';

/* ---------- the studio's side ---------- */
// The question at the top of a new proposal.
const finalAsk = on => `<div class="fp-ask" role="radiogroup" aria-label="Does the client still choose, or is this final?"><b>Does the client still choose, or is this final?</b><div class="fp-two">${[['', 'They still choose', 'They pick a package and add-ons, then sign and pay.'], ['1', 'It is final', 'You set everything. They see the invoice, sign and pay.']].map(o => `<label class="fp-opt"><input type="radio" name="final" value="${o[0]}" data-chg="fin.mode" ${!!on === !!o[0] ? 'checked' : ''}><span><b>${o[1]}</b><small>${o[2]}</small></span></label>`).join('')}</div></div>`;
CHG['fin.mode'] = (v, d, el) => { const f = el.closest('form'); finMode(f, el.value === '1'); };
function finMode(f, fin) {
  f.classList.toggle('is-final', fin); const t = (id, a, b) => { const e = f.querySelector(id); if (e) e.textContent = fin ? b : a; };
  t('#pr-packs>span', kw('Packages to offer', 'Offers to show'), kw('The package they are booking', 'The offer they are taking')); t('#prop-addons summary', 'Add-ons they can pick', 'Add-ons they are getting'); t('#pr-go', 'Save and send', 'Next: the invoice');
  const nt = f.querySelector('[name="message"]'); if (nt) { const a = nt.dataset.a || (nt.dataset.a = nt.value), z = kw('Everything we talked about is here: the details, the agreement and the first payment.', 'Everything we talked about is here: the details, the agreement and the first payment.'); if (fin && nt.value === a) nt.value = z; else if (!fin && nt.value === z) nt.value = a; }
  const pl = f.querySelector('#prop-plans'); if (pl) pl.hidden = fin; const ad = f.querySelector('#prop-addons'); if (ad && fin) ad.open = true;
  if (fin) { const l = [...f.querySelectorAll('[name="packageIds[]"]')], on = l.filter(x => x.checked); on.slice(1).forEach(x => { x.checked = false; }); if (!on.length && l.length === 1) l[0].checked = true; }
}
if (typeof document !== 'undefined') document.addEventListener('change', e => { const x = e.target, f = x.name === 'packageIds[]' && x.checked && x.closest('form.is-final'); if (f) f.querySelectorAll('[name="packageIds[]"]').forEach(y => { if (y !== x) y.checked = false; }); });

/* Extra documents and wording for one client. XTR holds what was added while the window is open. */
let XTR = [], XTF = { text: '', name: '' };
const XTR_WHO = [['client', 'The client'], ['all', 'Everyone: the client, another person, and you'], ['studio', 'Only you. The client reads it'], ['third', 'Only another person, on their own link']];
const extraName = x => (x.tplId ? (S.contractTpls.find(t => t.id === x.tplId) || {}).name : x.title) || 'Document';
function extraRows(list, act) { return list.length ? `<div class="list" id="xt-list">${list.map(x => `<div class="item"><div class="grow"><b>${esc(x.title || extraName(x))}</b><div class="small muted">${esc((XTR_WHO.find(w => w[0] === (x.who || 'client')) || XTR_WHO[0])[1])}${x.third ? '. Also ' + esc(x.third) + (x.email && x.who === 'all' ? ', on their own link' : '') : x.otherId ? '. ' + esc((x.signers.find(g => g.py) || {}).name || '') + ' signs on their own link' : ''}</div></div>${act(x)}</div>`).join('')}</div>` : ''; }
function extraForm(k, list) {
  return `<details class="pd-more" id="xt-add"${list ? ' open' : ''}><summary>Attach extra documents</summary><div style="margin-top:10px"><p class="small muted" style="margin-bottom:10px">Such as a model release or an NDA. They go out together, and each person signs all of theirs in one visit, before the payment.</p><div id="xt-rows">${list || extraRows(XTR, x => `<button type="button" class="btn sm ghost" data-act="xt.rm" data-id="${x.id}">Remove</button>`)}</div>
    <div class="fgrid" style="margin-top:8px">${sel('Document', 'xtTpl', [['', 'Choose one']].concat(S.contractTpls.map(t => [t.id, t.name]), [['__file', 'A file I upload (PDF, Word or text)']]), '', { id: 'xt-tpl', attrs: 'data-chg="xt.tpl"' })}${sel('Who signs it?', 'xtWho', XTR_WHO, 'client', { id: 'xt-who', attrs: 'data-chg="xt.who"' })}</div>
    <div id="xt-file" hidden style="margin-top:8px"><label class="btn sm">Choose a file<input type="file" accept=".pdf,.docx,.txt,.md" data-chg="xt.file" style="position:absolute;left:-9999px"></label> <span class="small muted" id="xt-fname">No file yet</span></div>
    ${otherBox()}
    <div class="row" style="margin-top:10px"><button type="button" class="btn sm" data-act="${k === 'ct' ? 'xt.ct' : 'xt.add'}" id="xt-go">Attach it</button></div></div></details>`;
}
CHG['xt.tpl'] = v => { document.getElementById('xt-file').hidden = v !== '__file'; };
// The other person: their name and email. With an email they get a link of their own, and see only this document.
const otherBox = () => `<div id="xt-third" hidden style="margin-top:8px"><div class="fgrid">${fld("The other person's full name", 'xtName', '', { id: 'xt-name' })}${fld('Their email', 'xtEmail', '', { type: 'email', id: 'xt-email', help: 'They get their own link, see only this document, fill in their own details and sign.' })}</div><div id="xt-pays" hidden style="margin-top:8px">${chk('Let them see and pay the invoices from their link too', 'xtPays', false, { id: 'xt-pay' })}</div></div>`;
CHG['xt.who'] = v => { document.getElementById('xt-third').hidden = !['all', 'third'].includes(v); document.getElementById('xt-pays').hidden = v !== 'all'; };
function otherRead(v, who) { const name = String(v.xtName || '').trim(), mail = String(v.xtEmail || '').trim(); if (!name) return toast("Type the other person's full name.", 'bad'); if ((mail || who === 'third') && !/^\S+@\S+\.\S+$/.test(mail)) return toast('Type their email, so their link can reach them.', 'bad'); return { third: name, email: mail, pays: !!v.xtPays }; }
CHG['xt.file'] = async (v, d, el) => { const f = el.files[0]; el.value = ''; if (!f) return; if (!/\.(pdf|docx|txt|md)$/i.test(f.name)) return toast('Choose a PDF, Word or text file.', 'bad'); if (f.size > 12e6) return toast('That file is too large.', 'bad'); const n = document.getElementById('xt-fname'); if (n) n.textContent = 'Reading it…'; try { XTF = { text: /\.pdf$/i.test(f.name) ? await pdfContract(f) : contractClean(/\.docx$/i.test(f.name) ? await docxText(await f.arrayBuffer()) : await f.text()), name: f.name.replace(/\.[a-z]+$/i, '').replace(/[_-]+/g, ' ').trim() }; if (n) n.textContent = f.name; } catch (e) { if (n) n.textContent = 'No file yet'; toast(e.message || 'That file could not be read.', 'bad'); } };
// Reads the row under the list. Gives back what to attach, or says what is missing.
function extraRead(v) {
  const file = v.xtTpl === '__file', who = v.xtWho || 'client'; if (!v.xtTpl) return toast('Choose the document first.', 'bad'); if (file && !XTF.text) return toast('Choose the file first.', 'bad'); const o = ['all', 'third'].includes(who) ? otherRead(v, who) : { third: '', email: '' }; if (!o) return;
  const x = Object.assign({ id: uid('x'), tplId: file ? '' : v.xtTpl, title: file ? XTF.name : '', body: file ? XTF.text : '', who }, o); XTF = { text: '', name: '' }; return x;
}
ACT['xt.add'] = (d, el) => { const x = extraRead(formVals(el.closest('form'))); if (!x) return; XTR.push(x); xtDraw(); toast('Attached'); };
ACT['xt.rm'] = d => { XTR = XTR.filter(x => x.id !== d.id); xtDraw(); };
function xtDraw() { const b = document.getElementById('xt-rows'); if (b) b.innerHTML = extraRows(XTR, x => `<button type="button" class="btn sm ghost" data-act="xt.rm" data-id="${x.id}">Remove</button>`); const f = document.querySelector('#xt-tpl, #f-xt-tpl'); ['f-xt-tpl', 'f-xt-name', 'f-xt-email'].forEach(i => { const e = document.getElementById(i); if (e) e.value = ''; }); const n = document.getElementById('xt-file'); if (n) n.hidden = true; const fn = document.getElementById('xt-fname'); if (fn) fn.textContent = 'No file yet'; return f; }
// On a contract that is open: attached at once.
ACT['xt.ct'] = (d, el) => { const v0 = formVals(el.closest('form')), x = extraRead(v0); if (!x) return; const [c] = contractKeep(el), p = proj(c.projectId); if (x.who === 'third') newThirdParty(p, { name: x.third, email: x.email, tplId: x.tplId, body: x.body, title: x.title, parentId: c.id }); else newExtra(p, x, c); commit(); ACT['contract.open']({ id: c.id }); toast('Attached. It goes out with the contract.'); };
ACT['xt.ctrm'] = (d, el) => { const [c] = contractKeep(el); S.contracts = S.contracts.filter(x => !(x.id === d.id && x.status === 'draft')); commit(); ACT['contract.open']({ id: c.id }); };
const extraBox = c => { const l = extrasOf(c); return extraForm('ct', l.length ? extraRows(l, x => `<button type="button" class="btn sm" data-act="third.edit" data-id="${x.id}">Read or edit</button><button type="button" class="btn sm ghost" data-act="xt.ctrm" data-id="${x.id}">Remove</button>`) : ''); };

/* Saved clauses: wording used now and then, added to one contract without touching the template. */
const clauses = () => S.settings.clauses || (S.settings.clauses = []);
const clauseForm = () => `<details class="pd-more" id="cl-add"><summary>Add wording to just this contract</summary><div class="stack" style="margin-top:10px">${clauses().length ? sel('Start from a saved clause', 'clPick', [['', 'Choose one']].concat(clauses().map(x => [x.id, x.name])), '', { id: 'cl-pick', attrs: 'data-chg="cl.pick"' }) : ''}${rich('The wording', 'clause', '', { mini: 1, h: 90, id: 'cl-text', help: 'It goes in before the signatures. The template stays as it is.' })}<div class="row"><input class="inp" id="cl-name" placeholder="Name, such as Travel" aria-label="Name of this clause" maxlength="60" style="max-width:220px"><button type="button" class="btn sm" data-act="cl.save">Save it for next time</button></div></div></details>`;
CHG['cl.pick'] = v => { const x = clauses().find(y => y.id === v), t = document.getElementById('f-cl-text'); if (x && t) t.value = (t.value.trim() ? t.value.replace(/\s+$/, '') + '\n\n' : '') + x.text; if (x && t) rtPull(t.id); };
ACT['cl.save'] = () => { const t = document.getElementById('f-cl-text'), n = document.getElementById('cl-name'); if (!t || !t.value.trim()) return toast('Type the wording first.', 'bad'); if (!n.value.trim()) { n.focus(); return toast('Give it a name.', 'bad'); } if (clauses().length >= 60) return toast('You can keep sixty clauses.', 'bad'); clauses().push({ id: uid('cl'), name: n.value.trim().slice(0, 60), text: t.value.trim().slice(0, 6000) }); save(); n.value = ''; toast('Saved. Find it here next time.'); };
// In the contract editor: a saved clause goes at the end of the text, before the signatures.
CHG['cl.put'] = (v, d, el) => { el.value = ''; const x = clauses().find(y => y.id === v), ta = el.closest('form').querySelector('textarea[name="body"]'); if (!x || !ta) return; const c = { body: ta.value }; clauseIn(c, x.text); ta.value = c.body; rtPull(ta.id); toast('Added to the text'); };
ACT['cl.edit'] = () => openModal('Saved clauses', `<div class="stack">${clauses().length ? `<div class="list">${clauses().map(x => `<div class="item"><div class="grow"><b>${esc(x.name)}</b><div class="small muted">${esc(x.text.slice(0, 120))}</div></div><button class="btn sm" data-act="cl.open" data-id="${x.id}">Edit</button><button class="btn sm ghost" data-act="cl.rm" data-id="${x.id}">Delete</button></div>`).join('')}</div>` : '<p class="small muted">Wording you use now and then, such as travel or overtime. Add it to one contract without changing your template.</p>'}<div><button class="btn primary" data-act="cl.open">New clause</button></div></div>`);
ACT['cl.open'] = d => { const x = clauses().find(y => y.id === d.id) || { id: '', name: '', text: '' }; openModal(x.id ? 'Edit clause' : 'New clause', `<form data-form="cl.save" class="stack"><input type="hidden" name="id" value="${x.id}">${fld('Name', 'name', x.name, { req: 1, attrs: 'maxlength="60"' })}${rich('Wording', 'text', x.text, { mini: 1, h: 160, id: 'cl-words' })}${foot('Save')}</form>`); };
FORM['cl.save'] = v => { if (!String(v.text || '').trim()) return toast('Type the wording first.', 'bad'); let x = clauses().find(y => y.id === v.id); if (!x) { x = { id: uid('cl') }; clauses().push(x); } x.name = String(v.name).trim().slice(0, 60); x.text = String(v.text).trim().slice(0, 6000); commit(); ACT['cl.edit'](); };
ACT['cl.rm'] = d => { S.settings.clauses = clauses().filter(x => x.id !== d.id); commit(); ACT['cl.edit'](); };

// The window for one final proposal: what is on it, and the four things to do with it.
function finalOpen(pr, p) {
  const inv = finalInv(pr), t = inv ? invTotals(inv) : null, draft = pr.status === 'draft', lock = finalLocked(pr), tpl = pr.contractTplId === '__offer' ? offerTpl(pr.selected && pr.selected.packageId) || S.contractTpls[0] : S.contractTpls.find(x => x.id === pr.contractTplId) || S.contractTpls[0], line = (l, v, b) => `<div class="item"><div class="grow"><b>${l}</b><div class="small muted">${v}</div></div>${b || ''}</div>`;
  openModal(pr.title, `<div class="stack" id="fin-open"><div class="row">${statusPill(pr.status, pr)}<span class="tag">Final</span><span class="small muted">${pr.sentAt ? 'Sent ' + fmtDT(pr.sentAt) : 'Not sent yet'}${pr.viewedAt ? ' · opened ' + fmtDT(pr.viewedAt) : ''}${pr.acceptedAt ? ' · signed ' + fmtDT(pr.acceptedAt) : ''}</span></div>${failNote(pr)}${propUntil(pr)}${propOpen(pr)}
    ${pr.asked ? `<div class="note"><b>They chose this in ${esc(pr.asked.from || 'your pricing guide')}.</b> Their answers are filled in. Read it, change anything, then send it.</div>` : ''}
    <div class="list">${inv ? line(`Invoice, ${money(t.total)}`, esc(inv.items.filter(x => x.desc).map(x => x.desc).join(', ')) + `<br>${inv.schedule.length} payment${inv.schedule.length === 1 ? '' : 's'}${inv.autopayMust ? ', automatic by card' : ''}`, `<button class="btn sm${draft ? ' primary' : ''}" data-act="invoice.open" data-id="${inv.id}" id="fin-inv">${draft ? 'Change it' : 'Read it'}</button>`) : ''}
    ${line('Agreement', pr.contractTplId === '__none' ? 'None' : esc((tpl || {}).name || 'None') + ((pr.extras || []).length ? '<br>With ' + esc(pr.extras.map(extraName).join(', ')) : '') + ((pr.clauses || []).length ? '<br>With added wording' : ''), pr.contractId ? `<button class="btn sm" data-act="contract.open" data-id="${pr.contractId}">Read it</button>` : draft && tpl && S.contractTpls.length > 1 ? `<select class="inp" style="width:auto" data-chg="fin.tpl" data-id="${pr.id}" aria-label="Contract">${opts(tplChoices(), pr.contractTplId)}</select>` : '')}
    ${line('Pages', 'Welcome, invoice, agreement, payment, thank you', lock ? '' : `<button class="btn sm" data-act="fin.pages" data-id="${pr.id}" id="fin-pages">Words and photos</button>`)}</div>
    ${ddRow('proposal', pr)}
    <div class="modal-foot">${lock ? '' : `<button class="btn danger" data-act="proposal.del" data-id="${pr.id}">Delete</button>`}${!draft && !lock ? `<button class="btn" data-act="fin.back" data-id="${pr.id}" id="fin-back">Take it back to change it</button>` : ''}<button class="btn" data-act="pv.open" data-kind="proposal" data-id="${pr.id}">Preview as client</button>${draft ? `<button class="btn primary" data-act="proposal.send" data-id="${pr.id}" id="fin-send">Send to client</button>` : ''}</div></div>`, { noFocus: true });
}
CHG['fin.tpl'] = (v, d) => { const pr = S.proposals.find(x => x.id === d.id); if (pr) { pr.contractTplId = v; save(); } };
ACT['fin.back'] = d => confirmModal('Take it back to change it?', 'Their link stops showing it until you send it again. The agreement is written again with your changes.', 'fin.back2', { id: d.id }, 'Take it back');
ACT['fin.back2'] = d => { const pr = S.proposals.find(x => x.id === d.id); if (!pr || !finalBack(pr)) { closeModal(); return toast('It is already signed or paid, so it cannot be taken back.', 'bad'); } closeModal(); commit(); ACT['proposal.open']({ id: pr.id }); };

/* The pages' own words, photos and buttons. Saved on this proposal, or as the usual ones for every new final proposal. */
let FPE = null;
ACT['fin.pages'] = d => { const pr = S.proposals.find(x => x.id === d.id); FPE = { id: pr ? pr.id : '', k: 'cover', o: Object.fromEntries(FP_PAGES.map(x => [x[0], clone(fpCfg(pr, x[0]))])) }; fpeDraw(); };
function fpeDraw() {
  const k = FPE.k, o = FPE.o[k], P = FP_PAGES.find(x => x[0] === k), pic = ppUrl(o.img), pr = S.proposals.find(x => x.id === FPE.id);
  openModal('Pages', `<form data-form="fin.pages" class="stack" id="fpe"><div class="seg" role="group" aria-label="Which page">${FP_PAGES.map(x => `<button type="button" class="${x[0] === k ? 'on' : ''}" data-act="fpe.tab" data-k="${x[0]}" aria-pressed="${x[0] === k}">${{ cover: 'Welcome', invoice: 'Invoice', sign: 'Agreement', pay: 'Payment', done: 'Thank you' }[x[0]]}</button>`).join('')}</div>
    ${k === 'cover' && pr && pr.dz ? '<p class="small muted">This proposal has a design. Its pages are the welcome, so only the button below is used here.</p>' : ''}
    <div class="field full"><span>Photo</span><div class="czlogo">${pic ? `<div class="prev"><img src="${esc(pic)}" alt=""></div>` : ''}<label class="btn sm"><input type="file" accept="image/*" data-chg="fpe.img" hidden>${pic ? 'Replace' : 'Upload a photo'}</label>${pic ? '<button type="button" class="btn sm ghost" data-act="fpe.noimg">Remove</button>' : ''}</div></div>
    <div class="fgrid">${fld('Headline', 't', o.t || '', { full: 1, ph: k === 'cover' ? 'The title of the proposal' : P[1], attrs: 'maxlength="120"' })}${area('Words', 'w', o.w || '', { h: 80, attrs: 'maxlength="2000"', help: 'You can use {{client.firstName}} and {{event.date}}.' })}
    ${['cover', 'invoice'].includes(k) ? fld('The button that goes on', 'btn', o.btn || '', { ph: P[2], attrs: 'maxlength="40"' }) : k === 'done' ? fld('Button', 'btn', o.btn || '', { ph: 'Go to your page', attrs: 'maxlength="40"' }) + fld('It opens', 'burl', o.burl || '', { ph: 'https://', attrs: 'maxlength="400"' }) : ''}
    ${fld('Extra button (optional)', 'b2', o.b2 || '', { ph: 'Such as: See my work', attrs: 'maxlength="40"' })}${fld('It opens', 'url', o.url || '', { ph: 'https://', attrs: 'maxlength="400"' })}</div>
    ${chk('Use these pages for every new final proposal', 'all', false, { id: 'fpe-all' })}${foot('Save')}</form>`, { wide: true, noFocus: true });
}
const fpeRead = () => { const f = document.getElementById('fpe'); if (!f || !FPE) return; const v = formVals(f), o = FPE.o[FPE.k]; ['t', 'w', 'btn', 'b2', 'url', 'burl'].forEach(n => { if (v[n] !== undefined) { if (String(v[n]).trim()) o[n] = String(v[n]).trim(); else delete o[n]; } }); if (o.url && !/^\w+:/.test(o.url)) o.url = 'https://' + o.url; if (o.burl && !/^\w+:/.test(o.burl)) o.burl = 'https://' + o.burl; };
ACT['fpe.tab'] = d => { fpeRead(); FPE.k = d.k; fpeDraw(); };
ACT['fpe.noimg'] = () => { fpeRead(); delete FPE.o[FPE.k].img; fpeDraw(); };
CHG['fpe.img'] = async (v, d, el) => { const f = el.files && el.files[0], lab = el.closest('label'); if (!f) return; fpeRead(); if (lab) lab.lastChild.textContent = 'Uploading…'; try { FPE.o[FPE.k].img = await pbUpload(f); } catch (e) { toast(e.message || 'That photo could not be uploaded.', 'bad'); } fpeDraw(); };
FORM['fin.pages'] = v => { fpeRead(); const pr = S.proposals.find(x => x.id === FPE.id); if (pr) pr.pg = FPE.o; if (v.all || !pr) S.settings.finalPages = clone(FPE.o); closeModal(); commit(); toast('Saved'); if (pr) ACT['proposal.open']({ id: pr.id }); };
