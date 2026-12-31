'use strict';
/* Pages for people without a login: a client's portal, a studio's booking page. (Public forms have their own small page: form-page.js.)
   They reuse the same screens as the studio's client preview; every action is sent to the server, which checks it and replies with fresh data. */
(function () {
  const PAGE = document.body.dataset.page, KEY = decodeURIComponent(location.pathname.split('/')[2] || ''), OPS = [];
  const content = () => document.getElementById('content');
  async function pub(method, url, body) {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'That did not work. Try again.'), { status: r.status, data: j });
    return j;
  }
  const fail = e => { content().innerHTML = `<div class="doc">${empty(e.status === 404 ? 'This link is not active' : 'Something went wrong', e.message)}</div>`; };
  save = () => { };
  go = () => render();
  // A small line at the foot of client pages. The owner switches it off under Setup, Customize, Client portal.
  const foot = () => ((S.settings.studio || {}).credit === false || new URLSearchParams(location.search).get('embed') === '1' ? '' : `<a class="made-with" href="${ELEVATE_URL}" target="_blank" rel="noopener">Made with <b>Elevate</b></a>`);
  const head = () => (applyLook(S.settings && S.settings.studio && S.settings.studio.look), '') + (() => { const br = (S.settings.custom || {}).brand || (S.settings.studio || {}).brand || {}, logo = brandImg(br.logo), fav = document.getElementById('fav'); if (fav && brandImg(br.icon)) fav.href = brandImg(br.icon);
    return `<div class="pub-head${headCls()}">${logo ? `<img class="brand-logo" src="${esc(logo)}" alt="${esc(S.settings.studio.name)}">` : `<div class="brand-mark">${esc((S.settings.studio.name || 'S').trim().charAt(0).toUpperCase())}</div><b style="font-family:var(--font-display);font-size:17px">${esc(S.settings.studio.name)}</b>`}</div>`; })();

  // The logo's size and place are the portal's own choice (Customize, Client portal).
  function headCls() { const st = PAGE === 'portal' ? portalCfg().style || {} : {}; return (['lg', 'xl'].includes(st.logoSize) ? ' lg-' + st.logoSize : '') + (st.logoAlign === 'center' ? ' lg-center' : ''); }
  /* The studio put a password on this page. Only the studio's own name and look are known here until it is typed. */
  function lockScreen(front) {
    S = { settings: Object.assign({ custom: {} }, front || { studio: { name: '' } }) }; document.title = S.settings.studio.name || 'Your page'; const pc = portalCfg();
    content().innerHTML = `<div class="portal pw-page" style="${esc(portalVars(pc))}">${head()}<form class="card" data-form="portal.unlock"><h1>This page is private</h1><p class="muted">Type the password from ${esc(S.settings.studio.name || 'your studio')}. You only do this once on this device.</p><label class="field full"><span>Password</span><input name="password" id="pw-in" required maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false"></label><p class="small" id="pw-err" role="alert" style="color:var(--bad)"></p><button class="btn primary block">Open my page</button></form>${foot()}</div>`;
    const i = document.getElementById('pw-in'); if (i) i.focus();
  }
  FORM['portal.unlock'] = async v => { try { await pub('POST', '/api/public/portal/' + encodeURIComponent(KEY) + '/unlock', { password: v.password }); location.reload(); } catch (e) { const x = document.getElementById('pw-err'); if (x) x.textContent = e.message; } };
  /* ---------- portal ---------- */
  if (PAGE === 'portal') {
    const base = '/api/public/portal/' + encodeURIComponent(KEY);
    PORTAL_FILES_BASE = base + '/files';
    render = () => { const p = S.projects[0]; V.portalProject = p.id; document.title = coupleName(contactOf(p)) + ' · ' + S.settings.studio.name; const pc = portalCfg(), pbg = ppHex((pc.style || {}).bg); document.body.style.background = pbg || '';
      const dz = PD.doc ? '' : pdzId(p); document.body.classList.toggle('pdz-on', !!dz); if (dz) { const at = document.getElementById('pdz'); if (at && at.dataset.k === dz) { pdzFill(p); return; } head(); content().innerHTML = pdzView(p) + foot(); return afterRender(); }
      content().innerHTML = `<div class="portal${ownCols(pc)}" style="${esc(portalVars(pc))}">${head()}${PD.doc ? portalDoc(p) : portalHome(p)}${foot()}</div>`; applyWords(content(), true); afterRender(); };
    selectProposal = (pr, packageId, addonIds, o) => { OPS.push({ op: 'select', id: pr.id, packageId, addonIds, planId: (o || {}).planId || '' }); };
    acceptProposal = pr => { OPS.push({ op: 'accept', id: pr.id }); };
    signContract = (c, sig, o) => { OPS.push({ op: 'sign', id: c.id, at: sig.at || '', sig, fills: (o || {}).fills || {} }); };
    payPart = (inv, partId) => { OPS.push({ op: 'payTest', invoiceId: inv.id, partId }); };
    saidPaid = (inv, partId) => { OPS.push({ op: 'saidPaid', invoiceId: inv.id, partId }); };
    submitForm = (fs, answers) => { OPS.push({ op: 'form', id: fs.id, answers }); };
    receiveMessage = (p, body) => { OPS.push({ op: 'message', body }); };
    bookAppt = (type, date, slot, who) => { OPS.push({ op: 'book', typeId: type.id, date, slot, notes: who.notes || '', answers: who.answers || [] }); return { start: `${date}T${hmStr(slot)}`, end: `${date}T${hmStr(slot + type.duration)}` }; };
    commit = async () => {
      const ops = OPS.splice(0); if (!ops.length) return render();
      try { const r = await pub('POST', base + '/ops', { ops }); S = r.state; if (!r.error) clearBad(); if (r.error) { toast(r.error, 'bad'); closeModal(); if (PD.doc && PD.doc.kind === 'proposal') { const pr = S.proposals.find(x => x.id === PD.doc.id), c = pr && S.contracts.find(x => x.id === pr.contractId); PD.step = !pr || pr.status === 'draft' ? 0 : pr.status === 'accepted' ? (c && c.clientSig ? 3 : 2) : c && c.status !== 'draft' ? 2 : Math.min(PD.step, 1); if (c && pr.selected) { PD.pk = pr.selected.packageId; PD.addons = (pr.selected.addonIds || []).slice(); } SIG.spots = {}; PD.docId = ''; DDP.html = {}; ppTop(); } } }
      catch (e) { toast(e.message, 'bad'); }
      render();
    };
    // A file for a "File upload" question goes to the studio's own server, onto this client's project.
    pfFile = fs => (x, fl, say) => cfSendFile('/api/public/form/x', async () => { const r = await fetch(`${base}/file`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ send: fs.id, field: fl.id, name: x.name, size: x.size }) }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'That file did not go through. Try again.'); return j; }, x, say);
    ddLoad = async (kind, id, slug) => (await pub('GET', `${base}/page/${kind}/${encodeURIComponent(id)}${slug ? '?p=' + encodeURIComponent(slug) : ''}`)).html;
    pdzLoad = async () => (await pub('GET', `${base}/page/portal/home`)).html;
    const openDoc = ACT['portal.doc'];
    // Recording that a document was opened must never redraw the page: the client may already be typing.
    ACT['portal.doc'] = d => { if (new URLSearchParams(location.search).get('look') !== '1') pub('POST', base + '/ops', { ops: [{ op: 'viewed', kind: d.kind, id: d.id }] }).catch(() => { }); openDoc(d); };
    ACT['portal.stripe'] = async (d, el) => {
      const own = document.getElementById('tip-own'); if (own && d.provider === 'stripe') { const n = Math.round(Number(String(own.value).replace(/[^0-9.]/g, '')) * 100) / 100; if (own.value.trim() && !(n >= 1 && n <= 5000)) return toast('Enter a tip between ' + money(1) + ' and ' + money(5000) + '.', 'bad'); TIPADD.amt = n || 0; }
      const tip = d.provider === 'stripe' && TIPADD.part === d.part ? TIPADD.amt : 0, box = document.getElementById('ap-consent'), save = d.provider === 'stripe' && !!(box && box.checked); if (box && box.dataset.must && !box.checked) { box.focus(); return toast('Tick the box about automatic payments first.', 'bad'); }
      el.disabled = true; el.innerHTML = '<span class="spin"></span> Opening the payment page';
      try { const r = await pub('POST', base + '/checkout', { invoiceId: d.inv, partId: d.part, provider: d.provider || 'stripe', save, tip }); location.href = r.url; }
      catch (e) { toast(e.message, 'bad'); render(); }
    };
    const tipGo = async (amt, el) => {
      const n = Math.round(Number(String(amt).replace(/[^0-9.]/g, '')) * 100) / 100; if (!(n >= 1 && n <= 5000)) return toast('Enter a tip between ' + money(1) + ' and ' + money(5000) + '.', 'bad');
      if (el) { el.disabled = true; el.innerHTML = '<span class="spin"></span>'; }
      try { const r = await pub('POST', base + '/tip', { amount: n }); location.href = r.url; } catch (e) { toast(e.message, 'bad'); render(); }
    };
    ACT['portal.tip'] = (d, el) => tipGo(d.amt, el);
    FORM['portal.tipOwn'] = v => tipGo(v.amt);
    ACT['portal.card'] = async (d, el) => {
      const box = document.getElementById('card-ok'); if (box && !box.checked) { box.focus(); return toast('Tick the box first.', 'bad'); }
      el.disabled = true; el.innerHTML = '<span class="spin"></span> Opening Stripe'; try { const r = await pub('POST', base + '/card', { agree: true }); location.href = r.url; } catch (e) { toast(e.message, 'bad'); render(); }
    };
    ACT['portal.autopayOff'] = () => { OPS.push({ op: 'autopayOff' }); toast('Automatic payments are off'); commit(); };
    (async () => {
      try {
        const qs = new URLSearchParams(location.search), back = qs.get('paid') ? { session: qs.get('paid') } : qs.get('pp') && qs.get('token') ? { paypal: qs.get('token') } : qs.get('sq') ? { square: qs.get('sq') } : null;
        if (back) { try { const r = await pub('POST', base + '/confirm', back); S = r.state; const ok = r.result === 'paid' || r.result === 'already' || r.result === 'tip' || r.result === 'card'; toast(r.result === 'card' ? 'Your card is saved. Nothing was charged.' : r.result === 'tip' ? 'Tip received. Thank you!' : ok ? 'Payment received. Thank you!' : 'We could not confirm that payment yet. The studio will follow up.', ok ? '' : 'bad'); } catch (e) { if (e.status !== 401) toast(e.message, 'bad'); } history.replaceState(null, '', location.pathname); }
        if (!S.projects || !S.projects.length) S = (await pub('GET', base)).state;
        // Back from paying for a final proposal: straight to its thank-you page.
        if (back) { const q = S.proposals.find(x => x.final && x.status === 'accepted' && (finalInv(x) || { schedule: [] }).schedule.some(y => y.paidAt)); if (q && finalInv(q).schedule.filter(y => y.paidAt).length === 1) { PD.doc = { kind: 'proposal', id: q.id }; PD.step = 4; } }
        // A button in an email that leads to their questionnaire.
        if (!back && location.hash === '#form') { const fs = S.formSends.filter(x => x.status === 'sent').pop(); if (fs) { ACT['portal.doc']({ kind: 'form', id: fs.id }); history.replaceState(null, '', location.pathname); } }
        // A button in an email that opens one exact document. The agreement of an open proposal opens inside that proposal.
        { const m = !back && /^#(proposal|contract|invoice|form)-([\w-]{2,40})$/.exec(location.hash); if (m) { let k = m[1], id = m[2]; const c = k === 'contract' && S.contracts.find(x => x.id === id), q = c && S.proposals.find(x => ['sent', 'viewed'].includes(x.status) && (x.contractId === c.id || (c.parentId && x.contractId === c.parentId))); if (q) { k = 'proposal'; id = q.id; } if ({ proposal: S.proposals, contract: S.contracts, invoice: S.invoices, form: S.formSends }[k].some(x => x.id === id && !(k === 'form' && x.status === 'submitted'))) ACT['portal.doc']({ kind: k, id }); history.replaceState(null, '', location.pathname + location.search); } }
        render();
        // Files the studio shared with this client arrive after the page is up.
        const gs = S.settings.guest, vw = gs || S.settings.viewer; if (vw && !vw.seen && qs.get('look') !== '1') pub('POST', base + '/ops', { ops: [{ op: 'seen' }] }).catch(() => { });
        if (!gs || gs.sees.includes('plan')) pub('GET', base + '/files').then(r => { if (r.files && r.files.length) { PORTAL_FILES.splice(0, PORTAL_FILES.length, ...r.files); render(); } }).catch(() => { });
      } catch (e) { if (e.status === 401 && e.data && e.data.locked) lockScreen(e.data.front); else fail(e); }
    })();
  }

  /* ---------- booking page ----------
     /book/<studio>                    every event type that is on
     /book/<studio>/<event-type>       one event type (also how a hidden type is reached)
     /book/<studio>/change/<token>     the link in a confirmation email: move or cancel that booking
     Add ?embed=1 when it sits inside another website; name, email and ad tracking in the address are picked up. */
  if (PAGE === 'book') {
    KEYSLUG = KEY; const seg = location.pathname.split('/').map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } }), CHANGE = seg[3] === 'change' ? (seg[4] || '') : '', TYPE = CHANGE ? '' : (seg[3] || '');
    const qs = new URLSearchParams(location.search), EMBED = qs.get('embed') === '1', url = '/api/public/book/' + encodeURIComponent(KEY), api = url + '?' + new URLSearchParams(CHANGE ? { change: CHANGE } : TYPE ? { type: TYPE } : {}).toString();
    const KEEP = /^(utm_source|utm_medium|utm_campaign|utm_content|utm_term|fbclid|gclid|msclkid|ttclid)$/;
    qs.forEach((v, k) => { if (KEEP.test(k) && v) BK.track[k] = String(v).slice(0, 500); });
    let WEB = navigator.globalPrivacyControl ? { gpc: 1 } : { url: location.href.split('#')[0].slice(0, 500), clk: qs.get('fbclid') ? Date.now() : 0 };   // what the website around this page knows about the ad click (embed.js)
    window.addEventListener('message', e => { if (e.source !== window.parent || !e.data) return; if (e.data.crmWeb && typeof e.data.crmWeb === 'object') WEB = e.data.crmWeb;
      // A form loads this calendar ahead of time, before it knows who is filling it in, and says so once it is shown.
      const w = e.data.crmBookWho; if (w && typeof w === 'object') { BK.pre = { name: String(w.name || '').slice(0, 120), email: String(w.email || '').slice(0, 200) }; sized(); if (Date.now() - loadedAt > 45000) fresh(); } });
    if (qs.get('_page')) BK.track.page_url = qs.get('_page').slice(0, 300); if (qs.get('_ref')) BK.track.referrer = qs.get('_ref').slice(0, 300);
    const hs = new URLSearchParams(location.hash.slice(1));   // a form's calendar step passes these after the #, which is never sent to a server
    BK.pre = { name: (qs.get('name') || hs.get('name') || '').slice(0, 120), email: (qs.get('email') || hs.get('email') || '').slice(0, 200) };
    const SITE = /^[0-9a-f]{6}$/i.test(qs.get('_bg') || '') ? '#' + qs.get('_bg') : '';   // the color of the website behind this, read by embed.js
    if (EMBED) document.body.classList.add('embed');
    let mine = null, picking = false, loadedAt = Date.now(); const fresh = () => pub('GET', api).then(r => { loadedAt = Date.now(); if (OPS.length || BK.busy || BK.done || BK.form) return; S = r.state; render(); }).catch(() => { });
    const tell = msg => { if (EMBED && window.parent !== window) try { window.parent.postMessage(msg, '*'); } catch (e) { /* not inside a frame */ } };
    // How tall what is showing is. The document itself is never shorter than the frame it is in, so asking it would keep the tallest step's height for good.
    const sized = () => { const c = content(); tell({ crmBookHeight: Math.ceil(c ? c.getBoundingClientRect().bottom + window.pageYOffset : document.documentElement.scrollHeight) + 2 }); };
    bkMoved = y => { if (y == null) tell({ crmBookStep: 1 }); sized(); if (y >= 0) tell({ crmBookAt: y }); };   // y: how far down the times of a day opened
    const reset = () => { const t = TYPE && S.settings.sessionTypes.find(x => x.slug === TYPE); Object.assign(BK, { type: mine ? mine.typeId : t ? t.id : null, only: !!(t || mine), date: null, month: '', pid: '', move: null, done: null, pick: null, form: false }); };
    const mineBody = () => {
      const w = whenSay(mine.start, bkTz(), mine.location), when = w.main + (w.alt ? ` (${w.alt} for ${S.settings.studio.name})` : '');
      if (mine.status !== 'confirmed') return `<h1>This booking was cancelled</h1><p class="muted" style="margin:8px 0 14px">${esc(mine.title)}, ${esc(when)}.</p><a class="btn primary" href="/book/${encodeURIComponent(KEY)}">Book a new time</a>`;
      if (picking) return `<h1>Pick a new time</h1><p class="muted" style="margin:6px 0 14px">Now: ${esc(when)}</p>${bookingBody()}<div class="row" style="margin-top:14px"><button class="btn ghost" data-act="bk.keep">Keep my time</button></div>`;
      return `<h1>Your booking</h1><p style="margin:10px 0 16px"><b>${esc(mine.title)}</b><br>${esc(when)}<br>${esc(mine.location || '')}</p><div class="row"><button class="btn primary" data-act="bk.pick">Pick a new time</button><button class="btn danger" data-act="bk.cancelAsk">Cancel this booking</button></div>`;
    };
    render = () => {
      document.title = 'Book with ' + S.settings.studio.name;
      const body = S.missing ? empty('This link is not active', 'Ask the studio for a new link.') : BK.done ? `<h1>${BK.done.moved ? 'Your booking was moved' : 'You are booked'}</h1><div style="margin-top:12px">${bookedBody().replace(/<button[^>]*data-act="modal.close"[^>]*>[^<]*<\/button>/, '')}</div><p class="small muted" style="margin-top:10px">${(S.settings.email || {}).on ? 'A confirmation is on its way to your email.' : 'Add it to your calendar now, so you have it.'}</p>` : mine ? mineBody() : `<h1>Book a time</h1><div style="margin-top:12px">${bookingBody()}</div>`;
      const chosen = EMBED ? bookEm(bookLook(bkTypeNow()), SITE) : bookLook(bkTypeNow()), solid = chosen.bg || chosen.card || chosen.fill || chosen.site; if (solid) tell({ crmBookLook: { bg: solid, text: chosen.text || bkInk(solid) } });
      // A frame is only see-through when it and the page around it agree on light or dark, whatever the studio's own theme is.
      if (EMBED) document.documentElement.style.colorScheme = chosen.ebg === 'clear' ? 'light' : ''; if (!EMBED) document.body.style.background = chosen.bg || '';
      content().innerHTML = bookFrame((S.settings.studio || {}).book || {}, { embed: EMBED, site: SITE, plain: !(S.missing || BK.done || mine), body: S.missing || BK.done || mine ? body : bookingBody(), head: head(), foot: foot() }, document.body); sized();
    };
    openBooking = () => { if (!OPS.length) render(); };   // while a booking is on its way to the server, wait for the answer before showing it
    ACT['bk.pick'] = () => { picking = true; Object.assign(BK, { type: mine.typeId, only: true, move: mine.id, date: null, month: '', done: null, pick: null, form: false }); render(); };
    ACT['bk.keep'] = () => { picking = false; BK.move = null; render(); };
    ACT['bk.cancelAsk'] = () => openModal('Cancel this booking?', `<p>Your time will be given up. You can book a new one any time.</p><div class="modal-foot"><button class="btn" data-act="modal.close">Keep my booking</button><button class="btn danger" data-act="bk.cancel">Cancel my booking</button></div>`, { noFocus: true });
    ACT['bk.cancel'] = async () => { closeModal(); try { const r = await pub('POST', url, { change: CHANGE, action: 'cancel' }); S = r.state; mine = S.mine || mine; if (r.error) toast(r.error, 'bad'); else toast('Your booking is cancelled'); } catch (e) { toast(e.message, 'bad'); } render(); };
    bookAppt = (type, date, slot, who) => { OPS.push({ typeId: type.id, type: TYPE, date, slot, name: who.name, email: who.email, notes: who.notes || '', answers: who.answers || [], tracking: who.tracking || {}, web: WEB, tz: who.tz || '' }); return { start: `${date}T${hmStr(slot)}`, end: `${date}T${hmStr(slot + type.duration)}` }; };
    moveAppt = (a, date, slot) => { const t = S.settings.sessionTypes.find(x => x.id === a.typeId); OPS.push({ change: CHANGE, action: 'move', date, slot, tz: bkTz() }); return Object.assign(a, { start: `${date}T${hmStr(slot)}`, end: `${date}T${hmStr(slot + (t ? t.duration : 30))}` }); };
    commit = async () => {
      const op = OPS.pop(); OPS.length = 0; if (!op) return render(); if (BK.busy) return;   // a second tap while the first is on its way does nothing
      const done = BK.done; BK.done = null; BK.busy = true; closeModal(); { const b = document.querySelector('.bk-send'); if (b) { b.disabled = true; b.textContent = 'One moment…'; } }
      try {
        const r = await pub('POST', url, op); S = r.state; if (S.mine) mine = S.mine;
        if (r.error) { toast(r.error, 'bad'); const t = S.settings.sessionTypes.find(x => x.id === BK.type), l = t && BK.date ? bkOpen(t).get(BK.date) : null; if (!l || !l.some(x => x.ds === op.date && x.m === op.slot)) { BK.pick = null; BK.form = false; } else BK.form = true; if (!l) BK.date = null; }
        else { clearBad(); BK.cal = r.cal || ''; BK.done = done; picking = false; BK.move = null; tell({ crmBooked: true }); const go = done && done.type && /^https?:\/\//i.test(done.type.redirect || '') ? done.type.redirect : ''; if (go) { BK.busy = false; render(); return setTimeout(() => { if (EMBED) tell({ crmBookRedirect: go }); else location.href = go; }, 900); } }
      } catch (e) { toast(e.message, 'bad'); }
      BK.busy = false; render();
    };
    window.addEventListener('resize', sized);
    pub('GET', api).then(r => { S = r.state; loadedAt = Date.now(); mine = S.mine || null; reset(); render(); }).catch(fail);
  }
})();
