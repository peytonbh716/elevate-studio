'use strict';
/* "Match my website" inside the builder: portals, proposals, contracts, guides, brochures and galleries (never the website itself).
   Three places a look can come from: a website made in Elevate (its real colors, fonts and text styles, read from the drawn page), any other
   website (the reader in src/brand.js, a best guess), or the look used last time (settings.lookMatch).
   mwDress(design, old colors, look) gives back a dressed copy and changes nothing itself. It moves every fixed color onto the eight shared ones, then
   checks each word, button and shape against what is really behind it, so nothing ends up unreadable in the new colors.
   The result is drawn in the builder first (MW.try). The design changes only when the owner presses Use, and one Undo brings it back. */
const MW = { url: '', busy: '', got: null, err: '', logo: false, on: false };
const MW_K = ['ink', 'bg', 'accent', 'soft', 'panel', 'c1', 'c2', 'c3'], mwHex = v => /^#[0-9a-f]{6}$/i.test(v || '');
const mwCon = (a, b) => { const x = bmLum(a), y = bmLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mwRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mwFar = (a, b) => { const x = mwRgb(a), y = mwRgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
// Eight shared colors out of the four a website gives.
function mwPal(g) {
  const { bg, ink, accent, surface: s } = g, panel = mwHex(s) && mwCon(s, bg) >= 1.04 && mwCon(s, ink) >= 4.5 ? s : bmMix(bg, ink, 0.06), soft = [0.4, 0.34, 0.28, 0.22, 0.16, 0.1].map(t => bmMix(ink, bg, t)).find(c => Math.min(mwCon(c, bg), mwCon(c, panel)) >= 5.2) || ink;
  return { ink, bg, accent, soft, panel, c1: accent, c2: bmMix(accent, bg, 0.6), c3: '#ffffff' };
}
function mwDress(site, P, look) {
  const out = clone(site), N = look.pal, tok = k => cvTok(k), key = v => (CV_COLS.find(x => cvTok(x[0]) === v) || [])[0], seen = (v, pal) => { const k = key(v); return k ? pal[k] || pal.accent : cvHex(v); }, six = h => String(h || '').slice(0, 7), al = h => (h && h.length > 7 ? parseInt(h.slice(7, 9), 16) / 255 : h ? 1 : 0);
  const was = v => six(seen(v, P)), now = v => six(seen(v, N)), dark = bmLum(N.ink) < bmLum(N.bg) ? 'ink' : 'bg', light = dark === 'ink' ? 'bg' : 'ink';
  // Where a fixed color belongs among the shared ones. words: it colors words, not a surface.
  const home = (h, words) => {
    const order = words ? ['ink', 'c3', 'bg', 'accent', 'soft', 'c1', 'c2', 'panel'] : ['bg', 'panel', 'accent', 'ink', 'c1', 'c2', 'c3', 'soft'], near = order.filter(k => mwHex(P[k])).map(k => [k, mwFar(P[k], h)]), hit = near.find(x => x[1] < 2) || near.slice().sort((a, b) => a[1] - b[1]).find(x => x[1] < 34); if (hit) return tok(hit[0]);
    const v = mwRgb(h), ch = (Math.max(...v) - Math.min(...v)) / 255, l = bmLum(h); if (l < 0.06) return tok(dark); if (l > 0.7 && ch < 0.3) return tok(light); return ch > 0.25 ? '@accent' : words ? '@soft' : '@panel'; };
  const map = (v, words) => { if (!v || key(v)) return v; const h = cvHex(v); if (!h) return v; const t = home(six(h), words); return h.length > 7 ? now(t) + h.slice(7) : t; };
  const gr = g => String(g).replace(/#[0-9a-f]{3,8}\b|rgba?\([^)]{5,40}\)/gi, c => { const h = cvHex(c); return h ? now(home(six(h))) + h.slice(7) : c; });
  const spare = ['@ink', '@bg', '@3', '#ffffff', '#111111'];
  /* What lies behind a piece, before and after: { p: true } for a photo, otherwise { a: old color, b: new color }. A photo keeps the same kind of words
     on it (light stays light, dark stays dark), a flat color is measured. */
  const fits = (c, a0, back, need) => back.every(k => (k.p ? (bmLum(a0) > 0.18 ? bmLum(now(c)) > 0.25 : bmLum(now(c)) < 0.18) : mwCon(now(c), k.b) >= Math.min(need, Math.max(1.2, mwCon(a0, k.a)))));
  const worst = (c, back) => Math.min(99, ...back.map(k => (k.p ? 99 : mwCon(now(c), k.b))));
  /* The words' color. When one piece of text crosses two surfaces that ask for opposite colors (half on a photo, half beside it, or two halves of a
     split cover), the words are chosen for the larger part and the other surface moves instead. */
  const words = (c, a0, back, need) => {
    const list = [c].concat(spare), all = list.find(x => fits(x, a0, back, need)); if (all) return all; const pics = back.filter(k => k.p), n = x => back.filter(k => fits(x, a0, [k], need)).length, able = back.some(k => k.own), best = (pics.length ? list.filter(x => fits(x, a0, pics, need)) : list).sort((x, y) => n(y) - n(x) || worst(y, back) - worst(x, back))[0] || c;
    if (!able) return pics.length ? best : spare.slice().sort((x, y) => worst(y, back) - worst(x, back))[0];
    const good = back.find(k => !k.p && fits(best, a0, [k], need)), next = good ? [bmMix(good.b, '#ffffff', 0.14), bmMix(good.b, '#000000', 0.12)] : []; back.filter(k => k.own && !fits(best, a0, [k], need)).forEach(k => { const to = ['@ink', '@bg', '@panel', '@accent', '#111111', '#ffffff'].concat(next).filter(x => mwCon(now(x), now(best)) >= need && (!good || mwCon(now(x), good.b) >= 1.08))[0]; if (to) { k.own[0][k.own[1]] = to; if (k.own[1] === 'bg') { delete k.own[0].bg2; delete k.own[0].grad; } k.b = now(to); } }); return best; };
  const shape = (c, a0, back) => (back.every(k => k.p || mwCon(a0, k.a) < 1.2 || mwCon(now(c), k.b) >= 1.12) ? c : ['@panel', '@accent', '@ink', '@2', '@bg'].find(x => back.every(k => k.p || mwCon(now(x), k.b) >= 1.15)) || c);
  const over = (v, a0) => { const h = seen(v, N), l = bmLum(six(h)), d = bmLum(a0) < 0.18; return d ? (l < 0.1 ? v : '#111111' + h.slice(7)) : l > 0.45 ? v : '#ffffff' + h.slice(7); };   // a see-through layer on a photo stays as dark or as light as it was
  const sty0 = clone(out.styles || {}); Object.values(out.styles || {}).forEach(s => { if (s && s.c) s.c = map(s.c, true); }); Object.entries(look.styles || {}).forEach(([k, s]) => { out.styles = out.styles || {}; const q = out.styles[k] = out.styles[k] || {}; ['f', 'wt', 'lh', 'ls', 'up', 'it', 'c'].forEach(x => { if (s && s[x] != null && s[x] !== '') q[x] = s[x]; }); });
  const free = b => {
    const pic = !!(b.image || b.auto || b.bgv), oldBg = was(b.bg) || P.bg; if (b.bg) b.bg = map(b.bg); if (b.bg2) b.bg2 = map(b.bg2); if (b.grad) b.grad = gr(b.grad); if (b.tint) b.tint = pic ? over(map(b.tint), was(b.tint)) : map(b.tint);
    const base = pic ? { p: 1 } : { a: oldBg, b: now(b.bg) || N.bg, own: [b, 'bg'] }, piles = { d: [], m: [] };
    const behind = e => ['d', 'm'].filter(k => !(k === 'm' ? e.mhide : e.dhide)).flatMap(k => { const g = e[k] || e.d || {}, y = N0(g.y) + N0(g.h) / 2, side = e.t === 'text' ? (k === 'm' && e.mal) || e.al || 'left' : ''; return (side === 'left' ? [0.06, 0.28] : side === 'right' ? [0.72, 0.94] : [0.32, 0.68]).map(p => { const x = N0(g.x) + N0(g.w) * p, u = piles[k].filter(q => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h).pop(); return u ? u.k : base; }); });
    const lay = (e, k) => ['d', 'm'].forEach(s => { if (s === 'm' ? e.mhide : e.dhide) return; const g = e[s] || e.d || {}; piles[s].push({ x: N0(g.x), y: N0(g.y), w: N0(g.w), h: N0(g.h), k }); });
    (b.els || []).map((e, i) => [e, i]).sort((x, y) => N0(x[0].z, 1) - N0(y[0].z, 1) || x[1] - y[1]).forEach(([e]) => {
      const back = behind(e), photo = back.some(k => k.p), big = N0(e.fs) >= 30 ? 3 : 4.5; if (!back.length) back.push(base);
      if (e.t === 'img' || e.t === 'video' || e.t === 'gal') { if (e.bc) { const a0 = was(e.bc); e.bc = shape(map(e.bc), a0, back); } if (e.t !== 'img' || e.src || e.auto) lay(e, { p: 1 }); return; }
      if (e.t === 'box') {
        const clear = N0(e.o, 100) < 55, c0 = e.c || (N0(e.bw) ? '' : '@accent'), h0 = cvHex(c0) || seen(c0, P), a = al(h0), a0 = six(h0), a2 = e.c2 ? was(e.c2) : ''; if (e.bc) { const q = was(e.bc); e.bc = shape(map(e.bc), q, back); } if (e.grad) e.grad = gr(e.grad); if (e.c2) e.c2 = map(e.c2); if (!c0) return; let c = map(c0);
        if (photo && (clear || a < 0.95 || e.c2)) { c = over(c, a0); if (e.c2) e.c2 = over(e.c2, a2); } else if (a > 0.5 && !e.c2) c = shape(c, a0, back); if (e.c || c !== c0) e.c = c; if (a > 0.5 && !clear) lay(e, photo && e.c2 ? { p: 1 } : { a: a0, b: now(c), own: [e, 'c'] }); return; }
      if (e.t === 'btn') {
        const c0 = e.c || '@accent', h0 = cvHex(c0) || seen(c0, P), solid = al(h0) > 0.5, a0 = six(h0), on = h => (bmLum(h) > 0.35 ? '#111111' : '#ffffff'), t0 = was(e.tc) || on(P.accent); if (e.bc) { const q = was(e.bc); e.bc = shape(map(e.bc), q, back); } if (e.c2) e.c2 = map(e.c2); if (e.grad) e.grad = gr(e.grad); let c = map(c0);
        if (solid) { c = shape(c, a0, back); if (photo && mwCon(now(c), '#808080') < 1.1) c = '@accent'; } if (e.c || c !== c0) e.c = c; const own = solid ? [{ a: a0, b: now(c) }] : back;
        if (e.tc || c !== '@accent') e.tc = words(map(e.tc, true) || on(now(c)), t0, own, 4.5); if (!solid && e.bc && !photo && mwCon(now(e.bc), back[0].b) < 1.3) e.bc = e.tc;
        if (e.hc || e.htc) { const q = was(e.hc) || a0, r = was(e.htc) || t0; if (e.hc) e.hc = map(e.hc); const hb = al(cvHex(e.hc) || seen(e.hc, N)) > 0.5 ? now(e.hc) : solid ? now(c) : back[0].p ? '' : back[0].b; if (hb) e.htc = words(map(e.htc, true) || e.tc || on(hb), r, [{ a: q, b: hb }], 4.5); }
        return; }
      if (e.t === 'text' || e.t === 'icon' || e.t === 'menu') { const base0 = (sty0[e.sty] || {}).c || '@ink', next0 = ((out.styles || {})[e.sty] || {}).c || '@ink', a0 = was(e.c || base0), c = words(e.c ? map(e.c, true) : next0, a0, back, e.t === 'icon' ? 3 : big); if (e.c || c !== next0) e.c = c; if (e.grad) e.grad = gr(e.grad); }
    }); };
  // Sections that fill themselves in: words on the section, on its cards, and on its buttons.
  const flow = b => {
    const bg0 = was(b.bg) || P.bg, card = b.type === 'psec' ? b.look !== 'lines' : !!b.cc, cc0 = was(b.cc) || (card ? P.panel : bg0), c0 = was(b.c) || P.ink, btn0 = was(b.bc) || P.accent, bt0 = was(b.bt) || '#ffffff', sc0 = was(b.sc) || P.accent; ['bg', 'cc', 'cb', 'bc', 'sc', 'pc'].forEach(k => { if (b[k]) b[k] = map(b[k]); }); ['bt', 'st'].forEach(k => { if (b[k]) b[k] = map(b[k], true); });
    const bg = now(b.bg) || N.bg, cc = now(b.cc) || (card ? N.panel : bg), back = b.type === 'psec' ? [{ a: cc0, b: cc }] : card ? [{ a: bg0, b: bg }, { a: cc0, b: cc }] : [{ a: bg0, b: bg }], c = words(b.c ? map(b.c, true) : '@ink', c0, back, 4.5); if (b.c || c !== '@ink') b.c = c;
    if (b.type === 'psec' || b.bc) { if (mwCon(now(b.bc) || N.accent, cc) < 1.3) b.bc = c; if (b.bc || b.bt) b.bt = words(b.bt || (bmLum(now(b.bc) || N.accent) > 0.35 ? '#111111' : '#ffffff'), bt0, [{ a: btn0, b: now(b.bc) || N.accent }], 4.5); }
    if (b.type === 'dpacks' && !b.bc && mwCon(N.accent, cc) < 1.3) { b.bc = c; b.bt = words('@bg', '#ffffff', [{ a: '#000000', b: now(c) }], 4.5); } if (b.sc || mwCon(N.accent, cc) < 1.6) { b.sc = b.sc && mwCon(now(b.sc), cc) >= 1.6 ? b.sc : mwCon(N.accent, cc) >= 1.6 ? '@accent' : c; if (b.st) b.st = words(b.st, was(b.st), [{ a: sc0, b: now(b.sc) }], 4.5); }
    // These sections hand their word color down as --ink and --soft, so a surface that names @ink would turn into the words' own color. Such ones get the color itself.
    if (b.c === '@ink') delete b.c; if (b.c) { b.c = now(b.c); ['bg', 'cc', 'cb', 'bc', 'bt', 'sc', 'st', 'pc'].forEach(k => { if (b[k] === '@ink' || b[k] === '@soft') b[k] = now(b[k]); }); } };
  (out.pages || []).flatMap(p => p.blocks || []).concat((out.every || {}).top || [], (out.every || {}).bottom || []).forEach(b => (b.type === 'free' ? free(b) : flow(b)));
  out.pal = Object.assign({}, N); if (look.head || look.body) out.fonts = Object.assign({}, out.fonts, look.head ? { head: look.head } : {}, look.body ? { body: look.body } : {}); return out;
}
/* ---------- where a look comes from ---------- */
const mwFont = (n, own) => { const q = String(n || '').trim().toLowerCase(); return q && (cvFonts().find(f => f.toLowerCase() === q) || (own || []).find(f => f.toLowerCase() === q)) || ''; };
const mwSites = () => siteIds().map(id => { const o = siteOne(id) || {}, s = o.site && o.site.on ? o.site : o.siteDraft && o.siteDraft.started ? o.siteDraft : null; return s && s.mode !== 'code' ? { id, site: s, name: siteNm(id) } : null; }).filter(Boolean);
// The drawn page knows its real colors and fonts, whichever template it came from.
async function mwReadOwn(x) {
  const r = await api('POST', '/api/site/preview', { site: x.site, at: x.id, page: '' }), f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.style.cssText = 'position:fixed;left:-3000px;top:0;width:1200px;height:800px;visibility:hidden';
  try { await new Promise((yes, no) => { const t = setTimeout(() => no(new Error('Your website took too long to open. Try again.')), 15000); f.onload = () => { clearTimeout(t); yes(); }; f.srcdoc = r.html; document.body.appendChild(f); });
    const d = f.contentDocument, w = d.defaultView, cs = w.getComputedStyle(d.documentElement), probe = d.createElement('i'), one = n => { if (!cs.getPropertyValue('--' + n).trim()) return ''; probe.style.color = `var(--${n})`; return cvHex(w.getComputedStyle(probe).color).slice(0, 7); }, fam = n => cs.getPropertyValue('--' + n).split(',')[0].replace(/["']/g, '').trim(); d.body.appendChild(probe);
    const g = { bg: one('bg'), ink: one('ink'), accent: one('accent'), surface: one('panel') }; if (![g.bg, g.ink, g.accent].every(mwHex)) throw new Error('The colors of that website could not be read.'); const pal = mwPal(g); ['soft', 'c1', 'c2', 'c3'].forEach(k => { const v = one(k); if (mwHex(v)) pal[k] = v; }); if (mwHex(g.surface)) pal.panel = g.surface;
    const fs = x.site.fonts || {}, face = n => (/^(georgia|system-ui|sans-serif|serif|arial|helvetica)$/i.test(n) ? '' : n); return { pal, head: fs.head || face(fam('display')), body: fs.body || face(fam('text')), styles: clone(x.site.styles || {}), name: x.name, own: true, logo: (brandNow() || {}).logo || '' };
  } finally { f.remove(); } }
function mwFrom(g, url) { const own = g.fonts || [], head = mwFont(g.headFont, own), body = mwFont(g.bodyFont, own), miss = [g.headFont, g.bodyFont].filter((f, i, a) => f && !mwFont(f, own) && a.indexOf(f) === i); return { pal: mwPal(g), head, body, miss, name: url, pic: !!g.pic, logo: g.logo || (brandNow() || {}).logo || '' }; }
/* ---------- the panel ---------- */
const mwNames = () => sbPage() && siteNow().pages.some(p => p.blocks.some(b => (b.els || []).some(e => e.t === 'text' && /^\s*\{studio\}\s*$/i.test(e.text || ''))));
const mwOld = () => { const c = cvSiteCols(), s = siteNow().pal || {}, o = {}; MW_K.forEach(k => { o[k] = mwHex(s[k]) ? s[k] : mwHex(String(c[k]).slice(0, 7)) ? String(c[k]).slice(0, 7) : ''; }); if (!o.bg) o.bg = '#ffffff'; if (!o.ink) o.ink = '#111111'; if (!o.accent) o.accent = o.ink; if (!o.panel) o.panel = o.bg; return o; };
function mwBox() {
  const g = MW.got, last = S.settings.lookMatch, sites = mwSites(), what = ddOn() ? 'page' : 'gallery page';
  if (g) return `<div class="mw" id="mw"><b>${g.own ? esc(g.name) : 'Your website'}</b><p class="small">You are looking at it now. Nothing has changed yet.</p><div class="mw-sw" aria-hidden="true">${['bg', 'panel', 'ink', 'soft', 'accent'].map(k => `<i style="background:${g.pal[k]}"></i>`).join('')}</div>
    <p class="small">${g.head || g.body ? `Fonts: ${esc([g.head && g.head + ' (headings)', g.body && g.body + ' (text)'].filter(Boolean).join(', '))}.` : 'Fonts stay as they are.'}${g.miss && g.miss.length ? ` Your site also uses ${esc(g.miss.join(' and '))}. To use ${g.miss.length > 1 ? 'them' : 'it'} here, upload the font file under Customize, Brand.` : ''}${g.pic ? ' A picture does not say which fonts you use. Pick those below afterwards.' : ''}${g.own ? '' : ' The colors are a best guess. You can change any of them afterwards.'}</p>
    ${g.logo && mwNames() ? `<label class="check"><input type="checkbox" id="mw-logo" data-chg="mw.logo" ${MW.logo ? 'checked' : ''}><span>Put my logo where my business name is</span></label>` : ''}
    <div class="row"><button type="button" class="btn sm primary" data-act="mw.use" id="mw-use" ${MW.busy ? 'disabled' : ''}>Use this look</button><button type="button" class="btn sm ghost" data-act="mw.no" id="mw-no">Go back</button></div></div>`;
  return `<div class="mw" id="mw"><b>Match my website</b><p class="small muted">Gives this ${what} the colors and fonts of your website. You see it first.</p>
    ${last && last.pal && mwHex(last.pal.bg) ? `<button type="button" class="btn sm" data-act="mw.last" id="mw-last" ${MW.busy ? 'disabled' : ''}>Same look as last time</button>` : ''}${sites.map(x => `<button type="button" class="btn sm" data-act="mw.own" data-id="${esc(x.id)}" ${MW.busy ? 'disabled' : ''}>${MW.busy === 'own' + x.id ? 'Reading…' : sites.length > 1 ? esc(x.name) : 'My Elevate website'}</button>`).join('')}
    <label class="field full"><span>${sites.length ? 'Or a website somewhere else' : 'Your website address'}</span><input class="inp" id="mw-url" value="${esc(MW.url || S.settings.studio.website || '')}" placeholder="yourwebsite.com" inputmode="url" autocomplete="url"></label><button type="button" class="btn sm" data-act="mw.read" id="mw-read" ${MW.busy ? 'disabled' : ''}>${MW.busy === 'url' ? 'Reading…' : 'Read my website'}</button>
    ${MW.err ? `<div class="note" id="mw-err"><div><p class="small"><b>${esc(MW.err)}</b></p><p class="small">You can use a picture instead. Open your home page, take a screenshot and add it here. The picture stays on your device.</p><label class="btn sm"><input type="file" accept="image/*" hidden data-chg="mw.shot" id="mw-file">Add a screenshot</label></div></div>` : ''}</div>`;
}
// Draws the dressed copy in the builder without touching the design.
async function mwShow(look) { const id = SBG; MW.got = look; MW.at = id; MW.err = ''; MW.busy = ''; MW.logo = false; MW.on = true; ACT['cv.design'](); const n = ++SB.n; try { const r = await api('POST', '/api/site/preview', Object.assign({ site: mwDress(siteNow(), mwOld(), look), at: SBS, page: sbPage().slug }, ddOn() ? { doc: ddCtx() } : { gallery: gdCtx() })); if (n === SB.n && SBG === id) cvPut(r.html, n, true); } catch (e) { if (SBG === id) toast(e.message, 'bad'); } }
// Leaving the design, or changing something else, ends the try-on.
const mwEnd = paint => { if (!MW.got) return; MW.got = null; MW.on = false; if (paint) sbPaint({ whole: true }); setTimeout(() => { if (onSite() && SBG) cvPanels(); }, 0); };
['dd.save', 'dd.done', 'dd.preview', 'gd.save', 'gd.done', 'gd.keep', 'pv.open'].forEach(k => { const f = ACT[k]; if (f) ACT[k] = (...a) => (MW.got && SBG === MW.at ? (ACT['cv.design'](), toast('Press Use this look to keep it, or Go back.')) : f(...a)); });
const mwGo = async (busy, f) => { const id = SBG, el = document.getElementById('mw-url'); if (el) MW.url = el.value.trim(); if (busy === 'url' && !MW.url) return toast('Type your website address.', 'bad'); MW.busy = busy; MW.err = ''; cvPanels(); let look = null, err = ''; try { look = await f(); } catch (e) { err = e.message || 'That website could not be read.'; } MW.busy = ''; if (SBG !== id) return; if (look) return mwShow(look); if (busy === 'url') MW.err = err; else toast(err, 'bad'); cvPanels(); };
ACT['mw.open'] = () => { ACT['cv.design'](); const e = document.getElementById('mw'); if (e) e.scrollIntoView({ block: 'nearest' }); };
ACT['mw.own'] = d => { const x = mwSites().find(y => y.id === (d.id || '')); if (x) mwGo('own' + x.id, () => mwReadOwn(x)); };
ACT['mw.read'] = () => mwGo('url', async () => mwFrom(await api('POST', '/api/brand/match', { url: MW.url }), MW.url));
ACT['mw.last'] = () => { const l = S.settings.lookMatch; if (l) mwShow(Object.assign(clone(l), { name: l.name || 'Your website', logo: l.logo || (brandNow() || {}).logo || '' })); };
CHG['mw.shot'] = async (v, d, el) => { const f = el.files && el.files[0]; if (!f) return; const g = await bmShot(f); if (!g) return toast('No colors could be read from that picture. Try a screenshot of a page with more plain background on it.', 'bad'); mwShow(mwFrom(g, MW.url)); };
CHG['mw.logo'] = (v, d, el) => { MW.logo = el.checked; };
ACT['mw.no'] = () => { mwEnd(true); cvPanels(); };
ACT['mw.use'] = async () => {
  const look = MW.got, id = SBG; if (!look || MW.at !== id) return; let logo = null; if (MW.logo && look.logo) { MW.busy = 'use'; cvPanels(); try { logo = /^\/|^data:/.test(look.logo) || look.logo.indexOf(PORTAL_BASE) === 0 ? await mwOwnPic(look.logo) : await webPhoto(look.logo); } catch (e) { toast('Your logo could not be opened. The colors and fonts are on. Add the logo with the Photo button.', 'bad'); } MW.busy = ''; if (SBG !== id || MW.got !== look) return; }
  const made = mwDress(siteNow(), mwOld(), look); if (logo) made.pages.forEach(p => p.blocks.forEach(b => (b.els || []).forEach(e => { if (e.t !== 'text' || !/^\s*\{studio\}\s*$/i.test(e.text || '')) return; const px = { center: 50, right: 100 }[e.al] || 0, tall = g => { if (!g) return g; const h = Math.max(g.h, 56); return Object.assign({}, g, { y: Math.max(0, Math.round(g.y - (h - g.h) / 2)), h }); }, keep = { id: e.id, t: 'img', src: logo, fit: 'contain', px, py: 50, alt: S.settings.studio.name || '', z: e.z, d: tall(e.d), m: tall(e.m) }; ['mhide', 'dhide', 'an', 'ad', 'need'].forEach(k => { if (e[k] != null) keep[k] = e[k]; }); Object.keys(e).forEach(k => delete e[k]); Object.assign(e, keep); })));
  sbMark(1); const s = siteNow(); Object.keys(s).forEach(k => { if (!(k in made)) delete s[k]; }); Object.assign(s, made); S.settings.lookMatch = { pal: look.pal, head: look.head || '', body: look.body || '', styles: look.styles || {}, name: String(look.name || '').slice(0, 120), own: !!look.own, logo: look.logo || '', at: nowISO() }; MW.got = null; MW.on = false; sbRedo(true); toast('It matches your website now. Undo brings back what you had.'); };
const mwOwnPic = async u => { const i = new Image(); i.src = u; await i.decode(); return { url: u, w: i.naturalWidth || 400, h: i.naturalHeight || 160 }; };
