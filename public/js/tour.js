'use strict';
/* Looking around before moving anything over. Three parts:
   1. "How do you want to start?" at the end of sign-up: sample clients, or their own.
   2. "Follow one couple": five stops in a small card in the corner. It never covers the page, never starts again by itself, and carries on where it
      was left (settings.meta.walk = { i, pid, off, done }). Each stop moves on when the real thing happens, or when its button does it for them.
   3. One line the first time a big page is opened, only in accounts made since this existed (settings.meta.hints).
   Sample people have example.com addresses, which nothing is ever sent to, and what the walk makes is marked as a sample and goes with them. */
const tourOwner = () => !HOSTED || typeof ME === 'undefined' || !ME || !ME.user || ME.user.role === 'owner';
const walkSt = () => (S.settings.meta || {}).walk || null, walkOn = () => { const w = walkSt(); return !!w && !w.off && tourOwner() && !!proj(w.pid); };
const walkOther = () => (S.settings.studio || {}).kind === 'other';

/* ---------- how do you want to start? ---------- */
function welcomeStart() {
  const from = (FROM.find(x => x[0] === (S.settings.meta || {}).from && !['none', 'other'].includes(x[0])) || [])[1];
  openModal('How do you want to start?', `<div class="wl-kinds" data-nowords><button type="button" class="wl-kind" data-act="look.start" data-go="1" id="wl-look"><b>Look around first</b><span>Elevate fills up with made-up clients so you can press anything. Nobody is emailed, and they come out with one press.</span></button><button type="button" class="wl-kind" data-act="look.own" id="wl-own"><b>Start with my own</b><span>${from ? `Bring your clients over from ${esc(from)}, step by step.` : 'Begin with an empty Elevate and a short checklist.'}</span></button></div><p class="small muted" style="margin-top:14px">You can do the other one later. Rather watch? <button type="button" class="linkish" style="text-decoration:underline" data-act="welcome.video">See the short video</button></p>`, { noFocus: true });
}
ACT['welcome.video'] = () => welcomeTour(true);
ACT['look.start'] = d => {
  closeModal(); if (!S.settings.meta.sample) { const n = EVENTS.length; addSampleClients(); if (HOSTED) { tick(true); EVENTS.length = Math.min(EVENTS.length, n); } }
  S.settings.meta.look = true; walkBegin(); commit(); sampleGalMake();
};
ACT['look.own'] = () => { const m = S.settings.meta; closeModal(); if (m.from && m.from !== 'none' && tourOwner()) ACT['imp.open']({}); else { go('dashboard'); toast('Welcome. Your checklist is on Home.'); } };
// "I'm ready": the samples go, then the owner's own clients come in.
ACT['look.done'] = () => { const mine = S.projects.filter(p => !p.sample).length, from = (S.settings.meta || {}).from; openModal('Ready for your own clients?', `<p>This takes out the made-up clients and everything that came with them.${mine ? ` Your own ${mine === 1 ? 'client stays' : mine + ' clients stay'}.` : ''} Your settings, prices and templates stay as you left them.</p><div class="modal-foot"><button type="button" class="btn" data-act="modal.close">Keep looking</button><button type="button" class="btn" data-act="look.clear">Just clear them</button><button type="button" class="btn primary" data-act="look.clear" data-imp="1" id="look-imp">${from && from !== 'none' ? 'Clear them and bring mine in' : 'Clear them and start'}</button></div>`, { noFocus: true }); };
ACT['look.clear'] = d => { clearSamples(); closeModal(); go('dashboard'); commit(); const f = (S.settings.meta || {}).from; if (d.imp && f && f !== 'none') ACT['imp.open']({}); else toast('The made-up clients are gone.'); };
const lookCard = () => { if (!(S.settings.meta || {}).look || !S.settings.meta.sample || !tourOwner()) return ''; const w = walkSt(), go1 = !w ? '' : w.done ? 'Follow it again' : w.off ? 'Carry on' : '';
  return `<div class="card look-card" id="look-card"><div class="grow"><b>You are looking around with made-up clients.</b><p class="small muted">Press anything you like. Nobody is emailed.</p></div><div class="row">${go1 ? `<button type="button" class="btn" data-act="${w.done ? 'walk.again' : 'walk.on'}">${go1}</button>` : ''}<button type="button" class="btn primary" data-act="look.done">Start with my own</button></div></div>`; };

/* ---------- the sample gallery ----------
   Ten of the photos the website templates ship with, put in a delivered sample client's gallery in the background. It goes when the samples go. */
const SAMPLE_PICS = ['p33', 'p36', 'p34', 'p35', 'p03', 'p00', 'p05', 'p04', 'p02', 'p37'];
let SGAL = false;
async function sampleGalMake() {
  const m = S.settings.meta; if (!HOSTED || SGAL || !m.sample || m.sampleGalOk || walkOther() || typeof galSend !== 'function' || ((czGet().nav || {}).hidden || {})['s:delivery'] || ((czGet().nav || {}).hidden || {}).delivery) return;
  const p = S.projects.find(x => x.sample && /Stella/.test(x.name)) || S.projects.find(x => x.sample && stage(x.stage).kind === 'done'); if (!p) return; SGAL = true; let g = null;
  try {
    await flushNow(); const s = await api('GET', '/api/galleries'), old = m.sampleGal && s.galleries.find(x => x.id === m.sampleGal); GAL.small = s.small;
    if (m.sampleGal && !old) { m.sampleGalOk = true; save(); SGAL = false; return; }   // the owner deleted it: it stays deleted
    g = old || await api('POST', '/api/galleries', { projectId: p.id, name: coupleName(contactOf(p)) }); m.sampleGal = g.id; await flushNow();
    const have = new Set(old ? (await api('GET', `/api/galleries/${g.id}/items`)).items.map(x => x.name) : []);   // carries on if the page was closed halfway
    for (let i = 0; i < SAMPLE_PICS.length; i++) { const name = `Sample ${String(i + 1).padStart(2, '0')}.jpg`; if (!S.settings.meta.sample) break; if (have.has(name)) continue; const b = await (await fetch(`/site-demo/${SAMPLE_PICS[i]}.jpg`)).blob(); await galSend(g, new File([b], name, { type: 'image/jpeg' }), '', i); }
    if (S.settings.meta.sample) { await api('POST', '/api/galleries/' + g.id, { live: true }); S.settings.meta.sampleGalOk = true; save(); }
  } catch (e) { console.warn('The sample gallery was not made', e && e.message); }
  SGAL = false; if (g && !S.settings.meta.sample) { S.settings.meta.sampleGal = g.id; sampleGalGone(); }
  DELIV.list = null; GAL.pid = ''; if (V.route === 'delivery') render();
}
function sampleGalGone() { const id = S.settings.meta.sampleGal; if (!id || typeof api !== 'function' || typeof document === 'undefined' || SGAL) return; delete S.settings.meta.sampleGal; delete S.settings.meta.sampleGalOk; const drop = n => api('DELETE', '/api/galleries/' + id).then(() => { DELIV.list = null; GAL.pid = ''; if (V.route === 'delivery') render(); }).catch(() => { if (n < 2) setTimeout(() => drop(n + 1), 3000); }); drop(0); }

/* ---------- follow one couple ---------- */
const walkFresh = () => S.projects.find(p => p.sample && p.status === 'active' && !p.bookedAt && stage(p.stage).kind === 'lead' && !S.proposals.some(x => x.projectId === p.id));
function walkBegin() { const p = walkFresh(); if (!p) return false; S.settings.meta.walk = { i: 0, pid: p.id }; go('pipeline'); return true; }
ACT['walk.again'] = () => { closeModal(); if (S.settings.meta.sample) { if (walkBegin()) return commit(); clearSamples(); } ACT['look.start']({}); };
ACT['walk.help'] = () => { const w = walkSt(); if (w && !w.done && proj(w.pid)) { closeModal(); return ACT['walk.on'](); } if (S.settings.meta.sample || !S.projects.some(p => !p.sample)) return ACT['walk.again']();
  openModal('Follow one client', '<p>This adds a set of made-up clients next to your own, so you can follow one from first message to paid. Nobody is emailed. Your numbers include them until you take them out, with one press at the top of the page.</p><div class="modal-foot"><button type="button" class="btn" data-act="modal.close">Cancel</button><button type="button" class="btn primary" data-act="look.start">Add them and start</button></div>', { noFocus: true }); };
ACT['walk.on'] = () => { const w = walkSt(); if (!w) return; delete w.off; walkGo(w); commit(); };
ACT['walk.skip'] = () => { const w = walkSt(); if (!w) return; w.off = true; toast('Hidden. Press Help to carry on any time.'); commit(); };
const walkPr = w => S.proposals.filter(x => x.projectId === w.pid && x.status !== 'draft' && x.status !== 'closed').pop();
const walkPaid = w => S.invoices.some(i => i.projectId === w.pid && i.schedule.some(x => x.paidAt));
// Looking at a client's page happens in the full-screen preview (docdesign.js). There a person can really choose, sign and pay on a copy; when they have, the walk does the same for real.
const walkPv = (kind, id) => typeof PV !== 'undefined' && !!PV && PV.kind === kind && (kind === 'portal' ? PV.pid : PV.id) === id;
const walkTried = w => { const pr = walkPr(w); return !!pr && walkPv('proposal', pr.id) && !!PV.S && PV.S.invoices.some(i => i.projectId === w.pid && i.schedule.some(x => x.paidAt)); };
const walkSmall = () => { if (typeof PV !== 'undefined' && PV && innerWidth > 820) { PV.dev = 'phone'; pvShow(); } };
{ const was = pvClose; pvClose = function () { was(); walkDraw(); }; }
// at: is this page the stop's page? do: what the button does. done: the real thing has happened, however it happened.
const WALK = [
  { t: w => `${w.n} just asked about ${walkOther() ? 'working with you' : 'their date'}.`, s: 'Every new lead lands here, from your form, your ads or your inbox.', b: w => `Open ${w.f}`, ring: w => `.kcard[data-id="${w.pid}"]`, at: () => V.route === 'pipeline', go: () => go('pipeline'), done: w => V.route === 'project' && V.id === w.pid, do: w => go('project-' + w.pid) },
  { t: w => `Send ${w.f} ${walkOther() ? 'an offer' : 'a proposal'}.`, s: 'The price, the contract and the first payment go out in one link.', b: () => 'Send a sample one', ring: () => '[data-act="proposal.new"]', at: w => V.route === 'project' && V.id === w.pid, go: w => { go('project-' + w.pid); V.tab = 'files'; render(); }, done: w => !!walkPr(w),
    do: w => { const p = proj(w.pid), pr = newProposal(p, sampleFit({ title: `${walkOther() ? 'Offer' : 'Proposal'} for ${coupleName(contactOf(p))}`, packageIds: S.packages.slice(0, 2).map(x => x.id), planTplId: (S.planTpls[walkOther() ? 1 : 0] || S.planTpls[0] || {}).id, contractTplId: (defaultTpl() || S.contractTpls[0] || {}).id, message: 'It was so good to hear from you. Here is what I would suggest.' })); pr.sample = true; sendProposal(pr); pr.sample = true; } },
  { t: w => `This is what ${w.f} sees.`, s: 'They choose, sign and pay on one page. Try it yourself, or press the button. It is only a test.', b: w => `Sign and pay as ${w.f}`, ring: () => '', at: w => { const pr = walkPr(w); return !!pr && walkPv('proposal', pr.id); }, go: w => { const pr = walkPr(w); if (pr) { ACT['pv.open']({ kind: 'proposal', id: pr.id }); walkSmall(); } }, done: w => walkPaid(w),
    do: w => { const pr = walkPr(w), p = proj(w.pid), ts = nowISO(); if (!pr) return; if (pr.status !== 'accepted') { if (!pr.selected) selectProposal(pr, pr.packageIds[0], [], { ts, silent: true }); const c = S.contracts.find(x => x.id === pr.contractId); if (c && c.status === 'sent') { (c.signers || [{ name: contactOf(p).name }]).filter(g => !g.sig).slice().forEach(g => signContract(c, { name: g.name, mode: 'typed', signerId: g.id }, { ts, silent: true })); countersign(c, { ts }); } if (pr.status !== 'accepted') acceptProposal(pr, { ts }); }
      const inv = S.invoices.find(x => x.id === pr.invoiceId), part = inv && inv.schedule.find(x => !x.paidAt); if (part) payPart(inv, part.id, { ts, method: 'Card (test mode)', silent: true, receipt: false, flows: false }); if (!p.bookedAt) advance(p, 'booked'); } },
  { t: w => `${w.n} ${w.two ? 'are' : 'is'} ${walkOther() ? 'in' : 'booked'}.`, s: 'The contract is signed, the payment is recorded, and their next steps are on their own page.', b: () => 'See your numbers', ring: () => '', at: w => walkPv('portal', w.pid), go: w => { ACT['pv.open']({ kind: 'portal', pid: w.pid }); walkSmall(); }, done: () => ['numbers', 'invoices'].includes(V.route), do: () => { pvClose(); go('numbers'); } },
  { t: () => 'Your numbers already know.', s: 'Bookings, money in and what is still owed update by themselves.', b: () => 'Done', ring: () => '', at: () => ['numbers', 'invoices', 'dashboard'].includes(V.route), go: () => go('numbers'), done: () => false, do: w => { w.w.done = true; w.w.off = true; go('dashboard'); toast('That is the whole path. Look around as long as you like.'); } }
];
const walkW = () => { const w = walkSt(), c = contactOf(proj(w.pid)); return { w, pid: w.pid, f: first(c.name), n: c.partnerName ? `${first(c.name)} and ${first(c.partnerName)}` : first(c.name), two: !!c.partnerName }; };
function walkGo(w) { if (typeof PV !== 'undefined' && PV) pvClose(); const x = walkW(), st = WALK[w.i]; if (st) st.go(x); }
ACT['walk.do'] = () => { if (!walkOn()) return; const w = walkSt(), x = walkW(), st = WALK[w.i]; if (!st.at(x)) { walkGo(w); return commit(); } const n = EVENTS.length; st.do(x); EVENTS.length = Math.min(EVENTS.length, n); walkMark(x.pid); if (!w.done && walkSt() === w) { walkStep(); } commit(); };
// What the walk makes belongs to the samples, so it goes with them.
const walkMark = pid => ['proposals', 'contracts', 'invoices', 'messages', 'tasks', 'runs'].forEach(k => (S[k] || []).forEach(x => { if (x.projectId === pid) x.sample = true; }));
function walkStep() { const w = walkSt(); let x = walkW(), moved = false; while (w.i < WALK.length - 1 && WALK[w.i].done(x)) { w.i++; moved = true; } if (moved) { walkMark(w.pid); const st = WALK[w.i]; if (!st.at(x)) walkGo(w); } return moved; }
let walkBusy = false, galTried = false;
// Called at the end of every redraw (afterRender in portal.js).
function walkDraw() {
  if (!galTried && S && S.settings && S.settings.meta && S.settings.meta.look && !S.settings.meta.sampleGalOk && tourOwner()) { galTried = true; setTimeout(sampleGalMake, 2500); }   // left halfway: carry on
  if (walkBusy) return;
  let el = document.getElementById('walk'); document.querySelectorAll('.walk-ring').forEach(x => x.classList.remove('walk-ring'));
  const show = S && S.settings && walkOn() && !V.editPage; document.body.classList.toggle('walking', !!show); if (!show) { if (el) el.remove(); return; }
  const w = walkSt();
  // The person did it themselves: move on, but only to a stop whose page is where that leaves them. Signing and paying for real can take a moment.
  if (w.i === 2 && walkTried(walkW()) && !walkPaid(walkW())) { walkBusy = true; setTimeout(() => { walkBusy = false; if (walkOn() && walkSt().i === 2) ACT['walk.do'](); }, 1400); }   // long enough to see that it went through
  else if (WALK[w.i].done(walkW())) { walkBusy = true; setTimeout(() => { walkBusy = false; if (!walkOn()) return walkDraw(); if (walkStep()) { save(); render(); } else walkDraw(); }, 0); }
  const x = walkW(), st = WALK[w.i], at = st.at(x), sel0 = at ? st.ring(x) : '', t = sel0 && document.querySelector(sel0); if (t) t.classList.add('walk-ring');
  const h = `<div class="walk-top"><span class="walk-dots" role="img" aria-label="Stop ${w.i + 1} of ${WALK.length}">${WALK.map((q, i) => `<i class="${i <= w.i ? 'on' : ''}"></i>`).join('')}</span><button type="button" class="linkish" data-act="walk.skip" id="walk-skip">Skip</button></div>${at ? `<b>${esc(st.t(x))}</b><p>${esc(st.s)}</p>` : `<b>Look around all you like.</b><p>${esc(x.n)} will be here when you want to carry on.</p>`}<button type="button" class="btn sm primary" data-act="walk.do" id="walk-go">${at ? esc(st.b(x)) : 'Carry on'}</button>`;
  if (!el) { el = document.createElement('section'); el.id = 'walk'; el.setAttribute('aria-label', 'Follow one client'); el.dataset.nowords = '1'; document.body.appendChild(el); } if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
}

/* ---------- the first time on a page ---------- */
const HINTS = {
  pipeline: 'Every lead, by stage. Drag a card to move it, or press it to open everything about them.', leads: 'Everyone you have ever talked to, in one list. Search it, filter it, or tick a few to change them together.',
  projects: () => kw('Everyone who booked, with their dates, deadlines and what is left to deliver.', 'Everyone you are working with now, and what is due.'), 'client-view': 'Each client gets a private page for their proposal, contract, payments and questions.',
  calendar: 'Your calls and dates. Connect Google Calendar and your busy times close by themselves.', scheduler: 'Set your hours once, then send people a link to book a time.', inbox: 'Emails with your clients, next to everything else about them.',
  numbers: 'What your leads turn into: calls, bookings and money.', invoices: 'Every payment, paid and due. Press one to record a payment or send it.', forms: 'Build a form, put it on your website, and each answer becomes a lead.',
  workflows: 'Emails and tasks that happen by themselves. The ones that email clients are off until you switch them on.', templates: 'Your emails, contracts and packages. The ones here are examples, so make them yours.', delivery: 'Deliver photos and films on your own page. Clients pick favorites and download.',
  production: 'Every edit and where it stands.', website: 'Build your site here, or keep the one you have.', social: 'Make posts and plan when they go out.', hub: 'Your team, what they are working on and what they are owed.'
};
function pageHint(route) {
  const m = (S.settings || {}).meta || {}; if (!m.hints || m.hints.off || m.hints[route] || !HINTS[route] || !tourOwner() || V.editPage || (route === 'client-view' && V.portalProject) || walkOn()) return ''; const t = HINTS[route];
  return `<div class="tipline" id="hintline"><span>${esc(typeof t === 'function' ? t() : t)}</span><button type="button" class="btn sm" data-act="hint.x" data-r="${esc(route)}">Got it</button><button type="button" class="btn sm ghost" data-act="hint.off">No more tips</button></div>`;
}
ACT['hint.x'] = d => { const m = S.settings.meta; if (HINTS[d.r] && m.hints) m.hints[d.r] = 1; commit(); };
ACT['hint.off'] = () => { S.settings.meta.hints = { off: 1 }; toast('No more tips'); commit(); };
