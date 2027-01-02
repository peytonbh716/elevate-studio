'use strict';
const PORTAL_FILES = []; let PORTAL_FILES_BASE = '';   // files a studio shared with this client (Cloudflare version)
/* Client view: what a client sees. Proposal, signature, payment, questionnaire, messages. Then app start-up. */
const PD = { doc: null, step: 0, pk: '', addons: [] };
const SIG = { p: {}, spots: {}, fills: {}, me: '' };
ACT['portal.open'] = d => { V.portalProject = d.id; PD.doc = null; PD.viaDoc = false; go('client-view'); };
ACT['portal.list'] = () => { V.portalProject = null; PD.doc = null; V.cameFrom = null; render(); };
ACT['portal.return'] = () => { PD.doc = null; goBackOr('client-view'); };
ACT['portal.doc'] = d => {
  closeModal();
  const src = { proposal: S.proposals, contract: S.contracts, invoice: S.invoices, form: S.formSends }[d.kind].find(x => x.id === d.id); if (!src) return;
  V.portalProject = src.projectId; PD.doc = { kind: d.kind, id: d.id }; PD.viaDoc = V.route !== 'client-view'; PD.step = 0; PD.pk = ''; PD.addons = []; PD.pgn = 0; PD.docId = ''; PD.stay = false; SIG.me = ''; SIG.spots = {}; SIG.fills = {}; SIG.p = {};
  const p = proj(src.projectId), now = nowISO();
  const seen = typeof HOSTED === 'undefined' || !HOSTED || document.body.classList.contains('public');   // the studio looking at it is not the client opening it
  if (seen && d.kind === 'proposal' && !src.viewedAt && src.status !== 'draft') { src.viewedAt = now; if (src.status === 'sent') src.status = 'viewed'; propClock(src, 'opened'); log(p, 'proposal', 'Client opened the proposal'); }
  if (seen && d.kind === 'invoice' && !src.viewedAt && src.status !== 'draft') { src.viewedAt = now; log(p, 'invoice', `Client opened invoice ${src.number}`); }
  if (seen && d.kind === 'contract' && src.status === 'sent' && !src.audit.some(a => a.event === 'Opened by client')) src.audit.push({ ts: now, event: 'Opened by client' });
  if (d.kind === 'proposal' && src.final) { const inv = finalInv(src); PD.pk = (src.selected || {}).packageId || ''; if (src.status === 'accepted') PD.step = inv && inv.schedule.some(x => !x.paidAt) && !inv.schedule.some(x => x.paidAt) ? 3 : 4; }
  else if (d.kind === 'proposal' && src.status === 'accepted') { const c = S.contracts.find(x => x.id === src.contractId); PD.step = c && c.clientSig ? 3 : 2; PD.pk = src.selected.packageId; PD.addons = src.selected.addonIds.slice(); }
  else if (d.kind === 'proposal' && ppMid(src)) { PD.step = 2; PD.pk = src.selected.packageId; PD.addons = (src.selected.addonIds || []).slice(); PD.plan = src.planTplId || ''; }
  save(); go('client-view');
};
ACT['portal.home'] = () => { if (PD.viaDoc && V.cameFrom) { PD.viaDoc = false; return ACT['portal.return'](); } PD.doc = null; render(); };
if (typeof pvTakeOver === 'function') pvTakeOver();   // from here on, looking at a client's page is always a preview (docdesign.js)
CHG['portal.pick'] = v => { V.portalProject = v; PD.doc = null; render(); };

/* Sending someone their page: the link, a password if the studio wants one, and an email ready to read before it goes. */
const pwMake = () => { const a = ['amber', 'cedar', 'clover', 'coral', 'dune', 'ember', 'fern', 'harbor', 'hazel', 'indigo', 'juniper', 'linen', 'maple', 'meadow', 'olive', 'pearl', 'river', 'saffron', 'sage', 'willow'], n = crypto.getRandomValues(new Uint32Array(2)); return a[n[0] % a.length] + '-' + String(1000 + n[1] % 9000); };
ACT['portal.share'] = d => { const p = proj(d.id); if (!p || !p.portalToken) return; const c = contactOf(p), url = portalUrl(p), off = p.status !== 'active';
  openModal(`Send ${first(c.name) || 'your client'} their portal`, `<form data-form="portal.share" class="stack"><input type="hidden" name="id" value="${p.id}">${off ? '<p class="note small">This client is not active, so their page is closed.</p>' : ''}
    <label class="field full"><span>Their private link</span><input readonly class="inp" id="ps-link" value="${esc(url)}"></label><div class="row"><button type="button" class="btn sm" data-act="copy" data-from="ps-link">Copy the link</button><a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">Open it</a><button type="button" class="btn sm" data-act="portal.open" data-id="${p.id}">Preview it here</button></div>
    <label class="field full"><span>Name in the link</span><input class="inp" id="ps-name" name="slug" maxlength="48" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(slugFor(p))}" value="${esc(((p.slugs || [])[0] || {}).c ? p.slugs[0].s.replace(/-[a-z0-9]{6}$/, '') : ((p.slugs || [])[0] || {}).s || '')}"><small id="ps-say">${slugSay(p, '')}</small></label>
    ${fld('Password (optional)', 'pw', p.portalPw || '', { id: 'ps-pw', attrs: 'maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="No password"', help: 'They type it once on each device. It is asked for on every link to this page, including contracts and invoices you email. Empty it to take it off.' })}
    <div class="row"><button type="button" class="btn sm" data-act="portal.pwMake" id="ps-make">Make one up</button></div>
    <p class="small muted" id="ps-guests">This link is only for the client: whoever has it can sign as them. For ${kw('a planner, a parent or a second person who signs or pays', 'an assistant or a second person who signs or pays')}, <button type="button" class="linkbtn" data-act="guest.go" data-id="${p.id}">give them a link of their own</button>.</p>
    <div class="modal-foot"><button class="btn" name="go" value="save">Save</button><button class="btn primary" name="go" value="mail" id="ps-mail">Save and write the email</button></div></form>`, { noFocus: true }); };
// What the link will look like. With a password it can be only their names. Without one a short code goes on the end, so nobody opens it by guessing.
const slugSay = (p, pw) => `Links you already sent keep working. ${pw || p.portalPw ? 'With a password on, the link can be just their names.' : 'A short code is added at the end, so nobody can open it by guessing names. Set a password below to leave the code off.'}`;
document.addEventListener('input', e => { if (e.target.name !== 'pw' || !e.target.closest('form[data-form="portal.share"]')) return; const n = document.getElementById('ps-say'); if (n) n.textContent = slugSay({}, e.target.value.trim()); });
ACT['portal.copy'] = d => { const p = proj(d.id), u = p && portalUrl(p); if (u) ACT.copy({ text: u }); };
ACT['portal.pwMake'] = () => { const i = document.getElementById('f-ps-pw') || document.getElementById('ps-pw'); if (i) { i.value = pwMake(); i.focus(); } };
FORM['portal.share'] = (v, f, by) => { const p = proj(v.id), pw = String(v.pw || '').trim().slice(0, 60), was = p && p.portalPw || ''; if (!p) return; if (pw && pw.length < 4) return toast('Use at least 4 characters.', 'bad'); { const had = (p.slugs || [])[0], base = had ? (had.c ? had.s.replace(/-[a-z0-9]{6}$/, '') : had.s) : '', want = slugName(v.slug);
    if (pw) p.portalPw = pw; else delete p.portalPw;
    if (!pw && p.slugs) { p.slugs = p.slugs.filter(y => y.c); }   // the password went away, so an ending that is only names closes with it
    const now = (p.slugs || [])[0];
    if (!want) { if (had) p.slugs = []; } else if (want !== base || !now || (pw && !was && now.c)) {
      if (pw && S.projects.some(y => y.id !== p.id && (y.slugs || []).some(z => z.s === want))) { if (was) p.portalPw = was; else delete p.portalPw; if (had && !(p.slugs || []).length) p.slugs = [had]; return toast('Another client already has that name in their link. Add something, like the year.', 'bad'); }
      setPortalName(p, want); } }
  closeModal(); commit(); if (pw !== was) toast(pw ? 'Password saved. They are asked for it from now on.' : 'Password taken off');
  if (!by || by.value !== 'mail') { if (pw === was) toast('Saved'); return; } mailCompose(p, { subject: 'Your private page', body: `Hi {{client.firstName}},\n\nHere is your own page. Your documents, payments and everything we share are all in one place:\n\n{{portal.link}}\n${pw ? '\nPassword: {{portal.password}}\n' : ''}\nReply here if you have any questions.\n\n${S.settings.studio.owner || S.settings.studio.name || ''}` }); };
function portalRows() {
  const f = String(V.f.portalQ || '').trim().toLowerCase(), coach = (S.settings.studio || {}).kind === 'other', link = x => (typeof HOSTED !== 'undefined' && HOSTED && x.portalToken ? portalUrl(x) : '');
  const all = S.projects.filter(p => p.status === 'active').map(x => ({ x, todo: clientTodos(x).length, name: coupleName(contactOf(x)) })).filter(r => !f || (r.x.name + ' ' + r.name).toLowerCase().includes(f))
    .sort((a, b) => (b.todo ? 1 : 0) - (a.todo ? 1 : 0) || (b.x.bookedAt ? 1 : 0) - (a.x.bookedAt ? 1 : 0) || (a.x.eventDate || '9').localeCompare(b.x.eventDate || '9') || a.name.localeCompare(b.name));
  const CAP = 40, rows = f || V.f.portalAll ? all.slice(0, 400) : all.slice(0, CAP);
  return rows.length ? `<div class="list">${rows.map(({ x, todo, name }) => `<div class="item"><div class="grow"><b>${esc(name)}</b><div class="small muted">${x.eventDate ? esc(evShort(x)) + ' · ' : coach ? '' : 'No date yet · '}${todo ? todo + (todo === 1 ? ' thing' : ' things') + ' waiting on them' : 'Nothing waiting on them'}</div></div><button class="btn sm" data-act="portal.open" data-id="${x.id}">Open portal</button>${link(x) ? `<button class="btn sm" data-act="portal.copy" data-id="${x.id}">Copy link</button><button class="btn sm" data-act="portal.share" data-id="${x.id}">${x.portalPw ? 'Send, password on' : 'Send'}</button>` : ''}<button class="btn sm ghost" data-act="go" data-to="project-${x.id}">${coach ? 'Open' : 'Project'}</button></div>`).join('')}</div>${rows.length < all.length ? `<button class="btn ghost block" style="margin-top:10px" data-act="portal.all" id="portal-all-btn">${f ? 'Showing the first 400. Type more of the name to narrow it down.' : 'Show all ' + all.length}</button>` : ''}` : empty('No client found', 'Try another name.');
}
ACT['portal.all'] = () => { V.f.portalAll = true; render(); };
// Typing in the box redraws only the list, so the box keeps its focus.
if (typeof document !== 'undefined') document.addEventListener('input', e => { if (e.target.id !== 'portal-q') return; V.f.portalQ = e.target.value; const l = document.getElementById('portal-list'); if (l) l.innerHTML = portalRows(); });
VIEWS['client-view'] = () => {
  const list = S.projects.filter(p => p.status === 'active').sort((a, b) => (a.eventDate || '9').localeCompare(b.eventDate || '9'));
  if (!list.length) return `<div class="card">${empty('No projects yet', 'Add a lead to preview the client portal.')}</div>`;
  const p = proj(V.portalProject);
  // No portal chosen: every client's portal in one list. People with something waiting come first, and a long list shows its first rows.
  if (!p || p.status !== 'active') return `<div class="page-head"><div><h1>Client portals</h1><p>Every client has a private page for their proposal, contract, payments and questionnaires. Open one to see exactly what they see. Portals, proposals and invoices use your brand: your logo, colors and fonts.</p></div><div class="row"><button class="btn" data-act="cz.open" data-k="portal" id="portal-design">Design the portal</button><input class="inp" type="search" placeholder="Find a client" aria-label="Find a client" value="${esc(V.f.portalQ || '')}" id="portal-q" autocomplete="off" style="width:220px"></div></div>
    <div class="card" id="portal-list">${portalRows()}</div>`;
  const back = V.cameFrom && V.cameFrom.to && V.cameFrom.to.startsWith('project-');
  const bar = `<div class="note row between" style="margin-bottom:14px"><span><b>This is a preview</b> of ${esc(coupleName(contactOf(p)))}'s portal. Anything you do here is saved as if they did it.</span><span class="row">${back ? `<button class="btn sm" data-act="portal.return" id="portal-return">‹ Back to the project</button>` : ''}${portalUrl(p) && HOSTED ? `<button class="btn sm" data-act="portal.copy" data-id="${p.id}" id="portal-copy">Copy link</button><a class="btn sm" href="${esc(portalUrl(p))}" target="_blank" rel="noopener">Open in a new tab</a>` : ''}<button class="btn sm primary" data-act="pl.open" data-id="${p.id}" id="portal-look">${p.portalLook ? 'Edit this look' : 'Change how it looks'}</button><button class="btn sm" data-act="portal.list" id="portal-all">All client portals</button></span></div>`;
  return `${bar}<div class="portal pv-client" style="${esc(pvStyle(portalCfg(p)))}">${PD.doc ? portalDoc(p) : portalHome(p)}</div>`;
};

// A preview inside the CRM, dressed the way clients see it even when the CRM itself uses another theme.
const pvStyle = c => { const v = clientVars(), own = portalVars(c), bg = ppHex((c.style || {}).bg); return (v ? v + ';padding:18px;border-radius:18px;' : '') + own + (bg ? `;background:${bg};padding:18px;border-radius:18px` : ''); };
/* How one client's portal looks. Everything left alone follows the design every client gets. */
let PLK = null;
ACT['pl.open'] = d => { const p = proj(d.id); if (!p) return; PLK = { id: p.id, o: clone(p.portalLook || {}) }; plDraw(); };
function plDraw() {
  const o = PLK.o, st = (o.style = o.style || {}), p = proj(PLK.id), fonts = [['', 'Same as every portal']].concat(myFontOpts(), PP_FONTS.map(f => [f, f])), cov = ['photo', 'split'].includes(o.cover || portalCfg().cover), v = portalPhoto(o.src);
  const col = (l, k) => `<div class="fb-color"><input type="color" data-chg="pl.color" data-k="${k}" id="pl-${k}" value="${esc(st[k] || '#888888')}" aria-label="${l}"><span>${l}${st[k] ? '' : ' <span class="muted small">(same as every portal)</span>'}</span>${st[k] ? `<button type="button" class="btn sm ghost" data-act="pl.off" data-k="${k}">Reset</button>` : ''}</div>`;
  openModal(`How it looks for ${coupleName(contactOf(p))}`, `<form data-form="pl.save" id="pl-form" class="stack"><p class="small muted">Only this client sees these changes. To change every portal at once, use <button type="button" class="linkish" style="text-decoration:underline" data-act="pl.all">Design every portal</button>.</p>
    <div><b class="small">Colors</b>${palTiles('pl.pal', palOf(st))}</div><div class="fb-colors">${col('Page background', 'bg')}${col('Cards', 'card')}${col('Text', 'ink')}${col('Buttons and cover', 'accent')}</div>
    <div class="fgrid">${sel('Cover', 'cover', [['', 'Same as every portal'], ['band', 'Color band'], ['photo', 'Photo behind the words'], ['split', 'Photo beside the words'], ['plain', 'Words only']], o.cover || '', { attrs: 'data-chg="pl.cover"' })}${sel('Heading font', 'headFont', fonts, st.headFont || '')}${sel('Text font', 'bodyFont', fonts, st.bodyFont || '')}
      ${cov ? `<div class="field full"><span>Cover photo for this client</span><div class="czlogo">${v ? `<div class="prev"><img src="${esc(v)}" alt=""></div>` : ''}${typeof pbUpload === 'function' ? `<label class="btn sm"><input type="file" accept="image/*" data-chg="pl.img" id="pl-img" hidden>${v ? 'Replace' : 'Upload a photo'}</label>` : ''}${v ? '<button type="button" class="btn sm ghost" data-act="pl.noimg">Remove</button>' : ''}</div></div>` : ''}
      ${fld('Headline', 'title', o.title || '', { full: 1, attrs: 'maxlength="120" placeholder="Their names"' })}${area('Welcome note', 'note', o.note || '', { h: 70, attrs: 'maxlength="1200" placeholder="A line or two only they read"' })}</div>
    ${foot('Save', p.portalLook ? '<button type="button" class="btn danger" data-act="pl.reset">Back to the standard look</button>' : '')}</form>`, { wide: true, noFocus: true });
}
const plRead = () => { const f = document.getElementById('pl-form'); if (!f || !PLK) return; const v = formVals(f); ['cover', 'title', 'note'].forEach(k => { PLK.o[k] = v[k] || ''; }); PLK.o.style.headFont = v.headFont || ''; PLK.o.style.bodyFont = v.bodyFont || ''; };
ACT['pl.pal'] = d => { plRead(); const x = pals().find(y => y[0] === d.k), st = PLK.o.style; if (palOf(st) === d.k) ['bg', 'card', 'ink', 'accent'].forEach(k => delete st[k]); else Object.assign(st, { bg: x[2], card: x[3], ink: x[4], accent: x[5] }, x[6] ? { headFont: x[6] } : {}, x[7] ? { bodyFont: x[7] } : {}); plDraw(); };
CHG['pl.color'] = (v, d) => { plRead(); PLK.o.style[d.k] = v; plDraw(); };
CHG['pl.cover'] = () => { plRead(); plDraw(); };
ACT['pl.off'] = d => { plRead(); delete PLK.o.style[d.k]; plDraw(); };
ACT['pl.noimg'] = () => { plRead(); delete PLK.o.src; plDraw(); };
CHG['pl.img'] = async (v, d, el) => { const f = el.files && el.files[0], lab = el.closest('label'); if (!f) return; plRead(); if (lab) lab.lastChild.textContent = 'Uploading…'; try { PLK.o.src = await pbUpload(f); } catch (e) { toast(e.message || 'That photo could not be uploaded.', 'bad'); } plDraw(); };
FORM['pl.save'] = () => { plRead(); const p = proj(PLK.id), o = PLK.o; Object.keys(o.style).forEach(k => { if (!o.style[k]) delete o.style[k]; }); ['cover', 'title', 'note', 'src'].forEach(k => { if (!o[k]) delete o[k]; }); if (!Object.keys(o.style).length) delete o.style; if (Object.keys(o).length) p.portalLook = o; else delete p.portalLook; closeModal(); toast('Saved. Only this client sees it.'); commit();  if (typeof pvLooked === 'function') pvLooked(); };
ACT['pl.reset'] = () => { const p = proj(PLK.id); delete p.portalLook; closeModal(); toast('Back to the look every client gets'); commit();  if (typeof pvLooked === 'function') pvLooked(); };
ACT['pl.all'] = () => { closeModal(); ACT['cz.open']({ k: 'portal' }); };

// The agreement of a proposal that is still open is signed inside that proposal, so it is not listed a second time.
// They picked a package and stopped before signing: the agreement is waiting for them, so that is where they come back to.
const ppMid = x => { if (!x || x.final || !x.selected || !['sent', 'viewed'].includes(x.status) || !(x.packageIds || []).includes(x.selected.packageId)) return null; const c = S.contracts.find(k => k.id === x.contractId); return c && c.status === 'sent' ? c : null; };
const inProposal = c => S.proposals.some(q => q.contractId && ['sent', 'viewed'].includes(q.status) && (q.contractId === c.id || (c.kind === 'extra' && q.contractId === c.parentId)));
// The reader's own time zone. In the studio's own preview it is the studio's.
const myTz = () => { if (!document.body.classList.contains('public')) return ''; try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } };
/* The small notice that stays in view while someone reads anything that ends: the proposal, its agreement, its invoice. It has its own line at the top
   and the page moves under it, so it never lies over a button. When the moment comes, the page redraws itself as closed. */
const EXPW = {}, expLeft = pr => { const m = Math.max(1, Math.ceil((propEndMs(pr) - Date.now()) / 6e4)), h = Math.floor(m / 60); return h ? `${h} hour${h === 1 ? '' : 's'} left` : `${m} minute${m === 1 ? '' : 's'} left`; };
// Only the words "2 hours left" change while they read, so nothing they are typing or drawing is lost. The page is drawn again once, when it ends.
function expTimer(pr) { clearTimeout(EXPW.t); const left = propEndMs(pr) - Date.now(); if (left > 864e5) return; EXPW.t = setTimeout(() => { const n = document.getElementById('exp-note'); if (!n) return; if (!propLive(pr)) return render(); const s = n.querySelector('.exp-left'); if (s) s.textContent = expLeft(pr); expTimer(pr); }, Math.min(Math.max(500, left + 500), 3e4)); }
function expNote(kind, id) {
  const pr = docProp(kind, id); if (!propLive(pr)) return ''; const left = propEndMs(pr) - Date.now(), what = kind === 'invoice' && pr.status === 'accepted' ? 'invoice' : kind === 'contract' ? 'agreement' : 'proposal';
  expTimer(pr);
  return `<div class="exp-note${left < 864e5 ? ' soon' : ''}" id="exp-note" role="status"><span>This ${what} expires <b>${esc(endSay(pr, myTz()))}</b>.${left < 864e5 ? ` <span class="exp-left">${expLeft(pr)}</span>` : ''}</span></div>`;
}
ACT['pp.more'] = () => { PD.doc = null; render(); const t = document.getElementById('portal-msg'); if (t) { if (!t.value) t.value = 'Hi! We are still interested. Could you open our proposal again?'; t.scrollIntoView({ block: 'center' }); t.focus({ preventScroll: true }); } };
const endedCard = pr => `<div class="doc" id="pp-ended">${empty('This proposal has expired', `It was open until ${endSay(pr, myTz())}. ${pr.status === 'accepted' ? 'You signed it, and the first payment had not arrived by then. ' : ''}Still interested? Ask ${S.settings.studio.owner || S.settings.studio.name} to open it again.`)}<div class="row" style="justify-content:center;margin-top:4px"><button class="btn primary" data-act="pp.more">Ask to open it again</button></div></div>`;
/* What a client reads about their payments. A payment split in two is kept as "Retainer" and "Retainer, rest"; they see "Rest of retainer". */
const partName = x => { const l = String(x.label || ''); return /, rest$/i.test(l) ? 'Rest of ' + l.replace(/, rest$/i, '').replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()) : l; };
const paidHow = x => { const m = String(x.method || '').trim(); return !m || /^(not stated|other|imported?)$/i.test(m) ? '' : ' · ' + esc(/stripe|^card/i.test(m) ? 'Card' : m); };
// The whole picture above the list: what it comes to, what has arrived, what is left, and what is next.
function payTop(invs) {
  const t = invs.reduce((a, i) => { const x = invTotals(i); a.total += x.total; a.paid += x.paid; a.left += x.balance; return a; }, { total: 0, paid: 0, left: 0 }); if (!(t.total > 0)) return '';
  const next = invs.filter(i => !invShut(i)).flatMap(i => i.schedule.filter(x => !x.paidAt && x.amount > 0)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))[0], pc = Math.max(0, Math.min(100, Math.round(t.paid / t.total * 100)));
  return `<div class="pay-top"><dl><div><dt>Total</dt><dd class="num">${money(t.total)}</dd></div><div><dt>Paid</dt><dd class="num">${money(t.paid)}</dd></div><div><dt>Still owed</dt><dd class="num">${money(Math.max(0, t.left))}</dd></div></dl><div class="pay-bar" role="img" aria-label="${pc}% paid"><i style="width:${pc}%"></i></div><p class="small muted">${next ? `Next: <b>${money(next.amount)}</b>${next.due ? ` due ${esc(fmtD(next.due))}${next.due < today() ? ' (past due)' : ''}` : ''}` : t.left > 0.004 ? '' : 'Everything is paid. Thank you!'}</p></div>`;
}
function clientTodos(p) {
  const out = [];
  S.proposals.filter(x => x.projectId === p.id && ['sent', 'viewed'].includes(x.status) && !propEnded(x)).forEach(x => out.push(ppMid(x) ? { text: 'Sign your agreement', sub: (pkg(x.selected.packageId) || x).name || x.title, kind: 'proposal', id: x.id, btn: 'Review and sign' } : { text: x.final ? 'Look over your booking, sign and pay' : `Review your proposal and choose ${czWord('a package')}`, sub: x.title + (propLive(x) ? '. Expires ' + endSay(x, myTz()) : ''), kind: 'proposal', id: x.id, btn: x.final ? 'Open' : 'Open proposal' }));
  S.proposals.filter(x => x.projectId === p.id && propEnded(x)).forEach(x => out.push({ text: `Your proposal expired ${endSay(x, myTz())}`, sub: x.title, kind: 'proposal', id: x.id, btn: 'Ask for more time' }));
  S.contracts.filter(x => x.projectId === p.id && x.status === 'sent' && (S.settings.payerView || !x.payerId) && sigMine(x).length && !inProposal(x)).forEach(x => out.push(otherWaits(x) && sigMine(x).every(isOther) ? { text: 'Not your turn to sign yet', sub: x.title, kind: 'contract', id: x.id, btn: 'Read it' } : { text: x.kind === 'extra' ? 'Sign: ' + x.title : x.kind === 'amendment' || x.kind === 'addendum' ? 'Sign a change to your agreement' : 'Sign your agreement', sub: x.title, kind: 'contract', id: x.id, btn: 'Review and sign' }));
  const askCard = p.cardAsk && !(p.autopay && p.autopay.on) && !S.settings.payerView ? cardLater(p) : []; if (askCard.length) out.push({ text: `Save your card for your ${askCard.length === 1 ? 'next payment' : askCard.length + ' payments'}`, sub: 'Nothing is charged today', kind: 'invoice', id: askCard[0].inv.id, btn: 'Save my card' });
  S.invoices.filter(x => x.projectId === p.id && x.status !== 'draft' && !invShut(x) && !awayInv(p, x)).forEach(inv => { const part = inv.schedule.find(x => !x.paidAt), q = docProp('invoice', inv.id); if (part && !(askCard.length && part.due > today())) out.push({ text: `${/, rest$/i.test(part.label) ? 'Pay the rest of your' : 'Pay your'} ${part.label.replace(/, rest$/i, '').toLowerCase()}: ${money(part.amount)}`, sub: propLive(q) ? `Pay by ${endSay(q, myTz())} to keep your booking` : `Due ${fmtD(part.due)}${part.due < today() ? ' (past due)' : ''}`, kind: 'invoice', id: inv.id, btn: 'View and pay' }); });
  if (!S.settings.payerView) (p.sessDue || sessDue(p)).forEach(t => out.push({ text: 'Book your ' + t.name, sub: 'Pick a time that works for you', act: 'sched.public', type: t.id, btn: 'See times' }));
  S.formSends.filter(x => x.projectId === p.id && x.status === 'sent').forEach(x => out.push({ text: 'Fill in: ' + (S.forms.find(f => f.id === x.formId)?.name || 'questionnaire'), sub: 'Takes about ten minutes', kind: 'form', id: x.id, btn: 'Start' }));
  return out;
}
/* ---------- the portal's own layout and look (Customize, Client portal) ----------
   Saved in settings.custom.portal. A client's page receives it as settings.studio.portal. Every word is escaped when drawn,
   photos must be https or the studio's own uploads, and links must be https. */
const PORTAL_SECS = [['steps', 'Your next steps'], ['about', 'A note for you'], ['delivery', 'Your photos and films'], ['payments', 'Payments'], ['files', 'Files'], ['documents', 'Documents'], ['timeline', 'Your event day timeline'], ['links', 'Helpful links'], ['messages', 'Messages']];
const PORTAL_HALF = ['payments', 'files', 'documents', 'links'];
const PORTAL_WIDTH = { narrow: 720, medium: 880, wide: 1080 };
const portalOrder = c => { const o = (c.order || []).filter((k, i, a) => PORTAL_SECS.some(s => s[0] === k) && a.indexOf(k) === i); return o.concat(PORTAL_SECS.map(s => s[0]).filter(k => !o.includes(k))); };
const portalLabel = (c, k) => String((c.labels || {})[k] || '').trim() || PORTAL_SECS.find(s => s[0] === k)[1];
const portalPhoto = v => (typeof ppUrl === 'function' ? ppUrl(v) : '');
/* The portal's own colors, fonts and width, as CSS variables. Empty when nothing was changed, so the portal follows the brand. */
function portalVars(c) {
  const st = c.style || {}, has = ['bg', 'card', 'ink', 'accent', 'headFont', 'bodyFont', 'btn'].some(k => st[k]) || (st.radius !== '' && st.radius != null), out = [];
  if (has && typeof ppVars === 'function') { out.push(ppVars(st).replace(/;?--pp-w:[^;]+/, '')); if (ppHex(st.accent)) out.push(`--hero:${st.accent}`, `--hero-ink:${ppLum(st.accent) > 0.4 ? '#111111' : '#ffffff'}`, `--hero-muted:${ppLum(st.accent) > 0.4 ? 'rgba(17,17,17,.72)' : 'rgba(255,255,255,.8)'}`); if (typeof ppFonts === 'function') portalFonts(st); }
  out.push(`--portal-w:${PORTAL_WIDTH[c.width] || PORTAL_WIDTH.medium}px`); return out.filter(Boolean).join(';');
}
// The portal has page colors of its own: buttons and boxes that belong to the theme (made for its own background) follow those colors instead.
const ownCols = c => (['bg', 'card', 'ink'].some(k => ppHex(((c || {}).style || {})[k])) ? ' own-col' : '');
function portalFonts(st) {
  if (typeof document === 'undefined') return; const fams = [st.headFont, st.bodyFont].filter((f, i, a) => f && PP_FONTS.includes(f) && a.indexOf(f) === i), id = 'portal-fonts'; let el = document.getElementById(id);
  if (!fams.length) { if (el) el.remove(); return; } const href = 'https://fonts.googleapis.com/css2?' + fams.map(f => 'family=' + f.replace(/ /g, '+') + ':wght@400;600;700').join('&') + '&display=swap';
  if (!el) { el = document.createElement('link'); el.id = id; el.rel = 'stylesheet'; document.head.appendChild(el); } if (el.getAttribute('href') !== href) el.setAttribute('href', href);
}
/* Words over a cover photo stay readable by themselves. The part of the photo behind the words is measured once it has loaded: light words on a dark photo,
   dark words on a light one, and on a photo with both, light words with a soft dark fade from the left. The words use the studio's own light and dark
   colors, and the small line above the names takes the accent color when that can be read there. A photo from another website that cannot be measured gets
   the fade. The answer is kept by photo and size (COVER), so nothing flickers when the page draws again. */
const COVER = {};
function coverInks(c) {
  const st = (c && c.style) || {}, b = brandNow(), all = [st.bg, st.card, st.ink, b.bg, b.surface, b.ink].map(hexOf).filter(Boolean), pick = (ok, d) => all.filter(ok)[0] || d;
  return { l: pick(h => hexLum(h) > 0.8, '#ffffff'), d: pick(h => hexLum(h) < 0.06, '#1a1a1a'), a: hexOf(st.accent) || hexOf(b.accent) || '' };
}
const coverKey = (src, ink) => src + '|' + (typeof innerWidth === 'number' ? Math.round(innerWidth / 60) : 0) + '|' + ink.l + ink.d + ink.a;
const coverTone = (src, c) => COVER[coverKey(src, coverInks(c))] || null;
// lo, hi: how dark and how light the photo gets behind the words (0 to 1). fade: how far across the words reach, in percent.
function coverPick(lo, hi, ink, fade) {
  const con = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), L = hexLum(ink.l), D = hexLum(ink.d), dim = hi * 0.026, k = con(L, hi) >= 4.5 ? 'dark' : con(D, lo) >= 4.5 ? 'light' : 'mix', ends = k === 'mix' ? [0, dim] : k === 'dark' ? [0, hi * 0.4] : [lo, hi];   // what is left of the photo's light under the fade that goes with each
  const ok = ink.a && ends.every(v => con(hexLum(ink.a), v) >= 4.5), main = k === 'light' ? ink.d : ink.l; return { k, css: `--cov-ink:${main};--cov-kick:${ok ? ink.a : main};--cov-x:${Math.round(fade)}%` };
}
function coverRead(img) {
  const hero = img.closest('.portal-hero'), box = hero && hero.querySelector('.ph-in'); if (!box || !img.naturalWidth) return; let ink; try { ink = JSON.parse(img.dataset.cover); } catch (e) { return; } const key = coverKey(img.getAttribute('src'), ink);
  const put = t => { COVER[key] = t; hero.classList.remove('cov-dark', 'cov-light', 'cov-mix'); hero.classList.add('cov-' + t.k); hero.style.cssText = t.css; };
  const H = hero.getBoundingClientRect(), R = [...box.children].map(x => { const r = document.createRange(); r.selectNodeContents(x); return r.getBoundingClientRect(); }).filter(r => r.width), x0 = Math.min(...R.map(r => r.left)) - H.left, x1 = Math.max(...R.map(r => r.right)) - H.left, y0 = Math.min(...R.map(r => r.top)) - H.top, y1 = Math.max(...R.map(r => r.bottom)) - H.top; if (!R.length || !H.width) return;
  const fade = Math.min(100, Math.max(30, x1 / H.width * 100)), blind = () => put(coverPick(0, 1, ink, fade));
  const read = im => { try {   // the photo fills the cover and is cut the way object-fit: cover cuts it
    const W = 96, h = Math.max(8, Math.round(W * H.height / H.width)), cv = document.createElement('canvas'); cv.width = W; cv.height = h; const g = cv.getContext('2d', { willReadFrequently: true }), s = Math.max(W / im.naturalWidth, h / im.naturalHeight), w2 = im.naturalWidth * s, h2 = im.naturalHeight * s; g.drawImage(im, (W - w2) / 2, (h - h2) / 2, w2, h2);
    const f = W / H.width, a = Math.max(0, Math.floor(x0 * f)), b = Math.max(0, Math.floor(y0 * f)), px = g.getImageData(a, b, Math.max(1, Math.min(W - a, Math.ceil((x1 - x0) * f))), Math.max(1, Math.min(h - b, Math.ceil((y1 - y0) * f)))).data, l = [], lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    for (let i = 0; i < px.length; i += 4) l.push(0.2126 * lin(px[i]) + 0.7152 * lin(px[i + 1]) + 0.0722 * lin(px[i + 2])); l.sort((p, q) => p - q); put(coverPick(l[Math.floor(l.length * 0.05)], l[Math.floor(l.length * 0.95)], ink, fade));
  } catch (e) { blind(); } };
  if (new URL(img.src, location.href).origin === location.origin) return read(img); const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => read(im); im.onerror = blind; im.src = img.src;
}
if (typeof document !== 'undefined') { document.addEventListener('load', e => { const i = e.target; if (i && i.matches && i.matches('img.ph-img[data-cover]')) coverRead(i); }, true); let ct = null; window.addEventListener('resize', () => { clearTimeout(ct); ct = setTimeout(() => document.querySelectorAll('img.ph-img[data-cover]').forEach(coverRead), 150); }); }
function portalCover(p, c, pv) {
  const st = S.settings.studio, ct = contactOf(p), td = today(), days = p.eventDate ? (evOn(p, td) ? 0 : dayDiff(p.eventDate, td)) : null, f = v => esc(fill(v, p)).replace(/\n/g, '<br>');
  const kind = ['photo', 'split', 'plain'].includes(c.cover) ? c.cover : 'band', img = kind === 'photo' || kind === 'split' ? portalPhoto(c.src) : '';
  const tone = img && kind === 'photo' ? coverTone(img, c) : null;
  return `<div class="portal-hero ph-${kind}${img ? ' has-img' : ''}${tone ? ' cov-' + tone.k : ''}"${tone ? ` style="${tone.css}"` : ''}>${img ? `<img class="ph-img"${kind === 'photo' ? ` data-cover='${esc(JSON.stringify(coverInks(c)))}'` : ''} src="${esc(img)}" alt="">` : ''}<div class="ph-in"><div class="small ph-kick">${c.kicker ? f(c.kicker) : esc(st.name)}</div><h1>${pv ? esc(p.name) : c.title ? f(c.title) : esc(coupleName(ct))}</h1><p>${S.settings.viewer ? 'For ' + esc(S.settings.viewer.name) + (p.eventDate || p.venue ? ' · ' : '') : ''}${pv ? (S.invoices.length && !S.settings.guest ? 'Payments from ' : 'For ') + esc(pv) + ' · ' : ''}${p.eventDate ? esc(evLong(p)) : ''}${p.venue ? (p.eventDate ? ' · ' : '') + esc(p.venue) : ''}${days != null ? ` · ${days > 0 ? days + ' days to go' : days === 0 ? 'Today!' : 'Married ' + (-days) + ' days'}` : ''}</p>${c.note && !pv ? `<p class="ph-note">${f(c.note)}</p>` : ''}</div></div>`;
}
// Every section of a client's page, each drawn on its own. The simple page puts them in cards; a design puts them where the studio placed them.
function portalSecs(p) {
  const c = contactOf(p), st = S.settings.studio, cfg = portalCfg(p), todos = clientTodos(p), gs = S.settings.guest || null, H = k => esc(gs && k === 'timeline' && !String((cfg.labels || {})[k] || '').trim() ? 'Event day timeline' : portalLabel(cfg, k));   // gs: someone the studio gave access to, not the client
  const invs = S.invoices.filter(i => i.projectId === p.id && i.status !== 'draft'), pv = S.settings.payerView || '', cs = S.contracts.filter(x => x.projectId === p.id && x.status !== 'draft' && (pv || !x.payerId)), fss = S.formSends.filter(x => x.projectId === p.id && x.status === 'submitted' && (S.forms.find(f => f.id === x.formId) || {}).kind !== 'lead');   // the form they first came in through is the studio's own record, not one of their documents
  const ms = S.messages.filter(m => m.projectId === p.id && (m.dir === 'in' || !['queued', 'failed'].includes(m.status)) && !notTheirs(m, p)).sort((a, b) => a.ts.localeCompare(b.ts)).slice(-8);
  const links = p.deliverables.filter(d => d.done && d.link), ab = cfg.about || {}, abImg = portalPhoto(ab.src), own = (cfg.links || []).filter(x => x && x.q && /^https:\/\/[^\s"'<>]+$/i.test(x.a || '')).slice(0, 12);
  const sec = {
    steps: () => gs ? '' : `<div class="card" data-sec="steps"><div class="card-head"><h2>${todos.length ? H('steps') : 'You are all caught up'}</h2></div><div class="stack tight">
      ${todos.map((t, i) => `<div class="todo"><span class="n">${i + 1}</span><div class="grow"><b>${esc(t.text)}</b><div class="small muted">${esc(t.sub)}</div></div><button class="btn primary sm" ${t.act ? `data-act="${t.act}" data-type="${esc(t.type)}" data-pid="${p.id}"` : `data-act="portal.doc" data-kind="${t.kind}" data-id="${t.id}"`}>${t.btn}</button></div>`).join('') || '<p class="muted">Nothing needs your attention right now.</p>'}
      ${(S.settings.availability || {}).portalBook && !pv ? `<div class="todo"><span class="n">+</span><div class="grow"><b>Book a call with ${esc(first(st.owner))}</b><div class="small muted">Pick a time that works for you</div></div><button class="btn sm" data-act="sched.public" data-pid="${p.id}">See times</button></div>` : ''}</div></div>`,
    about: () => (ab.text && !pv ? `<div class="card portal-about${abImg ? ' has-img' : ''}" data-sec="about">${abImg ? `<img src="${esc(abImg)}" alt="">` : ''}<div><div class="card-head"><h2>${ab.title ? esc(fill(ab.title, p)) : H('about')}</h2></div><p>${esc(fill(ab.text, p)).replace(/\n/g, '<br>')}</p></div></div>` : ''),
    delivery: () => (links.length ? `<div class="card" data-sec="delivery"><div class="card-head"><h2>${H('delivery')}</h2></div><div class="row">${links.map(d => `<a class="btn primary" href="${esc(d.link)}" target="_blank" rel="noopener">${esc(d.name)}</a>`).join('')}</div></div>` : ''),
    payments: () => (!invs.length && !tipBlock(p) ? '' : `<div class="card" data-sec="payments"><div class="card-head"><h2>${H('payments')}</h2></div>${payTop(invs)}${invs.length ? invs.map(inv => `<div class="list">${inv.schedule.map(x => `<div class="item"><div class="grow"><b>${esc(partName(x))}</b><div class="small muted">${x.paidAt ? 'Paid' + (payDated(inv, x) ? ' ' + fmtD(ymd(new Date(x.paidAt))) : '') + (x.paidBy ? ' by ' + esc(x.paidBy) : '') + paidHow(x) + refundSay(x) : x.due ? 'Due ' + fmtD(x.due) : 'No due date yet'}${x.lateFee ? ` · includes a ${money(x.lateFee.amount)} late fee` : ''}</div></div><span class="num">${money(x.amount)}</span>${x.paidAt ? paidPill(x) : ''}</div>`).join('')}</div><button class="btn sm" style="margin-top:8px" data-act="portal.doc" data-kind="invoice" data-id="${inv.id}">Open invoice ${esc(inv.number)}</button>`).join('') : ''}${tipBlock(p)}</div>`),
    files: () => (typeof PORTAL_FILES !== 'undefined' && PORTAL_FILES.length ? `<div class="card" data-sec="files"><div class="card-head"><h2>${H('files')}</h2></div><div class="list">${PORTAL_FILES.map(f => `<div class="item"><div class="grow"><b>${esc(f.name)}</b></div><a class="btn sm" href="${f.url ? esc(f.url) : PORTAL_FILES_BASE + '/' + encodeURIComponent(f.id)}" ${f.url ? 'target="_blank" rel="noopener"' : 'download'}>${f.url ? 'Open' : 'Download'}</a></div>`).join('')}</div></div>` : ''),
    documents: () => (!cs.length && !fss.length ? '' : `<div class="card" data-sec="documents"><div class="card-head"><h2>${H('documents')}</h2></div><div class="list">${cs.map(x => `<div class="item click" data-act="portal.doc" data-kind="contract" data-id="${x.id}"><div class="grow"><b>${esc(x.title)}</b><div class="small muted">${x.clientSig ? 'Signed ' + fmtD(ymd(new Date(x.clientSig.ts))) : signersOf(x) && x.signers.some(g => g.sig) ? x.signers.filter(g => g.sig).length + ' of ' + x.signers.length + ' signed' : x.who === 'studio' ? 'For you to read' : 'Waiting for your signature'}${!x.clientSig && x.who !== 'studio' && !sigMine(x).length ? '. You are done here' : ''}</div></div>${x.clientSig ? pill('Signed', 'good') : x.who === 'studio' ? pill('To read') : pill('To sign', 'warn')}</div>`).join('')}${fss.map(x => `<div class="item"><div class="grow"><b>${esc(S.forms.find(f => f.id === x.formId)?.name || 'Questionnaire')}</b><div class="small muted">Completed ${fmtD(ymd(new Date(x.submittedAt)))}</div></div>${pill('Done', 'good')}</div>`).join('')}</div></div>`),
    timeline: () => (p.timeline.length ? `<div class="card" data-sec="timeline"><div class="card-head"><h2>${H('timeline')}</h2></div>${p.timeline.concat(typeof sunRows === 'function' ? sunRows(p.eventDate, p.place) : []).sort((a, b) => a.time.localeCompare(b.time)).map(r => `<div class="tl${r.sun ? ' tl-sun' : ''}"><time>${hm12(hm(r.time))}</time><div><b>${esc(r.title)}</b></div><span></span></div>`).join('')}</div>` : ''),
    links: () => (own.length && !pv ? `<div class="card" data-sec="links"><div class="card-head"><h2>${H('links')}</h2></div><div class="list">${own.map(x => `<div class="item"><div class="grow"><b>${esc(x.q)}</b></div><a class="btn sm" href="${esc(x.a)}" target="_blank" rel="noopener">Open</a></div>`).join('')}</div></div>` : ''),
    messages: () => gs ? '' : `<div class="card" id="portal-msgs" data-sec="messages"${pv ? ' hidden' : ''}><div class="card-head"><h2>${H('messages')}</h2></div><div class="stack tight">${ms.map(m => `<div class="msg ${m.dir === 'in' ? 'out' : ''}">${m.dir === 'out' ? `<b>${esc(m.subject)}</b>\n` : ''}${m.dir === 'out' ? `<span class="mail-body" style="white-space:normal;display:block">${emailHtml(m.body)}</span>${attSent(m)}` : esc(m.body)}<small>${m.dir === 'in' ? 'You' : esc(st.owner)} · ${esc(fmtDT(m.ts))}</small></div>`).join('')}</div>
      <form data-form="portal.msg" class="row nowrap" style="margin-top:12px;align-items:flex-end"><input type="hidden" name="id" value="${p.id}"><label class="field grow"><span>Write to ${esc(first(st.owner))}</span><textarea name="body" id="portal-msg" style="min-height:54px" required></textarea></label><button class="btn primary">Send</button></form></div>`
  };
  return { cfg, pv, sec };
}
function portalHome(p) {
  const { cfg, pv, sec } = portalSecs(p);
  // The sections in the studio's order. With two columns, small sections that sit next to each other share a row.
  const hid = cfg.hidden || {}, two = Number(cfg.cols) !== 1, parts = []; let run = [];
  const flush = () => { if (run.length) parts.push(run.length > 1 ? `<div class="grid g2">${run.join('')}</div>` : run[0]); run = []; };
  portalOrder(cfg).forEach(k => { if (hid[k] && k !== 'steps') return; const h = sec[k](); if (!h) return; if (two && PORTAL_HALF.includes(k)) run.push(h); else { flush(); parts.push(h); } }); flush();
  if (S.settings.guest && !parts.length) parts.push(`<div class="card" id="guest-empty">${empty('Nothing here yet', S.settings.studio.name + ' has not added anything yet. Use this same link to check back.')}</div>`);
  return `${portalCover(p, cfg, pv)}<div class="stack">${parts.join('')}</div>`;
}
/* ---------- a client's page with a design (made in the builder, docdesign.js) ----------
   The page around the sections is drawn by the server and shown in a frame of this same site, so its styles and this page's never mix. The sections are
   the very same ones the simple page shows, put into the places the design left for them. The frame stays when something changes: only a section that is
   different is drawn again, so nothing typed is lost. If the design cannot be shown, the simple page is shown instead. */
const pdzId = p => (!p || S.settings.payerView ? '' : (S.settings.studio || {}).portalDz || (portalDesign(p) || {}).id || '');
const PDZ = { h: 0 };
const pdzRun = () => (typeof PVIN !== 'undefined' && PVIN ? pvRun : f => f());
function pdzView(p) { const run = pdzRun(); setTimeout(() => run(() => pdzMount(p.id)), 0); return `<div class="pdz" id="pdz" data-k="${esc(pdzId(p))}"><p class="small muted" data-wait style="padding:60px 20px;text-align:center">Opening…</p><iframe title="${esc(S.settings.studio.name)}" scrolling="no" style="height:${PDZ.h || 0}px"></iframe></div>`; }
let pdzLoad = async p => { const x = portalDesign(p); return (await api('POST', '/api/site/preview', { site: x.live || x.site, page: '', live: true, doc: Object.assign(docCtx('portal', { projectId: p.id, final: true }), { real: true }) })).html; };
async function pdzMount(id) {
  const box = document.getElementById('pdz'), f = box && box.querySelector('iframe'), run = pdzRun(), p = proj(id); if (!f || f.dataset.on || !p) return; f.dataset.on = 1;
  const plain = () => { if (box.isConnected) run(() => { box.outerHTML = `<div class="portal" style="${esc(portalVars(portalCfg(proj(id))))}">${portalHome(proj(id))}</div>`; }); };
  try { const html = await pdzLoad(p); if (!f.isConnected) return; f.onload = () => { try { if (!f.contentDocument.querySelector('main')) return plain(); pdzReady(f, box); run(() => pdzFill(proj(id))); box.querySelector('[data-wait]').hidden = true; } catch (e) { plain(); } }; f.srcdoc = html; } catch (e) { plain(); }
}
function pdzFill(p) {
  const f = document.querySelector('#pdz iframe'), d = f && f.contentDocument, main = d && d.querySelector('main'); if (!main || !p) return false; const { sec } = portalSecs(p);
  // What they still have to do is never left out, even if the design has no place for it.
  if (!d.querySelector('[data-psec=steps]') && clientTodos(p).length) { const x = d.createElement('section'); x.className = 'ptl k-cards'; x.innerHTML = `<div class="dd-in"><div class="pt-s" data-slot="steps"><h2>${esc(portalLabel(portalCfg(p), 'steps'))}</h2><div class="pt-b" data-psec="steps"></div></div></div>`; if (main.firstElementChild) main.firstElementChild.after(x); else main.append(x); }
  d.querySelectorAll('[data-psec]').forEach(at => { const h = sec[at.dataset.psec] ? sec[at.dataset.psec]() : '', slot = at.closest('.pt-s'); if (at._h === h) return; at._h = h; at.innerHTML = h; slot.hidden = !h; applyWords(at, true); });
  d.querySelectorAll('.ptl').forEach(s => { const on = [...s.querySelectorAll('.pt-s')].filter(x => !x.hidden).length; s.hidden = !on; s.classList.toggle('one', on === 1); }); return true;
}
function pdzReady(f, box) {
  const d = f.contentDocument, w = f.contentWindow, fit = () => { if (!f.isConnected) return; const h = Math.ceil(d.body.getBoundingClientRect().height); if (h > 50) { PDZ.h = h; f.style.height = h + 'px'; } };
  new w.ResizeObserver(fit).observe(d.body); fit(); if (d.fonts && d.fonts.ready) d.fonts.ready.then(fit);
  // In "Preview as client" everything pressed runs on the preview's copy (PVACT); on a client's page it is the real thing.
  const go = (n, fn) => { if (typeof PV === 'object' && PV && box.closest('#pv')) PVACT(n, fn); else fn(); };
  d.addEventListener('click', e => { const el = e.target.closest && e.target.closest('[data-act],a[href]'); if (!el) return; const n = el.dataset.act;
    if (n) { e.preventDefault(); if (!el.disabled && ACT[n]) go(n, () => ACT[n](Object.assign({}, el.dataset), el, e)); return; }
    const to = el.getAttribute('href'); if (to[0] === '#') { e.preventDefault(); const t = d.getElementById(to.slice(1)), s = t && (t.closest('.pt-s') || t); if (s && s.getClientRects().length) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (typeof PV === 'object' && PV && box.closest('#pv')) { e.preventDefault(); toast('This link opens for clients.'); } });
  d.addEventListener('submit', e => { const x = e.target, n = x.dataset.form; e.preventDefault(); if (n && FORM[n]) { const v = formVals(x); go(n, () => FORM[n](v, x, e.submitter)); } });
  d.addEventListener('change', e => { const x = e.target.closest('[data-chg]'); if (x && CHG[x.dataset.chg]) go(x.dataset.chg, () => CHG[x.dataset.chg](x.type === 'checkbox' ? x.checked : x.value, Object.assign({}, x.dataset), x)); });
}
FORM['portal.msg'] = v => { receiveMessage(proj(v.id), v.body); toast('Message sent to the studio'); commit(); };

/* ---------- client documents ---------- */
function portalDoc(p) {
  const back = `<button class="btn sm ghost pt-back" data-act="portal.home" style="margin-bottom:10px">${S.settings.guest ? 'Back' : 'Back to your portal'}</button>${['proposal', 'contract', 'invoice'].includes(PD.doc.kind) ? expNote(PD.doc.kind, PD.doc.id) : ''}`, d = PD.doc;
  if (d.kind === 'proposal') return back + proposalFlow(S.proposals.find(x => x.id === d.id), p);
  if (d.kind === 'contract') { const c = S.contracts.find(x => x.id === d.id); const main = c && c.kind === 'extra' ? S.contracts.find(x => x.id === c.parentId) : c; if (c && c.kind === 'extra' && !PD.docId) PD.docId = c.id; return back + (!c ? empty('This document was withdrawn', '') : main && bundleList(main).length > 1 ? bundleView(main, p) : signBlock(c, p)); }
  if (d.kind === 'invoice') { const inv = S.invoices.find(x => x.id === d.id); return back + (inv ? payBlock(inv, p) : empty('This invoice was withdrawn', '')); }
  const fs = S.formSends.find(x => x.id === d.id), f = fs && S.forms.find(x => x.id === fs.formId);
  if (!fs || !f) return back + empty('This form was withdrawn', '');
  setTimeout(pfMount, 0); return back + `<div class="pf-host" data-pf="${esc(fs.id)}" aria-label="${esc(f.name)}"></div>`;
}
/* A questionnaire in the portal is drawn by the same code as the form's own page, with its design, pages and custom CSS, in a box of its own so none
   of that reaches the page around it. Custom code never runs here. The box is kept when the page redraws, so nothing typed is lost. */
let PF = { id: '', el: null };
function pfMount() {
  // In "Preview as client" everything reads and changes the preview's own copy.
  document.querySelectorAll('.pf-host').forEach(at => { if (at.shadowRoot) return; if (typeof PV === 'object' && PV && at.closest('#pv')) pvRun(() => pfDraw(at, true)); else pfDraw(at, false); });
}
function pfDraw(at, tryout) {
  const fs = S.formSends.find(x => x.id === at.dataset.pf), f = fs && S.forms.find(x => x.id === fs.formId); if (!f) return;
  const key = fs.id + (fs.status === 'submitted' ? '' : ':open'); if (!tryout && PF.el && PF.el.dataset.pf === fs.id && (PF.id === key || PF.done)) { at.replaceWith(PF.el); return; }
  if (!tryout) PF = { id: key, el: at, done: false }; const photo = !!cfUrl(cfStyle(f, cfLook()).bgImage), o = { shadow: true, embed: !photo, look: cfLook(), paged: true, answers: fs.answers || {}, onFile: tryout ? async x => ({ name: x.name }) : pfFile(fs) };
  if (fs.status === 'submitted') { cfMount(at, Object.assign({}, f, { fields: [] }), { shadow: true, look: o.look, pick: true }); const css = [...at.shadowRoot.querySelectorAll('style')].map(x => x.outerHTML).join(''); at.shadowRoot.innerHTML = css + cfDoneHTML(f, o); return; }
  if (tryout) o.onSubmit = async a => { pvRun(() => submitForm(fs, a)); return {}; };
  else o.onSubmit = async a => { submitForm(fs, a); PF.done = true; await commit(); const now = S.formSends.find(x => x.id === fs.id); if (!now || now.status !== 'submitted') { PF.done = false; throw new Error('That did not send. Look at your answers and try again.'); } return {}; };
  cfMount(at, f, o);
}
// In the studio's own preview nothing is sent; the client's page replaces this with the real thing (public.js).
let pfFile = () => async x => ({ name: x.name });

/* A designed proposal or contract. The page itself is drawn by the server (docPageFor) and shown in a frame of this same site, so its styles
   and this page's never mix. This page then puts the contract's own words in, listens to the package buttons, and keeps the frame as tall as
   its page. If the frame cannot be shown, the plain words stay where they are: nobody signs something they could not read. */
const DDP = { html: {}, h: {} };
const ddStyleOf = doc => (doc && doc.dz && (S.settings.docStyles || {})[doc.dz]) || (doc && doc.dz ? (x => (x ? docStyle(x) : null))(docDesignOf(doc)) : null);
const ddHas = doc => !!(doc && doc.dz && ddStyleOf(doc));
const ddKey = (kind, id) => kind + ':' + id + (kind === 'proposal' && PD.pgn ? ':' + PD.pgn : ''), ddSlug = doc => (((ddStyleOf(doc) || {}).slugs || [])[PD.pgn || 0] || ['']) [0];
function ddFrame(kind, doc, plain) { const k = ddKey(kind, doc.id), run = typeof PVIN !== 'undefined' && PVIN ? pvRun : f => f(); setTimeout(() => run(() => ddMount(kind, doc.id)), 0); return `<div class="dd-doc" id="dd-doc" data-k="${esc(k)}">${plain ? `<div class="body" data-plain>${plain}</div>` : '<p class="small muted" data-plain style="padding:40px;text-align:center">Opening…</p>'}<iframe title="${esc(doc.title || 'Document')}" scrolling="no" style="height:${DDP.h[k] || 0}px"></iframe></div>`; }
async function ddMount(kind, id) {
  const k = ddKey(kind, id), box = document.getElementById('dd-doc'), f = box && box.dataset.k === k && box.querySelector('iframe'); if (!f || f.dataset.on) return; f.dataset.on = 1; const doc = (kind === 'contract' ? S.contracts : S.proposals).find(x => x.id === id); if (!doc) return;
  try { const key = k + (doc.sentAt || ''); if (!DDP.html[key]) DDP.html[key] = await ddLoad(kind, id, kind === 'proposal' ? ddSlug(doc) : ''); if (!f.isConnected) return; f.onload = () => { try { ddReady(f, box, kind, doc, k); } catch (e) { /* the plain words stay */ } }; f.srcdoc = DDP.html[key]; } catch (e) { const pl = box.querySelector('[data-plain]'); if (kind === 'proposal' && pl) pl.textContent = 'This page could not be opened. Reload it to try again.'; }
}
// Inside the CRM the page is asked for with the login. On a client's own page public.js asks with their link instead.
let ddLoad = async (kind, id, slug) => { const doc = (kind === 'contract' ? S.contracts : S.proposals).find(x => x.id === id), x = docDesignOf(doc); return (await api('POST', '/api/site/preview', { site: x.live || x.site, page: slug || '', live: true, doc: Object.assign(docCtx(kind, doc), { real: true }) })).html; };
function ddReady(f, box, kind, doc, k) {
  const d = f.contentDocument, w = f.contentWindow; if (!d || !d.body || !d.querySelector('main')) return;
  if (kind === 'contract') { let t = d.querySelector('[data-terms]'); if (!t) { const s = d.createElement('section'); s.className = 'dtm'; s.innerHTML = '<div class="dd-in dd-terms" data-terms></div>'; d.querySelector('main').appendChild(s); t = s.firstChild; } t.innerHTML = cLive(() => contractBody(doc.bodyFinal, false, doc)); d.addEventListener('input', e => blType(e.target)); }
  const pl = box.querySelector('[data-plain]'); if (pl) pl.hidden = true; const fit = () => { if (!f.isConnected) return; const h = Math.ceil(d.body.getBoundingClientRect().height); if (h > 50 && Math.abs(h - (DDP.h[k] || 0)) > 1) { DDP.h[k] = h; f.style.height = h + 'px'; } else if (h > 50) f.style.height = h + 'px'; };
  new w.ResizeObserver(fit).observe(d.body); fit(); if (d.fonts && d.fonts.ready) d.fonts.ready.then(fit); ddMark(d);
  d.addEventListener('click', e => { const el = e.target.closest && e.target.closest('[data-pk],[data-spot],a[href^="#"]'); if (!el) return; if (el.dataset.spot) { e.preventDefault(); return typeof PV === 'object' && PV ? pvRun(() => ACT['sig.spot'](el.dataset)) : ACT['sig.spot'](el.dataset); } if (el.dataset.pk) { e.preventDefault(); PD.pk = el.dataset.pk; ddMark(d); if (typeof PV === 'object' && PV) pvRun(ddBarSync); else ddBarSync(); return; }
    const to = el.getAttribute('href').slice(1); e.preventDefault(); if (kind === 'proposal' && (to === '' || /^page-/.test(to))) { const n = ddSlugs(doc).findIndex(s => s[0] === to.replace(/^page-/, '')); if (n >= 0 && n !== (PD.pgn || 0)) { if (typeof PV === 'object' && PV) { pvRun(() => ACT['pp.page']({ n })); pvDraw(); } else ACT['pp.page']({ n }); } return; } if (to === 'dd-sign') { const s = document.getElementById('sign-form') || document.getElementById('dd-after'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; } const t = d.getElementById(to); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
}
const ddMark = d => d.querySelectorAll('[data-pk]').forEach(x => { const on = x.dataset.pk === PD.pk; x.setAttribute('aria-pressed', String(on)); const b = x.querySelector('.dk-b'); if (b) b.textContent = on ? 'Chosen' : 'Choose'; });
// The bar under a designed proposal: what was chosen, and the way on. It is brought up to date in place, so the page never jumps.
const ddBarHTML = (pr, hasAdds) => { const k = PD.pk && pkg(PD.pk), pgs = ddSlugs(pr).length, n = PD.pgn || 0; if (pgs > 1 && n < pgs - 1 && !k) return `<span class="grow small muted">Page ${n + 1} of ${pgs}</span>${n ? `<button class="btn" data-act="pp.page" data-n="${n - 1}">Back</button>` : ''}<button class="btn primary" data-act="pp.page" data-n="${n + 1}">Next</button>`; return `${pgs > 1 && n ? `<button class="btn" data-act="pp.page" data-n="${n - 1}">Back</button>` : ''}<span class="grow">${k ? `<b>${esc(k.name)}</b> ${pkgMoney(k)}` : (S.settings.studio || {}).kind === 'other' ? 'Choose an option above' : `Choose ${czWord('a package')} above`}</span>${hasAdds ? `<button class="btn primary" data-act="pp.step" data-s="1" ${k ? '' : 'disabled'}>Continue</button>` : `<button class="btn primary" data-act="pp.accept" data-id="${pr.id}" ${k ? '' : 'disabled'}>Continue to the agreement</button>`}`; };
const ddBarSync = () => { const b = document.getElementById('dd-bar'), pr = PD.doc && S.proposals.find(x => x.id === PD.doc.id); if (b && pr) b.innerHTML = ddBarHTML(pr, propPlans(pr).length > 1 || (pr.addonIds || []).some(id => S.addons.some(a => a.id === id))); };

// The payment plans a client may choose between. A proposal always has one; the studio can offer more.
const propPlans = pr => [pr.planTplId].concat(pr.planIds || []).filter((id, i, a) => id && a.indexOf(id) === i).map(id => S.planTpls.find(t => t.id === id) || (pr.plansNow || []).find(t => t.id === id)).filter(Boolean);
CHG['pp.plan'] = v => { PD.plan = v; render(); };
function proposalFlow(pr, p) {
  if (!pr) return empty('This proposal was withdrawn', '');
  if (pr.status === 'draft') return `<div class="doc">${empty('Not sent yet', 'Send this proposal to the client before previewing their view.')}</div>`;
  if (propEnded(pr)) return endedCard(pr);
  return proposalSteps(pr, p);
}
function proposalSteps(pr, p) {
  if (pr.final) return finalFlow(pr, p);
  const other = (S.settings.studio || {}).kind === 'other', c = S.contracts.find(x => x.id === pr.contractId), inv = S.invoices.find(x => x.id === pr.invoiceId), plans = propPlans(pr), realAdds = (pr.addonIds || []).some(id => S.addons.some(a => a.id === id)), hasAdds = realAdds || plans.length > 1;
  const names = [other ? 'Choose your option' : `Choose your ${czWord('package')}`, !realAdds ? 'How you pay' : plans.length > 1 ? 'Add-ons and payments' : 'Add-ons', 'Sign agreement', inv && inv.schedule[0] ? 'Pay: ' + inv.schedule[0].label : other ? 'Pay' : 'Pay retainer'];
  const paid = inv && inv.schedule[0] && inv.schedule[0].paidAt;
  // The steps the client is shown. With no add-ons on offer that step is left out, so they never land on an empty screen.
  const shown = [0, 1, 2, 3].filter(i => i !== 1 || hasAdds), at = Math.max(0, shown.indexOf(PD.step));
  const steps = `<div class="stepbar" role="group" aria-label="Step ${at + 1} of ${shown.length}: ${names[PD.step]}"><div class="stepbar-top"><b>${names[PD.step]}</b><span>Step ${at + 1} of ${shown.length}</span></div><div class="stepbar-track" aria-hidden="true">${shown.map((n, i) => `<i class="${i < at ? 'done' : i === at ? 'on' : ''}"></i>`).join('')}</div></div>`;
  let body = '';
  if (PD.step === 0) {
    const pks = pr.packageIds.map(id => pkg(id)).filter(Boolean), packs = b => `${ppPacks(pks, b, { live: true, sel: PD.pk })}
      <div class="modal-foot">${hasAdds ? `<button class="btn primary" data-act="pp.step" data-s="1" ${PD.pk ? '' : 'disabled'}>Continue</button>` : `<button class="btn primary" data-act="pp.accept" data-id="${pr.id}" ${PD.pk ? '' : 'disabled'}>Continue to the agreement</button>`}</div>`;
    if (ddHas(pr)) return `<div class="dd-wrap">${ddFrame('proposal', pr)}<div class="dd-bar" id="dd-bar">${ddBarHTML(pr, hasAdds)}</div></div>`;
    body = pr.page ? ppPage(pr, p, { packages: packs }) : `<p style="margin-bottom:14px;white-space:pre-wrap">${esc(pr.message)}</p>${packs(null)}`;
  } else if (PD.step === 1) {
    const k = pkg(PD.pk), adds = pr.addonIds.map(id => S.addons.find(a => a.id === id)).filter(Boolean), plan = plans.find(t => t.id === PD.plan) || plans[0], base = k.price + adds.filter(a => PD.addons.includes(a.id)).reduce((s, a) => s + a.price, 0), net = r2(base * (1 + (Number((plan || {}).adj) || 0) / 100)), rate = Number(S.settings.taxRate) || 0, note = rate && S.settings.taxShow === 'note', tax = rate && !note ? r2(net * rate / 100) : 0, total = r2(net + tax), when = plan && plan.parts ? buildSchedule(total, plan, p) : [];
    body = `${plans.length > 1 ? `<h3>How would you like to pay?</h3><div class="stack tight" style="margin:8px 0 20px" role="radiogroup">${plans.map(t => `<label class="todo"><input type="radio" name="pp-plan" data-chg="pp.plan" value="${t.id}" ${plan.id === t.id ? 'checked' : ''} style="accent-color:var(--accent)"><div class="grow"><b>${esc(t.name)}</b><div class="small muted">${esc(planWords(t))}</div></div><span class="num">${Number(t.adj) ? `${t.adj > 0 ? '+' : ''}${t.adj}%` : ''}</span></label>`).join('')}</div>` : ''}${realAdds ? `<p class="muted" style="margin-bottom:10px">Optional extras for ${esc(k.name)}.</p>` : ''}<div class="stack tight">${adds.map(a => `<label class="todo"><input type="checkbox" data-chg="pp.addon" data-id="${a.id}" ${PD.addons.includes(a.id) ? 'checked' : ''} id="pp-ad-${a.id}" style="accent-color:var(--accent)"><div class="grow"><b>${esc(a.name)}</b></div><span class="num">${money(a.price)}</span></label>`).join('') || ''}</div>
      <div class="card" style="margin-top:14px;background:var(--surface-2)"><div class="row between"><b>Your total</b><b class="num" style="font-size:20px">${money(total)}</b></div>${tax ? `<p class="small muted" id="pp-tax" style="margin-top:6px">${money(net)} plus ${money(tax)} sales tax (${esc(rate)}%).</p>` : note ? '<p class="small muted" id="pp-tax" style="margin-top:6px">Sales tax not included.</p>' : ''}${when.length > 1 && !note ? `<details class="pp-when" style="margin-top:8px"><summary class="small">See all ${when.length} payments</summary><div class="list">${when.map(x => `<div class="item"><span class="grow">${esc(x.label)}<span class="small muted"> · ${esc(fmtD(x.due))}</span></span><span class="num">${money(x.amount)}</span></div>`).join('')}</div></details>` : ''}${pkgMonthly(k) ? `<p class="small muted" style="margin-top:6px">Then ${money(pkgMonthly(k))} every month, month to month.</p>` : ''}</div>
      <div class="modal-foot"><button class="btn" data-act="pp.step" data-s="0">Back</button><button class="btn primary" data-act="pp.accept" data-id="${pr.id}">Continue to the agreement</button></div>`;
  } else if (PD.step === 2) {
    const free = c && c.status === 'sent' && !(signersOf(c) || []).some(s => s.sig) && !c.clientSig && !(inv && inv.schedule.some(x => x.paidAt)), k = pkg(PD.pk);
    body = (free && k ? `<p class="small pp-back">You chose <b>${esc(k.name)}</b>. <button type="button" class="linkbtn" data-act="pp.step" data-s="0" id="pp-change">${other ? 'Change your option' : `Change ${czWord('package')}`}</button></p>` : '') + (c ? (bundleList(c).length > 1 ? bundleView(c, p, true) : signBlock(c, p, true)) : empty('Agreement missing', ''));
  } else {
    body = inv ? payBlock(inv, p, true) + (paid ? `<div class="note" style="margin-top:14px;border-color:var(--good);color:var(--good)">${p.eventDate && !other ? `<b>You are booked!</b> ${esc(evLong(p))} ${lastDay(p) > p.eventDate ? 'are' : 'is'} officially yours.` : '<b>You are in.</b> Thank you. Your payment is recorded.'}</div>` : '') : empty('Invoice missing', '');
  }
  // A designed proposal brings its own background, colors, fonts and width; the later steps (extras, agreement, payment) sit on a card in the same design.
  const look = ddHas(pr) ? ddStyleOf(pr) : pr.page && pr.page.style; if (look && ddHas(pr)) ppFonts(look);
  if (look) return `<div class="pp pp-doc" style="${esc(ppVars(look))}"><div class="pp-in">${PD.step === 0 ? body : `<div class="pp-b pp-top"><h1>${esc(pr.title)}</h1>${steps}</div><div class="pp-b"><div class="pp-card">${body}</div></div>`}</div></div>`;
  return `<div class="doc" style="max-width:820px"><h1>${esc(pr.title)}</h1><p class="muted" style="margin-bottom:14px">From ${esc(S.settings.studio.owner)} at ${esc(S.settings.studio.name)}</p>${steps}${body}</div>`;
}
ACT['pp.pk'] = d => { PD.pk = d.id; render(); };
// A new step starts at the top of the page, wherever the last one was left. (A client's page redraws when the server answers, so twice.)
const ppTop = () => [60, 700].forEach(ms => setTimeout(() => { const e = document.querySelector('.stepbar, .dd-doc, .doc h1'); if (e && e.getBoundingClientRect().top < 0) e.scrollIntoView({ block: 'start' }); }, ms));
ACT['pp.step'] = d => { PD.step = Number(d.s); render(); ppTop(); };
CHG['pp.addon'] = (on, d) => { PD.addons = on ? [...new Set([...PD.addons, d.id])] : PD.addons.filter(x => x !== d.id); render(); };
ACT['pp.accept'] = d => { const pr = S.proposals.find(x => x.id === d.id); selectProposal(pr, PD.pk, PD.addons, { planId: PD.plan || '' }); PD.step = 2; SIG.p = {}; SIG.spots = {}; SIG.fills = {}; commit(); ppTop(); };

const bundleOf = c => { const m = c.kind === 'extra' ? S.contracts.find(x => x.id === c.parentId) : c; return !!m && bundleList(m).length > 1; };   // shown with others: bundleView has the way on
function signBlock(c, p, inFlow) {
  const signed = !!c.clientSig, all0 = sigMine(c), hold = otherWaits(c) && all0.length && all0.every(isOther), mine = hold ? [] : all0, done = !mine.length, holes = signed ? [] : blankHoles(c), all = signersOf(c) || [], wait = all.filter(g => !g.sig && !mine.includes(g)), body = hold ? contractBody(c.bodyFinal, false, c) : cLive(() => contractBody(c.bodyFinal, false, c));
  const doc = `${done || holes.length ? '' : `<div class="sign-jump" id="sign-jump">${jumpHTML(c)}</div>`}${ddHas(c) ? ddFrame('contract', c, body) : `<div class="body">${body}</div>`}`;
  if (done || holes.length) return `<div class="${inFlow ? '' : 'doc'}">${doc}<div class="grid g2" style="margin-top:16px" id="dd-after">${sigBoxes(c, 'Your signature')}</div>
    ${hold && !holes.length ? `<div class="note" id="sign-hold" style="margin-top:14px"><b>It is not your turn yet.</b> <span>${esc(all.filter(g => !isOther(g)).map(g => g.name).join(' and '))} still ${all.filter(g => !isOther(g)).length > 1 ? 'have' : 'has'} details to fill in. ${c.otherId && (S.settings.email || {}).on ? 'You get an email when you can sign.' : 'You can sign after that.'}</span></div>` : holes.length ? `<div class="note warn" id="sign-holes" style="margin-top:14px"><b>This is not ready to sign yet.</b><span>${esc(S.settings.studio.name)} still has to fill in: ${esc(holes.join(', '))}. Send them a message and they can fix it.</span></div>` : inFlow ? (bundleOf(c) ? '' : `<div class="modal-foot"><button class="btn primary" data-act="pp.step" data-s="3">Continue to payment</button></div>`) : `<div class="note" style="margin-top:14px">${signed ? `Signed on ${esc(fmtDT(c.clientSig.ts))}. A copy stays in your portal.` : `Your part is signed. ${esc(wait.map(g => g.name).join(' and '))} still ${wait.length > 1 ? 'have' : 'has'} to sign.`}</div>${signed ? (() => { const due = S.invoices.filter(i => i.projectId === p.id && i.status !== 'draft').map(i => [i, i.schedule.find(x => !x.paidAt)]).find(x => x[1]); return due ? `<div class="modal-foot"><button class="btn primary" data-act="portal.doc" data-kind="invoice" data-id="${due[0].id}" id="sign-next">Next: ${esc(due[1].label)}, ${money(due[1].amount)}</button></div>` : ''; })() : ''}`}</div>`;
  const st = !/\{\{sign\.(all|studio)\}\}/.test(c.bodyFinal || '');
  return `<div class="${inFlow ? '' : 'doc'}">${doc}
    <form data-form="portal.sign" class="stack sign-form" id="sign-form" style="margin-top:18px" novalidate><input type="hidden" name="id" value="${c.id}"><input type="hidden" name="at" value="${esc(c.sentAt || '')}">
      ${mine.length > 1 ? '<p class="small muted" id="sign-both">Sign together here, each in your own box. If one of you is not here, the other can sign now and they can sign later.</p>' : ''}
      <div class="sig-grid" id="dd-after">${all.filter(g => g.sig).map(g => `<div class="sigbox"><h4>${esc(g.name)}</h4>${sigView(g.sig)}</div>`).join('')}${mine.map((g, i) => sigPadBox(g, i)).join('')}${wait.map(g => `<div class="sigbox"><h4>${esc(g.name)}</h4><span class="muted">Signs on their own link</span></div>`).join('')}${st ? `<div class="sigbox sig-studio"><h4>${esc(S.settings.studio.name)}</h4>${sigView(c.studioSig)}</div>` : ''}</div>
      <div><button class="btn primary" id="sign-go">Sign agreement</button></div></form></div>`;
}
// One person's box: their name, their signature (typed or drawn) and their own tick.
function sigPadBox(g, i) {
  const s = sigOf(g), k = esc(g.id || 'one');
  return `<fieldset class="sigbox sig-in" data-sg="${k}"><legend>${esc(g.name)}</legend><label class="field"><span>Full legal name</span><input class="inp" name="name_${k}" id="sig-name${i ? '-' + i : ''}" value="${esc(s.name)}" maxlength="120" autocomplete="off" data-sig="name"></label>
    <div class="seg" role="group" aria-label="How ${esc(g.name)} signs"><button type="button" class="${s.mode === 'typed' ? 'on' : ''}" aria-pressed="${s.mode === 'typed'}" data-act="sig.mode" data-m="typed" data-g="${k}">Type it</button><button type="button" class="${s.mode === 'drawn' ? 'on' : ''}" aria-pressed="${s.mode === 'drawn'}" data-act="sig.mode" data-m="drawn" data-g="${k}">Draw it</button></div>
    ${s.mode === 'drawn' ? `<div><canvas class="sigpad" width="600" height="150" data-g="${k}" aria-label="${esc(g.name)}: draw your signature"></canvas><button type="button" class="btn sm ghost" data-act="sig.clear" data-g="${k}" style="margin-top:4px">Clear</button></div>` : `<div class="sig-typed sig-prev" aria-hidden="true">${esc(s.name)}</div>`}
    <label class="check"><input type="checkbox" name="agree_${k}" id="sig-agree${i ? '-' + i : ''}" data-sig="agree" ${s.agree ? 'checked' : ''}><span>I have read this agreement and agree that this electronic signature is my signature.</span></label></fieldset>`;
}
const sigBy = k => (SIG.p = SIG.p || {})[k] || (SIG.p[k] = { name: '', mode: 'typed', strokes: [], agree: false });
document.addEventListener('input', e => { const el = e.target; if (el.dataset && el.dataset.blin) return blType(el); const box = el.dataset && el.dataset.sig && el.closest('[data-sg]'); if (!box) return; const s = sigBy(box.dataset.sg); if (el.dataset.sig === 'agree') s.agree = el.checked; else { s.name = el.value; const v = box.querySelector('.sig-prev'); if (v) v.textContent = el.value; } });
ACT['sig.mode'] = d => { const s = sigBy(d.g); s.mode = d.m; s.strokes = []; render(); };
ACT['sig.clear'] = d => { sigBy(d.g).strokes = []; document.querySelectorAll('canvas.sigpad').forEach(drawSig); };
function drawSig(cv) {
  const g = cv.getContext('2d'); g.clearRect(0, 0, 600, 150); g.lineWidth = 2.5; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = getComputedStyle(cv).color;
  sigBy(cv.dataset.g).strokes.forEach(s => { g.beginPath(); s.forEach((pt, i) => i ? g.lineTo(pt[0], pt[1]) : g.moveTo(pt[0], pt[1])); g.stroke(); });
}
function afterRender() {
  if (typeof walkDraw === 'function') walkDraw();
  document.querySelectorAll('canvas.sigpad').forEach(cv => { if (cv.dataset.on) return; cv.dataset.on = 1; drawSig(cv); let cur = null;
    const pt = e => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 600), Math.round((e.clientY - r.top) / r.height * 150)]; };
    cv.addEventListener('pointerdown', e => { e.preventDefault(); cur = [pt(e)]; sigBy(cv.dataset.g).strokes.push(cur); try { cv.setPointerCapture(e.pointerId); } catch (x) { } });
    cv.addEventListener('pointermove', e => { if (!cur) return; cur.push(pt(e)); drawSig(cv); });
    const end = () => { cur = null; }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); });
}
FORM['portal.sign'] = v => {
  const c = S.contracts.find(x => x.id === v.id), mine = c ? sigMine(c) : []; if (!mine.length) return;
  const at = g => g.id || 'one', st = g => Object.assign({}, sigOf(g), { name: String(v['name_' + at(g)] || '').trim(), agree: !!v['agree_' + at(g)] }), ink = s => s.strokes.reduce((n, l) => n + l.length, 0) >= 8, two = mine.length > 1, call = g => (two ? first(g.name) + ': ' : ''), go = mine.filter(g => st(g).agree);
  const half = mine.find(g => !go.includes(g) && (st(g).strokes.length || spotsFor(c, g.id).some(i => (SIG.spots || {})[spotKey(c, i, g)]))); if (!go.length || half) return toast(half && two ? `${first(half.name)}: tick the box under your signature too.` : 'Tick the box under your name to sign.', 'bad');
  for (const g of go) { const s = st(g); if (s.name.length < 2) return toast(call(g) + 'Type your full legal name.', 'bad'); if (s.mode === 'drawn' && !ink(s)) return toast(call(g) + 'Draw your signature in the box first.', 'bad'); }
  const askd = [...new Set(go.flatMap(g => blanksFor(c, g)))], need = askd.filter(b => b.req && !blankVal(blinNow(c, b))); if (need.length) { toast('Please fill in: ' + need.map(b => b.name).join(', '), 'bad'); spotGo(c, { id: '-' }); return; }
  for (const g of go) { const n = spotsLeft(c, g).length; if (n) { toast(call(g) + (n === 1 ? 'one place inside the agreement still needs your signature.' : `${n} places inside the agreement still need your signature.`), 'bad'); spotGo(c, g); return; } }
  const fills = Object.fromEntries(askd.map(b => [b.id, blinNow(c, b)])), more = mine.length - go.length;
  go.forEach(g => { const s = st(g); signContract(c, { spots: spotsFor(c, g.id), at: v.at || '', name: s.name, mode: s.mode, strokes: s.mode === 'drawn' ? s.strokes : null, signerId: g.id }, { fills }); });
  SIG.p = {}; SIG.fills = {}; SIG.spots = {}; SIG.me = go[0].name;
  // What is still to do after this. (On a client's own page the signatures are confirmed by the server a moment later.)
  const bun = bundleOf(c), m0 = c.kind === 'extra' ? S.contracts.find(x => x.id === c.parentId) : c, rest = bun ? bundleList(m0).filter(x => x !== c && needsMe(x, '')).length : 0; PD.docId = ''; if (!more && !rest && PD.doc && PD.doc.kind === 'proposal') PD.step = 3; if (rest) ppTop(); toast(rest && !more ? `Signed. ${rest} more document${rest === 1 ? '' : 's'} to sign.` : more ? `Signed. ${mine.filter(g => !go.includes(g)).map(g => first(g.name)).join(' and ')} can sign now or later.` : go.length > 1 ? 'Signed by both of you' : 'Agreement signed'); commit();
};

/* Tips. On its own (tipBlock), beside a payment (tipAdd), or as one sentence. When it shows is tipNow in engine.js; the client picks the
   amount, the server checks it again, and Stripe collects it once. */
const tipPm = () => (typeof ME === 'object' && ME && ME.config ? Object.assign({}, S.settings.payments, ME.config) : S.settings.payments);
// A link typed in the sentence can be pressed. Venmo, Cash App and PayPal addresses work without https in front.
const tipLinks = t => esc(t).replace(/\n/g, '<br>').replace(/(^|[\s(>])((?:https:\/\/)?(?:[\w-]+\.)*(?:venmo\.com|cash\.app|paypal\.me|[\w-]+\.[a-z]{2,10})\/[^\s<]*[^\s<.,;:!?)])/gi, (m, a, u) => `${a}<a href="${/^https:/i.test(u) ? u : 'https://' + u}" target="_blank" rel="noopener">${u}</a>`);
const tipWords = () => { const c = tipCfg(); return `<div class="tip tip-words"><p>${c.title ? `<b>${esc(c.title)}</b><br>` : ''}${tipLinks(c.words)}</p></div>`; };
function tipBlock(p, force) {
  const c = tipCfg(), pm = tipPm(), given = p.tips || []; if (S.settings.payerView || !c.on || !(force || tipNow(p))) return ''; if (c.mode === 'words') return tipWords(); if (!pm.stripe) return '';
  const sum = given.reduce((n, t) => n + t.amount, 0), auto = p.autopay && p.autopay.on;
  return `<div class="tip"><div class="tip-head"><b>${given.length ? 'Thank you for the tip' : esc(c.title || 'Leave a tip')}</b><span class="small muted">${given.length ? `You gave ${money(sum)}.` : `Optional. It goes straight to ${esc(String(S.settings.studio.name || 'the studio').replace(/\.+$/, ''))}.`}${auto ? ' One time only. It is never added to your automatic payments.' : ''}</span></div>
    <div class="tip-row">${c.picks.map(n => `<button class="btn" data-act="portal.tip" data-amt="${n}">${money(n)}</button>`).join('')}<form class="tip-own" data-form="portal.tipOwn"><input class="inp" name="amt" inputmode="decimal" autocomplete="off" placeholder="Other amount" aria-label="Other tip amount"><button class="btn">Tip</button></form></div></div>`;
}
// Beside a card payment: a tip added to that one payment.
const TIPADD = { part: '', amt: 0, own: false };
const tipAddOn = part => (TIPADD.part === part.id ? TIPADD.amt : 0);
function tipAdd(p, inv, part) {
  const c = tipCfg(), pm = tipPm(); if (S.settings.payerView || !(tipNow(p, inv, part) || tipNow(p))) return ''; if (c.mode === 'words') return tipWords(); if (!pm.stripe) return '';
  if (p.autopay && p.autopay.on) return tipBlock(p, true);
  const amt = tipAddOn(part), own = TIPADD.part === part.id && TIPADD.own, b = (n, l) => `<button type="button" class="btn sm${!own && amt === n ? ' primary' : ''}" data-act="portal.tipAdd" data-part="${part.id}" data-amt="${n}" aria-pressed="${!own && amt === n}">${l}</button>`;
  return `<div class="tip tip-add"><div class="tip-head"><b>${esc(c.title || 'Add a tip')}</b><span class="small muted">Optional, and only for this payment.</span></div><div class="tip-row">${b(0, 'No tip')}${c.picks.map(n => b(n, money(n))).join('')}<button type="button" class="btn sm${own ? ' primary' : ''}" data-act="portal.tipAdd" data-part="${part.id}" data-amt="own" aria-pressed="${own}">Other</button>${own ? `<input class="inp" id="tip-own" inputmode="decimal" autocomplete="off" value="${amt || ''}" placeholder="Amount" aria-label="Tip amount" data-chg="portal.tipOwnAdd" data-part="${part.id}" style="width:110px">` : ''}</div></div>`;
}
ACT['portal.tipAdd'] = d => { TIPADD.own = d.amt === 'own'; TIPADD.part = d.part; TIPADD.amt = TIPADD.own ? 0 : Number(d.amt) || 0; render(); if (TIPADD.own) { const i = document.getElementById('tip-own'); if (i) i.focus(); } };
CHG['portal.tipOwnAdd'] = (v, d) => { const n = r2(String(v).replace(/[^0-9.]/g, '')); TIPADD.part = d.part; TIPADD.own = true; if (v && !tipFits(n)) { TIPADD.amt = 0; toast(tipSay(), 'bad'); } else TIPADD.amt = n || 0; render(); };
ACT['portal.tip'] = () => toast('Tips open for the client from their own portal link.');
FORM['portal.tipOwn'] = () => toast('Tips open for the client from their own portal link.');
// The studio's own words on how to pay without a card can be about Zelle, Venmo or a check, so the line over them says which.
function bankSay(pre) { const t = String(S.settings.payments.bank || ''), l = [['Zelle', /zelle/i], ['Venmo', /venmo/i], ['Cash App', /cash ?app/i], ['PayPal', /paypal/i], ['check', /\b(checks?|cheques?)\b/i], ['cash', /\bcash\b(?! ?app)/i], ['bank transfer', /\b(iban|swift|bic|routing|sort code|account (no|num)|wire|ach|bank)\b/i]].filter(x => x[1].test(t)).map(x => x[0]); const w = l.length ? l : ['bank transfer']; return pre + 'by ' + (w.length > 1 ? w.slice(0, -1).join(', ') + ' or ' + w[w.length - 1] : w[0]); }
/* Saving a card for later payments. Shown when the studio asked for it, and to change the card in use. */
function cardBox(p) {
  const l = cardLater(p), pm = typeof ME === 'object' && ME && ME.config ? ME.config : S.settings.payments, on = !!(p.autopay && p.autopay.on); if (!pm.stripe || S.settings.payerView || !(on ? PD.card : p.cardAsk && l.length)) return '';
  const now = cardParts(p).filter(x => x.part.due <= today()), say = `<label class="check" style="margin-top:10px"><input type="checkbox" id="card-ok"><span>${on ? `Use this card for my payments from now on, on their due dates.` : `Save my card and let ${esc(S.settings.studio.name)} charge ${l.length === 1 ? 'this payment on its due date' : 'these payments on their due dates'}${cardAgain(p) ? ', and each regular payment after that' : ''}.`} I can turn this off any time from this page.</span></label>`;
  return `<div class="card" id="card-box" style="margin-top:14px;background:var(--surface-2)"><b>${on ? 'Change your card' : 'Save your card for your payments'}</b><p class="small muted" style="margin-top:4px">Nothing is charged today.</p>
    ${on ? '' : `<div class="list" style="margin-top:8px">${l.slice(0, 24).map(({ part }) => `<div class="item"><div class="grow">${esc(partName(part))}<div class="small muted">Charged ${esc(fmtD(part.due))}</div></div><span class="num">${money(part.amount)}</span></div>`).join('')}</div>${now.length ? `<p class="small muted" style="margin-top:8px">${money(now.reduce((n, x) => n + x.part.amount, 0))} is already due. This does not pay it, so pay that one below.</p>` : ''}`}
    ${say}<div class="row" style="margin-top:10px"><button type="button" class="btn primary" data-act="portal.card" data-id="${p.id}">${on ? 'Save the new card' : 'Save my card'}</button>${on ? '<button type="button" class="btn" data-act="portal.cardNo">Keep the card I have</button>' : ''}</div><p class="small muted" style="margin-top:8px">Your card is saved by Stripe. Its details never touch this site.</p></div>`;
}
ACT['portal.card'] = () => toast('This opens for the client from their own portal link.');
ACT['portal.cardNew'] = () => { PD.card = true; render(); }; ACT['portal.cardNo'] = () => { PD.card = false; render(); };
function payBlock(inv, p, inFlow) {
  const t = invTotals(inv), next = inv.schedule.find(x => !x.paidAt), link = inv.payLink || S.settings.payments.link, noCard = invNoCard(inv), pm = Object.assign({}, S.settings.payments, typeof ME === 'object' && ME && ME.config ? ME.config : {}, noCard ? { stripe: false, paypal: false, square: false, test: false } : {}), had = !!(pm.stripe || pm.paypal || pm.square), no = ['paypal', 'square'].filter(k => pm[k] && !payTakes(k)).forEach(k => { pm[k] = false; }), stripe = !!pm.stripe, online = (pm.stripe ? 1 : 0) + (pm.paypal ? 1 : 0) + (pm.square ? 1 : 0), test = !online && !had && pm.test !== false, ap = p.autopay || {}, left = inv.schedule.filter(x => !x.paidAt).length, wise = next && !(stripe && inv.autopayMust && !ap.on && inv.schedule.filter(x => !x.paidAt).length > 1) ? wiseUrl(S.settings.payments.wise, next.amount, S.settings.currency, inv.number) : '', bank = String(S.settings.payments.bank || '').trim(), must = stripe && inv.autopayMust && left > 1 && !ap.on && !S.settings.payerView;
  const cardUp = cardBox(p), over = !!next && invShut(inv), fd = next ? lateFeeDay(inv, next) : ''; if (over && !S.settings.payerView && docProp('invoice', inv.id)) return endedCard(docProp('invoice', inv.id));
  return `<div class="${inFlow ? '' : 'doc'}">${inFlow ? '' : `<div class="row between top"><div><h1>Invoice ${esc(inv.number)}</h1><p class="muted">${esc(S.settings.studio.name)} · ${esc(inv.title)}</p></div>${statusPill(invStatus(inv))}</div>`}
${over || inFlow || noCard || awayInv(p, inv) ? '' : cardUp}${over ? '<div class="note" style="margin-top:14px" id="inv-shut"><b>This invoice cannot be paid right now.</b> The booking it belongs to has expired. Contact the studio to open it again.</div>' : next && awayInv(p, inv) ? `<div class="note" style="margin-top:14px" id="inv-away"><span>Your payments are not made on this page. Keep paying the way you do now.</span></div>` : next ? `<div class="card" style="margin-top:14px;background:var(--surface-2)"><div class="row between"><div><b>${esc(partName(next))}</b><div class="small muted">Due ${esc(fmtD(next.due))}</div>${next.lateFee ? `<div class="small" id="fee-in">Includes a ${money(next.lateFee.amount)} late fee</div>` : fd ? `<div class="small muted" id="fee-ahead">A ${money(lateFeeFor(next))} late fee is added on ${esc(fmtD(fd))} if this is not paid.</div>` : ''}</div><b class="num" style="font-size:20px">${money(next.amount)}</b></div>
      ${stripe && ap.on ? `<div class="note" style="margin-top:10px"><b>Automatic payments are on.</b> Your saved ${esc(ap.card || 'card')} is charged on each due date.${next.apSkip ? ' This one was due before that, so pay it here.' : ''} ${PD.card ? '' : '<button class="btn sm" data-act="portal.cardNew">Change card</button>'}${inv.autopayMust ? '' : '<button class="btn sm" data-act="portal.autopayOff">Turn off</button>'}</div>` : ''}
      ${stripe && !ap.on && left === 1 && (inv.monthly || inv.recurFrom) ? `<label class="check" style="margin-top:10px"><input type="checkbox" id="ap-consent"><span>Save this card and charge ${inv.monthly ? 'the ' + money(inv.monthly) + ' monthly payment' : 'each monthly payment'} automatically when it is due. I can turn this off any time from this page.</span></label>` : ''}${must ? `<label class="check" style="margin-top:10px"><input type="checkbox" id="ap-consent" data-must="1"><span><b>Save this card and charge my remaining ${left - 1} payment${left > 2 ? 's' : ''} automatically</b> on the due dates shown below. This is how this booking is paid. I can change the card any time from this page.</span></label>` : stripe && !ap.on && left > 1 && (inFlow || !cardUp) ? `<label class="check" style="margin-top:10px"><input type="checkbox" id="ap-consent"><span>Save this card and charge my remaining ${left - 1} payment${left > 2 ? 's' : ''} automatically on the due dates shown above. I can turn this off any time from this page.</span></label>` : ''}
      ${noCard && tipCfg().mode !== 'words' ? '' : tipAdd(p, inv, next)}
      <div class="row" style="margin-top:10px">${stripe ? `<button class="btn primary" data-act="portal.stripe" data-provider="stripe" data-inv="${inv.id}" data-part="${next.id}">Pay ${money(next.amount + (ap.on ? 0 : tipAddOn(next)))} by card</button>` : ''}${pm.paypal && !must ? `<button class="btn ${stripe ? '' : 'primary'}" data-act="portal.stripe" data-provider="paypal" data-inv="${inv.id}" data-part="${next.id}">Pay with PayPal</button>` : ''}${pm.square && !must ? `<button class="btn ${online > 1 || stripe || pm.paypal ? '' : 'primary'}" data-act="portal.stripe" data-provider="square" data-inv="${inv.id}" data-part="${next.id}">Pay with Square</button>` : ''}${/^https:\/\//.test(link) && !must ? `<a class="btn ${online ? '' : 'primary'}" href="${esc(link)}" target="_blank" rel="noopener">Pay ${money(next.amount)} ${online ? 'another way' : ''}</a>` : ''}${wise ? `<a class="btn ${online || /^https:\/\//.test(link) ? '' : 'primary'}" id="pay-by-wise" href="${esc(wise)}" target="_blank" rel="noopener">Pay with Wise</a>` : ''}${test ? `<button class="btn ${/^https:\/\//.test(link) || wise ? '' : 'primary'}" data-act="portal.pay" data-inv="${inv.id}" data-part="${next.id}">Pay ${money(next.amount)} by card (test mode)</button>` : ''}</div>
      ${bank && !must ? `<details class="pay-bank" style="margin-top:12px" ${online || wise || /^https:\/\//.test(link) ? '' : 'open'}><summary><b>${esc(bankSay('Pay '))}</b></summary><p style="white-space:pre-line;margin-top:8px">${esc(bank)}</p><p class="small muted" style="margin-top:6px">Use ${esc(inv.number)} as the reference.</p></details>` : ''}
      ${(wise || bank) && !must ? (next.said ? `<div class="note" id="pay-said" style="margin-top:12px">You told us on ${esc(fmtD(ymd(new Date(next.said.at))))} that this is on its way. It shows as paid here once it arrives.</div>` : `<div class="row" style="margin-top:12px"><button class="btn sm" data-act="portal.said" data-inv="${inv.id}" data-part="${next.id}" id="pay-sent">I have sent it</button><span class="small muted">Press this after you pay ${[wise && 'with Wise', bank && bankSay('')].filter(Boolean).join(' or ')}.</span></div>`) : ''}
      <p class="small muted" style="margin-top:8px">${online ? 'Payments are handled by the payment company. Your card details never touch this site.' : test && !wise && !bank ? 'Test mode records the payment without collecting card details or moving money.' : !/^https:\/\//.test(link) && !wise && !bank ? (noCard ? 'Contact the studio for how to pay.' : 'Online payment is not set up yet. Contact the studio for how to pay.') : ''}${!online && /^https:\/\//.test(link) ? ' The button opens the studio\'s payment page. This invoice is marked paid once the studio has your payment.' : ''}</p>${stripe && pm.later ? '<p class="small muted" style="margin-top:4px">Want to spread it out? Checkout offers pay-over-time options such as Affirm or Klarna when your payment qualifies.</p>' : ''}</div>` : `<div class="note" style="margin-top:14px;border-color:var(--good);color:var(--good)"><b>${t.refunded ? (t.paid > 0.004 ? 'Paid, with ' + money(t.refunded) + ' refunded.' : 'Refunded in full.') : 'Paid in full.'}</b>${t.refunded ? '' : ' Thank you!'}</div>${tipBlock(p)}`}
    <h4 style="margin:18px 0 0">What this covers</h4>
    <div class="tblwrap" style="margin-top:12px"><table class="tbl"><tbody>${inv.items.map(it => `<tr><td>${esc(it.desc)}${it.qty !== 1 ? ` <span class="muted">× ${it.qty}</span>` : ''}${incList(it)}</td><td class="num">${money(it.qty * it.price)}</td></tr>`).join('')}${t.disc ? `<tr><td>Discount</td><td class="num">−${money(t.disc)}</td></tr>` : ''}${t.tax ? `<tr><td>Tax</td><td class="num">${money(t.tax)}</td></tr>` : ''}${t.fees ? `<tr><td>Late fee${inv.schedule.filter(x => x.lateFee).length > 1 ? 's' : ''}</td><td class="num">${money(t.fees)}</td></tr>` : ''}<tr><td><b>Total</b></td><td class="num"><b>${money(t.total)}</b></td></tr></tbody></table></div>
    <h4 style="margin:14px 0 4px">Payment schedule</h4>${inv.monthly ? `<p class="small muted" id="inv-monthly">Then ${money(inv.monthly)} every month, month to month.</p>` : ''}<div class="list">${inv.schedule.map(x => `<div class="item"><div class="grow"><b>${esc(partName(x))}</b><div class="small muted">${x.paidAt ? 'Paid' + (payDated(inv, x) ? ' ' + fmtD(ymd(new Date(x.paidAt))) : '') + ' · ' + esc(x.method) + refundSay(x) : x.due ? 'Due ' + fmtD(x.due) : 'No due date yet'}${x.lateFee ? ` · includes a ${money(x.lateFee.amount)} late fee` : ''}</div></div><span class="num">${money(x.amount)}</span>${x.paidAt ? paidPill(x) : ''}</div>`).join('')}</div>
    ${inv.notes ? `<p class="small muted" style="margin-top:8px">${esc(inv.notes)}</p>` : ''}
</div>`;
}
ACT['portal.said'] = d => { const inv = S.invoices.find(x => x.id === d.inv); if (inv) saidPaid(inv, d.part); toast('Thank you. We will confirm once it arrives.'); commit(); };
ACT['portal.stripe'] = () => toast('Online checkout opens for the client from their own portal link.');
ACT['portal.toSign'] = () => { const fc = document.getElementById('sign-form'), cc = fc && S.contracts.find(x => x.id === fc.elements.id.value); if (cc && spotGo(cc)) return; const f = document.getElementById('sign-form'); if (f) { f.scrollIntoView({ behavior: 'smooth', block: 'start' }); const n = document.getElementById('sig-agree'); if (n) setTimeout(() => n.focus({ preventScroll: true }), 500); } };
ACT['portal.autopayOff'] = () => { const p = proj(V.portalProject); if (p) { p.autopay = Object.assign({}, p.autopay, { on: false }); log(p, 'payment', 'Autopay turned off'); } toast('Automatic payments are off'); commit(); };
ACT['portal.pay'] = d => { const inv = S.invoices.find(x => x.id === d.inv); payPart(inv, d.part, { method: 'Card (test mode)' }); toast('Test payment recorded'); commit(); };

/* ---------- first run ----------
   Short on purpose: the studio's name (only where sign-up did not already ask), one question about the kind of business,
   then the tutorial video. Everything else (moving data over, email, payments, packages) waits on the Setup checklist on Home. */
const TOUR_VIDEO = '/help-video/tour.mp4', REPORT_URL = 'https://peytonbh716.github.io/elevate-studio/report.html';
const welcomeFoot = (skip, next) => `<div class="modal-foot">${skip ? '<button type="button" class="btn" data-act="welcome.skip">Skip for now</button>' : ''}${next}</div>`;
const WL_AUTO = typeof navigator !== 'undefined' && !!navigator.webdriver;
function maybeWelcome(force) {
  const m = S.settings.meta; if (m.welcomed && !force) return;
  if (!force) {
    if (HOSTED && typeof ME !== 'undefined' && ME.user && ME.user.role !== 'owner') return;                 // only the owner is asked
    // A studio that was in use before these screens existed is not asked anything.
    if (m.setup && (S.projects.some(p => !p.sample) || (m.created && Date.now() - new Date(m.created).getTime() > 864e5))) { m.welcomed = true; save(); return; }
  }
  if (!m.setup) return welcomeStudio();
  if (WL_AUTO && !force) return;   // automated tests open the later screens themselves
  welcomeBeta();
}
// The very first screen of a new copy. One press and it never comes back. Skipped where the owner has read it already.
function welcomeBeta() {
  if (!HOSTED || S.settings.meta.betaOk) return welcomeKind();
  openModal('Welcome to Elevate', `<div class="wl-beta" data-nowords><p class="wl-club-lead">Before you start: <b>Elevate is in beta.</b></p><p>Every feature works and has been tested, but you may find a bug now and then.</p><p>When you do, please tell us. It takes a few seconds, and it is how Elevate gets better.</p><div class="beta-how">${BUG_ICON}<span><b>Report a problem</b> is in the menu, and under <b>Help</b> at the top of every page.</span></div></div>${welcomeFoot(false, '<button type="button" class="btn primary" data-act="welcome.beta">Got it, set me up</button>')}`, { noFocus: true });
}
ACT['welcome.beta'] = () => { S.settings.meta.betaOk = new Date().toISOString().slice(0, 10); save(); welcomeKind(); };
function welcomeStudio() { const st = S.settings.studio;
  openModal('Set up your studio', `<form data-form="welcome"><p class="small muted" style="margin-bottom:12px">These appear on your proposals, contracts, invoices and emails. You can change them any time in Settings.</p><div class="fgrid">${fld('Studio name', 'name', '', { req: 1, attrs: 'placeholder="' + esc(st.name) + '"' })}${fld('Your name', 'owner', '', { req: 1 })}${fld('Studio email', 'email', '', { type: 'email' })}${fld('Phone', 'phone', '')}</div>${welcomeFoot(true, '<button class="btn primary">Continue</button>')}</form>`);
}
function welcomeKind() {
  openModal('What kind of business is this?', `<div class="wl-kinds" data-nowords><button type="button" class="wl-kind" data-act="welcome.kind" data-k="wedding"><b>Weddings</b><span>Photo, video or both. Pipeline, emails, workflows, forms, contracts and payment plans are set up for weddings.</span></button><button type="button" class="wl-kind" data-act="welcome.kind" data-k="other"><b>Coaching or services</b><span>Coaching, consulting, an agency, or any service people apply for. Set up around applications, calls and closing.</span></button></div><p class="small muted" style="margin-top:10px">Everything here can be changed later, under Setup, then Customize.</p>`);
}
// Taking the wedding wording out of a new studio. A studio with real clients in it is never rewritten.
/* The kind of business changes words, never features. Switching it (Settings, Business details) renames the stages that still
   carry a standard name, swaps "Event date / Venue" for "Start date / Location", and hides or shows the few pages that only a
   wedding business uses (galleries, the event-day tab and timeline). Those stay one tick away on the Customize page. Stages,
   templates, workflows, packages and clients are left exactly as they are. */
const KIND_STAGE = { wedding: { inquiry: 'New', responded: 'Replied', consult: 'Call booked', showed: 'Showed up', proposal: 'Proposal sent', signed: 'Contract signed', booked: 'Booked', editing: 'Editing', delivered: 'Delivered' }, other: { inquiry: 'Applied', responded: 'Contacted', consult: 'Call booked', showed: 'Showed up', proposal: 'Offer sent', signed: 'Agreement signed', booked: 'Closed', editing: 'In progress', delivered: 'Completed' } };
const KIND_WORDS = { 'Event date': 'Start date', Venue: 'Location' }, KIND_PAGES = { nav: ['delivery', 'production', 'crew', 'store'], tabs: ['day'], portal: ['timeline', 'delivery'] };
function kindWording(k) {
  const to = k === 'other' ? 'other' : 'wedding', from = to === 'other' ? 'wedding' : 'other', c = (S.settings.custom = S.settings.custom || {});
  S.settings.studio.kind = to;
  S.settings.stages.forEach(st => { if (KIND_STAGE[from][st.id] && st.name === KIND_STAGE[from][st.id]) st.name = KIND_STAGE[to][st.id]; if (st.only) { const k0 = Object.keys(KIND_STAGE[from]).find(x => STD_ROLE[x] === st.role && KIND_STAGE[from][x] === st.name); if (k0) st.name = KIND_STAGE[to][k0]; } });
  c.words = Object.assign({}, c.words); Object.keys(KIND_WORDS).forEach(t => { if (to === 'other') { if (!c.words[t]) c.words[t] = KIND_WORDS[t]; } else if (c.words[t] === KIND_WORDS[t]) delete c.words[t]; });
  Object.keys(KIND_PAGES).forEach(g => { c[g] = Object.assign({}, c[g]); const hid = (c[g].hidden = Object.assign({}, c[g].hidden)), auto = (c.kindHid = Object.assign({}, c.kindHid)); KIND_PAGES[g].forEach(r => { const key = g + ':' + r; if (to === 'other') { if (!hid[r]) { hid[r] = true; auto[key] = true; } } else if (auto[key]) { delete hid[r]; delete auto[key]; } }); });
}
// Accounts set up before a page joined the "weddings only" list get it hidden once, unless they already use it.
function ensureKindPages() {
  const st = S.settings; if (!st || !st.studio || st.studio.kind !== 'other' || (st.custom && st.custom.kindV === 2)) return false;
  const cz = (st.custom = st.custom || {}); cz.nav = Object.assign({}, cz.nav); const hid = (cz.nav.hidden = Object.assign({}, cz.nav.hidden)), auto = (cz.kindHid = Object.assign({}, cz.kindHid)), shown = cz.shown || {};
  const used = { crew: (st.team || []).length > 1, store: !!(st.store || {}).on || ((st.store || {}).products || []).length > 0 };
  ['crew', 'store'].forEach(r => { if (!hid[r] && !used[r] && !shown[r]) { hid[r] = true; auto['nav:' + r] = true; } });
  cz.kindV = 2; return true;
}
// With clients of their own, only the words change. With none yet, the whole starter setup can be swapped too, as on the first run.
ACT['set.kind'] = d => {
  if ((S.settings.studio.kind || 'wedding') === d.k) return;
  if (S.projects.some(p => !p.sample)) return ACT['set.kind2']({ k: d.k });
  openModal('Change the starter setup too?', `<p>You have no clients of your own yet, so Elevate can also swap the starter pipeline, emails, workflows, forms, prices and contract for the ones made for ${d.k === 'other' ? 'coaching and other services' : 'weddings'}.</p><p class="small muted" style="margin-top:8px">Anything you already changed in those is replaced. Your look, logo and connections stay.</p><div class="modal-foot"><button type="button" class="btn" data-act="set.kind2" data-k="${d.k}">Change the words only</button><button type="button" class="btn primary" data-act="set.kind2" data-k="${d.k}" data-all="1" id="kind-all">Swap the starter setup</button></div>`, { noFocus: true });
};
ACT['set.kind2'] = d => { closeModal(); if (d.all && !S.projects.some(p => !p.sample)) { starterSetup(d.k); toast('Done. The starter setup now fits ' + (d.k === 'other' ? 'coaching and other services.' : 'weddings.')); } else { kindWording(d.k); toast('Wording changed. Your stages, templates and clients are as they were.'); } commit(); };
// The whole starting setup for a kind of business. Only for an account with no clients of its own.
function starterSetup(k) {
  if (S.settings.meta.sample) clearSamples(); const fresh = pipeFresh();
  if (k === 'other') { applyKind('other'); return fresh(); }
  const b = baseState(); ['packages', 'addons', 'contractTpls', 'forms', 'planTpls', 'workflows', 'emailTpls'].forEach(key => { if (b[key]) S[key] = b[key]; });
  ['stages', 'sources', 'deliverables', 'sessionTypes', 'expenseCats'].forEach(key => { if (b.settings[key]) S.settings[key] = b.settings[key]; });
  kindWording('wedding'); fresh();
}
// The starter stages are swapped as a set, so the pipeline made from the old ones goes, and the new ones become a pipeline that can be changed freely.
function pipeFresh() { S.settings.pipelines = []; ['homePipe', 'pipe', 'unlocked'].forEach(k => { delete S.settings.meta[k]; }); S.forms.forEach(f => { delete f.pipe; }); return () => { if (!(S.settings.pipelines || []).length) stdUnlock('Pipeline'); }; }
function applyKind(k) {
  S.settings.studio.kind = k === 'other' ? 'other' : 'wedding'; if (k === 'other') kindWording('other'); if (k !== 'other' || S.projects.some(p => !p.sample)) return;
  // Nothing of theirs exists yet, so the whole starting setup is swapped: pipeline, emails, workflows, forms, contract, offers and payment plans.
  if (S.settings.meta.sample) clearSamples(); const fresh = pipeFresh();
  otherSetup(S); fresh();
}
/* Tutorials: one short video per subject, each with the same steps written out underneath, so it helps before a video exists and
   when someone would rather read. A video is the file /help/<id>.mp4; with none there, only the steps show. */
const TUTORIALS = [
  ['tour', 'A quick tour', ['Home shows your numbers and what needs you today.', 'Pipeline is your leads, by stage. Drag a card to move it. Clients is everyone, with their documents and portals.', 'Messages holds your emails, texts and Instagram messages.', 'Numbers is your sales, invoices, expenses and cash flow.', 'Setup is where you connect things and change how Elevate works.']],
  ['phone', 'Put Elevate on your phone and turn on notifications', ['On your phone, open your Elevate address in Safari (iPhone) or Chrome (Android) and sign in.', 'iPhone: tap Share, then Add to Home Screen. Android: tap the menu, then Install app.', 'Open Elevate from the new icon on your home screen.', 'Go to Setup, Settings, Email and notifications, and turn notifications on.', 'Your phone now buzzes for a new lead, a payment and a signed contract.']],
  ['import', 'Bring your clients over from another CRM', ['On Home, press "Bring your clients over from your old CRM".', 'Upload the export file from HoneyBook, Dubsado or a spreadsheet.', 'Check the columns match, then import.', 'Or connect your AI under Setup, Integrations and ask it to move everything for you.']],
  ['lead', 'Add a lead and move it through your pipeline', ['Press New at the top and pick New lead. Your form can add leads for you too.', 'Press the eye on a card for a quick look without leaving the board.', 'Drag the card to the next stage as things move along. Undo shows for a few seconds.', 'Open a lead to see everything about them, and press Next to work through your list.', 'Workflows send the follow-up emails for you when a stage changes.']],
  ['book', 'Send a proposal, a contract and an invoice', ['Open the client and press Create proposal. Or press New at the top, then New proposal.', 'Pick the packages to offer, the contract and the payment plan.', 'Say if they still choose, or if it is final. If it is final, check the invoice next and change any line.', 'Send it. Your client gets one link, and signs and pays on that page. They move to booked by itself.']],
  ['paid', 'Get paid', ['Go to Setup, Settings, Payments.', 'Connect Stripe, PayPal or Square with the keys from that account. You paste them in yourself.', 'Send an invoice or a proposal. Clients pay by card on their own page.', 'Payments show on the invoice and in Numbers right away.', 'Someone part-way through a plan? Open them, then Payments, and press Ask for their card. Nothing is charged that day.']],
  ['email', 'Connect your email', ['Go to Setup, Settings, Email and notifications.', 'Gmail: turn on 2-Step Verification in Google, make an app password, and paste it in.', 'Emails now send from your own address, and replies show on each client.']],
  ['forms', 'Build a form and put it on your website', ['Go to Tools, Forms and open a form.', 'Add questions on the left. Click any text in the preview to change it.', 'Press Share to copy the link, or the code to paste into your website.', 'Each answer becomes a lead in your pipeline.']],
  ['calendar', 'Scheduler and calendar', ['Calendar shows everything by month, week or list.', 'Go to Tools, Scheduler to set your hours and your call types.', 'Each call type has its own booking link.', 'Connect your calendar so booked times are never offered twice.', 'Add team members as hosts. With several hosts, a booking goes to whoever is free.']],
  ['workflows', 'Workflows', ['Go to Tools, Workflows. A few are ready for you.', 'Each one starts on a trigger, like a new lead or a stage change.', 'Add steps: an email, a text, a task, a form or a wait.', 'Switch one on with the toggle. Switch it off the same way.']],
  ['messages', 'Texts, iMessage and Instagram', ['Under Setup, Integrations, connect Twilio for texts, Sendblue for iMessage, or Composio for Instagram.', 'Messages, Texts shows every conversation. Open one to reply.', 'Press Attach to send a voice message, a video or a picture.', 'Messages, Instagram has your DMs, and a Pipeline tab with every conversation by where it stands. Press Move to pipeline when someone is ready.']],
  ['delivery', 'Deliver photos and films', ['Go to Galleries and make a gallery.', 'Upload photos and films. Add a song if you want one.', 'Send the link. Clients can favorite, download and order from it.']],
  ['website', 'Your website', ['Go to Website and pick a template.', 'Click any text or photo on the page to change it.', 'Press Publish. Under Settings you can change fonts and use your own domain. "Use your own domain" in this list shows how.']],
  ['domain', 'Use your own domain', []],
  ['team', 'Add your team', ['Go to Team, then People.', 'Invite each person by name and email. They get a link to choose their own password.', 'Give each person a role. The role decides what they can see. Roles are under Setup, Settings, Team.']],
  ['ai', 'Connect your AI', ['Go to Setup, Integrations, and find Your AI.', 'Open the one you use: ChatGPT, Claude, Gemini, Grok or Muse.', 'Follow its steps. Elevate asks if you allow it, and you choose how much it may do.', 'Then ask it in plain words, such as "Who should I follow up with today?"']],
  ['safe', 'Updates, backups and 2-step sign-in', ['Setup, Status shows your version and your backups.', 'Press Back up now before any big change.', 'Turn on 2-step sign-in under Setup, Settings, Security.', 'Turn on automatic updates under Setup, Status. You do it once. After that, new versions install by themselves.']]
];
/* The domain guide: [part, name, second in the video, what to show]. Each part is one job, so nobody reads steps that are not theirs. */
const CF_DASH = 'https://dash.cloudflare.com/', cfTo = (path, text) => `<a href="${CF_DASH}?to=/:account/${path}" target="_blank" rel="noopener">${text}</a>`;
const domSteps = (l, n) => `<ol class="howto tut-steps"${n ? ` start="${n}"` : ''}>${l.map(s => `<li>${s}</li>`).join('')}</ol>`, domPick = (v, name, sub) => `<button type="button" class="dom-pick" data-act="help.part" data-v="${v}"><b>${name}</b><small>${sub}</small></button>`;
const DOM_ADD = where => `Open ${cfTo('workers-and-pages', 'Workers & Pages')} in Cloudflare and choose your Elevate project. Then open <b>Settings</b>, <b>Domains &amp; Routes</b>, <b>Add</b>, <b>Custom domain</b>.${where || ''}`;
const DOM_GUIDE = [
  ['start', 'Start here', 0, () => `<p>Your own domain is optional. Elevate works on the address it has now, and Cloudflare's <b>Free</b> plan is all you need for a domain.</p><p><b>What do you want to do?</b></p><div class="dom-picks">${domPick('buy', 'Buy a new domain', 'For Elevate, or for a new website')}${domPick('keep', 'Keep my website', 'And use Elevate next to it')}${domPick('move', 'Move my domain', 'To a website I built in Elevate')}</div>
    <div class="note"><span><b>When does my live website change?</b> Only when you change the <b>nameservers</b> at the company where you bought your domain. Adding your domain to Cloudflare and choosing a plan changes nothing.</span></div>
    <details class="small"><summary>What do these words mean?</summary><ul class="howto"><li><b>Domain:</b> your name on the internet, like yourstudio.com.</li><li><b>Registrar:</b> the company you bought it from, such as Squarespace, GoDaddy or Namecheap.</li><li><b>DNS records:</b> the list that says where your website and your email are.</li><li><b>Nameservers:</b> the setting that says which company holds that list.</li></ul></details>`],
  ['buy', 'Buy a domain', 21.5, () => `<p>Buy it in the same Cloudflare account that runs your Elevate. It is ready to use, with no nameservers to change.</p>${domSteps([`Sign in to ${cfTo('', 'Cloudflare')} with the account you used to install Elevate. Its email has to be verified.`, 'Open <b>Domains</b>, then <b>Register domains</b>, and search for a name.', 'Press <b>Purchase</b> and choose how many years.', 'Fill in your details and card, then press <b>Complete purchase</b>.', 'If you get an email asking you to verify your address, press its link. Without that, the domain can be put on hold.'])}<p class="small muted">Cloudflare charges its cost price and renews the domain each year until you turn that off.</p><p><b>Next:</b> <button type="button" class="linkbtn" data-act="help.part" data-v="keep">use it for Elevate</button> or <button type="button" class="linkbtn" data-act="help.part" data-v="move">for a website built here</button>.</p>`],
  ['keep', 'Keep my website', 45.7, () => `<h4>Easiest: put Elevate on your website</h4><p>Your domain does not change.</p>${domSteps(['Go to <b>Tools</b>, <b>Forms</b> and press <b>Edit</b> on your form.', 'Open <b>Share</b> and choose what your website is built on.', 'Follow the steps to paste the code. Or copy the link and add it to a button.'])}
    <h4>Give Elevate its own address</h4><p>Like crm.yourstudio.com. Use a domain that is already in your Cloudflare account.</p>${domSteps([DOM_ADD(), 'Type the address you want, such as <b>crm.yourstudio.com</b>. If it asks, choose <b>Production</b>. Then add it.', 'Wait a few minutes. Open the new address and sign in.', 'Use the new address from now on, so new links use it too. Leave the old address on, so links you already sent keep working.'])}
    <h4>Use the domain your website is on</h4><div class="note warn"><span><b>Bought your domain from Squarespace, with a live Squarespace site?</b> Changing the nameservers disconnects your site. Use one of the two ways above.</span></div><p>This moves your DNS records to Cloudflare. Your website stays where it is, but every record has to come along.</p>${domSteps([`Open ${cfTo('', 'Cloudflare')}, go to <b>Domains</b> and press <b>Onboard a domain</b>. Type your domain and choose <b>Free</b>.`, 'Open the DNS page at your current company next to it. Compare the two lists line by line and add what is missing: your website (<b>@</b> and <b>www</b>) and your email (<b>MX</b>, <b>TXT</b> and <b>CNAME</b>).', 'Set the website records to <b>DNS only</b>, the gray cloud.', 'Write down your current nameservers, so you can go back.', 'Where you bought the domain, turn off <b>DNSSEC</b> if it is on. Then replace the nameservers with the two from Cloudflare.', 'Wait for the email that says your domain is active. Allow 24 to 48 hours.', 'Open your website and send yourself a test email. If both work, give Elevate its own address with the steps above.'])}<p class="small"><b>Do not add yourstudio.com or www to your Elevate project here.</b> That would replace your website.</p>`],
  ['move', 'Move my domain', 130.9, () => `<p>Finish your new website first. Visitors can lose the site for a short time during the switch, so choose a quiet hour.</p><p class="small muted">Bought a new domain in Cloudflare for this? Skip steps 2, 3, 4 and 6.</p>${domSteps(['Build your site under <b>Website</b> and press <b>Publish</b>. Check every page and form on your phone.', 'In the builder, open <b>Settings</b>, then <b>Old links</b>. Type your website now and press <b>Find my links</b>. Choose a page for each one, then press <b>Publish</b>. This keeps your links from Google working.', 'Add your domain to Cloudflare and copy your records: steps 1 to 3 under <button type="button" class="linkbtn" data-act="help.part" data-v="keep">Use the domain your website is on</button>.', 'Turn off DNSSEC, change the nameservers and wait for the email: steps 4 to 6 there. With a Squarespace domain your old site can disconnect here, so carry on as soon as the domain is active.', 'In Elevate, open <b>Website</b>, <b>Settings</b>, <b>Your own domain</b>. Type your domain and press <b>Save domain</b>.', 'In Cloudflare, open your domain and its <b>DNS</b> page. Take a screenshot of the list. Then delete the <b>A</b>, <b>AAAA</b> and <b>CNAME</b> records named <b>@</b> (or your domain) and <b>www</b>. Leave every <b>MX</b> and <b>TXT</b> record: that is your email.', DOM_ADD(' Add <b>yourstudio.com</b>, then do it again for <b>www.yourstudio.com</b>.'), 'Wait a few minutes. Back in Elevate, press <b>Check the connection</b>.', 'Open your domain on your phone, send a test inquiry, and send yourself a test email.', 'Keep your old website plan for a week or two, then cancel it.'])}
    <h4>Before you cancel the old plan</h4><ul class="howto"><li>Keep paying for the domain itself. It renews separately.</li><li>If your email came with the old website company, make sure it keeps working.</li><li>Open a few old links, like yourstudio.com/contact, and check that they land on the right page. To change one, go to <b>Settings</b>, <b>Old links</b>.</li><li>Rankings can move for a few weeks after any move, even when every link works. In Google Search Console, send Google your new list of pages: yourstudio.com/sitemap.xml.</li></ul><p class="small muted">Your domain can stay registered where you bought it.</p>`],
  ['fix', 'Fix a problem', 0, () => `<dl class="dom-fix">${[['Cloudflare says pending or Finish setup', 'Your live website has not changed. Cloudflare is waiting for you to change the nameservers. Bought the domain from Squarespace, with a live Squarespace site? Stop there: changing them disconnects your site. Otherwise, check that both nameservers match exactly, then allow 24 to 48 hours.'], ['My website stopped opening', 'A website record is probably missing. Compare Cloudflare\'s DNS page with your old company\'s and add it.'], ['My email stopped', 'Add the missing MX and TXT records from your email company.'], ['Nothing on my domain opens', 'Check that DNSSEC is off where you bought the domain.'], ['Cloudflare refuses the custom domain', 'A record with that name is probably there already. If it points to a website you no longer need, delete it and try again.'], ['Elevate says "Not connected yet"', 'Check that you added both yourstudio.com and www to your Elevate project. Wait a few minutes and check again.'], ['I want to go back', 'Put your old nameservers back where you bought the domain. That can take up to 48 hours too.']].map(x => `<div><dt>${x[0]}</dt><dd>${x[1]}</dd></div>`).join('')}</dl>`]
];
function domGuideHTML(part) {
  const g = DOM_GUIDE.find(x => x[0] === part) || DOM_GUIDE[0];
  return `<div class="seg dom-tabs" role="tablist" aria-label="Parts of this guide">${DOM_GUIDE.map(x => `<button type="button" role="tab" aria-selected="${x === g}" class="${x === g ? 'on' : ''}" data-act="help.part" data-v="${x[0]}">${x[1]}</button>`).join('')}</div><div class="dom-guide" id="dom-guide" data-part="${g[0]}">${g[2] ? `<p><button type="button" class="btn sm" data-act="help.seek" data-t="${g[2]}">Watch this part</button></p>` : ''}${g[3]()}</div>`;
}
ACT['help.part'] = d => { const box = document.getElementById('tut-more'); if (!box) return ACT['help.open']({ id: 'domain', part: d.v }); box.innerHTML = domGuideHTML(d.v); const on = box.querySelector('.dom-tabs .on'); if (on) { on.focus({ preventScroll: true }); on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } };
ACT['help.seek'] = d => { const v = document.getElementById('wl-video'); if (!v || v.hidden) return; v.currentTime = Number(d.t) || 0; const p = v.play(); if (p && p.catch) p.catch(() => { }); v.scrollIntoView({ block: 'center' }); };
// A tutorial for a page this account does not use (Galleries or Website for a coach who hid them) is left out of the list.
const TUT_PAGE = { delivery: 'delivery', website: 'website' };
function tutsNow() { const shown = new Set(); try { navNow().forEach(sec => sec[2].forEach(([r]) => shown.add(r))); } catch (e) { return TUTORIALS; } return TUTORIALS.filter(x => !TUT_PAGE[x[0]] || shown.has(TUT_PAGE[x[0]])); }
/* The list is grouped under tabs, and the box above it looks through every title and every step. TUT_WORDS: what people call it when they do not know our name for it.
   A tutorial that is in no group shows under All, so a new one is never lost. */
const TUT_GROUPS = [['start', 'Start here', ['tour', 'phone', 'import', 'team']], ['clients', 'Leads and clients', ['lead', 'forms', 'calendar', 'book', 'paid']], ['talk', 'Messages', ['email', 'messages', 'workflows']], ['share', 'Galleries and website', ['delivery', 'website', 'domain']], ['safe', 'Connect and protect', ['ai', 'safe']]];
const TUT_WORDS = { tour: 'basics start begin overview intro', phone: 'app mobile iphone android install push notification alerts', import: 'honeybook dubsado studio ninja 17hats csv spreadsheet migrate switch', lead: 'inquiry pipeline stage board client', book: 'quote send sign contract agreement invoice', paid: 'stripe paypal square card payment payments money', email: 'gmail outlook connect send sending', forms: 'contact form questionnaire embed squarespace showit wix wordpress', calendar: 'booking availability hours call google calendar schedule host zoom', workflows: 'automation automatic follow up sequence', messages: 'sms twilio sendblue manychat dm instagram', delivery: 'gallery galleries photos films video download', website: 'site template page publish font', domain: 'cloudflare dns nameserver nameservers squarespace godaddy url address link crm production', team: 'staff employee role permission second shooter invite', ai: 'claude chatgpt gemini grok muse assistant mcp', safe: 'backup update version password security 2fa two factor' };
const plain = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.replace(/\s+/g, ' ').trim(); };
let TUT_TEXT = null;   // [id, part of the domain guide or '', title, everything it says]
const tutText = () => TUT_TEXT || (TUT_TEXT = TUTORIALS.map(t => [t[0], '', t[1], t[2].map(s => s).join(' \n ')]).concat(DOM_GUIDE.filter(g => g[0] !== 'start').map(g => ['domain', g[0], 'Use your own domain: ' + g[1].toLowerCase(), plain(g[3]().replace(/<\/(li|p|h4|dd|dt|summary)>/g, ' $&'))])));
/* Every word has to be found somewhere. A word in the title counts most, then what people call it, then the steps. */
function tutFind(q) {
  const ws = String(q || '').toLowerCase().split(/[^a-z0-9-]+/).filter(w => w.length > 1 && !DO_SKIP.has(w) && !/^(tutorials?|videos?|help|watch|learn)$/.test(w)), ok = new Set(tutsNow().map(t => t[0])); if (!ws.length) return [];
  const best = new Map(); tutText().filter(t => ok.has(t[0])).forEach(t => {
    const title = t[2].toLowerCase(), words = ' ' + (t[1] ? '' : TUT_WORDS[t[0]] || ''), body = t[3].toLowerCase(); let n = 0;
    for (const w of ws) { const s = w.length > 4 ? w.replace(/(ing|es|s)$/, '') : w, at = new RegExp('(^|[^a-z0-9])' + s.replace(/[-]/g, '\\-')); if (at.test(title)) n += 6; else if (at.test(words)) n += 4; else if (at.test(body)) n += 1; else return; }
    if (!best.has(t[0]) || best.get(t[0]).n < n) { const i = body.search(new RegExp('(^|[^a-z0-9])' + ws[0])), from = Math.max(0, i < 0 ? 0 : body.lastIndexOf(' ', Math.max(0, i - 24))); best.set(t[0], { id: t[0], part: t[1], title: t[1] ? t[2] : t[2], hint: (from ? '\u2026' : '') + t[3].slice(from, from + 84).replace(/\n/g, '').trim() + (t[3].length > from + 84 ? '\u2026' : ''), n }); } });
  return [...best.values()].sort((a, b) => b.n - a.n);
}
function tutListHTML(id) {
  const T = tutsNow(), q = (V.tutQ || '').trim(), hit = q ? tutFind(q) : null, item = (x, hint, part) => `<button type="button" class="tut-item${x[0] === id ? ' on' : ''}" data-act="help.open" data-id="${x[0]}"${part ? ` data-part="${part}"` : ''}>${esc(x[1])}${hint ? `<small>${esc(hint)}</small>` : ''}</button>`;
  if (hit) return hit.length ? hit.map(h => item([h.id, h.title], h.hint, h.part)).join('') : `<p class="small muted tut-none">No tutorial says that. Try one word, or search all of Elevate at the top of the page.</p>`;
  const g = TUT_GROUPS.find(x => x[0] === V.tutG); if (g) return g[2].map(i => T.find(x => x[0] === i)).filter(Boolean).map(x => item(x)).join('');
  const rest = T.filter(x => !TUT_GROUPS.some(y => y[2].includes(x[0]))); return TUT_GROUPS.map(y => { const l = y[2].map(i => T.find(x => x[0] === i)).filter(Boolean); return l.length ? `<h4 class="tut-g">${y[1]}</h4>${l.map(x => item(x)).join('')}` : ''; }).join('') + rest.map(x => item(x)).join('');
}
const tutTabs = () => [['', 'All']].concat(TUT_GROUPS).map(g => `<button type="button" role="tab" aria-selected="${(V.tutG || '') === g[0] && !V.tutQ}" class="${(V.tutG || '') === g[0] && !V.tutQ ? 'on' : ''}" data-act="help.group" data-v="${g[0]}">${g[1]}</button>`).join('');
const tutRedraw = () => { const l = document.getElementById('tut-list'), t = document.getElementById('tut-tabs'); if (l) l.innerHTML = tutListHTML(l.dataset.id); if (t) t.innerHTML = tutTabs(); };
ACT['help.group'] = d => { V.tutG = d.v; V.tutQ = ''; const b = document.getElementById('tut-q'); if (b) b.value = ''; tutRedraw(); const on = document.querySelector('#tut-tabs .on'); if (on) { on.focus({ preventScroll: true }); on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } };
document.addEventListener('input', e => { if (e.target.id !== 'tut-q') return; V.tutQ = e.target.value; tutRedraw(); });
document.addEventListener('keydown', e => { if (e.target.id !== 'tut-q' || e.key !== 'Enter') return; e.preventDefault(); const b = document.querySelector('#tut-list .tut-item'); if (b && V.tutQ) b.click(); });
function tutorialHTML(id, part) {
  const TUTS = tutsNow(), t = TUTS.find(x => x[0] === id) || TUTS[0];
  return `<div class="tut-top" data-nowords><input class="inp" type="search" id="tut-q" placeholder="Search the tutorials" aria-label="Search the tutorials" value="${esc(V.tutQ || '')}" autocomplete="off"><div class="seg tut-tabs" role="tablist" aria-label="Tutorials by subject" id="tut-tabs">${tutTabs()}</div></div><div class="tut" data-nowords><nav class="tut-list" aria-label="Tutorials" id="tut-list" data-id="${t[0]}">${tutListHTML(t[0])}</nav>
    <div class="tut-main"><h3 id="tut-title">${esc(t[1])}</h3><video class="wl-video" id="wl-video" controls playsinline preload="metadata" src="/help-video/${t[0]}.mp4"${HOSTED ? '' : ' hidden'}></video>${t[0] === 'domain' ? `<div id="tut-more">${domGuideHTML(part)}</div>` : `<ol class="howto tut-steps" id="tut-steps">${t[2].map(s => `<li>${esc(s)}</li>`).join('')}</ol>`}</div></div>`;
}
function welcomeTour(first, id, part) {
  openModal(first ? 'How to use Elevate' : 'Tutorials', `${tutorialHTML(id || 'tour', part)}${first ? '<p class="small muted" style="margin-top:10px">Stuck, or something looks wrong? Press Help at the top of any page.</p>' : ''}${welcomeFoot(false, `<button type="button" class="btn primary" data-act="welcome.done">${first ? 'Start using Elevate' : 'Close'}</button>`)}`, { wide: true, noFocus: true });
  const v = document.getElementById('wl-video'); if (v) v.addEventListener('error', () => { v.hidden = true; });
  V.tutFirst = !!first; const on = document.querySelector('.tut-item.on'), li = on && on.parentElement; if (li) { li.scrollTop = Math.max(0, on.offsetTop - li.offsetTop - 60); li.scrollLeft = Math.max(0, on.offsetLeft - li.offsetLeft - 20); } const dt = document.querySelector('.dom-tabs .on'); if (dt) dt.parentElement.scrollLeft = Math.max(0, dt.offsetLeft - dt.parentElement.offsetLeft - 40);
}
ACT['help.open'] = d => welcomeTour(V.tutFirst, d.id, d.part);
FORM.welcome = v => { Object.assign(S.settings.studio, { name: v.name, owner: v.owner, email: v.email || S.settings.studio.email, phone: v.phone }); S.settings.meta.setup = true; commit(); if (WL_AUTO) { S.settings.meta.welcomed = true; closeModal(); toast('Welcome, ' + first(v.owner)); save(); return; } welcomeBeta(); };
ACT['welcome.skip'] = () => { S.settings.meta.setup = true; S.settings.meta.welcomed = true; closeModal(); save(); };
ACT['welcome.kind'] = d => { applyKind(d.k); S.settings.meta.welcomed = true; if (!S.settings.meta.hints) S.settings.meta.hints = {}; commit(); welcomePick(); };
// Second screen of the first run: the free group. One press joins (in a new tab), the other carries on. Either way the tour is next.
function welcomeClub() {
  openModal('Join the free community', `<div class="wl-club" data-nowords><p class="wl-club-lead">You're in. Before you start, come join <b>${CLUB}</b>. It's my free group for wedding photographers and filmmakers.</p>${clubPerks()}<p class="small muted">It's free, and it opens in a new tab. Elevate stays open here.</p><p><b>Peyton Helm</b></p></div><div class="modal-foot"><button type="button" class="btn" data-act="welcome.tour">Not now</button>${outTo(CLUB_URL, 'btn primary', 'Join free', 'data-act="welcome.club" id="wl-join"')}</div>`, { noFocus: true });
}
ACT['welcome.club'] = () => { ACT['club.go'](); setTimeout(welcomeStart, 300); };
ACT['welcome.tour'] = () => welcomeStart();
ACT['welcome.done'] = () => { const v = document.getElementById('wl-video'); if (v && v.pause) v.pause(); closeModal(); if (S.settings.studio.owner && S.settings.studio.owner !== 'Your Name') toast('Welcome, ' + first(S.settings.studio.owner)); };
ACT['help.tour'] = () => { V.tutQ = ''; V.tutG = ''; welcomeTour(false); };
// From the search box at the top of the page: opens on that tutorial, with the whole list beside it.
ACT['help.find'] = d => { $('#search-pop')?.classList.add('hide'); V.tutQ = ''; V.tutG = ''; welcomeTour(false, d.id, d.part); };
/* What changed: after an update, one small note with a button. Newest first; a few plain lines each. */
const WHATS_NEW = [
  ['3.58.0', [
    ['Your best sign-ups in your pipeline', 'A form that adds people to your email list can now also put some of them in a pipeline. You choose which answers count and which stage they land in. Everyone else just stays on your list. Open your form, then More, then Where the leads go.']
  ]],
  ['3.57.0', [
    ['Move your website and keep your old links', 'Coming from Squarespace, Showit, Wix or WordPress? Elevate reads the addresses your old website has and helps you send each one to the right new page, so links from Google keep working. Open Website, Settings, Old links.'],
    ['Choose a page\'s address', 'A page can keep the exact address it had, like /blog/ava-and-ryan. Open a page\'s settings in the builder. Change it later and the old address leads to the new one.'],
    ['Shorter page addresses on your own domain', 'Pages are now at yourstudio.com/about instead of yourstudio.com/site/about. Links you already shared still work, and Google gets a list of your pages by itself.']
  ]],
  ['3.56.0', [
    ['Prices in their own currency', 'Ask what people charge or what their budget is, and someone in London sees pounds while someone in Toronto sees Canadian dollars. Open a choice question in your form and tick it. We fill in round amounts for you to check.'],
    ['Email list forms with more than one page', 'Ask for a name and email first, then your questions. People can go on your list as soon as they press Next, even if they never finish. It is in the form settings, next to My email list only.']
  ]],
  ['3.55.0', [
    ['See who opens and clicks', 'Every campaign and sequence now shows how many people opened it, clicked, unsubscribed, or never got it. Open Messages, Email list, Reports. Press a number to see who, then email or tag them. Counting starts with the emails you send from today.'],
    ['Test two subject lines', 'Write two, and part of your list gets each one. Everyone else gets the one that does better.'],
    ['Segments', 'Group people by what they do, like opened in the last 90 days but not a client yet. A segment keeps itself up to date, and you can email it.'],
    ['Send again to people who did not open', 'One button in a campaign report. Change the subject and try again.'],
    ['Better emails, faster', 'Start from a ready-made email or a past one, save your own templates, set the grey preview line, and see it on a computer and a phone before you send.'],
    ['Tag people who click', 'A click can add a tag, and a tag can start a sequence.'],
    ['Let people choose', 'People can leave one topic and stay on your list, and tell you why when they go. You can also ask new sign-ups to confirm by email.']
  ]],
  ['3.54.0', [
    ['Your email list, in numbers', 'See your subscribers, how many are new, who unsubscribed, and how many people have each tag. Press a number or a tag to see who. Open Messages, Email list, People.'],
    ['Sort, filter and pick many people', 'Sort by name, date or last emailed, and filter by tag, source or when they joined. Then email, tag, unsubscribe or download everyone you picked, with Undo.'],
    ['Press a person to see everything', 'Their details and tags, every email from your list they were sent, and where they are in a sequence.'],
    ['Manage your tags', 'Rename, join or delete tags in one place. Your forms, sequences and workflows follow along.'],
    ['Bring in a list, leave a tag out', 'Add people from a Mailchimp or Flodesk file. A campaign can also leave out everyone with a tag.']
  ]],
  ['3.53.0', [
    ['Events that run over several days', 'A rehearsal dinner and a wedding, or a whole weekend. Add a last day beside the event date, and every day in between counts as taken on your calendar, your booking page and in date warnings.'],
    ['How long from call to booking', 'Reports shows the days between the call and the signed contract. Type the day under Call taken on, on any lead, or let your calls fill it in.'],
    ['Sell a locked film on your own link', 'In a gallery, choose Locked, paid on my own link, and paste your payment link. Once they have paid, unlock the film with one press.'],
    ['Money in shows which year', 'The choices say the year now, like Next year (2028), and a year you picked stays put after New Year\'s.']
  ]],
  ['3.52.0', [
    ['Charge for shipping', 'Set one price for your own country and one for everywhere else, under Store, Shipping. Clients see it in their cart before they pay.'],
    ['Free print orders ask for an address', 'When a coupon or gift card covers the whole order, the client now types where to send it.']
  ]],
  ['3.51.0', [
    ['Ship prints to any country', 'Choose where you ship under Store, Shipping. Clients see it in their cart and can only enter an address there.']
  ]],
  ['3.50.0', [
    ['Work in your own currency', 'Elevate now has more than 130 currencies, including ones with no cents, such as the yen. Choose yours under Settings, Business.'],
    ['Nothing is converted behind your back', 'If invoices are still open when you change currency, Elevate asks you first.']
  ]],
  ['3.49.0', [
    ['Delete a business', 'Press the business name under the logo, then Delete. You type its name to confirm, and you can download a copy first.'],
    ['Your referral link is easy to find', 'Press Refer friends at the top of any page.'],
    ['Old clients no longer look like they owe you', 'People your old CRM had archived stay out of Finish your switch. Already imported them? Import that archived file once more and they leave the list.']
  ]],
  ['3.48.0', [
    ['A new look for moving in', 'Move to Elevate fills the screen now. Each file has its own card, with the steps to find it and a place to drop it. Your files stay there if you go back to change something.'],
    ['Choose what you use', 'The screen where you pick what goes in your menu has a new look too. So does Finish your switch.']
  ]],
  ['3.47.0', [
    ['Choose the name your emails come from', 'Use your own name instead of your business name in people\'s inboxes. Setup, Settings, Email, then Who your emails come from.']
  ]],
  ['3.46.0', [
    ['Your signature on email list emails', 'Campaigns and sequences can end with your signature, photo and links included. New ones do by themselves. For a sequence you already have, open it and tick End each email with my signature.']
  ]],
  ['3.45.0', [
    ['See their answers in the email', 'When someone sends a form, the email you get shows everything they answered. If they started a form and finish it later, you get a second email with the rest.'],
    ['Quiet forms', 'Choose which forms tell you about a new person. Open a form, then Where the leads go, and untick Tell me when someone sends this form.'],
    ['Forms for your email list', 'A form can add people to your email list only, with no lead in your pipeline. Good for newsletters, guides and freebies.']
  ]],
  ['3.44.0', [
    ['Paste and keep the formatting', 'Copy a contract or an email from HoneyBook, Word, Google Docs or anywhere else and paste it. Headings, bold, lists, links and colors come along. To paste plain words instead, press Ctrl+Shift+V, or Cmd+Shift+V on a Mac.']
  ]],
  ['3.43.1', [
    ['Cleaner buttons on a phone', 'Pop-ups are one solid sheet with the main button easy to reach, small buttons are easier to press, and rows of buttons line up.']
  ]],
  ['3.43.0', [
    ['Report a problem without leaving Elevate', 'Elevate is in beta, so you may find a bug now and then. Press Report a problem in the menu, or under Help, and tell us what happened.'],
    ['Terms and privacy', 'Both pages are updated and easy to find, under Help and on the login page. They say what Elevate sends us, and what it never does.']
  ]],
  ['3.42.1', [
    ['Refer friends, unlock the monthly workshops', 'Share your own link. When 3 wedding photographers or filmmakers install Elevate through it, you get into the monthly workshops in Wedding Pro Collective. Open Setup, then Refer friends.'],
    ['What this sends', 'To count installs, Elevate tells elevatecrm.co a random ID, this address, your version and a referral code. Your leads, clients, messages, payments and galleries are never sent.']
  ]],
  ['3.41.0', [
    ['Forms that talk back', 'Use an answer in a later question, like "Hey Sam, what is your email?" Open a conversational form, click a question and press Insert an answer.'],
    ['Math in your forms', 'Give each choice a number people never see, then add, subtract, multiply or divide them. Show the result in a question, such as the gap between what someone makes now and their goal.'],
    ['Logic and endings', 'Show, skip or jump to a question based on answers, and send people to different endings: a message, a web page or your calendar. Press Preview to walk each path. Forms you already have stay the same.']
  ]],
  ['3.40.0', [
    ['Leads from Meta instant forms', 'Someone fills in the form on your Facebook or Instagram ad and becomes a lead here within about two minutes, with their answers and the ad they came from. Open Forms, then Meta lead forms.'],
    ['Same date, two leads', 'When two leads want the same day, both cards say "Clashes with" and the other person\'s name. A day you have booked now says who has it. Settings has an off switch, and how many events you can do in a day.']
  ]],
  ['3.39.0', [
    ['Steadier updates', 'A new version now goes to a test group first and reaches everyone else about 3 days later. Want new features first? Join the test group under Setup, Status.'],
    ['Go back a version', 'If an update ever breaks something, Setup, Status takes you back to the version you had before. Your data stays as it is.'],
    ['Error reports', 'When something in Elevate breaks, you can send the error with one press. It holds no client details, and nothing is sent unless you press Send.']
  ]],
  ['3.38.1', [
    ['Instagram AI can answer while you are away', 'For Instagram connected through Composio. Open Messages, Instagram, Answer with AI, and turn on Keep checking when Elevate is closed.'],
    ['Shorter Status page', 'Your newest backup shows first. The rest are under Older backups.']
  ]],
  ['3.38.0', [
    ['Your AI can answer Instagram messages', 'Use Claude, ChatGPT, Grok, Gemini or another AI. Open Messages, Instagram and press Answer with AI. It is off until you turn it on.'],
    ['It only answers, never starts', 'Please never use AI to start new Instagram conversations. Automatic first messages can get your account restricted or banned.'],
    ['Your connected AI app can help too', 'Claude, ChatGPT or Grok can read your Instagram chats and write answers that wait for your OK.']
  ]],
  ['3.37.2', [
    ['Redirect people after they schedule', 'Open an event type and press After they schedule. Pick the page to send them to, and see everything that happens next.'],
    ['Slimmer event settings', 'Each section is one short line now, so the whole list fits on the screen.']
  ]],
  ['3.37.1', [
    ['Meta ads: assign your Facebook pages', 'The connection steps now include your pages, and what to do when something you assigned does not show.']
  ]],
  ['3.37.0', [
    ['Attach files to emails', 'Press Attach a file under any email, or drop files on it. Email templates and workflow emails can carry files too.'],
    ['The scheduler on your website looks the way you want', 'Match your brand or your website in one press, make the background see-through, and set the spacing, width, size and layout. Open Scheduler, Look, On your website.'],
    ['One booking email, with the link in it', 'A Zoom or Google Meet booking now sends one confirmation. It has a Join the call button and an Add it to your calendar button instead of long links.'],
    ['Sessions they still have to book', 'Tick the sessions that come with a package or add-on, and a booked client is asked to pick a time on their page until it is booked.'],
    ['A link straight to the questionnaire', 'Use "Their questionnaire" in an email or on a button, and it opens their own copy right away.'],
    ['Names stay readable on the portal cover photo', 'Elevate checks how light or dark the photo is and picks from your colors.'],
    ['Forms can fill a field that belongs to a contact', 'Moving a field between a lead and a contact takes its saved answers along.'],
    ['Clearer steps for connecting Meta ads', 'They now start with making the app, which Meta asks for before anything else.'],
    ['One Undo box', 'It sits at the bottom, closes sooner, and only puts back what you removed.']
  ]],
  ['3.36.1', [
    ['Search closes when you pick something', 'The list no longer stays open over the page you just went to.']
  ]],
  ['3.36.0', [
    ['Your signature shows as you write', 'It sits under the message exactly as it goes out. Untick it to leave it off one email.'],
    ['Faster with a lot of leads', 'Typing in search, moving and deleting cards, and editing your website are all quicker.']
  ]],
  ['3.35.0', [
    ['One place to email, text and call', 'On the one-page lead view, the box beside the timeline does it all, so the second set of buttons is gone. Press Call there to dial, then log what was said.'],
    ['Emails no longer move leads to Follow Up', 'Writing to somebody only moves a brand-new lead, and only to a stage such as Replied. Anyone with a call coming up stays put.'],
    ['Calls wait until they happen', 'Moving a card no longer marks a call as showed up before it has started.']
  ]],
  ['3.34.0', [
    ['Your stages run across the top again', 'One slim line shows every stage, where they are now, and the day they got there. Press a stage to move them.'],
    ['What to do next knows what is going on', 'A call coming up says Prepare for this call and opens one screen with their details, date, venue, answers, last messages and a box for notes. Replies, contracts, no-shows and late payments get their own button too.'],
    ['Send from Documents and payments', 'Contract, Invoice and Payment link buttons sit right on the card.'],
    ['More fits on the lead page', 'The boxes are smaller, and one button at the top right switches between the one-page and tabs views.']
  ]],
  ['3.33.0', [
    ['A new lead page', 'Everything about someone is on one screen: tasks, the sale, documents and contact on the left, and every email, text, call and note in one timeline on the right. Write from the same place.'],
    ['Send anything from one button', 'Press Send for a contract, invoice, payment link, proposal, form or their client portal.'],
    ['Prefer the tabs?', 'Press Switch to tabs view at the top right of any lead. It is simpler now too, and your choice is kept.'],
    ['Reopened sales stop counting', 'Move a closed client back to an earlier stage and your numbers no longer count the sale.']
  ]],
  ['3.32.0', [
    ['Closed clients stay where you closed them', 'If a pipeline passes new clients on to another one, their card now stays in the closed stage too, with a tag that says where they are now. Each sale still counts once in your numbers.'],
    ['Change the stage from the lead page', 'The stage is a menu beside the name, and in the details. It lists every pipeline you have.'],
    ['You see where someone went', 'When you close someone, the message says which pipeline they moved to, with View and Undo.']
  ]],
  ['3.31.0', [
    ['New lead emails name the form', 'The subject now says which form someone came from, such as "New Contact form lead: Sam". So does the notification on your phone. To use your own words, open the form, press More, and fill in "What your emails call these leads".']
  ]],
  ['3.30.0', [
    ['Two people with full access', 'When someone else signs and pays, such as a manager at a company, give them full access. Open the client, then Documents and payments, then People with access. They get a link of their own and can do everything the client can. Remove them and only their link closes.'],
    ['Pick who signs and who gets it', 'People with full access show up under "Who signs?" on a contract or proposal. When you send a document, choose who it goes to and Elevate uses their own link.'],
    ['You can see who did what', 'A message, a payment or a signature made on their link carries their name.']
  ]],
  ['3.29.0', [
    ["Leave a card fee out of your numbers", "Every line on an invoice has a new box: Don't count in my numbers. Tick it on a card fee and your reports, goal, booked value and lead sources leave it out. It works on invoices that are already paid. Your client still sees the line and pays it."],
    ['Set it once', 'Tick the same box on an add-on in your price list, and every new invoice that uses it is already set.'],
    ['Your tax records stay complete', 'The QuickBooks download and the payments export keep the full amounts. The export has a new column for the part that is not counted.'],
    ['Your email draft stays put', 'Sending a contract, invoice or proposal no longer deletes the email you were still writing to that client.']
  ]],
  ['3.28.2', [
    ['Nothing covers your page while you edit it', 'The black bar with the arrows, Copy and Hide is gone from the website, gallery and document builders. Those buttons are at the top of the panel on the right when a section is picked.'],
    ['The builder keeps every change', 'Words typed on the page and pieces you drag are saved as soon as you finish, and Undo takes back one change at a time.'],
    ['Smaller fixes in the builder', 'The first press after typing works. What you add while working on the phone lands where you are looking. A photo goes to the right spot even if you keep working while it uploads. The builder fits a tablet or a half-size window.']
  ]],
  ['3.28.1', [
    ['Highlighting text never closes a window', 'Let go of the mouse outside the window and it stays open, with everything you typed.'],
    ['Emails with a contract, invoice, proposal or questionnaire are kept', 'Close one half way and your words are there when you press Send again.'],
    ['Elevate asks before it throws away typing', 'If you click outside a window or press Escape with something unsaved, you can keep editing.']
  ]],
  ['3.28.0', [
    ['Give a planner or a parent their own link', 'On a client, open Documents and payments, then People with access. You choose if they see the schedule and files, the invoices, or both. They cannot sign, and they never see messages or contracts.'],
    ['Invoices say "Services"', 'An invoice made without a package used to say "Photography services". You can still change the title on any invoice.'],
    ['Plainer words on the pay button', 'It now says the amount, and the line under it says where the button goes.']
  ]],
  ['3.27.1', [
    ['See how fast your database is', 'Setup, then Status, now shows where Cloudflare keeps your database and whether it is close enough to be fast.']
  ]],
  ['3.27.0', [
    ['Every pipeline is yours to change', 'On Main or Booked, press Edit pipeline, then Make it mine. You can then rename, reorder, add or delete any stage. New accounts start this way.'],
    ['Put your pipelines in any order', 'Drag the pipeline tabs where you want them. On a phone, open Edit pipeline, More options, Tab position.'],
    ['Deleting a pipeline asks where people should go', 'Pick the pipeline and the stage for each group. Undo shows for a few seconds.'],
    ['Your website opens much faster', 'On your own domain, finished pages and pictures are kept close to your visitors.'],
  ]],
  ['3.26.2', [
    ['Back goes where you came from', 'Open someone from the Pipeline and the back link returns you to the Pipeline, at the same spot. Open them from Clients, Tasks or the Calendar and it goes back there instead.'],
    ['Websites and client pages open faster', 'Your website, galleries, client portals, proposals and price guides now load only what each page needs, however many leads you have.']
  ]],
  ['3.26.0', [
    ['Pick any days in your form results', 'Open a form, press Results and choose Today, Yesterday, This month, All time and more, or Pick dates for any days you like. Days now follow your own time zone.']
  ]],
  ['3.25.0', [
    ['Stop a workflow from the client\'s page', 'Anything running for a client now shows on their Overview, with what comes next and a Stop button. Start a different one from the same spot.'],
    ['Turn card payments off for one invoice', 'Open the invoice and look for How they can pay. Untick card and the client only sees your own link, Zelle, Wise or bank details.'],
    ['See every Instagram column at once', 'Press See all columns on the Instagram board. On any board you can also hold a card at the edge and it scrolls along.'],
    ['Your own website form brings more with it', 'Wix and other forms can now send which ad someone came from, and "How did you find me" becomes the lead\'s source. Under Forms, open Use the form already on my website to pick the question yourself.'],
  ]],
  ['3.24.0', [
    ['Save a client\'s card, charge nothing today', 'For anyone part-way through a payment plan. They add a card once and their later payments go by themselves on the due dates. Open the client, then Payments, then Ask for their card. Needs Stripe.'],
    ['Use the AI you already have', 'ChatGPT, Claude, Gemini, Grok and Muse each have their own steps under Setup, Integrations. Buttons that ask an AI now use the one you pick.'],
    ['Clients can change their saved card', 'They do it on their own page, under their invoice.'],
  ]],
  ['3.23.0', [
    ['People can send files with any form', 'Add a File upload question to a form on your website or a share link. Any kind of file, and any size when you have added file storage. They land on that person\'s page.'],
    ['Forms for people you already know', 'Awards, member check-ins, vendor details. Each answer gets a card without counting as a new lead. Open a form, press More, then Where the leads go.'],
    ['Look around with made-up clients', 'See how everything works before you bring your own. Follow one client from first message to paid. Press Help, then Follow one client.'],
    ['Sample clients for coaches', 'Accounts that are not for weddings now get sample clients that fit.'],
  ]],
  ['3.22.0', [
    ['Moving from another CRM is now guided', 'Pick HoneyBook, Dubsado, Sprout Studio, 17hats or GoHighLevel and Elevate shows you which files to get. Choose them all at once. Open Setup, then Import.'],
    ['Clients who still pay in your old CRM are left alone', 'Elevate does not bill, remind or add fees to them, and they cannot pay twice. Move them over one at a time, when you are ready.'],
    ['Nobody signs again', 'Clients you bring over show as signed in your old CRM.'],
    ['Bring your templates', 'Paste an email or contract from your old CRM. Its codes for names and dates change to Elevate\'s.'],
    ['Choose what is in your menu', 'Untick what you do not use, such as galleries or the website builder. It comes back whenever you want it. Open Setup, Customize, Menu.'],
  ]],
  ['3.21.1', [
    ['No more emails about Elevate\'s own emails', 'If a lead had the same email address you send from, Elevate could keep emailing you "New message". It now ignores its own emails.'],
  ]],
  ['3.21.0', [
    ['Help on every page', 'Press Help at the top for the support chat, the tutorials and reporting a problem. The support chat answers questions about Elevate any time of day.'],
    ['Wedding Pro Collective', "Peyton's free group for wedding pros: marketing, pricing, sales and ads training, and a place to ask anything. The link is at the top of every page. You can take it off under Setup, Customize, Menu."],
    ['The pipeline stays where you scrolled', 'Moving a card no longer jumps the board back to the first stage. Wide tables stay put too.'],
    ['Easier to read on phones', 'Client portals, tasks and the setup checklist no longer squeeze their words into a thin column.'],
  ]],
  ['3.20.0', [
    ['Smoother booking on phones', 'When someone taps a day, the calendar stays and the open times appear under it. The page no longer flashes.'],
    ['Space under a form question', 'Set how far the answers sit from their question, apart from the space between fields. Open a form, then Design, Layout.'],
  ]],
  ['3.19.0', [
    ['A new Scheduler', 'Five tabs: Event types, Bookings, Availability, Connections and Look. Each event type opens in sections with a live preview beside it.'],
    ['Simpler booking on phones', 'People pick a day, see its times, then type their details. It shows who the call is with and lets them change the time zone.'],
    ['Make booking yours', 'Colors, font, words, shapes and the button text, for every event or for one, on your page and on your website.'],
    ['Days off and other hours', 'Add dates with different hours for you, for a host or for one event. A host can keep hours in their own time zone.'],
    ['Booking questions', 'Optional questions can be short or long answers, a phone number, a list or checkboxes, and can be required.'],
    ['Workflows decide what a booking does', 'Adding someone new and moving their stage is now done by workflows you can see and change, also when a call is canceled, moved, missed or kept. We made them for you, so it works as before until you edit one.'],
  ]],
  ['3.18.0', [
    ['Partial submit', 'Choose a question in a form (More, Where the leads go). When people press Next on it, what they answered so far goes to your pipeline by itself, and they carry on with the form.'],
    ['Forms on phones', 'Questions with long choices take less room, Back and Next fit on one line, and the button before a calendar just says "Next".'],
    ['Unfinished forms keep every answer', 'Each answer after that is added to the same lead. The line "Your details are saved as you go" is gone from forms.'],
    ['No question numbers', 'Forms that ask one question at a time no longer number the questions. To bring them back, open the form, then Design, and tick "Number the questions".'],
    ['Hide the progress bar', 'The same place has a "Show the progress bar" switch for forms that ask one question at a time.'],
    ['Scheduler hosts fit on screen', 'The connect buttons for each host sit under their name instead of on top of it.'],
    ['Book so many weekdays ahead', 'How far ahead people can book can now count weekdays only, for your main hours or one event type (Timing, price and questions).'],
    ['A host\'s Google Calendar', 'The page after signing in names the right app, Elevate waits until the sign-in works, and the list of calendars loads by itself.'],
  ]],
  ['3.16.0', [
    ['A real Instagram inbox', 'Messages, Instagram now works like the messenger you know: profile photos, reactions, replies to one message, photos, voice messages and hearts, in light or dark to match your look. The Pipeline board is the second tab.'],
    ['Mark people', 'Press the mark at the top of a chat, or the dots beside it in the list. Marks are the same as the columns on your Pipeline tab, and you can show one kind at a time.'],
    ['Delete and tidy', 'Delete a message or a whole chat, pin a chat, or mark it unread. Deleting is only in Elevate: Instagram does not let other apps unsend.'],
    ['Texts have their own screen', 'Messages, Texts now shows only text messages, in the same layout.'],
  ]],
  ['3.15.1', [
    ['Unfinished forms keep every answer so far', 'With "Save their details as soon as they give them" on, a lead who stops halfway now keeps the answers from each page they finished, not just their email.'],
    ['Each question starts at the top on a phone', 'After a long question, the next one scrolls into view by itself on your website.'],
  ]],
  ['3.15.0', [
    ["Your clients' names in their portal link", 'Every client\'s link now has their names in it. To change one, open the client, press More, then "Send, rename or lock". A short code is added unless the page has a password, so nobody can guess their way in. Links you already sent keep working.'],
    ['Copy a portal link in one press', 'It is on every client, in the list of portals and on the preview, next to a button that opens the real page.'],
    ['Your usual way to message clients', 'Choose email, text or Instagram under Settings, Email and notifications. It comes first on every client, and you can pick another way for one person.'],
    ['Clients has its own place in the menu', 'Pipeline is for winning a client: the board and your calls. Clients holds everything after that: everyone, booked, progress, contacts, documents and portals. Page tabs now sit in the same spot on every page.'],
    ['Edit this page', 'Press it at the bottom of the menu. Anything outlined can be renamed, hidden or moved right where it is, and "Back to default" undoes it. On a client it also has "Add a field", for one more thing you want to keep about every client.'],
    ['You choose where people go when a stage goes away', 'Turn off or delete a stage and Elevate asks where to move the people in it, with Undo.'],
    ['Your own Instagram columns', 'Press a column name to rename, move or hide it, or add your own, like Planners or Spam.'],
    ['A website section that a button opens', 'In the website builder, select a section, open "Where it shows" and tick "Hidden until a button opens it". Then point a button at that section.'],
    ['Copy a team link', 'Each link in the Team hub has a Copy link button next to Open.'],
  ]],
  ['3.14.0', [
    ['Your clients only hear from you when you say so', 'Elevate no longer emails receipts, payment reminders or failed card notices by itself. Tools, Workflows now lists every email it can send for you, each with a switch. Booking emails stay on if your booking page is open, and order emails if your store is.'],
    ['Recording a payment', 'Amounts you typed are kept, you can change how much they paid, and nothing is emailed unless you tick it. Press Send receipt on any paid payment to send one yourself.'],
    ['Already paid', 'For a client who paid before you had Elevate: on the invoice, press "Already paid some of this?", tick the payments and pick the dates. Nothing is sent.'],
    ['Search finds everything', 'The search box at the top now finds tutorials, features and settings too, and takes you to the exact spot.'],
    ['Tutorials are easier to find', 'They have a search box and tabs by subject. The domain video now has a voice.'],
  ]],
  ['3.13.0', [
    ['Match my website, in every builder', 'Give a client portal, proposal, contract, guide, brochure or gallery the colors and fonts of your website. Open a design, press Design, then Match my website. Pick your Elevate website or type any address. You see it on the page before anything changes, and one Undo brings back what you had.'],
    'Match my website reads the real heading and text fonts of Showit, Squarespace and Elementor sites, for forms and proposals too',
  ]],
  ['3.12.0', [
    ['Design your client portal', 'The same drag-and-drop builder as your website, now for the page your clients see. Start from six finished designs or a blank page. Their next steps, payments, documents and messages fill in by themselves. Open Setup, Customize, Client portal.'],
    ['One client can look different', 'Open a client portal and press "Change how it looks" to give that client a design of their own.'],
    ['Send the portal, with a password if you want one', 'On a client, press More, then "Send the client\'s portal". You get an email ready to read and send. A password is asked for once on each device. It is off until you set one.'],
    ['Payments outside Elevate', 'Press "Record a payment" on the client for Zelle, Venmo, cash or a check, in any amount. Clients now see the total, what is paid, what is left and what is next.'],
    ['Staying logged in', 'If your phone asked you to log in every time, that is fixed. Your 30 days now start again each time you use Elevate.'],
  ]],
  ['3.11.0', [
    ['Late fees', 'Off until you want them. Under Setup, Settings, Payments, pick a set amount or a percent and how many days late. The fee is added to the late payment by itself, once. Take it off any payment, or never charge one client.'],
    ['Proposals that expire', 'Give a proposal an end: a date and time, or hours after you send it or they first open it. Your client sees when it expires while they read. If they have not signed and paid the first payment by then, it closes. Reopen it with one press.'],
  ]],
  ['3.10.0', [
    ['How to use your own domain', 'A new tutorial, with a video and every step: buy a domain, give Elevate its own address, or move your domain to a website you built here. Open Setup, then Tutorials.'],
  ]],
  ['3.9.0', [
    ['Write an email from the client page', 'The Email button opens a new email instead of the whole history. Messages on a client shows the newest first, with Reply on each email they sent. On a phone, texts open with the box ready to type in.'],
    ['One lead for each person', 'Someone who applies and books a call, in either order and however far apart, stays one lead. An imported lead who applies or books comes back to life without getting old emails.'],
    ['Better matching for Meta', 'Events now carry the ad click, browser, page and phone with its country code, so Meta can match more leads. The test button lists every detail that arrived. A step can send its event only once for each person.'],
    ['Wait for one kind of call', '"Wait until they book a call" works with calls booked in Calendly too, and Calendly can bring in calls hosted by your whole team.'],
    ['Safer Zoom recordings', 'A recording goes on a client only when the meeting, or the host and the name in the title, match. Name the meetings that never belong to a client. Nothing is ever replaced.'],
    ['A parent who pays signs last', 'When someone else signs a contract, their email and private link no longer show on the client page. Their name fills in by itself, and they sign after the client has filled in their part.'],
    ['Two new ways to start a workflow', '"A new recording is ready" and "A group call is starting". Use them to post the link or the recording in Slack.'],
  ]],
  ['3.8.0', [
    ['Fewer tabs, nothing removed', 'Under Pipeline there is now one Clients tab. It holds Everyone, Leads, Booked, Progress, Contacts and Portals. "Booked" is the Projects page. On a client: Messages holds emails and texts, Event holds the event day, team and deliverables, and Activity holds tasks, notes and calls. Reports is under Numbers, Overview, "Year by year". Store is beside Galleries.'],
    ['Refunds', 'Press Refund beside any payment, for all of it or part. A card payment through Stripe can go back to their card from here. Your numbers and cash flow follow.'],
    ['Late payments', 'Settings, Email: choose up to three reminders after the due date, then a task to call them. Yours stays at one email until you change it. A late payment is now the first thing you see on that client.'],
    ['Bookings show the right time', 'Someone booking a call sees their own time first, with the time zone named, and can add it to any calendar.'],
    ['Nothing half finished gets lost', 'Forms, workflows and emails you were writing are kept as drafts on your device. The Back button closes a window before it leaves the page.'],
    ['Workflows really stop', 'Switching one off asks what to do with the people already in it.'],
    ['Better for your clients', 'Phone galleries show every photo whole. A client who stops before signing comes back to the signature. Proposals can have a "good until" date. Forms catch typing mistakes, and new forms save people who start and never finish.'],
    ['Imports', 'Before anything is added you see repeats and rows that could not be read. Repeats are put together.'],
    ['Smaller fixes', 'Deliverable names are no longer cut off. Crew you invite see their jobs straight away. New contracts use full names. Tips show on Home only.']
  ]],
  ['3.7.0', [
    ['A new website builder', 'Your pages and sections are on the left, settings are on the right, and you see the computer and the phone side by side. Click either one to change it. Pick the iPhone size you want to check. The main menu folds to make room.'],
    ['The gallery builder works the same way', 'Gallery links can also use your website domain. You do not have to buy another one. Open Galleries, then Gallery address.'],
    ['The calendar opens inside your form', 'After the last question the calendar shows right there. The answers are saved even if they do not book a call.'],
    ['More than one account', 'Connect two Zoom accounts, two Slack accounts, or more than one Stripe account, and pick which one to use. Open Setup, then Integrations.'],
    ['Contracts', 'Everyone signs on one page. Put a blank anywhere for the client, for you or for someone else, and send extra documents along with the contract.'],
    ['Payments and proposals', 'A late booking spreads the payments evenly. The other proposals close when one is accepted. Packages can have bullets, bold words and links.'],
    ['Email buttons', 'Choose the color and the size, and drag a button to where you want it.']
  ]],
  ['3.6.0', [
    ['More than one website', 'Make a separate site for a funnel, an offer or another brand, each with its own pages and its own domain. Leads from all of them land in the same pipeline. Open Website and press the name at the top left.'],
    ['YouTube videos play on your website', 'YouTube was showing error 153 on some pages. That is fixed.']
  ]],
  ['3.5.0', [
    ['Questionnaires look like your form', 'In the client portal they now show your own design, photo, colors, pages and custom CSS. The answers still land on that client.'],
    ['File upload question', 'Ask a client for a PDF, photo or Word file in a questionnaire. It is saved on their project, under Documents and payments.'],
    ['Buttons and links in forms', 'Add a button that opens a web page, such as your Google reviews. Web addresses in your text can be pressed too.'],
    ['Deliverables in one press', 'Anything you listed for one client can be picked for the next, or added to many at once. Each has its own color, and Projects shows which ones you deliver most each year.'],
    ['Archived', 'A new editing stage after Delivered, for jobs that are backed up.'],
    ['When an email was opened', 'The first time, the last time and how often now show on the email itself.'],
    ['Your own words in first replies', 'Choose the price they hear, or none, and write what it says when their date is free or taken. Your saved price answer is used first.'],
    ['Connecting your Meta ad account', 'If Meta refuses, you now see its own reason.']
  ]],
  ['3.4.0', [
    ['Final proposals', 'When everything is agreed, make a proposal that is final. The invoice is made right away and you can change any line of it. Your client goes page by page: welcome, invoice, agreement, payment, thank you.'],
    ['Edit planner', 'What to work on now, what is late, and the day every job will be finished. It fills your working hours by itself. Galleries, then Edit planner.'],
    ['Sign inside a contract', 'Put a place to sign next to any section. Each person signs only their own, and nobody can finish without it.'],
    ['Attach extra documents', 'Send a model release or an NDA with the contract. Everyone signs all of theirs in one visit, before the payment.'],
    ['Buttons in emails', 'Add a button to any email or template, in your own color.'],
    ['Outlook email is fixed', 'Emails through Outlook were not going out. They do now. If any email ever fails, Home tells you and you can send it again with one press.'],
    ['Google Calendar is fixed', 'New bookings reach Google again, and you can choose which calendars count as busy.'],
    ['Many smaller fixes', 'Sales tax shows before they sign, late payment dates are spread out, answers with commas are kept, lead sources are right, and your own words show on client pages.'],
    ['Open the Claude app', 'If you use the Claude app on your computer, requests can open there and not in the browser. Turn it on where you ask Claude for something.']
  ]],
  ['3.2.0', [
    ['Team files', 'Footage, RAW photos and project files for you, your second shooters and your editors, with notes on each file. No limit on size. Uploads carry on if the connection drops. Team, then Team files.'],
    ['Review edits with your editor', 'Your editor uploads version 1, you leave notes at exact moments, and they upload version 2. Compare two versions side by side, ask for changes or approve. The notes stay when the video is deleted.'],
    ['Message the team about a job', 'Email or text everyone on a project. Each person gets their own page with the day on it, and answers yes or no. Open a project, then Team.'],
    ['See what storage costs', 'Team files and Galleries show how much space you use and about what Cloudflare charges for it each month.'],
    ['Sales room', 'Sell wall art and albums in person: choose photos together, see them on a wall at true size, compare collections and make the invoice. Galleries, then Sales room.'],
    ['A new money chart and a yearly goal', 'Paid, overdue and upcoming by month, for one business or all of them. Set a goal for the year on Home.'],
    ['Did my email arrive?', 'Sent emails show Sent, then Delivered. If one comes back, you get a task.'],
    ['Email signature', 'Center it, make the photo a circle, and pick any size.'],
    ['Fixes', 'Date boxes fit on iPhones. A task on Home opens its project. Reading or answering an email under Messages clears its badge.']
  ]],
  ['3.1.0', [
    ['All your booked projects in one table', 'Event date, editing stage, delivery deadline, deliverables, second shooters and their rates, at a glance. Press any detail to change it. Pipeline, then Projects.'],
    ['Choose your own columns', 'Add, remove and reorder them, or make your own: text, a date, a number, a list or yes and no. Save a view with its filters and columns.'],
    ['Editing stages and delivery deadlines', 'Use your own stages. Set a deadline rule once, like 12 weeks after the event, and it fills in for every project.'],
    ['See your year', 'Events and deadlines month by month, so busy stretches show early.'],
    ['Table, board or pipeline', 'Drag projects between editing stages on the board. Pipeline cards can show the same details: open Pipeline, then What cards show.']
  ]],
  ['3.0.1', [
    ['The Editing board opens again', 'It stopped opening after the last update when a project had something to deliver.']
  ]],
  ['3.0.0', [
    ['A library of your calls', 'Record a call from your browser, upload one, or bring them all over from Grain. Each one goes on the right client, with what was said beside the video. Pipeline, then Calls.'],
    ['Transcripts and notes', 'Cloudflare turns the call into text on your own account, about 3 hours a day free, and writes the key points and next steps. The owner turns it on once, from the Calls page.'],
    ['Search and share calls', 'Search everything that was ever said. Share one call with a link you can turn off.'],
    ['Real notes on a client', 'Give each one a title, use headings and lists, and paste a whole call transcript. Open a client, then Notes and calls.'],
    ['Read a client with no signal', 'Save their notes, timeline, shot list and phone numbers on your phone before the day.'],
    ['Open files here', 'PDFs, Word and Excel files, photos and videos open without downloading them.'],
    ['Your project names on the pipeline', 'Cards show the project, with the contact under it. Rename one from its More button. Choose how new ones are named in Settings, Studio.'],
    ['A calendar on date questions', 'Turn it on in a form: open a date question and tick "Open a calendar when they click a date box".']
  ]],
  ['2.99.3', [
    ['Bring in your contract as a PDF', 'From SignWell, DocuSign, HoneyBook or anywhere else. Its headings, lists, blanks and signature lines come with it, and a signed copy works too. Templates, then Contracts.'],
    ['Send a contract in one window', 'Pick the contract and the offer, fill in what is yours, and the email is ready. From a lead, from Documents, or from + New.'],
    ['Each offer can have its own contract', 'Choose the offer and the right contract comes with it, in proposals too.'],
    ['A price now, then an amount every month', 'Set both on an offer. The monthly invoices go out by themselves after the client signs, and they can pay by saved card.'],
    ['Reminders until it is signed', 'A ready-made workflow that stops the moment they sign. It starts switched off.'],
    ['Find anyone when you make something new', 'The window that asks who it is for now searches everyone, by name or email.']
  ]],
  ['2.99.2', [
    ['Your edited starters are safe', 'Delete starter workflows no longer lists a workflow or an email you have changed, and new starter wording no longer replaces an email you edited.'],
    ['More stages when you import', 'An import can add stages to every pipeline, up to 150 in all. It used to stop at 40.'],
    ['A new offer starts with your last one', 'For businesses that are not weddings, a new proposal ticks what you offered last time. It used to tick every offer you have.'],
    ['Easier to read workflows', 'An If / else box shortens long questions instead of filling the screen with them.']
  ]],
  ['2.99.1', [
    ['No more mixed files after an update', 'A screen could say "hit a problem" for a few minutes after an update. Elevate now always loads the newest files, and repairs itself if one is out of date.'],
    ['Start a workflow from a lead form', 'Pick any of your lead forms under "Starts when a form is submitted". It starts once the whole form is sent.'],
    ['Sequences stop when the lead moves on', '"Stop if they move to another stage" now works for every kind of workflow, so someone who books a call stops getting emails about booking one.'],
    ['Your colors on client pages', 'Dark or bold brand colors now read clearly on the client portal, proposals, contracts and invoices.'],
    ['Removing a team member keeps their leads', 'Elevate asks who takes them. If the person has their own login, the leads stay with it.'],
    ['Onboarding dates without an event date', 'For a business that is not weddings, the to-do dates count from the day the client joins.'],
    ['Client portal', 'The form a client first came in through no longer shows among their documents.']
  ]],
  ['2.99.0', [
    ['Preview everything', '"Preview as client" now works for the client portal, proposals, contracts, invoices, questionnaires, pricing guides, emails and the booking page. Look as a made-up client or a real one, on a computer or a phone. You can choose, sign, pay and book to the end. Nothing is saved, sent or charged.'],
    ['Texts show by themselves', 'A new text appears in the conversation within a few seconds, also while you are typing. Messages shows how many are waiting, and you see a note wherever you are in Elevate.'],
    ['Set up text replies in one press', 'Integrations says so when replies from Twilio are not set up yet, and a button sets them up.'],
    ['Answer texts with AI', 'Off until you turn it on: Messages, Texts. It answers from that one client\'s own details and your saved answers. It writes an answer and waits for your OK, or sends by itself. Date changes, discounts, refunds, contracts, complaints and anything it does not know come to you. It needs your own Claude or ChatGPT key.'],
    ['Partner\'s phone', 'Save the partner\'s number on a contact, so their texts land in the same conversation.'],
    ['For connected assistants', 'New tools: find a client by phone, get a client\'s facts, send a text or leave a draft, and log a text. Webhooks also send "text.received".']
  ]],
  ['2.98.0', [
    ['Proposals wait for the signature', 'A proposal now counts as accepted, and its invoice goes out, only when everyone has signed the agreement. Choosing a package no longer sends a payment email.'],
    ['Both partners sign', 'Both sign by default. Change it on a contract template, a proposal or one contract.'],
    ['Signature lines in the text', 'Put a line with the name, signature and date anywhere in a contract, for each person or for everyone.'],
    ['Your own blanks', 'Add a blank such as Travel fee, say who fills it in, and use it in many places. It is typed once. A required blank must be filled before a contract is sent or signed.'],
    ['More that fills in by itself', 'The amount, percent and due date of every payment, the partner\'s email, and dates such as 15 days before the event.'],
    ['Third-party addendum', 'Attach one to a contract or proposal for someone who signs only one part, such as a parent who pays. They get their own link.'],
    ['Fonts, sizes, colors and alignment', 'In contracts, emails and your signature. Contracts are written on a white page, also in dark mode.'],
    ['Choose inside a pricing guide', 'People pick a collection, add-ons and a payment plan and send it to you. You get a draft proposal to read first. Guides can have more than one page.'],
    ['Preview as client', 'Try a design, proposal or contract from start to finish, on a computer or a phone, with test payments. Nothing is saved or sent.'],
    ['Prices on form answers', 'Give answers a price, show a running total, and turn the answers into a draft proposal with one press.'],
    ['Payment plans', 'A plan can cost more or less, clients can choose between plans, and a payment can be due halfway to the event or months before it.'],
    ['Packages', 'Write your own bullets, one per line. In Designs, choose the card, button and highlight colors.'],
    ['Home', 'Drag panels and the numbers at the top to swap them. The buttons no longer cover the titles.'],
    ['Calendar and booking', 'A Block time button, four looks for your booking page, and a choice of which Google calendars count as busy.'],
    ['Email', 'A photo beside your signature, and any saved email for a proposal, contract, invoice or questionnaire.'],
    ['Fixed', 'The booking page follows each session type\'s own hours and notice. See-through pictures keep their background. Photos added by web address show. A blank first line stays. The Outlook button gives the steps that work. The notification test says what went wrong.']]],
  ['2.97.0', [
    ['Twenty more website templates', 'Open Website, then Templates. They are sorted into Photo, Video, and Photo + video, 25 in all. Each one has every page built, its own look and its own wording.'],
    ['Templates open more exactly', 'When you pick a template, every piece now lands where it was in the picture, with its full color.']
  ]],
  ['2.96.0', [
    ['Make a carousel or a reel in one press', 'Social, Make a post. Pick a gallery and Elevate chooses the photos, designs three finished posts and lets you pick. Schedule one as it is, or change anything.'],
    ['Reels from photos or films', 'Elevate finds the shots in your film, cuts them to the beat of your song and saves a vertical video.'],
    ['22 templates, and your own', 'Colors can come from your photos. Move the words, swap photos, change the layout, then save it as your own template for next time.'],
    ['Clips, several galleries, and both ways', 'Put a clip inside a carousel, mix photos from several galleries, or turn a carousel into a reel and back.'],
    ['Your own AI can choose, if you want', 'Connect it, switch it on, and type what you are after. It is optional and off until the owner turns it on.'],
  ]],
  ['2.95.0', [
    ['Your calendar shows what is on it', 'Events from Google, Apple or Outlook now show by name on the Calendar page, not just as Busy. Press one for the time and place. Only the account owner sees the names. Clients never do.'],
    ['Drop finished posts on the social calendar', 'Drag files from your computer onto a day, or press Upload. Several files can be one post or separate posts spread over your posting times.'],
    ['Designs are never cropped without asking', 'A finished design you upload is shown whole. Choose a shape if you want it cropped.'],
  ]],
  ['2.94.0', [
    'Social calendar, under Tools: plan posts with photos and films from your galleries. Instagram and Facebook post by themselves. TikTok and others send you a reminder with everything ready to share',
    'Instagram messages without ManyChat: read and answer DMs here for free. Open Setup, Integrations, Instagram messages']],
  ['2.93.0', [
    'A new form builder. Your questions are on the left, the form is in the middle and the settings are on the right. New forms ask one question at a time. Your existing forms look the same as before',
    'Designs, under Tools: drag-and-drop proposals, contracts, pricing guides and brochures, with 15 templates to start from',
    'Blog posts from a gallery: open a gallery, press Make a blog post, choose the photos and films, and paste one line of code into your website',
    'Tips any time you choose: at booking, with any payment, before, on or after the event. Or show one sentence with your Venmo or Cash App. A tip is never added to automatic payments',
    'Forms can show questions in 2 or 3 columns, so a form is shorter. Phones still show one',
    'Clearer steps for the Stripe key and for connecting apps',
    'A choice question with its own look now shows that look on the live form too']],
  ['2.91.0', [
    'Gallery designs: 36 new templates, in three lists. Photo and video, Photo only, Video only',
    'Galleries with photos and films now give each its own place. Films play in a proper player, and on a computer the cover can play the film quietly',
    'Save as my template: keep any design you make, and make one your go-to so every new gallery starts with it',
    'Match my website: when a website\'s host will not let Elevate read it, add a screenshot and the colors come from that',
    'Card payments: the Stripe steps now match what Stripe shows today',
    'Ad spend: simpler steps for connecting your Meta ad account. It only reads']],
  ['2.90.0', [
    'Importing from HoneyBook is fixed: everyone on the same project comes in as one booking, not one booking per email',
    'Old payments and inquiries never get today\'s date. If the file has no date, Elevate says so and keeps them out of your months. Import "Payments completed" and the dates fill in',
    'The import asks about anything that does not look like a client, such as a project you use to track your own income',
    'Did you import from HoneyBook before this version? Undo it under Setup, Settings, Data, Past imports, then import again',
    'Connecting a calendar is one button now. For Google you sign in, with no address to find. A calendar address that does not work is no longer saved as connected',
    'Vendor referrals: write down who sent each lead, and see who sends you the most work under Numbers, Reports',
    'Type a task like "follow up in 3 weeks" or "call Ava next Monday at 3pm" and the due date sets itself. Pressing any date opens a calendar',
    'Record a payment made by Venmo, Zelle, cash or check in one place, and see how people paid on Numbers']],
  ['2.89.1', ['Gallery designs: a simpler page, with one button on each template']],
  ['2.89.0', [
    'Galleries are on for everyone, with nothing to switch on. You get 200 MB for photos. Add more space for films and full-size files when you need it.',
    'Gallery designs: ten templates that fill in with your client\'s own photos, names and date. Customize one for every gallery, or for one client only, with the same drag-and-drop builder as your website.',
    'Your brand, set once: colors and fonts in Customize, Brand now reach every client page, and every form if you tick it. Save other looks and use them anywhere you pick colors.',
    'Workflows can wait until a questionnaire is back, start from one form or one kind of booking, start when a call ends, and time steps around a call or your own dates.',
    'New workflow step: send a booking link, a guide, a proposal, an invoice or a contract. Emails can also be saved as a draft for you to finish.',
    'New fill-in details: last names, mailing address, delivery date, their booking, and your own fields.',
    'Google Calendar both ways, with one sign-in. Press Connect Google Calendar on the Calendar page.',
    'Delete the starter workflows and templates in one go.',
    'Everything works without Claude, ChatGPT or any other assistant. Connect one only if you want to.',
    'Website editor: the size you pick for a heading is now always the size you see.',
    'What Elevate can do: every feature on one page, under Setup. A short line at the top of a page points out something you have not used yet.'
  ]],
  ['2.88.2', ['Set up from my website reads package names that a website splits over several lines']],
  ['2.88.0', ['Set up from my website reads far more websites, Wix included, and prices in any style. Add several pages at once, upload a price list as a PDF, or paste it. It picks up add-ons and your currency too', 'Workflows: read and change every email right inside the workflow, one at a time or all on one page', 'Scheduler: add breaks to a day, such as school pickup. The times around them stay open', 'Scheduler: a new Google Meet or Zoom link for each booking, or your own link for every call', 'Keep the form already on your website: Wix, WordPress, Typeform, Squarespace and others can send their answers here as leads', 'What clients see can have its own theme. Your CRM can stay dark while your forms and portals are light', 'Forms have ready-made colors, and each client can have their own portal look', 'Wise and bank transfer as ways to pay, with an "I have sent it" button for clients', 'Galleries: turn them on yourself in three steps, and make one for someone who is not in your list yet', 'Phones: the Pipeline page no longer slides sideways, and windows fit the screen']],
  ['2.87.0', ['Timelines from questionnaires: when a client sends their answers, Elevate drafts the day, marks what came from them and what is a suggestion, and lists what is missing with an email ready to ask for it. It never changes a timeline you edited', 'Proposals from workflows: a new step drafts a proposal and holds it for your OK. New checks: their date is open or taken, the state or country, miles from home, and an exact answer', 'New ready-made workflow, switched off: check the date and distance, draft the proposal, show your work, follow up until they reply', 'Pause everything: one switch for workflows, sequences, campaigns, reminders and automatic payments. When you turn it back on, you choose what still goes out', 'Set up from my website: reads your packages, prices, questions and a questionnaire for you to check before anything is saved', 'A first reply for every new lead, written from your wording, their answers and your calendar. It waits for your OK, and your own AI can make it sound more like you', 'Forward an inquiry to your own address with +lead in it, or paste it, and it becomes a lead', 'Google tag and Meta Pixel for forms and websites', 'What Elevate did, and why: one list of everything it did by itself. And three levels: ask me first, do the routine things, do it all']],
  ['2.86.0', ['The website editor works like a design tool now. Drag, resize, turn and layer anything on the page: words, photos, buttons, shapes, video, galleries, forms, menus, icons and code.', 'Templates open already taken apart, so every piece can be moved. A site you started before has a button that does the same.', 'Phones have their own layout. Site design holds your colors, fonts and text styles, and you can make your own header and footer.', 'Send to thousands: campaigns and sequences can go through Resend while your one-to-one emails stay on Gmail. Set it up under Messages, Email list, How people join.']],
  ['2.85.0', ['Forms can add people to your email list. Open a form, then After sending, Email list.', 'Email sequences: a set of emails that go out by themselves, days apart, when someone joins your list or gets a tag. Find them under Messages, Email list.', 'Campaigns can be scheduled, and you can send yourself a test first.']],
  ['2.84.0', ['Forgot your password? Elevate now emails you a link to choose a new one. It needs your email connected. Without it, the login page shows the way through Cloudflare.']],
  ['2.83.1', ['Security: tighter checks on what team logins can change, and on who an invite link can be made for. Please update if you have a team.']],
  ['2.83.0', ['Much faster: forms open in one step instead of four, and a form on your website loads before anyone scrolls to it or opens its popup.', 'Elevate itself opens faster, most of all with thousands of leads.', 'Form results: a form on your website counts as opened when it is seen, not when the page loads.']],
  ['2.82.0', ['Fixed: a form set to send leads to one pipeline now does, even when you have a main pipeline of your own. Before, they landed in the main one.']],
  ['2.81.0', ['Notifications: choose email, your devices, or both (Setup, Settings, Email and notifications).', 'Stripe and Composio: the steps now say which key to make and where to find it.', 'Integrations: the rows are slimmer.', 'The Setup checklist is shorter: prices, email, card payments, your form, your old clients, Elevate on your phone, and automatic updates. No time estimates. 2-step sign-in is still under Setup, then Security.']],
  ['2.80.0', ['Forms: name each "Send some people somewhere else" rule. The list shows the name, not the whole rule.', 'Form builder: changing a setting no longer jumps the panel back to the top.', 'Forms with a calendar: the last button reads "Next: pick a time", a choice on the last question opens the calendar by itself, "must pick a time" now skips the calendar for people your rules send elsewhere, and Try it shows where the calendar comes.', 'Forms: "Rules that use several answers" is now called "Skip ahead or end the form early", which is what it does.']],
  ['2.79.0', ['Keyboard shortcuts are off unless you turn them on (Customize, then Menu). Typing in a form preview no longer opens New lead.']],
  ['2.78.0', ['Forms: save a lead the moment someone gives their email or phone, even if they never finish. Open a form, then Title, intro and layout, and tick the box. They are tagged "Started a form, not finished" until they send it.', 'Forms with a calendar after them: people your rules send somewhere else never see the calendar.']],
  ['2.77.0', ['Website: a Free canvas. Add it from "Add a section", then place words, photos, buttons and boxes anywhere by hand. Click a box to pick it, drag to move it, drag a dot to resize it, double-click words to type.', 'Phones get their own layout. Press Phone to arrange it, or let Elevate stack it for you.', 'Lines appear and boxes snap when they line up with the middle or with each other. Hold Alt to turn that off.']],
  ['2.76.0', ['Scheduler: each event type can have its own weekly hours, minimum notice, how far ahead it can be booked, and a most-per-day limit. Open an event type, then Timing, price and questions.', 'Free time around an event can be kept before it, after it, or both.', 'An event can be marked as not a sales call. Booking it goes on the client\'s record and does not move their stage or start workflows. Someone you already have is never made into a new lead.']],
  ['2.75.0', ['Forms: Results. See how many people opened a form, started it and sent it, and which question they stopped at. Open Forms and press Results.', 'Money is now called Numbers. It opens on one page of rates: show rate, close rate, application to call, cost per application, cost per call, cost per sale and return on ad spend.', 'The Ads page has room between its boxes.']],
  ['2.74.0', ['Team: a role can be kept to its own leads. Open Team, People, Roles, and set "Leads they see" to "Only their own leads".', 'Three ticks go with it: leads with no owner yet, giving a lead to someone else, and seeing everyone on the calendar. New Closer and Setter roles start this way.', 'Roles now sit on the Team page, under People.']],
  ['2.73.0', ['Texts: record a voice or video message right in Elevate. Open a lead or Messages, press Record, then Send.', 'Voice messages run up to 2 minutes and video up to 30 seconds. Your browser asks before it uses the microphone or camera.']],
  ['2.72.0', ['Forms: send people to different pages based on their answers. Open a form, then After sending, then Send some people somewhere else.', 'A short message can show for 4 seconds before they are sent on.']],
  ['2.71.0', ['Forms: put a rounded box around each answer, or show answers as buttons, 1 to 3 across. Open a form, then Look, then Answer choices.', 'One question can have its own look, and one button gives every form the same look.']],
  ['2.70.0', ['Every tutorial now has a short video with sound. Setup, then Tutorials.', 'Setup, then Status, now says how updates reach your copy, with one button to turn on automatic updates.', 'New accounts see the quick tour the first time they open Elevate.']],
  ['2.69.0', ['Press the eye on a pipeline card for a quick look without leaving the board.', 'Every move on the board can be undone for a few seconds.', 'Press any detail on a lead to change it right there.', 'Previous and Next on a lead page step through the list you came from. The arrow keys do the same, and N adds a lead.', 'Home asks how a call went once it has ended, and looks back at last week on Mondays.']],
  ['2.68.0', ['Leads: more filters, saved views, and long tables load a page at a time.', 'Tick leads and press "Email them" to write to all of them at once.', 'Contacts: merge duplicates, and keep a company, website and social handle.', 'Workflows can start on a tag, a chosen form, a lead marked lost, days with no reply, or a date coming up.', 'Reports: leads by stage, and by owner.']],
  ['2.67.0', ['Calendar has Month, Week and List.', 'Settings, Lists: edit lead sources, project types, expense categories and deliverables in place.', 'Add your own smart reminders under Tasks.', '"+ New" starts a proposal, contract or invoice.']],
  ['2.66.0', ['Upload your own brand fonts under Setup, Customize, Brand.']]
];
const verNum = v => String(v || '').split('.').map(n => Number(n) || 0).reduce((a, n) => a * 1000 + n, 0);
function whatsNew() { if (typeof ME === 'undefined' || !ME || !ME.version || typeof document === 'undefined') return; let seen = ''; try { seen = localStorage.getItem('crm-seen-version') || ''; localStorage.setItem('crm-seen-version', ME.version); } catch (e) { return; }
  if (!seen || verNum(seen) >= verNum(ME.version) || !WHATS_NEW.some(x => verNum(x[0]) > verNum(seen)) || !S.settings.meta.welcomed) return;
  const t = document.createElement('div'); t.className = 'toast undo'; t.id = 'news-toast'; t.setAttribute('role', 'status'); const s = document.createElement('span'); s.textContent = 'Elevate was updated.'; const b = document.createElement('button'); b.type = 'button'; b.className = 'toast-undo'; b.textContent = 'See what changed'; b.addEventListener('click', () => { t.remove(); ACT['help.news']({ since: seen }); }); t.append(s, b); const host = document.getElementById('toasts'); if (host) { host.appendChild(t); setTimeout(() => t.remove(), 20000); } }
ACT['help.news'] = d => { const since = d && d.since ? verNum(d.since) : 0, list = WHATS_NEW.filter(x => verNum(x[0]) > since).slice(0, 4); openModal('What changed', `<div class="stack" id="news">${(list.length ? list : WHATS_NEW.slice(0, 2)).map(x => `<div><h4 style="margin-bottom:6px">Version ${x[0]}</h4><ul class="news-list">${x[1].map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>`).join('')}</div><div class="modal-foot"><button type="button" class="btn primary" data-act="modal.close">Done</button></div>`); };
/* Report a problem, without leaving Elevate. It sends what was typed, the name of the screen (never a client's page address), the kind of
   browser and the version, and the person's email only when the box is ticked. The report page on the web stays as the way round if this fails. */
const reportOut = () => REPORT_URL + (typeof ME !== 'undefined' && ME && ME.version ? '?v=' + encodeURIComponent(ME.version) : '');
const reportWhere = () => { const r = String(V.route || ''), all = navNow().flatMap(g => g[2]), hit = all.find(x => x[0] === r); return hit ? hit[1] : /^project-/.test(r) ? "A client's page" : r.replace(/-.*$/, '').replace(/[^a-z]/gi, '') || 'Home'; };
const reportWith = () => { const u = navigator.userAgent, b = /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\/|CriOS/.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'another browser', o = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'another system'; return b + ' on ' + o; };
ACT['help.report'] = () => { const mail = (typeof ME !== 'undefined' && ME && ME.user && ME.user.email) || '', where = reportWhere();
  openModal('Report a problem', `<form data-form="help.report" data-nowords><label class="field"><span>What went wrong?</span><textarea class="inp" id="rp-what" name="what" rows="5" maxlength="2500" required placeholder="What you pressed, and what you saw"></textarea></label><label class="field" style="margin-top:12px"><span>Where were you?</span><input class="inp" id="rp-where" name="where" maxlength="90" value="${esc(where)}"></label>${mail ? `<label class="check" style="margin-top:14px"><input type="checkbox" name="mail" checked> <span>You can write to me about it at ${esc(mail)}</span></label>` : ''}<p class="small muted" style="margin:12px 0 0">Goes to the Elevate team with your version and browser. Please leave out your clients' names and details.</p><p class="small" id="rp-err" role="alert" style="color:var(--bad);margin:8px 0 0"></p><div class="modal-foot">${outTo(HELP_URL, 'btn ghost', 'Ask the support chat instead')}<button class="btn primary" id="rp-send">Send report</button></div></form>`);
  setTimeout(() => { const t = document.getElementById('rp-what'); if (t) t.focus(); }, 60); };
FORM['help.report'] = async v => { const b = document.getElementById('rp-send'), er = document.getElementById('rp-err'), what = String(v.what || '').trim(); if (what.length < 5) { er.textContent = 'Add a sentence about what went wrong.'; return; }
  if (b.disabled) return; b.disabled = true; b.textContent = 'Sending'; er.textContent = '';
  try { await api('POST', '/api/problem/tell', { what, where: String(v.where || '').trim(), using: reportWith(), mail: !!v.mail }); closeModal(); toast('Sent. Thank you for helping make Elevate better.'); }
  catch (e) { b.disabled = false; b.textContent = 'Send report'; er.innerHTML = `${esc(e.message)} ${outTo(reportOut(), '', 'Use the report page')}`; } };

/* ---------- start-up ---------- */
async function boot() {
  await initCaps();
  const data = await loadState();
  if (data && data.settings && Array.isArray(data.projects)) { const base = baseState(); KEYS.forEach(k => { S[k] = data[k] != null ? data[k] : base[k]; if (data[k] != null) lastJSON[k] = JSON.stringify(data[k]); }); S.settings = Object.assign(base.settings, S.settings); }
  else { S = baseState(); addSampleClients(); }
  if (S.settings.email.mode === 'gmail' && !CAP.mcp) S.settings.email.mode = 'log';
  baseState().emailTpls.filter(t => t.key && !S.emailTpls.some(x => x.key === t.key)).forEach(t => S.emailTpls.push(t));
  if (!HOSTED && S.settings.email.mode === 'live') S.settings.email.mode = 'log';
  tick(); renderShell();
  const r = parseHash(); V.route = r.route; V.id = r.id; V.mode = r.route === 'client-view' ? 'client' : 'studio';
  render(); save(); maybeWelcome(); whatsNew();
  setInterval(() => { if (!tick()) return; save(); const a = document.activeElement; if (!$('#modal-root').classList.contains('open') && !(a && (/INPUT|TEXTAREA|SELECT/.test(a.tagName) || a.isContentEditable))) render(); }, 60000);
}
/* The app did not open. When the server simply did not answer (it was busy, or the connection dropped) the data is untouched, so
   say that, try again by itself, and offer a button. Only a fault while reading the data gets the older, graver wording. */
ACT['app.reload'] = () => location.reload();
if (!(typeof window !== 'undefined' && window.__PUBLIC__)) boot().then(() => { try { sessionStorage.removeItem('bootTry'); } catch (e) { } }).catch(e => { console.error(e); const a = document.getElementById('app'); if (!a) return;
  if (!(e && e.loading)) { a.innerHTML = '<div style="padding:40px;max-width:520px"><h1>The app could not start</h1><p>Reload the page. If it keeps happening, your saved data may be damaged: ' + esc(e && e.message) + '</p></div>'; return; }
  let n = 0; try { n = Number(sessionStorage.getItem('bootTry')) || 0; sessionStorage.setItem('bootTry', String(n + 1)); } catch (x) { n = 9; }
  const again = n < 2;   // twice by itself, then it waits for the button
  a.innerHTML = `<div style="padding:40px;max-width:520px" id="boot-fail"><h1>Elevate did not open just now</h1><p>Your data is safe. The server was busy, or the connection dropped for a moment.${again ? ' Trying again in a few seconds.' : ''}</p><p style="margin-top:16px"><button class="btn primary" data-act="app.reload">Try again</button></p><p class="small muted" style="margin-top:16px">${e.status ? 'The server answered ' + esc(String(e.status)) + '.' : 'No answer from the server.'}</p></div>`;
  if (again) setTimeout(() => location.reload(), 6000); });
