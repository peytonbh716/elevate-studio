'use strict';
/* The client's gallery page (/g/<link>). No login is read here and no code a studio typed runs here.
   It talks only to this gallery's own addresses. */
(function () {
  const T = decodeURIComponent(location.pathname.split('/')[2] || ''), API = '/api/public/gallery/' + encodeURIComponent(T), root = document.getElementById('g');
  let CART = [], ORD = new URLSearchParams(location.search).get('order') || '', K = '', DK = '', D = null, filt = '', cur = -1, ME = null, LISTS = [], LID = '', show = null, MYN = 0;
  const keep = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } return null; };
  try { K = sessionStorage.getItem('gk:' + T) || ''; DK = sessionStorage.getItem('gd:' + T) || ''; } catch (e) { K = ''; }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const q = extra => { const p = new URLSearchParams(extra || {}); if (K) p.set('k', K); if (DK) p.set('d', DK); const s = p.toString(); return s ? '?' + s : ''; };
  const src = (it, v, extra) => API + '/i/' + it.id + '/' + v + q(it.rev ? Object.assign({ r: it.rev }, extra) : extra);
  const post = (path, body) => fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ k: K }, ME ? { email: ME.email } : {}, body || {})) }).then(r => r.json().then(j => { if (!r.ok) throw new Error(j.error || 'That did not work. Try again.'); return j; }));
  const size = n => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? Math.round(n / 1e6) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB');
  const HEART = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.500 3 19.58 3 22 5.42 22 8.500c0 3.780-3.400 6.860-8.550 11.540L12 21.350z"/></svg>';
  const toast = t => { const el = document.createElement('div'); el.className = 'g-toast'; el.setAttribute('role', 'status'); el.textContent = t; document.body.appendChild(el); setTimeout(() => el.remove(), 3000); };
  function look(st, dz) {
    let light = /light|editorial|trail/.test(st.look || '') && !/-dark$/.test(st.look || ''); const b = st.brand || {}, ok = c => /^#[0-9a-f]{6}$/i.test(c || ''), r = document.documentElement, lum = c => { const n = parseInt(c.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
    const forced = dz && dz.tone !== 'auto';
    if (!forced && ok(b.bg)) { light = lum(b.bg) > 0.55; r.style.setProperty('--bg', b.bg); } if (forced) light = dz.tone === 'light';
    if (light) r.setAttribute('data-light', ''); else r.removeAttribute('data-light');
    if (!forced && ok(b.ink)) r.style.setProperty('--ink', b.ink);
    if (ok(b.accent)) { r.style.setProperty('--accent', b.accent); r.style.setProperty('--on-accent', lum(b.accent) > 0.6 ? '#111' : '#fff'); }
    if (dz) { r.setAttribute('data-layout', dz.layout); r.setAttribute('data-cover', dz.cover); r.setAttribute('data-font', dz.font); }
  }
  // Only a press that began outside closes a pop-up, never the end of highlighting text inside it.
  const outside = (d, shut) => { let on = false; d.addEventListener('pointerdown', e => { on = e.target === d; }); d.addEventListener('click', e => { if ((e.target === d && on) || e.target.closest('[data-x]')) shut(); }); };
  /* A small pop-up with one form, used for the email, a new list and the note sent with a selection. */
  function ask(title, text, fields, button, onOk) {
    const old = document.querySelector('.g-dlg'); if (old) old.remove();   // one pop-up at a time
    const d = document.createElement('div'); d.className = 'g-dlg'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', title);
    d.innerHTML = '<form><h2>' + esc(title) + '</h2>' + (text ? '<p>' + esc(text) + '</p>' : '') + fields.map(f => f.area ? '<textarea name="' + f.name + '" rows="3" aria-label="' + esc(f.label) + '" placeholder="' + esc(f.label) + '"></textarea>' : '<input name="' + f.name + '" type="' + (f.type || 'text') + '" aria-label="' + esc(f.label) + '" placeholder="' + esc(f.label) + '"' + (f.req ? ' required' : '') + (f.auto ? ' autocomplete="' + f.auto + '"' : '') + ' maxlength="' + (f.max || 120) + '">').join('') + '<div class="g-err" role="alert"></div><div class="g-dlg-foot"><button type="button" class="g-pill" data-x>Cancel</button><button class="g-pill go">' + esc(button) + '</button></div></form>';
    document.body.appendChild(d); const first = d.querySelector('input,textarea'); if (first) first.focus();
    outside(d, () => d.remove());
    d.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const v = {}; new FormData(e.target).forEach((x, k) => { v[k] = String(x).trim(); }); Promise.resolve(onOk(v)).then(() => d.remove()).catch(x => { d.querySelector('.g-err').textContent = x.message; }); });
  }
  /* The store: a cart kept in this browser, and a checkout where the server works out every price. */
  const prod = id => D.store.products.find(p => p.id === id), itemOf = id => D.items.find(i => i.id === id), cash = c => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: (D.store.currency || 'usd').toUpperCase() }).format(c / 100); } catch (e) { return '$' + (c / 100).toFixed(2); } };
  // Said before they pay, because the payment page only offers these countries. Nothing for a cart of downloads.
  let TO = '', CODE = null; const land = (() => { let nm = null; try { nm = new Intl.DisplayNames(undefined, { type: 'region' }); } catch (e) { /* codes */ } return c => (nm ? nm.of(c) : c) || c; })();
  const posted = () => CART.some(l => /^(print|other)$/.test((prod(l.productId) || {}).kind)), lands = () => D.store.ship.map(c => [c, land(c)]).sort((a, b) => a[1].localeCompare(b[1]));
  const landSel = (v, name) => '<select name="' + name + '" required aria-label="Country to ship to"><option value="">Choose a country</option>' + lands().map(x => '<option value="' + x[0] + '"' + (x[0] === v ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</select>';
  const toNow = () => { const s = D.store.ship; if (s.length === 1) return s[0]; if (!TO) { let r = ''; try { r = new Intl.Locale(navigator.language).region || ''; } catch (e) { /* none */ } if (s.includes(r)) TO = r; } return s.includes(TO) ? TO : ''; };
  const postNow = () => { const p = D.store.post, t = toNow(); return !p || !posted() ? 0 : !t ? null : t === p.home ? p.in : p.out; };
  const shipRow = () => { const c = postNow(); return '<span>Shipping' + (D.store.ship.length === 1 ? ' to ' + esc(land(D.store.ship[0])) : '') + '</span><b>' + (c == null ? 'Choose a country' : c ? cash(c) : 'Free') + '</b>'; };
  const shipLine = () => { const s = D.store.ship; if (!s || !posted()) return ''; if (D.store.post) return (s.length > 1 ? '<label class="g-to"><span>Ship to</span>' + landSel(toNow(), 'to') + '</label>' : '') + '<p class="g-total" id="g-post">' + shipRow() + '</p>'; const l = D.store.any ? [] : lands().map(x => x[1]);
    return D.store.any ? '<p class="g-ship">Prints are shipped anywhere.</p>' : l.length < 5 ? '<p class="g-ship">Prints are shipped to ' + esc(l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0]) + '.</p>' : '<details class="g-ship"><summary>Prints are shipped to ' + l.length + ' countries</summary>' + esc(l.join(', ')) + '</details>'; };
  // A code paid for all of it, so there is no payment page to ask where it goes.
  function address(to, err, was) {
    const v = was || { name: (ME || {}).name || '', country: to || toNow() }, f = (n, l, auto, req) => '<input name="' + n + '" aria-label="' + l + '" placeholder="' + l + '" autocomplete="' + auto + '" maxlength="120" value="' + esc(v[n] || '') + '"' + (req ? ' required' : '') + '>';
    const d = sheet('Where should we send it?', '<p>Your code covers this order, so there is nothing to pay.</p><form id="g-addr">' + f('name', 'Full name', 'name', 1) + f('line1', 'Street address', 'address-line1', 1) + f('line2', 'Apartment or unit (optional)', 'address-line2') + f('city', 'City', 'address-level2', 1) + f('state', 'State or region', 'address-level1') + f('zip', 'ZIP or postal code', 'postal-code') + (to || D.store.ship.length === 1 ? '<p>' + esc(land(to || D.store.ship[0])) + '</p>' : landSel(v.country, 'country')) + '<div class="g-err" role="alert">' + esc(err || '') + '</div><div class="g-dlg-foot"><button type="button" class="g-pill" data-back>Back</button><button class="g-pill go">Place order</button></div></form>');
    d.querySelector('[data-back]').addEventListener('click', () => cart()); d.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const a = {}; new FormData(e.target).forEach((x, k) => { a[k] = String(x).trim(); }); if (!a.country) a.country = to || D.store.ship[0]; const b = e.target.querySelector('.go'); b.disabled = true; buyNow(a).catch(x => address(to, x.message, a)); });
  }
  const buyNow = addr => post('/order', { lines: CART, code: CODE || '', name: ME.name, to: toNow(), addr }).then(j => { if (j.address) return address(j.to, j.error, addr); if (j.url) { location.href = j.url; return; } CART = []; CODE = null; keep('gc:' + T, CART); ORD = j.order; order(); });
  const cartN = () => CART.reduce((n, l) => n + (l.qty || 1), 0), cartSum = () => CART.reduce((n, l) => n + (prod(l.productId) ? prod(l.productId).cents * (l.qty || 1) : 0), 0);
  const cartSave = () => { CART = CART.filter(l => D.store && prod(l.productId) && (!l.itemId || itemOf(l.itemId))); keep('gc:' + T, CART); if (ME) post('/cart', { n: cartN() }).catch(() => { }); };
  const sheet = (title, html) => { const old = document.querySelector('.g-dlg'); if (old) old.remove(); const d = document.createElement('div'); d.className = 'g-dlg'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', title); d.innerHTML = '<div class="g-sheet"><h2>' + esc(title) + '</h2>' + html + '</div>'; document.body.appendChild(d); outside(d, () => d.remove()); return d; };
  function buy(it) {
    const ps = D.store.products.filter(p => p.kind === 'print' || p.kind === 'digital'), d = sheet('Buy this photo', '<form id="g-buy">' + ps.map((p, i) => '<label class="g-opt"><input type="radio" name="p" value="' + p.id + '"' + (i ? '' : ' checked') + '><span><b>' + esc(p.name) + '</b>' + (p.desc ? '<small>' + esc(p.desc) + '</small>' : '') + '</span><span>' + esc(p.price) + '</span></label>').join('') + '<label class="g-qty">How many <input type="number" name="qty" min="1" max="20" value="1" aria-label="How many"></label><div class="g-dlg-foot"><button type="button" class="g-pill" data-x>Cancel</button><button class="g-pill go">Add to cart</button></div></form>');
    d.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const f = e.target, p = prod(f.p.value), had = CART.find(l => l.productId === p.id && l.itemId === it.id), qty = p.kind === 'print' ? Math.max(1, Math.min(20, Number(f.qty.value) || 1)) : 1; if (had) had.qty = p.kind === 'print' ? Math.min(20, had.qty + qty) : 1; else CART.push({ productId: p.id, itemId: it.id, qty }); cartSave(); d.remove(); if (cur >= 0) view(cur); toast('Added to your cart'); });
  }
  function cart(err) {
    const extra = D.store.products.filter(p => (p.kind === 'digital-all' || p.kind === 'other') && !CART.some(l => l.productId === p.id));
    const d = sheet('Your cart', (CART.length ? '<div class="g-lines">' + CART.map((l, i) => { const p = prod(l.productId), it = l.itemId ? itemOf(l.itemId) : null; return '<div class="g-line">' + (it ? '<img alt="" src="' + src(it, 't') + '">' : '<span class="g-noimg"></span>') + '<span><b>' + esc(p.name) + '</b><small>' + (it ? esc(it.name) : p.kind === 'digital-all' ? 'Every photo in this gallery' : '') + (l.qty > 1 ? ' · ' + l.qty + ' of them' : '') + '</small></span><span>' + cash(p.cents * (l.qty || 1)) + '</span><button class="g-pill" data-rm="' + i + '" aria-label="Remove ' + esc(p.name) + '">Remove</button></div>'; }).join('') + '</div>' : '<p>Your cart is empty. Open a photo and choose Buy.</p>') +
      extra.map(p => '<button class="g-pill g-add" data-add="' + p.id + '">Add: ' + esc(p.name) + ' · ' + esc(p.price) + '</button>').join('') +
      (CART.length ? '<form id="g-pay"><input name="code" aria-label="Coupon or gift card code" placeholder="Coupon or gift card code" maxlength="30" autocomplete="off"' + ' value="' + esc(CODE != null ? CODE : (D.store.promo && D.store.promo.code) || '') + '">' + shipLine() + '<p class="g-total"><span>Total before any code</span><b id="g-sum">' + cash(cartSum() + (postNow() || 0)) + '</b></p><div class="g-err" role="alert">' + esc(err || '') + '</div><div class="g-dlg-foot"><button type="button" class="g-pill" data-x>Keep looking</button><button class="g-pill go">Check out</button></div></form>' : '<div class="g-dlg-foot"><button type="button" class="g-pill" data-x>Close</button></div>'));
    d.addEventListener('click', e => { const r = e.target.closest('[data-rm]'), a = e.target.closest('[data-add]'); if (r || a) { const c = d.querySelector('[name=code]'); if (c) CODE = c.value; } if (r) { CART.splice(Number(r.dataset.rm), 1); cartSave(); cart(); draw(); } if (a) { CART.push({ productId: a.dataset.add, itemId: '', qty: 1 }); cartSave(); cart(); draw(); } });
    const f = d.querySelector('#g-pay'); if (f) f.addEventListener('submit', e => { e.preventDefault(); CODE = f.code.value.trim(); needMe(() => buyNow().catch(x => cart(x.message))); });
    if (f && f.to) f.to.addEventListener('change', () => { TO = f.to.value; d.querySelector('#g-post').innerHTML = shipRow(); d.querySelector('#g-sum').textContent = cash(cartSum() + (postNow() || 0)); });
  }
  // After paying (or when coming back to an order's link): what was bought, and the downloads that came with it.
  function order(session) {
    const go = () => fetch(API + '/order/' + encodeURIComponent(ORD) + q()).then(r => r.json().then(j => { if (!r.ok) throw new Error(j.error || 'That order was not found.'); return j; })).then(o => {
      const paid = o.status === 'paid' || o.status === 'fulfilled', all = o.lines.some(l => l.kind === 'digital-all');
      if (o.lines.some(l => l.kind === 'film')) { ORD = ''; try { history.replaceState(null, '', location.pathname); } catch (x) { /* fine */ } toast(paid ? 'Unlocked. Thank you.' : 'That payment did not go through. You were not charged.'); return paid ? load(false) : null; }
      if (paid && CART.length) { CART = []; cartSave(); draw(); }
      sheet(paid ? 'Thank you. Your order is paid.' : 'This order has not been paid', '<div class="g-lines">' + o.lines.map(l => '<div class="g-line"><span class="g-noimg"></span><span><b>' + esc(l.name) + '</b><small>' + esc(l.itemName || (l.kind === 'digital-all' ? 'Every photo in this gallery' : '')) + (l.qty > 1 ? ' · ' + l.qty + ' of them' : '') + '</small></span><span>' + esc(l.price) + '</span>' + (paid && l.kind === 'digital' && itemOf(l.itemId) ? '<a class="g-pill go" href="' + src(itemOf(l.itemId), 'o', { dl: '1', o: ORD }) + '">Download</a>' : '') + '</div>').join('') + '</div>' + (o.post ? '<p class="g-total"><span>Shipping</span><b>' + esc(o.post) + '</b></p>' : '') + (o.discount ? '<p class="g-total"><span>Discount (' + esc(o.code) + ')</span><b>-' + esc(o.discount) + '</b></p>' : '') + '<p class="g-total"><span>Total</span><b>' + esc(o.total) + '</b></p>' + (paid && all ? '<a class="g-pill go g-add" href="' + API + '/zip' + q({ o: ORD }) + '">Download every photo</a>' : '') + (paid ? '<p>A copy of this was emailed to you. Prints and other products are sent to you by ' + esc(D.studio.name).replace(/\.$/, '') + '.</p>' : '') + '<div class="g-dlg-foot"><button class="g-pill" data-x>Close</button></div>');
    }).catch(x => toast(x.message));
    return session ? post('/order/confirm', { session }).catch(() => { }).then(go) : go();
  }
  const list = () => LISTS.find(l => l.id === LID) || LISTS[0] || null, inList = it => { const l = list(); return !!l && l.items.includes(it.id); };
  const signIn = v => post('/visitor', { email: v.email, name: v.name || '' }).then(j => { ME = { email: v.email.toLowerCase(), name: v.name || '' }; keep('gv:' + T, ME); LISTS = j.lists; if (!list()) LID = ''; LID = (list() || {}).id || ''; });
  // Making a favorite list needs an email, asked for once, so the list can be found again and sent to the studio.
  const needMe = then => { if (ME) return then(); ask(D.proof ? 'Who is this from?' : 'Save your favorites', D.proof ? 'Enter your name and email so ' + D.studio.name + ' knows who wrote each note.' : 'Enter your email so your favorites are kept and you can find them again on any device.', [{ name: 'name', label: 'Your name', auto: 'name' }, { name: 'email', label: 'Email', type: 'email', req: 1, auto: 'email', max: 254 }], 'Continue', v => signIn(v).then(then)); };
  function load(first) {
    return fetch(API + q(first ? { seen: '1' } : {})).then(r => r.json().then(j => ({ ok: r.ok, status: r.status, j }))).then(x => {
      if (!x.ok) { root.innerHTML = '<div class="g-lock"><h1>' + (x.status === 410 ? 'This gallery has closed' : 'This gallery is not available') + '</h1><p>' + esc(x.j.error || '') + '</p></div>'; return; }
      look(x.j.studio || {}, x.j.design); if (x.j.locked) return lock(x.j); D = x.j; document.title = D.name + ' · ' + D.studio.name;
      const saved = keep('gv:' + T); if (saved && saved.email) return signIn(saved).catch(() => { ME = null; }).then(gate); return gate();
    }).catch(() => { root.innerHTML = '<p class="g-wait">This gallery could not be loaded. Check your connection and try again.</p>'; });
  }
  // When the studio asks for it, a visitor gives an email before the photos show.
  let opened = false;
  const ready = () => { if (D.store) { CART = keep('gc:' + T) || []; if (!Array.isArray(CART)) CART = []; if (!ORD) cartSave(); } draw(); if (ORD && !opened) { opened = true; const paid = new URLSearchParams(location.search).get('paid'); order(/^cs_/.test(paid || '') ? paid : ''); } };
  function gate() {
    if (!D.askEmail || ME) return ready();
    root.innerHTML = '<form class="g-lock"><p class="g-studio">' + esc(D.studio.name) + '</p><h1>' + esc(D.name) + '</h1><p>Enter your email to see the photos.</p><input name="name" aria-label="Your name" placeholder="Your name" autocomplete="name" maxlength="80"><input type="email" name="email" id="g-email" aria-label="Email" placeholder="Email" autocomplete="email" required maxlength="254"><button>See the photos</button><div class="g-err" role="alert"></div></form>';
    root.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const f = e.target; signIn({ email: f.email.value.trim(), name: f.name.value.trim() }).then(ready).catch(x => { root.querySelector('.g-err').textContent = x.message; }); });
  }
  function lock(j) {
    document.title = j.name; root.innerHTML = '<form class="g-lock"><p class="g-studio">' + esc(j.studio.name) + '</p><h1>' + esc(j.name) + '</h1><p>Enter the password to open this gallery.</p><input type="password" id="g-pw" autocomplete="off" aria-label="Password" placeholder="Password" required><button>Open gallery</button><div class="g-err" role="alert"></div></form>';
    root.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const err = root.querySelector('.g-err');
      fetch(API + '/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: document.getElementById('g-pw').value }) }).then(r => r.json().then(j2 => { if (!r.ok) throw new Error(j2.error || 'That did not work.'); K = j2.k; try { sessionStorage.setItem('gk:' + T, K); } catch (x) { /* private mode */ } return load(true); })).catch(x => { err.textContent = x.message; }); });
  }
  // The order on the page: each section in turn, then anything outside a section. Stepping through photos follows it.
  const rank = it => { const i = D.sections.findIndex(s => s.id === it.sec); return i < 0 ? D.sections.length : i; };
  const apart = it => !!PF && it.kind === 'video';   // a film that has its own place on the page is not among the photos too
  const shown = () => D.items.filter(it => !apart(it) && (filt === 'fav' ? inList(it) : !filt || it.sec === filt)).map((it, i) => [rank(it), i, it]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
  // What this client may take: the original, a web-size copy of a photo, or nothing.
  const dlUrl = it => (D.downloads === 'full' || (D.downloads === 'web' && it.kind !== 'photo') ? src(it, 'o', { dl: '1' }) : D.downloads === 'web' ? src(it, 'm', { dl: '1' }) : '');
  /* On a phone the standard layout (rows) stands in two columns, every photo whole. Each photo goes under the shorter column, so the
     order still reads from the top. The computer keeps its rows, and the other layouts have their own phone rules in gallery.css. */
  const PHONE = window.matchMedia ? matchMedia('(max-width:640px)') : null;
  const twoCols = () => !!PHONE && PHONE.matches && (((PG || document.documentElement).getAttribute('data-layout') || 'rows') === 'rows');
  function gridOf(items) {
    if (!twoCols() || items.length < 2) return '<div class="g-grid' + (twoCols() ? ' two' : '') + '">' + items.map(tile).join('') + '</div>';
    const col = ['', ''], h = [0, 0]; items.forEach(it => { const k = h[1] < h[0] ? 1 : 0; col[k] += tile(it); h[k] += it.w && it.h ? it.h / it.w : 0.67; });
    return '<div class="g-grid two"><div>' + col[0] + '</div><div>' + col[1] + '</div></div>';
  }
  function tile(it) {
    const ar = it.w && it.h ? it.w / it.h : 1.5, w = Math.round(240 * ar), plain = it.kind !== 'photo' && !(it.w && it.h), on = inList(it), nn = D.proof ? D.notes.filter(n => n.item === it.id).length : 0;
    return '<div class="g-it' + (plain ? ' plain' : '') + (ar < 1 ? ' pt' : ' ls') + '" style="--ar:' + ar.toFixed(3) + ';width:' + w + 'px;flex-grow:' + Math.round(ar * 100) + '" data-id="' + it.id + '"><button class="g-open" aria-label="Open ' + esc(it.name) + '">' +
      (plain ? '<span class="g-film">' + esc(it.name) + (it.size ? '<small>' + size(it.size) + '</small>' : '') + '</span>' : '<img loading="lazy" alt="" src="' + src(it, 't') + '">') + (it.kind === 'video' ? '<span class="play">Film</span>' : it.kind === 'file' ? '<span class="play">File</span>' : '') +
      '</button>' + (D.proof ? (nn ? '<span class="play notes">' + nn + (nn === 1 ? ' note' : ' notes') + '</span>' : '') : it.kind === 'file' ? '' : '<button class="heart' + (on ? ' on' : '') + '" aria-pressed="' + on + '" aria-label="Favorite">' + HEART + '</button>') + '</div>';
  }
  /* A gallery of films (no photos) is a different page: one film open in a player, the others under it.
     A film the client has not paid for shows its thumbnail and price, and plays only after payment. */
  let NOW = '', PF = null, FSIG = '';
  const LOCK = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M17 9V7a5 5 0 0 0-10 0v2H5v12h14V9zm-8-2a3 3 0 0 1 6 0v2H9z"/></svg>';
  const allFilms = () => D.items.some(i => i.kind === 'video') && !D.items.some(i => i.kind === 'photo');
  const filmMode = () => allFilms() || !!PF, PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5.200v13.600a.7.700 0 0 0 1.070.590l10.700-6.800a.7.700 0 0 0 0-1.180L9.070 4.610A.7.700 0 0 0 8 5.200z"/></svg>';
  /* A film to review: the client watches, and each comment is pinned to the moment on screen when they wrote it. */
  const filmReview = () => !!D.proof && allFilms(), clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  function reviewHtml(f) {
    const ns = D.notes.filter(n => n.item === f.id).sort((a, b) => (a.t < 0 ? 1e9 : a.t) - (b.t < 0 ? 1e9 : b.t)), day = t => new Date(t).toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
    return (D.approved ? '<p class="g-sent">Approved by ' + esc(D.approved.name) + ' on ' + esc(day(D.approved.at)) + '</p>' :
      '<form class="gf-note" data-fnote="' + f.id + '"><label for="gf-text">Comment at <b id="gf-at">0:00</b></label><textarea id="gf-text" rows="2" maxlength="600" placeholder="What should change at this moment?" required></textarea>' +
      '<div class="gf-note-row"><button class="g-pill go">Add comment</button>' + (MYN ? '<button type="button" class="g-pill" data-a="sendnotes">Send my comments (' + MYN + ')</button>' : '') + '<button type="button" class="g-pill" data-a="approve">Approve film</button></div></form>') +
      (ns.length ? '<ol class="gf-notes">' + ns.map(n => '<li>' + (n.t >= 0 ? '<button class="gf-t" data-a="seek" data-t="' + n.t + '" aria-label="Go to ' + clock(n.t) + '">' + clock(n.t) + '</button>' : '<span class="gf-t none"></span>') + '<span><b>' + esc(n.who) + '</b> ' + esc(n.text) + '</span></li>').join('') + '</ol>' : (D.approved ? '' : '<p class="gf-hint">Press play. When something should change, pause and write it here. Your comment remembers the moment.</p>'));
  }
  function reviewWire() {
    const v = document.getElementById('gf-video'), tx = document.getElementById('gf-text'); if (!v) return;
    const tick = () => { const el = document.getElementById('gf-at'); if (el) el.textContent = clock(v.currentTime || 0); };
    if (!v.dataset.wired) { v.dataset.wired = '1'; v.addEventListener('timeupdate', tick); v.addEventListener('seeked', tick); } tick();
    if (tx) tx.addEventListener('focus', () => { try { v.pause(); } catch (x) { /* not playing */ } });
  }
  // Redraw only the comments, so the film keeps its place.
  function reviewRefresh(f) { const box = document.getElementById('gf-review'); if (!box) return; box.innerHTML = reviewHtml(f); reviewWire(); }
  const filmName = f => f.title || f.name.replace(/\.[^.]+$/, '');
  const filmPrice = f => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: D.studio.currency || 'USD' }).format(f.cents / 100).replace(/[.,]00$/, ''); } catch (x) { return '$' + (f.cents / 100); } };
  function drawFilms() {
    const films = D.items.filter(i => i.kind === 'video'), files = D.items.filter(i => i.kind === 'file'), open = films.filter(f => !f.locked), main = open.find(f => f.id === D.design.main) || open[0] || null;
    if (!open.some(f => f.id === NOW)) NOW = main ? main.id : ''; const now = films.find(f => f.id === NOW), rest = films.filter(f => f.id !== NOW), pic = (f, v) => (f.w && f.h ? src(f, v) : ''), dl = f => (f.locked ? '' : dlUrl(f));
    dress(); const sig = JSON.stringify([NOW, films.map(f => [f.id, f.locked, f.w]), DK, D.approved, PF ? '' : Math.random()]); if (PF && sig === FSIG && PF.firstChild) return; FSIG = sig;   // the films stay as they are while photos are marked, so one that is playing keeps playing
    const more = PF ? PF.dataset.more || 'More films' : 'More films', putF = (top, inside, end) => { if (PF) PF.innerHTML = inside; else put(top, inside, end); };
    putF('<header class="g-hero plain gf-head"><div><p class="g-studio">' + esc(D.studio.name) + '</p><h1 class="g-title">' + esc(D.name) + '</h1>' + (D.expires ? '<p class="g-sub">Open until ' + esc(new Date(D.expires + 'T12:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })) + '</p>' : '') + '</div></header>',
      (now ? '<section class="gf-main"><div class="gf-player">' + (PF && PF.dataset.frame === 'glow' && pic(now, 't') ? '<img class="gf-glow" alt="" src="' + pic(now, 't') + '">' : '') + '<video id="gf-video" controls playsinline preload="metadata"' + (pic(now, 'm') ? ' poster="' + (PF && now.later && root.querySelector('[data-quiet]') ? src(now, 's3') : pic(now, 'm')) + '"' : '') + ' src="' + src(now, 'o', { play: '1' }) + '"></video><button type="button" class="gf-big" data-a="playnow" aria-label="Play ' + esc(filmName(now)) + '">' + PLAY + '</button></div><div class="gf-now"><h2>' + esc(filmName(now)) + '</h2>' + (dl(now) ? '<a class="g-pill" data-dl href="' + dl(now) + '">Download</a>' : '') + '</div>' + (filmReview() ? '<div class="gf-review" id="gf-review">' + reviewHtml(now) + '</div>' : '') + '</section>' : '<p class="g-empty">' + (films.length ? 'Unlock a film below to watch it.' : 'Your films will show here.') + '</p>') +
      (rest.length ? '<section class="gf-more"><h2>' + (now ? esc(more) : 'Films') + '</h2><div class="gf-grid">' + rest.map(f => '<div class="gf-card' + (f.locked ? ' locked' : '') + '" data-id="' + f.id + '"><button class="gf-th" data-a="' + (f.locked ? 'unlock' : 'film') + '" aria-label="' + (f.locked ? 'Unlock ' : 'Watch ') + esc(filmName(f)) + '">' + (pic(f, 't') ? '<img loading="lazy" alt="" src="' + pic(f, 't') + '">' : '<span class="gf-blank"></span>') + (f.locked ? '<span class="gf-lock">' + LOCK + 'Locked</span>' : '<span class="gf-play" aria-hidden="true"></span>') + '</button><div class="gf-meta"><b>' + esc(filmName(f)) + '</b>' +
        (f.locked ? (f.buy ? '<a class="g-pill go" href="' + esc(f.buy) + '" target="_blank" rel="noopener">Get it for ' + esc(filmPrice(f)) + '</a>' : D.studio.pays ? '<button class="g-pill go" data-a="unlock">Unlock for ' + esc(filmPrice(f)) + '</button>' : '<span class="gf-ask">Ask ' + esc(D.studio.name) + ' to unlock this film.</span>') : '<span class="gf-acts"><button class="g-pill" data-a="film">Watch</button>' + (dl(f) ? '<a class="g-pill" data-dl href="' + dl(f) + '">Download</a>' : '') + '</span>') + '</div></div>').join('') + '</div></section>' : '') +
      (files.length && allFilms() ? '<section class="gf-more gf-docs"><h2>Files</h2><div class="gf-files">' + files.map(f => '<div class="gf-file"><span><b>' + esc(f.name) + '</b><small>' + size(f.size) + '</small></span>' + (dlUrl(f) ? '<a class="g-pill" data-dl href="' + dlUrl(f) + '">Download</a>' : '') + '</div>').join('') + '</div></section>' : ''), '<footer class="g-foot">' + esc(D.studio.name) + '</footer>');
    if (filmReview()) reviewWire();
    const v = document.getElementById('gf-video'), big = v && v.parentNode.querySelector('.gf-big'); if (big) { const see = () => { big.hidden = !v.paused || v.currentTime > 0.5; if (!v.paused) quietStop(); }; ['play', 'playing', 'seeked', 'ended'].forEach(k => v.addEventListener(k, see)); }
  }
  function unlock(f) {
    if (f.buy) { window.open(f.buy, '_blank', 'noopener'); return; }   // the studio takes this payment on a page of its own
    const go = v => post('/film', Object.assign({ item: f.id }, v ? { email: v.email, name: v.name || '' } : { name: ME.name || '' })).then(j => { if (j.url) { location.href = j.url; return; } return load(false); });
    if (ME) return go().catch(x => toast(x.message));
    ask('Unlock ' + filmName(f), 'It is ' + filmPrice(f) + '. Enter your email for the receipt, then pay by card on the next page.', [{ name: 'name', label: 'Your name', auto: 'name' }, { name: 'email', label: 'Email', type: 'email', req: 1, auto: 'email', max: 254 }], 'Continue to payment', go);
  }
  /* A gallery with a design of its own (made in the builder). The server sends the finished page round a gap for the photos; this puts it
     in place once, and from then on only the photos are drawn again. Its buttons work through links such as #g-download. */
  let PG = null;
  function dress() {
    const p = D.page; if (!p || PG) return; const r = document.documentElement, st = document.createElement('div'); ['--bg', '--ink', '--accent', '--on-accent'].forEach(k => r.style.removeProperty(k)); r.setAttribute('data-t', p.t); if (p.n) r.setAttribute('data-n', ''); if (p.m) r.setAttribute('data-m', ''); r.setAttribute('data-designed', ''); st.innerHTML = p.head; [...st.children].forEach(x => document.head.appendChild(x));
    root.innerHTML = p.body; PG = document.getElementById('g-photos'); PF = document.getElementById('g-films');
    if (!PG) { PG = document.createElement('div'); PG.id = 'g-photos'; PG.setAttribute('data-layout', 'rows'); const box = document.createElement('section'); box.className = 'gphotos'; box.style.cssText = '--pg:8px;--pr:0px;--ph:280px;--pt:30px;--pb:80px;--ps:24px;--pw:1400px'; box.appendChild(PG); if (PF && !D.items.some(i => i.kind === 'photo')) box.hidden = true; const after = PF && PF.closest('section'); if (after) after.after(box); else root.appendChild(box); }
    r.removeAttribute('data-light'); setTimeout(() => { const n = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || [255, 255, 255]; r.style.colorScheme = (n[0] * 299 + n[1] * 587 + n[2] * 114) / 1000 > 140 ? 'light' : 'dark'; }, 600);
    const no = (h, off) => { if (off) root.querySelectorAll('a[href="#' + h + '"]').forEach(a => { a.style.display = 'none'; }); }; no('g-download', D.downloads === 'off'); no('g-slides', D.items.filter(i => i.kind === 'photo').length < 2); no('g-favorites', D.proof || allFilms()); const vids = D.items.filter(i => i.kind === 'video'); no('g-films', !vids.length); no('g-play', !vids.some(f => !f.locked));
    quietStart();
    const s = document.createElement('script'); s.src = '/js/site.js'; document.body.appendChild(s);
    const fit = () => root.querySelectorAll('[data-fit]').forEach(el => { const sp = el.firstElementChild; if (!sp || !el.offsetParent) return; for (let k = 1; k >= 0.3; k -= 0.05) { el.style.setProperty('--fk', k.toFixed(2)); if (sp.offsetHeight <= el.clientHeight + 3 && sp.scrollWidth <= el.clientWidth + 2) break; } });
    let w = 0; const go = () => { if (Math.abs(w - innerWidth) > 40) { w = innerWidth; fit(); } }; go(); if (document.fonts && document.fonts.ready) { setTimeout(() => document.fonts.ready.then(fit), 250); setTimeout(fit, 1500); } window.addEventListener('resize', go);
  }
  /* A design can show a film playing without sound, as its cover or inside a frame. It plays on a computer with a normal connection, only while it
     can be seen, and only a short piece near the start. Everyone else sees the still picture that is already there. */
  function quietStart() {
    const c = navigator.connection || {}; if (innerWidth < 760 || c.saveData || /2g|3g/.test(c.effectiveType || '') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    [...root.querySelectorAll('[data-quiet]')].slice(0, 2).forEach(el => { const f = D.items.find(i => i.id === el.dataset.quiet && !i.locked); if (!f) return; const v = document.createElement('video'), bg = el.tagName === 'IMG'; let from = 0;
      v.className = bg ? 'free-bg fe-quiet' : 'fe-quiet'; v.muted = true; v.playsInline = true; v.preload = 'metadata'; v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1; v.style.opacity = '0'; if (bg) v.style.objectPosition = el.style.objectPosition;
      v.addEventListener('loadedmetadata', () => { from = v.duration > 40 ? Math.min(v.duration * 0.12, 30) : 0; if (from) v.currentTime = from; }); v.addEventListener('playing', () => { v.style.opacity = '1'; }); v.addEventListener('timeupdate', () => { if (v.currentTime > from + 18 || v.currentTime >= v.duration - 0.3) v.currentTime = from; }); v.addEventListener('error', () => v.remove());
      v.src = src(f, 'o', { play: '1' }); if (bg) el.after(v); else el.appendChild(v); new IntersectionObserver(l => l.forEach(x => { if (x.isIntersecting && !v.dataset.off) v.play().catch(() => { }); else v.pause(); })).observe(v); });
  }
  const quietStop = () => root.querySelectorAll('.fe-quiet').forEach(v => { v.dataset.off = '1'; v.pause(); });
  const put = (top, inside, end) => { if (PG) PG.innerHTML = inside; else root.innerHTML = top + inside + end; };
  const barTop = () => { const b = root.querySelector('.g-bar'); return PG ? Math.round(PG.getBoundingClientRect().top + window.scrollY) : b ? b.offsetTop : 0; };
  function draw() {
    dress();
    if (filmMode()) { drawFilms(); if (allFilms()) return; }
    const photos = D.items.filter(i => i.kind === 'photo'), cover = D.design.cover === 'none' ? null : photos.find(i => i.id === D.cover) || photos[0], l = list(), favs = l ? D.items.filter(i => inList(i) && !apart(i)).length : 0, secs = D.sections.filter(s => D.items.some(i => i.sec === s.id && !apart(i)));
    const all = shown(), groups = (filt ? [{ name: '', items: all }] : secs.length ? secs.map(s => ({ name: s.name, items: all.filter(i => i.sec === s.id) })).concat([{ name: 'More', items: all.filter(i => !secs.some(s => s.id === i.sec)) }]) : [{ name: '', items: all }]).filter(g => g.items.length);
    const day = t => new Date(t).toLocaleDateString(undefined, { month: 'long', day: 'numeric' }), proofBar = !D.proof ? '' : (MYN ? '<button class="g-pill" data-a="sendnotes">Send my notes (' + MYN + ')</button>' : '') + (D.approved ? '<span class="g-sent">Approved by ' + esc(D.approved.name) + ' on ' + esc(day(D.approved.at)) + '</span>' : '<button class="g-pill go" data-a="approve">Approve album</button>');
    const zip = D.downloads !== 'off' && all.length ? '<a class="g-pill' + (D.proof ? '' : ' go') + '" id="g-all" data-dl href="' + API + '/zip' + q(filt === 'fav' ? { list: l.id, email: ME.email } : filt ? { sec: filt } : {}) + '">' + (filt === 'fav' ? 'Download this list' : filt ? 'Download this section' : 'Download all') + '</a>' : '';
    const favBar = filt === 'fav' && l ? '<div class="g-lists">' + (LISTS.length > 1 ? '<select id="g-list" aria-label="Favorite list">' + LISTS.map(x => '<option value="' + x.id + '"' + (x.id === l.id ? ' selected' : '') + '>' + esc(x.name) + ' (' + x.items.length + ')</option>').join('') + '</select>' : '<b>' + esc(l.name) + '</b>') + '<button class="g-pill" data-a="newlist">New list</button>' + (favs ? '<button class="g-pill go" data-a="send">' + (l.sent ? 'Send again' : 'Send to ' + esc(D.studio.name)) + '</button>' : '') + (l.sent ? '<span class="g-sent">Sent ' + esc(new Date(l.sent).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + '</span>' : '') + '</div>' : '';
    put('<header class="g-hero' + (cover ? '' : ' plain') + '">' + (cover ? '<img alt="" src="' + src(cover, 'm') + '">' : '') + '<div><p class="g-studio">' + esc(D.studio.name) + '</p><h1 class="g-title">' + esc(D.name) + '</h1><p class="g-sub">' + D.items.length + (D.items.length === 1 ? ' file' : ' files') + (D.expires ? ' · open until ' + esc(new Date(D.expires + 'T12:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })) : '') + '</p></div></header>',
      (D.store && D.store.promo ? '<p class="g-promo">' + esc(D.store.promo.text) + (D.store.promo.code ? ' <b>Code: ' + esc(D.store.promo.code) + '</b>' : '') + '</p>' : '') + '<nav class="g-bar" aria-label="Gallery"><button class="g-pill' + (!filt ? ' on' : '') + '" data-f="">All</button>' + secs.map(s => '<button class="g-pill' + (filt === s.id ? ' on' : '') + '" data-f="' + s.id + '">' + esc(s.name) + '</button>').join('') + (D.proof ? '' : '<button class="g-pill' + (filt === 'fav' ? ' on' : '') + '" data-f="fav">Favorites' + (favs ? ' · ' + favs : '') + '</button>') + '<span class="sp"></span>' + (D.music ? '<button class="g-pill' + (muOn() ? ' on' : '') + '" data-a="music" aria-pressed="' + muOn() + '">' + muLabel() + '</button>' : '') + (photos.length > 1 ? '<button class="g-pill" data-a="slides">Slideshow</button>' : '') + (D.store && CART.length ? '<button class="g-pill go" data-a="cart">Cart · ' + cartN() + '</button>' : '') + zip + proofBar + '</nav>' + favBar +
      (groups.length ? groups.map(g => '<section class="g-sec">' + (g.name ? '<h2>' + esc(g.name) + '</h2>' : '') + gridOf(g.items) + '</section>').join('') : '<p class="g-empty">' + (filt === 'fav' ? 'Tap the heart on a photo to add it to this list.' : 'Nothing here yet.') + '</p>'),
      '<footer class="g-foot">' + esc(D.studio.name) + '</footer>');
    root.querySelectorAll('.g-it img').forEach(im => { if (im.complete) im.classList.add('in'); else im.addEventListener('load', () => im.classList.add('in')); });
  }
  function fav(it, el) {
    needMe(() => { const l = list(), on = !l.items.includes(it.id); if (on) l.items.push(it.id); else l.items = l.items.filter(x => x !== it.id);
      post('/list/' + l.id, on ? { add: it.id } : { remove: it.id }).catch(() => toast('That favorite was not saved. Check your connection.'));
      if (cur >= 0) { const b = document.querySelector('.g-view [data-a="fav"]'); if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }
      else if (filt === 'fav' || !el || !el.isConnected) draw(); else { el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); const p = root.querySelector('[data-f="fav"]'), n = D.items.filter(i => inList(i) && !apart(i)).length; p.textContent = 'Favorites' + (n ? ' · ' + n : ''); } });
  }
  function view(i) {
    const items = shown(); if (i < 0 || i >= items.length) return; cur = i; const it = items[i], old = document.querySelector('.g-view'), d = dlUrl(it); if (old) old.remove();
    const v = document.createElement('div'); v.className = 'g-view' + (show ? ' slide' : ''); v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true'); v.setAttribute('aria-label', it.name);
    v.innerHTML = '<div class="top"><span>' + (i + 1) + ' of ' + items.length + '</span>' + (show ? '<button class="ib" data-a="pause">' + (show.paused ? 'Play' : 'Pause') + '</button>' : (D.store && it.kind === 'photo' ? '<button class="ib" data-a="buy">Buy</button>' + (CART.length ? '<button class="ib" data-a="cart">Cart · ' + cartN() + '</button>' : '') : '') + (it.kind === 'file' || D.proof ? '' : '<button class="ib' + (inList(it) ? ' on' : '') + '" data-a="fav" aria-pressed="' + inList(it) + '">' + HEART + 'Favorite</button>') + (d ? '<a class="ib" data-dl' + (it.kind === 'photo' && CAN_SAVE ? ' data-save="' + esc(it.name) + '"' : '') + ' href="' + d + '">' + (it.kind === 'photo' && CAN_SAVE ? 'Save photo' : 'Download') + '</a>' : '')) + '<button class="ib" data-a="x">Close</button></div>' +
      '<div class="g-stage">' + (it.kind === 'video' ? '<video controls playsinline preload="metadata" src="' + src(it, 'o', { play: '1' }) + '"></video>' : it.kind === 'file' ? '<div class="g-file"><b>' + esc(it.name) + '</b><span>' + size(it.size) + '</span>' + (d ? '<a class="g-pill go" data-dl href="' + d + '">Download</a>' : '<span>Downloads are turned off for this gallery.</span>') + '</div>' : '<img alt="' + esc(it.name) + '" src="' + src(it, 'm') + '">') + (!show && i > 0 ? '<button class="g-nav l" data-a="p" aria-label="Previous">‹</button>' : '') + (!show && i < items.length - 1 ? '<button class="g-nav r" data-a="n" aria-label="Next">›</button>' : '') + '</div>' +
      (D.proof && !show ? '<div class="g-notes">' + D.notes.filter(n => n.item === it.id).map(n => '<p><b>' + esc(n.who) + '</b> ' + esc(n.text) + '</p>').join('') + (D.approved ? '' : '<form data-note="' + it.id + '"><textarea rows="2" maxlength="600" aria-label="Note for this page" placeholder="A note for this page, such as: swap the left photo" required></textarea><button class="ib">Add note</button></form>') + '</div>' : '');
    if (it.kind === 'video' && MU) MU.pause();
    document.body.appendChild(v); document.body.style.overflow = 'hidden'; v.querySelector('[data-a="x"]').focus();
    let x0 = null; v.querySelector('.g-stage').addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    v.querySelector('.g-stage').addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) view(cur + (dx < 0 ? 1 : -1)); });
  }
  function shut() { const v = document.querySelector('.g-view'); if (show) { clearInterval(show.timer); show = null; } if (MU) { if (muOff) MU.pause(); else if (muGo) MU.play().catch(() => { }); } if (!v) return; v.remove(); document.body.style.overflow = ''; cur = -1; draw(); }
  // The slideshow steps through the photos on the page, one every four seconds, and starts over at the end.
  function slides() {
    const items = shown(), idx = items.map((it, i) => (it.kind === 'photo' ? i : -1)).filter(i => i >= 0); if (!idx.length) return; let n = 0;
    show = { paused: false, timer: setInterval(() => { if (show.paused) return; n = (n + 1) % idx.length; view(idx[n]); }, 4000) };
    if (D.music) { show.audio = mu(); show.audio.play().catch(() => { /* the browser may refuse sound; the slides still play */ }); } view(idx[0]);
  }
  // Music the studio added plays while the gallery is open. A browser only allows sound after a tap, so it starts on the
  // first tap anywhere, and the Music button in the bar turns it off (remembered for this visit).
  let MU = null, muGo = false, muOff = false; try { muOff = sessionStorage.getItem('gm:' + T) === 'off'; } catch (x) { /* private mode */ }
  const mu = () => { if (!MU) { MU = new Audio(API + '/music' + q()); MU.loop = true; MU.addEventListener('play', muDraw); MU.addEventListener('pause', muDraw); } return MU; };
  const muOn = () => !!MU && !MU.paused, muLabel = () => (muOn() ? 'Music on' : 'Music off');
  function muDraw() { const b = root.querySelector('[data-a="music"]'); if (b) { b.textContent = muLabel(); b.setAttribute('aria-pressed', muOn()); b.classList.toggle('on', muOn()); } }
  document.addEventListener('pointerdown', e => { if (muGo || muOff || !D || !D.music || (e.target.closest && e.target.closest('[data-a="music"]'))) return; muGo = true; mu().play().catch(() => { muGo = false; }); });
  // On a phone, "Save photo" hands the photo to the phone's own share sheet, where Save Image puts it in the camera roll.
  // A plain download on a phone lands in a Files folder most people never find.
  const CAN_SAVE = !!(navigator.canShare && navigator.share && window.File && window.matchMedia && matchMedia('(pointer: coarse)').matches);
  let saveBlob = null;
  function savePhoto(el) {
    const href = el.getAttribute('href'), name = (el.dataset.save || 'photo').replace(/[\\/:*?"<>|]+/g, '-'), plain = () => { location.href = href; };
    const share = file => navigator.share({ files: [file] }).then(() => { saveBlob = null; }, x => { if (x && x.name === 'AbortError') { saveBlob = null; return; } if (x && x.name === 'NotAllowedError' && !(saveBlob && saveBlob.asked)) { saveBlob = { href, file, asked: true }; el.textContent = 'Tap again to save'; return; } saveBlob = null; plain(); });
    if (saveBlob && saveBlob.href === href) return share(saveBlob.file);
    el.textContent = 'Getting photo…'; toast('Choose "Save Image" to add it to your photos.');
    fetch(href).then(r => { if (!r.ok) throw new Error('no'); return r.blob(); }).then(b => { const type = b.type && b.type.indexOf('image/') === 0 ? b.type : 'image/jpeg', file = new File([b], /\.[a-z0-9]{2,5}$/i.test(name) ? name : name + '.jpg', { type }); if (el.isConnected) el.textContent = 'Save photo'; if (!navigator.canShare({ files: [file] })) return plain(); return share(file); }).catch(plain);
  }
  const setPin = j => { DK = j.d; try { sessionStorage.setItem('gd:' + T, DK); } catch (x) { /* private mode */ } };
  document.addEventListener('submit', e => { const ff = e.target.closest('form[data-fnote]'); if (!ff) return; e.preventDefault();
    const v = document.getElementById('gf-video'), text = ff.querySelector('textarea').value.trim(), item = ff.dataset.fnote, t = Math.max(0, Math.floor((v && v.currentTime) || 0)), film = D.items.find(i => i.id === item); if (!text || !film) return;
    needMe(() => post('/note', { item, text, t }).then(() => { D.notes.push({ item, who: ME.name || 'You', text, t, at: new Date().toISOString() }); MYN++; reviewRefresh(film); toast('Comment added at ' + clock(t)); }).catch(x => toast(x.message))); });
  document.addEventListener('submit', e => { const f = e.target.closest('form[data-note]'); if (!f) return; e.preventDefault(); const text = f.querySelector('textarea').value.trim(), item = f.dataset.note; if (!text) return;
    needMe(() => post('/note', { item, text }).then(() => { D.notes.push({ item, who: ME.name || 'You', text, at: new Date().toISOString() }); MYN++; view(cur); }).catch(x => toast(x.message))); });
  document.addEventListener('click', e => {
    const t = e.target; let el;
    // Buttons on a design of the studio's own: download everything, favorites, slideshow, share, or down to the photos.
    if (PG && (el = t.closest('a[href^="#g-"]'))) { e.preventDefault(); const w = el.getAttribute('href').slice(3), hit = s => { const x = PG.querySelector(s); if (x) x.click(); return !!x; };
      if (w === 'download') { if (hit('#g-all')) return; const one = PF && PF.querySelector('.gf-now a[data-dl]'); if (one) return one.click(); } if (w === 'favorites' && hit('[data-f="fav"]')) return; if (w === 'slides' && hit('[data-a="slides"]')) return;
      if (w === 'share') { if (navigator.share) return void navigator.share({ title: D.name, url: location.href }).catch(() => { }); return void navigator.clipboard.writeText(location.href).then(() => toast('Link copied')).catch(() => toast(location.href)); }
      if (w === 'play') { const v = document.getElementById('gf-video'); if (v) { v.scrollIntoView({ behavior: 'smooth', block: 'center' }); v.play().catch(() => { }); return; } }
      if (PF && (w === 'films' || w === 'play' || allFilms())) return window.scrollTo({ top: Math.round(PF.getBoundingClientRect().top + window.scrollY) - 20, behavior: 'smooth' });
      return window.scrollTo({ top: barTop() - 10, behavior: 'smooth' }); }
    // A gallery with a download PIN asks for it once, the first time something is downloaded.
    if ((el = t.closest('a[data-dl]')) && D.pin && !DK) { e.preventDefault(); const href = el.getAttribute('href'); return ask('Download PIN', 'Enter the PIN from ' + D.studio.name + ' to download.', [{ name: 'pin', label: 'PIN', req: 1, max: 8, auto: 'off' }], 'Continue', v => post('/pin', { pin: v.pin }).then(j => { setPin(j); draw(); location.href = href + (href.indexOf('?') < 0 ? '?' : '&') + 'd=' + DK; })); }
    if ((el = t.closest('a[data-save]')) && CAN_SAVE) { e.preventDefault(); return savePhoto(el); }
    if ((el = t.closest('[data-a="music"]'))) { muOff = muOn(); muGo = true; try { sessionStorage.setItem('gm:' + T, muOff ? 'off' : 'on'); } catch (x) { /* private mode */ } if (muOff) mu().pause(); else mu().play().catch(() => toast('Your browser did not allow sound.')); return; }
    if (t.closest('[data-a="playnow"]')) { const v = document.getElementById('gf-video'); if (v) { v.play().catch(() => { }); v.focus(); } return; }
    if ((el = t.closest('[data-a="seek"]'))) { const v = document.getElementById('gf-video'); if (v) { v.currentTime = Number(el.dataset.t) || 0; v.play().catch(() => { }); v.scrollIntoView({ behavior: 'smooth', block: 'center' }); } return; }
    if ((el = t.closest('[data-a="approve"]'))) { const fr = filmReview(); return needMe(() => ask(fr ? 'Approve this film' : 'Approve this album', fr ? 'Approving tells ' + D.studio.name + ' the film is ready as it is.' : 'Approving tells ' + D.studio.name + ' the album is ready to make as shown.', [], fr ? 'Approve film' : 'Approve album', () => post('/proof', { approve: true }).then(j => { D.approved = j.approved; MYN = 0; draw(); toast('Approved. ' + D.studio.name + ' has been told.'); }))); }
    if ((el = t.closest('[data-a="sendnotes"]'))) return post('/proof', {}).then(() => { MYN = 0; const f = filmReview() && D.items.find(i => i.id === NOW); if (f) reviewRefresh(f); else draw(); toast('Sent. ' + D.studio.name + ' has your ' + (filmReview() ? 'comments.' : 'notes.')); }).catch(x => toast(x.message));
    if ((el = t.closest('.g-view [data-a]'))) { const a = el.dataset.a, it = shown()[cur]; if (a === 'x') return shut(); if (a === 'p') return view(cur - 1); if (a === 'n') return view(cur + 1); if (a === 'pause' && show) { show.paused = !show.paused; el.textContent = show.paused ? 'Play' : 'Pause'; if (show.audio && !muOff) { if (show.paused) show.audio.pause(); else show.audio.play().catch(() => { }); } } if (a === 'fav' && it) fav(it, null); if (a === 'buy' && it) buy(it); if (a === 'cart') cart(); return; }
    if (t.closest('.g-view') && t.classList.contains('g-stage')) return shut();
    if ((el = t.closest('[data-a="film"]'))) { NOW = el.closest('.gf-card').dataset.id; drawFilms(); const v = document.getElementById('gf-video'); if (PF && v) v.scrollIntoView({ behavior: 'smooth', block: 'center' }); else window.scrollTo({ top: PG ? barTop() : 0, behavior: 'smooth' }); if (v) v.play().catch(() => { }); return; }
    if ((el = t.closest('[data-a="unlock"]'))) { const f = D.items.find(i => i.id === el.closest('.gf-card').dataset.id); return f ? unlock(f) : null; }
    if ((el = t.closest('[data-a="cart"]'))) return cart();
    if ((el = t.closest('[data-a="slides"]'))) return slides();
    if ((el = t.closest('[data-a="newlist"]'))) return ask('New list', 'For example: Album picks, or Prints for parents.', [{ name: 'name', label: 'List name', req: 1, max: 40 }], 'Make list', v => post('/list', { name: v.name }).then(j => { LISTS = j.lists; LID = LISTS[LISTS.length - 1].id; draw(); }));
    if ((el = t.closest('[data-a="send"]'))) { const l = list(); return ask('Send "' + l.name + '" to ' + D.studio.name, l.items.length + (l.items.length === 1 ? ' photo' : ' photos') + '. Add a note if you like.', [{ name: 'note', label: 'Note (optional)', area: 1 }], 'Send', v => post('/list/' + l.id + '/send', { note: v.note }).then(j => { LISTS = j.lists; draw(); toast('Sent. ' + D.studio.name + ' has your list.'); })); }
    if ((el = t.closest('.g-pill[data-f]'))) { const f = el.dataset.f, go = () => { filt = f; draw(); window.scrollTo({ top: barTop() }); }; return f === 'fav' ? needMe(go) : go(); }
    if ((el = t.closest('.heart'))) { const id = el.closest('.g-it').dataset.id; return fav(D.items.find(i => i.id === id), el); }
    if ((el = t.closest('.g-open'))) { const gid = el.closest('.g-it').dataset.id; view(shown().findIndex(i => i.id === gid)); return; }
    if (t.closest('#g-all')) toast('Your download is starting. A big gallery can take a while.');
  });
  document.addEventListener('change', e => { if (e.target.id === 'g-list') { LID = e.target.value; draw(); } });
  document.addEventListener('keydown', e => { if (cur < 0 || document.querySelector('.g-dlg')) return; if (e.key === 'Escape') shut(); else if (show) { if (e.key === ' ') { e.preventDefault(); show.paused = !show.paused; const b = document.querySelector('.g-view [data-a="pause"]'); if (b) b.textContent = show.paused ? 'Play' : 'Pause'; } } else if (e.key === 'ArrowRight') view(cur + 1); else if (e.key === 'ArrowLeft') view(cur - 1); });
  load(true);
})();
