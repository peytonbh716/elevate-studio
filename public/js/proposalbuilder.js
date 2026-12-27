'use strict';
/* Designed proposals. A proposal can carry a page: blocks (cover, text, photos, video, kind words, packages) and a design
   (background, colors, fonts, width, corners). The first half draws that page for the client; the second half is the builder.
   A proposal without a page still shows the plain note and packages, as before. */

/* ---------- drawing a designed proposal ---------- */
const PP_TYPES = [['hero', 'Cover'], ['heading', 'Heading'], ['text', 'Text'], ['image', 'Photo'], ['gallery', 'Photo grid'], ['split', 'Photo beside text'], ['video', 'Video'], ['quote', 'Kind words'], ['faq', 'Questions and answers'], ['steps', 'Steps'], ['columns', 'Columns'], ['addons', 'Add-ons'], ['button', 'Button'], ['band', 'Photo with words'], ['list', 'Checklist'], ['letter', 'Personal note'], ['timeline', 'Day timeline'], ['cta', 'Closing'], ['divider', 'Line'], ['spacer', 'Space'], ['packages', 'Your packages']];
const PP_FONTS = ['Albert Sans', 'Sora', 'Inter', 'DM Sans', 'Jost', 'Hanken Grotesk', 'Montserrat', 'Poppins', 'Bricolage Grotesque', 'Lora', 'Playfair Display', 'Bodoni Moda', 'Cormorant Garamond', 'Fraunces', 'Libre Caslon Text', 'Space Grotesk', 'Figtree', 'Syne', 'Manrope', 'Public Sans'];
const PP_WIDTH = { narrow: 640, medium: 820, wide: 1060 };
const ppHex = v => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : '');
const ppUrl = v => (/^(https:\/\/|\/api\/public\/asset\/)[^\s"'<>]+$/i.test(String(v || '').trim()) ? String(v).trim() : '');
const ppLum = h => { const n = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))); return 0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2]; };
const ppTypeName = t => (PP_TYPES.find(x => x[0] === t) || [t, t])[1];
// Only what the studio changed is set; everything else follows the studio's own look, so an untouched page still matches the portal.
function ppVars(st) {
  const s = st || {}, bg = ppHex(s.bg), card = ppHex(s.card), ink = ppHex(s.ink), ac = ppHex(s.accent), out = [], font = f => `"${String(f).replace(/[^\w ]/g, '')}", system-ui, -apple-system, "Segoe UI", sans-serif`;
  if (bg) out.push(`--pp-bg:${bg}`, `--bg:${bg}`);
  if (card) out.push(`--surface:${card}`, `--surface-2:color-mix(in srgb, ${ink || 'var(--ink)'} 6%, ${card})`);
  if (ink) out.push(`--ink:${ink}`, `--ink-2:color-mix(in srgb, ${ink} 78%, ${bg || card || 'var(--bg)'})`, `--muted:color-mix(in srgb, ${ink} 60%, ${bg || card || 'var(--bg)'})`, `--line:color-mix(in srgb, ${ink} 14%, transparent)`, `--line-2:color-mix(in srgb, ${ink} 26%, transparent)`);
  if (ac) out.push(`--accent:${ac}`, `--btn-bg:${ac}`, `--btn-edge:${ac}`, `--btn-shadow:none`, `--accent-ink:${ppLum(ac) > 0.4 ? '#111111' : '#ffffff'}`, `--accent-text:${ac}`, `--accent-soft:color-mix(in srgb, ${ac} 14%, ${card || 'var(--surface)'})`);
  if (s.headFont && ppFontOk(s.headFont)) out.push(`--font-display:${font(s.headFont)}`);
  if (s.bodyFont && ppFontOk(s.bodyFont)) out.push(`--font-body:${font(s.bodyFont)}`);
  if (s.radius !== '' && s.radius != null && !isNaN(Number(s.radius))) { const r = Math.min(40, Math.max(0, Number(s.radius))); out.push(`--r:${r}px`, `--r-md:${Math.round(r * 0.7)}px`, `--r-lg:${r}px`); }
  if (s.btn === 'pill') out.push('--r-btn:999px'); else if (s.btn === 'square') out.push('--r-btn:2px'); else if (s.btn === 'soft') out.push('--r-btn:10px');
  out.push(`--pp-w:${PP_WIDTH[s.width] || PP_WIDTH.medium}px`);
  return out.join(';');
}
// A font from the list, or one the studio uploaded (those load from this CRM, so they never go in the Google link below).
const ppFontOk = f => PP_FONTS.includes(f) || (typeof isMyFont === 'function' && isMyFont(f));
function ppFonts(st) {
  if (typeof document === 'undefined') return; const fams = [st && st.headFont, st && st.bodyFont].filter((f, i, a) => f && PP_FONTS.includes(f) && a.indexOf(f) === i), id = 'pp-fonts', href = fams.length ? 'https://fonts.googleapis.com/css2?' + fams.map(f => 'family=' + f.replace(/ /g, '+') + ':wght@400;600;700').join('&') + '&display=swap' : '';
  let el = document.getElementById(id); if (!href) { if (el) el.remove(); return; } if (!el) { el = document.createElement('link'); el.id = id; el.rel = 'stylesheet'; document.head.appendChild(el); } if (el.getAttribute('href') !== href) el.setAttribute('href', href);
}
function ppVideo(url) {
  const u = String(url || '').trim(), yt = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,20})/.exec(u), vm = /vimeo\.com\/(?:video\/)?(\d{5,12})/.exec(u);
  if (yt) return `<div class="pp-frame"><iframe referrerpolicy="strict-origin-when-cross-origin" src="https://www.youtube-nocookie.com/embed/${yt[1]}" title="Video" allow="fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`;
  if (vm) return `<div class="pp-frame"><iframe referrerpolicy="strict-origin-when-cross-origin" src="https://player.vimeo.com/video/${vm[1]}" title="Video" allow="fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`;
  if (ppUrl(u) && /\.(mp4|webm|m4v)(\?|$)/i.test(u)) return `<video class="pp-video" controls playsinline preload="metadata" src="${esc(u)}"></video>`;
  return '';
}
/* A photo spot that is still empty shows one of the sample photos, but only in the builder and in the design preview (o.sample).
   The sample is never saved on the page, so a client never receives it: for them an empty spot draws nothing. */
const PP_SAMPLE_WIDE = ['p00', 'p04', 'p12', 'p34', 'p35', 'p37', 'p40'], PP_SAMPLE_TALL = ['p01', 'p02', 'p03', 'p05', 'p06', 'p07', 'p08', 'p10', 'p13', 'p15', 'p18', 'p19', 'p21', 'p22', 'p24', 'p26'];
const ppCanSample = () => typeof PP_SAMPLE_BASE === 'string' && !!PP_SAMPLE_BASE && (typeof S === 'undefined' || !S.settings || (S.settings.studio || {}).kind !== 'other');   // the sample photos are weddings: not shown to a business that is not
const ppSample = (i, wide, n) => { const l = wide ? PP_SAMPLE_WIDE : PP_SAMPLE_TALL; return PP_SAMPLE_BASE + l[((i || 0) * (wide ? 5 : 3) + (n || 0)) % l.length] + '.jpg'; };
const PP_SAMPLE_TAG = '<span class="pp-sample">Sample photo. Clients do not see it.</span>';
const PP_TONES = [['', 'None'], ['card', 'Soft band'], ['accent', 'Color band'], ['ink', 'Dark band']];
const PP_TONED = ['heading', 'text', 'image', 'gallery', 'split', 'video', 'quote', 'faq', 'steps', 'columns', 'addons', 'packages', 'list', 'letter', 'timeline', 'cta'];
const ppBullets = k => { const l = pkgLines(k); return l.length >= 3 || l.some(x => x[0] === '#') ? l : null; };
/* The package choice. live: the client's real buttons. Otherwise a still picture of them for the builder. */
function ppPacks(pks, b, o = {}) {
  b = b || {}; const cards = b.layout === 'cards' && pks.length > 1 && pks.length <= 4, star = b.star === '' || b.star == null ? -1 : Number(b.star), tag = o.live ? 'button' : 'div';
  return `<div class="${cards ? 'pp-pks n' + pks.length : 'stack'}">${pks.map((k, i) => { const bl = (cards || /\n/.test(k.desc || '')) && ppBullets(k);
    return `<${tag} class="pkg${o.sel === k.id ? ' on' : ''}${i === star ? ' star' : ''}"${o.live ? ` data-act="pp.pk" data-id="${esc(k.id)}"` : ''}>${i === star ? `<span class="pkg-star">${esc(b.starLabel || 'Recommended')}</span>` : ''}<div class="row between"><b>${esc(k.name)}</b><span class="price">${money(k.price)}${pkgMonthly(k) ? `<small>then ${money(pkgMonthly(k))} a month</small>` : ''}</span></div>${bl ? `<span class="pkg-ul">${bl.map(x => (x[0] === '#' ? `<span class="h">${incMarks(x.slice(1).trim())}</span>` : `<span>${incMarks(x)}</span>`)).join('')}</span>` : `<div class="small" style="margin-top:4px">${pkgLines(k).map(incMarks).join(', ')}</div>`}${cards ? `<span class="pkg-pick">${o.sel === k.id ? 'Selected' : 'Select'}</span>` : ''}</${tag}>`; }).join('')}</div>`;
}
/* o.packages draws the package choice for a packages block: a function of the block (or ready HTML, as before).
   o.pick: the builder (blocks can be pressed, empty spots are marked). o.sample: sample photos and sample reviews may be shown. */
function ppBlock(b, p, o, i) {
  const t = v => esc(p ? fill(v || '', p) : (v || '')).replace(/\n/g, '<br>'), pick = o.pick ? ` data-act="pb.pick" data-id="${esc(b.id)}"` : '', on = o.pick && o.sel === b.id, cls = `pp-b pp-${b.type}${on ? ' pp-on' : ''}`, own = ppUrl(b.src);
  const smp = (wide, n) => (o.sample && !b.src && ppCanSample() ? ppSample(i, wide, n) : ''), tools = on && i != null ? `<div class="pp-tools"><button type="button" data-act="pb.move" data-i="${i}" data-dir="-1" aria-label="Move up">▲</button><button type="button" data-act="pb.move" data-i="${i}" data-dir="1" aria-label="Move down">▼</button>${b.type === 'packages' ? '' : `<button type="button" data-act="pb.dup" data-i="${i}">Copy</button><button type="button" data-act="pb.rm" data-i="${i}">Remove</button>`}</div>` : '';
  const tone = PP_TONED.includes(b.type) && PP_TONES.some(x => x[0] && x[0] === b.tone) ? b.tone : '';
  const wrap = (inner, extra = '') => { const s = `<section class="${cls}${extra}"${pick}>${tools}${inner}</section>`; return tone ? `<div class="pp-tone t-${tone}"><div class="pp-tone-in">${s}</div></div>` : s; };
  const hole = (words) => (o.pick ? `<div class="pp-empty">${words}</div>` : '');
  if (b.type === 'hero') { const lay = ['center', 'split', 'frame'].includes(b.layout) ? b.layout : 'cover', s = own || smp(lay !== 'split', 0), logo = b.logo && typeof brandImg === 'function' ? brandImg(((S.settings.custom || {}).brand || (S.settings.studio || {}).brand || {}).logo) : '';
    return `<section class="${cls} ${s ? 'has-img' : ''} h-${esc(b.height || 'm')} l-${lay}"${pick}>${tools}${s ? `<img src="${esc(s)}" alt="">` : ''}${s && !own ? PP_SAMPLE_TAG : ''}<div class="pp-hero-in">${logo ? `<img class="pp-logo" src="${esc(logo)}" alt="">` : ''}${b.kicker ? `<div class="pp-kick">${t(b.kicker)}</div>` : ''}<h1>${t(b.title)}</h1>${b.sub ? `<p>${t(b.sub)}</p>` : ''}</div></section>`; }
  if (b.type === 'heading') return wrap(`<h2 style="text-align:${b.align === 'center' ? 'center' : 'left'}">${t(b.text)}</h2>`);
  if (b.type === 'text') return wrap(`<p style="text-align:${b.align === 'center' ? 'center' : 'left'}">${t(b.text)}</p>`);
  if (b.type === 'image') { const s = own || smp(!!b.wide, 1); return wrap(s ? `<figure>${own ? '' : PP_SAMPLE_TAG}<img src="${esc(s)}" alt="${esc(b.caption || '')}" loading="lazy">${b.caption ? `<figcaption>${t(b.caption)}</figcaption>` : ''}</figure>` : hole('Add a photo'), b.wide ? ' wide' : ''); }
  if (b.type === 'gallery') { const lay = ['mosaic', 'offset', 'strip'].includes(b.layout) ? b.layout : 'grid', cols = Math.min(4, Math.max(2, Number(b.cols) || 3)); let srcs = (b.srcs || []).map(ppUrl).filter(Boolean), fake = false;
    if (!srcs.length && !(b.srcs || []).length && o.sample && ppCanSample()) { fake = true; srcs = Array.from({ length: lay === 'mosaic' ? 5 : lay === 'strip' ? 6 : cols * 2 }, (x, n) => ppSample(i, lay === 'mosaic' && n === 0 ? false : n % 4 === 3, n * 5 + 2)); }
    return wrap(srcs.length ? `${fake ? PP_SAMPLE_TAG : ''}<div class="pp-grid c${cols} g-${lay}">${srcs.map(s => `<img src="${esc(s)}" alt="" loading="lazy">`).join('')}</div>` : hole('Add photos'), ' wide'); }
  if (b.type === 'split') { const s = own || smp(false, 3); return wrap(`<div class="pp-split ${b.side === 'right' ? 'rev' : ''}">${s ? `<div class="pp-ph">${own ? '' : PP_SAMPLE_TAG}<img src="${esc(s)}" alt="" loading="lazy"></div>` : (o.pick ? '<div class="pp-empty">Add a photo</div>' : '<div></div>')}<div>${b.title ? `<h3>${t(b.title)}</h3>` : ''}<p>${t(b.text)}</p></div></div>`, ' wide'); }
  if (b.type === 'band') { const s = own || smp(true, 4); return `<section class="${cls} ${s ? 'has-img' : ''} h-${esc(b.height || 'm')}"${pick}>${tools}${s ? `<img src="${esc(s)}" alt="" loading="lazy">` : ''}${s && !own ? PP_SAMPLE_TAG : ''}<div class="pp-band-in">${b.text ? `<h2>${t(b.text)}</h2>` : ''}${b.sub ? `<p>${t(b.sub)}</p>` : ''}</div></section>`; }
  if (b.type === 'video') { const v = ppVideo(b.url); return wrap(v ? `${v}${/iframe/.test(v) ? `<p class="small pp-vlink"><a href="${esc(b.url)}" target="_blank" rel="noopener">Open the video in a new tab</a></p>` : ''}` : hole('Paste a YouTube or Vimeo link, or a link to an MP4 file'), ' wide'); }
  if (b.type === 'quote') { if (b.sample && !o.sample) return '';   // a sample review is the studio's to replace: a client never reads it
    return wrap(`${b.sample ? '<span class="pp-sample in">Sample words. Clients do not see them until you change them.</span>' : ''}<blockquote>${own ? `<img class="pp-face" src="${esc(own)}" alt="">` : ''}<p>${t(b.text)}</p>${b.who ? `<cite>${t(b.who)}</cite>` : ''}</blockquote>`, b.layout === 'big' ? ' q-big' : ''); }
  if (b.type === 'faq') return wrap(`${b.title ? `<h3>${t(b.title)}</h3>` : ''}${(b.items || []).filter(x => x.q).map(x => `<details><summary>${t(x.q)}</summary><p>${t(x.a)}</p></details>`).join('')}`);
  if (b.type === 'steps') return wrap(`${b.title ? `<h2>${t(b.title)}</h2>` : ''}<ol class="pp-steps">${(b.items || []).filter(x => x.q).map(x => `<li><b>${t(x.q)}</b>${x.a ? `<span>${t(x.a)}</span>` : ''}</li>`).join('')}</ol>`);
  if (b.type === 'columns') return wrap(`${b.title ? `<h2>${t(b.title)}</h2>` : ''}<div class="pp-cols">${(b.items || []).filter(x => x.q).slice(0, 6).map(x => `<div><h3>${t(x.q)}</h3>${x.a ? `<p>${t(x.a)}</p>` : ''}</div>`).join('')}</div>`, ' wide');
  if (b.type === 'list') return wrap(`${b.title ? `<h2>${t(b.title)}</h2>` : ''}${b.note ? `<p class="pp-note">${t(b.note)}</p>` : ''}<ul class="pp-checks${Number(b.cols) === 1 ? ' one' : ''}">${(b.items || []).filter(x => x.q).map(x => `<li><b>${t(x.q)}</b>${x.a ? `<span>${t(x.a)}</span>` : ''}</li>`).join('')}</ul>`);
  if (b.type === 'timeline') return wrap(`${b.title ? `<h2>${t(b.title)}</h2>` : ''}${b.note ? `<p class="pp-note">${t(b.note)}</p>` : ''}<div class="pp-tl">${(b.items || []).filter(x => x.q).map(x => `<div><time>${t(x.q)}</time><span>${t(x.a)}</span></div>`).join('')}</div>`);
  if (b.type === 'letter') { const s = own || smp(false, 6); return wrap(`<div class="pp-note-g${s ? ' has-img' : ''}">${s ? `<div class="pp-ph">${own ? '' : PP_SAMPLE_TAG}<img src="${esc(s)}" alt="" loading="lazy"></div>` : ''}<div>${b.title ? `<h2>${t(b.title)}</h2>` : ''}<p>${t(b.text)}</p>${b.sign ? `<p class="pp-sign">${t(b.sign)}</p>` : ''}</div></div>`, s ? ' wide' : ''); }
  if (b.type === 'cta') return wrap(`<div class="pp-cta-in">${b.title ? `<h2>${t(b.title)}</h2>` : ''}${b.text ? `<p>${t(b.text)}</p>` : ''}<a class="btn primary" ${o.pick ? '' : 'href="#" data-act="pp.toPk"'}>${t(b.label || 'See the options')}</a></div>`);
  if (b.type === 'addons') { const list = (S.addons || []).filter(a => a.name); return wrap(`${b.title ? `<h2>${t(b.title)}</h2>` : ''}${b.note ? `<p class="pp-note">${t(b.note)}</p>` : ''}<ul class="pp-addons">${list.map(a => `<li><span>${esc(a.name)}</span><b>${money(a.price)}</b></li>`).join('')}</ul>${!list.length && o.pick ? '<div class="pp-empty">Add-ons you create under Templates, Packages show here.</div>' : ''}`); }
  if (b.type === 'button') { const u = /^https:\/\//i.test(b.url || '') ? b.url : ''; return wrap(`<div style="text-align:${b.align === 'left' ? 'left' : 'center'}"><a class="btn primary" ${u && !o.pick ? `href="${esc(u)}" target="_blank" rel="noopener"` : ''}>${t(b.label || 'Learn more')}</a></div>`); }
  if (b.type === 'divider') return wrap('<hr>');
  if (b.type === 'spacer') return `<section class="${cls}" style="height:${Math.min(160, Math.max(8, Number(b.size) || 32))}px"${pick}>${tools}</section>`;
  if (b.type === 'packages') return wrap(`${b.title ? `<h2>${t(b.title)}</h2>` : ''}${b.note ? `<p class="pp-note">${t(b.note)}</p>` : ''}${typeof o.packages === 'function' ? o.packages(b) : (o.packages || '')}`, b.layout === 'cards' ? ' wide' : '');
  return '';
}
function ppPage(pr, p, o = {}) {
  const page = pr.page || { blocks: [], style: {} }, blocks = page.blocks || []; ppFonts(page.style);
  return blocks.map((b, i) => ppBlock(b, p, o, i)).join('') + (blocks.some(b => b.type === 'packages') ? '' : ppBlock({ id: 'pk', type: 'packages', title: 'Choose your package' }, p, o));
}
if (typeof ACT !== 'undefined') ACT['pp.toPk'] = () => { const el = document.querySelector('.pp-packages'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

/* ---------- starting points ----------
   Each design is a different page, not the same page in other colors: its own order, its own layouts and its own voice.
   Photo spots start empty (the builder shows sample photos in them) and every review is marked sample, so nothing invented reaches a client. */
const ppId = () => uid('b');
const ppB = (type, o) => Object.assign({ id: ppId(), type }, o || {});
const PP_NEXT = [{ q: 'Choose your package', a: 'Pick the one that fits. You can add extras on the next step.' }, { q: 'Sign the agreement', a: 'It is on this page and takes about two minutes.' }, { q: 'Pay the retainer', a: 'That holds your date. Nobody else can book it.' }];
const PP_STARTERS = [
  ['full', 'Complete: the full pitch (start here)', () => ({ style: { width: 'wide', headFont: 'Fraunces', bodyFont: 'Hanken Grotesk', bg: '#fbfaf7', card: '#ffffff', ink: '#1d2a26', accent: '#1f6f5c', radius: 12, btn: 'soft' }, blocks: [
    ppB('hero', { layout: 'cover', height: 'l', kicker: '{{studio.name}}', title: 'A proposal for {{client.names}}', sub: '{{event.date}} · {{event.venue}}', src: '' }),
    ppB('letter', { title: 'Hi {{client.firstName}},', text: 'Thank you for the time on our call. I wrote down what matters most to you, and this page is built around it.\n\nBelow is how I would handle your day, what you receive, and what it costs. Nothing here is a surprise later.', sign: '{{studio.owner}}', src: '' }),
    ppB('list', { title: 'What you get, and why it matters', items: [{ q: 'A plan made with you', a: 'We build the timeline together before the day, so nothing important is left to chance.' }, { q: 'One person to talk to', a: 'You talk to the person doing the work, from today until delivery.' }, { q: 'Coverage that does not watch the clock', a: 'If the day runs late, you are not paying attention to my hours.' }, { q: 'Dates in writing', a: 'When you get your gallery is written in your agreement, so you never have to wonder.' }] }),
    ppB('gallery', { layout: 'mosaic', cols: 3, srcs: [] }),
    ppB('quote', { layout: 'big', sample: 1, text: 'The whole thing was simple, and the result was exactly what we asked for.', who: 'A past client' }),
    ppB('columns', { tone: 'card', title: 'Why clients choose us', items: [{ q: 'You know what happens next', a: 'Every step is laid out, from today to delivery.' }, { q: 'You are not a number', a: 'I take a limited number of dates so each one gets my full attention.' }, { q: 'The safe choice', a: 'This day happens once. Everything I do is built so it goes right.' }] }),
    ppB('video', { url: '' }),
    ppB('packages', { layout: 'cards', star: 1, starLabel: 'Recommended', title: 'Your options', note: 'Pick the one that fits. Extras are on the next step.' }),
    ppB('addons', { title: 'Extras', note: 'Add any of these after you choose a package.' }),
    ppB('steps', { title: 'What happens next', items: PP_NEXT }),
    ppB('faq', { title: 'Questions', items: [{ q: 'Can we change the package later?', a: 'Yes. Tell me before the final payment and I will update it.' }, { q: 'What if our date changes?', a: 'Tell me as soon as you know and I will do my best to move with you.' }, { q: 'How do payments work?', a: 'The retainer holds your date. The rest follows the schedule shown before you pay.' }] }),
    ppB('cta', { tone: 'accent', title: 'Ready when you are', text: 'Choose a package and your date is held today.', label: 'See the options' })] })],
  ['letter', 'A personal letter', () => ({ style: { width: 'narrow', headFont: 'Libre Caslon Text', bodyFont: 'Public Sans', bg: '#eef1f4', card: '#ffffff', ink: '#1b2430', accent: '#2f4b7c', radius: 6, btn: 'soft' }, blocks: [
    ppB('hero', { layout: 'frame', height: 'm', kicker: 'For {{client.names}}', title: 'Here is what I would do for your day', sub: '{{event.date}}', src: '' }),
    ppB('letter', { title: '{{client.firstName}},', text: 'It was good to talk. You told me what you want to remember about this day, and what you are worried about. I kept both in mind while I put this together.\n\nYou will find one page here, not a brochure. What I would do, what you receive, and the price. If something is missing, write back and I will add it.', sign: '{{studio.owner}}', src: '' }),
    ppB('image', { wide: true, src: '', caption: '' }),
    ppB('list', { cols: 1, title: 'What working with me looks like', items: [{ q: 'Before', a: 'A planning call and a timeline we agree on together.' }, { q: 'On the day', a: 'I arrive early, I know the plan, and I stay out of the way.' }, { q: 'After', a: 'A preview first, then your full gallery on the date in your agreement.' }] }),
    ppB('quote', { sample: 1, text: 'We felt looked after from the first message to the day we got our photos.', who: 'A past client' }),
    ppB('packages', { title: 'The options', note: 'Each one includes everything above.' }),
    ppB('steps', { title: 'To book', items: PP_NEXT })] })],
  ['team', 'Photo and film together', () => ({ style: { width: 'wide', headFont: 'Bricolage Grotesque', bodyFont: 'Inter', bg: '#f7f7f5', card: '#ffffff', ink: '#16181d', accent: '#a16207', radius: 16, btn: 'pill' }, blocks: [
    ppB('hero', { layout: 'split', height: 'l', kicker: 'Photo and film', title: '{{client.names}}', sub: '{{event.date}} · {{event.venue}}', src: '' }),
    ppB('text', { text: 'Hi {{client.firstName}},\n\nOne team for photo and film means one plan, one timeline and nobody getting in each other\'s way. Here is how it works and what it costs.' }),
    ppB('columns', { title: 'One team, two crafts', items: [{ q: 'Photo', a: 'The portraits, the families, and everything in between.' }, { q: 'Film', a: 'The vows, the speeches and the sound of the day.' }, { q: 'Together', a: 'We share one plan, so you are never pulled in two directions.' }] }),
    ppB('gallery', { layout: 'strip', srcs: [] }),
    ppB('video', { url: '' }),
    ppB('timeline', { tone: 'card', title: 'A sample day with us', note: 'Yours is built with you. This shows how the pieces fit.', items: [{ q: '1:00 PM', a: 'We arrive and film details while you get ready.' }, { q: '3:00 PM', a: 'First look and portraits, before guests arrive.' }, { q: '4:30 PM', a: 'Ceremony, with clean sound on the vows.' }, { q: '5:15 PM', a: 'Family photos, kept short with a list we make together.' }, { q: '7:00 PM', a: 'Speeches, first dance and the party.' }] }),
    ppB('quote', { layout: 'big', sample: 1, text: 'We barely noticed them, and somehow they caught everything.', who: 'A past client' }),
    ppB('packages', { layout: 'cards', star: 1, starLabel: 'Recommended', title: 'Packages', note: 'Photo, film, or both.' }),
    ppB('addons', { title: 'Extras' }),
    ppB('faq', { title: 'Questions', items: [{ q: 'Do we need both?', a: 'No. Each package says what it includes. Most people who book both tell us the film is what they watch and the photos are what they hang.' }, { q: 'When do we receive everything?', a: 'The dates for your gallery and your film are written in your agreement.' }] }),
    ppB('cta', { tone: 'ink', title: 'Hold your date', text: 'Choose a package, sign and pay the retainer. It takes a few minutes.', label: 'See the packages' })] })],
  ['photo', 'Photo first', () => ({ style: { width: 'wide', headFont: 'Cormorant Garamond', bodyFont: 'Jost', bg: '#f6f2ec', card: '#ffffff', ink: '#2a2622', accent: '#2a2622', radius: 2, btn: 'square' }, blocks: [
    ppB('hero', { layout: 'center', height: 'l', title: '{{client.names}}', sub: 'A proposal for {{event.date}}', src: '' }),
    ppB('text', { align: 'center', text: 'Thank you for thinking of us. The photographs say most of it. The rest is below.' }),
    ppB('gallery', { layout: 'mosaic', cols: 3, srcs: [] }),
    ppB('split', { side: 'left', src: '', title: 'How we work', text: 'We listen first, plan carefully, and keep you updated at every step, so there are no surprises on the day or after it.' }),
    ppB('quote', { layout: 'big', sample: 1, text: 'Easy to work with from the first call, and the result was better than we hoped.', who: 'A past client' }),
    ppB('packages', { layout: 'cards', title: 'Your options' })] })],
  ['dark', 'Dark and modern', () => ({ style: { width: 'medium', headFont: 'Space Grotesk', bodyFont: 'Inter', bg: '#0f1014', card: '#191b22', ink: '#f2f2f5', accent: '#9ee37d', radius: 14, btn: 'pill' }, blocks: [
    ppB('hero', { layout: 'cover', height: 'l', kicker: '{{studio.name}}', title: '{{client.names}}', sub: '{{event.date}} · {{event.venue}}', src: '' }),
    ppB('video', { url: '' }),
    ppB('list', { title: 'What you get', items: [{ q: 'One plan', a: 'Agreed with you before the day.' }, { q: 'One point of contact', a: 'The person doing the work.' }, { q: 'Dates in writing', a: 'Delivery is in your agreement.' }, { q: 'No surprises', a: 'The price here is the price.' }] }),
    ppB('band', { height: 'm', text: 'This day happens once.', sub: 'Everything here is built so it goes right.', src: '' }),
    ppB('packages', { layout: 'cards', star: 1, starLabel: 'Recommended', title: 'Pick a package' }),
    ppB('steps', { title: 'Then', items: PP_NEXT })] })],
  ['simple', 'Clean and simple', () => ({ style: { width: 'narrow' }, blocks: [
    ppB('hero', { title: '{{client.names}}', sub: '{{event.date}}', height: 's' }), ppB('text', { text: 'Hi {{client.firstName}},\n\nThank you for telling me about your plans. Here is everything in one place: what I suggest, what it costs, and how to book.' }),
    ppB('packages', { title: 'Choose your package', note: 'Pick the one that fits. You can add extras on the next step.' }), ppB('faq', { title: 'Good to know', items: [{ q: 'How do we book?', a: 'Choose a package, sign the agreement and make the first payment. All three happen right here.' }, { q: 'What happens after we book?', a: 'You get a confirmation right away, and I will be in touch with next steps.' }] })] })],
  ['short', 'One screen', () => ({ style: { width: 'narrow', headFont: 'Sora', bodyFont: 'Inter', radius: 10, btn: 'pill' }, blocks: [
    ppB('heading', { text: 'Your proposal, {{client.firstName}}', align: 'center' }), ppB('text', { align: 'center', text: 'Everything we talked about, with prices. Pick an option to book.' }), ppB('packages', { title: '' }),
    ppB('steps', { title: '', items: [{ q: 'Pick', a: '' }, { q: 'Sign', a: '' }, { q: 'Pay', a: '' }] })] })],
  // Five designs in the same looks as the website templates (src/site.js on the hosted version), so a studio's site and its proposals match.
  ['w-editorial', 'Editorial (matches the Editorial website)', () => ({ style: { width: 'wide', headFont: 'Fraunces', bodyFont: 'Figtree', bg: '#e9edef', card: '#f6f8f9', ink: '#10161c', accent: '#4a1f3d', radius: 0, btn: 'square' }, blocks: [
    ppB('hero', { layout: 'split', height: 'l', kicker: 'A proposal', title: '{{client.names}}', sub: '{{event.date}} · {{event.venue}}', src: '' }),
    ppB('letter', { title: 'Dear {{client.firstName}},', text: 'Thank you for telling me about your day. I have photographed days like yours and days nothing like it, and the ones that go best all start the same way: with a plan you trust.\n\nThis page is that plan. What I would photograph, what you receive, and how to hold your date.', sign: '{{studio.owner}}' }),
    ppB('gallery', { layout: 'offset', cols: 3, srcs: [] }),
    ppB('band', { height: 'l', text: 'Photographs that look like how it felt.', src: '' }),
    ppB('split', { side: 'right', src: '', title: 'How I work', text: 'I plan the day with you, stay out of the way while it happens, and step in only when a moment needs it. You will not spend your day posing.' }),
    ppB('quote', { layout: 'big', sample: 1, text: 'We forgot the camera was there, and then the photos made us cry.', who: 'A past client' }),
    ppB('packages', { layout: 'cards', star: 1, starLabel: 'Recommended', title: 'Collections', note: 'Choose the one that fits your day.' }),
    ppB('addons', { title: 'Extras' }),
    ppB('steps', { tone: 'card', title: 'To hold your date', items: PP_NEXT }),
    ppB('faq', { title: 'Questions', items: [{ q: 'When do we get our photos?', a: 'A preview first, and the full gallery by the date written in your agreement.' }, { q: 'Do you travel?', a: 'Yes. Travel is quoted before you book, so there are no surprises.' }, { q: 'What if it rains?', a: 'We plan a second spot ahead of time, so the day does not depend on the weather.' }] })] })],
  ['w-cinema', 'Cinema (matches the Cinema website)', () => ({ style: { width: 'medium', headFont: 'Syne', bodyFont: 'DM Sans', bg: '#0a0d14', card: '#141925', ink: '#f4efe6', accent: '#ffb35c', radius: 4, btn: 'soft' }, blocks: [
    ppB('hero', { layout: 'center', height: 'l', kicker: 'A film for', title: '{{client.names}}', sub: '{{event.date}}', src: '' }),
    ppB('video', { url: '' }),
    ppB('text', { text: 'Hi {{client.firstName}},\n\nYou will forget most of what was said on the day. The film is how you get it back: the vows, the voices, the room. Here is how I would film yours.' }),
    ppB('list', { cols: 1, title: 'The films you receive', items: [{ q: 'Highlight film', a: 'The day in a few minutes, cut to music.' }, { q: 'Full ceremony', a: 'Every word, with clean sound.' }, { q: 'Speeches', a: 'Each toast, start to finish.' }] }),
    ppB('band', { height: 'm', text: 'Sound is half the film.', sub: 'Every speaker gets a microphone, with a backup recording.', src: '' }),
    ppB('timeline', { title: 'How I film the day', items: [{ q: 'Before', a: 'A call about the people and moments that matter most to you.' }, { q: 'Morning', a: 'Details, letters and getting ready, filmed quietly.' }, { q: 'Ceremony', a: 'Several cameras, so nothing depends on one angle.' }, { q: 'Evening', a: 'Speeches, first dance and the party.' }] }),
    ppB('quote', { layout: 'big', sample: 1, text: 'We have watched it more times than we can count.', who: 'A past client' }),
    ppB('packages', { layout: 'cards', title: 'Film packages' }),
    ppB('steps', { tone: 'card', title: 'To book', items: PP_NEXT })] })],
  ['w-airy', 'Airy (matches the Airy website)', () => ({ style: { width: 'medium', headFont: 'Cormorant Garamond', bodyFont: 'Manrope', bg: '#fbfbf8', card: '#ffffff', ink: '#2a2e29', accent: '#5f7a63', radius: 22, btn: 'pill' }, blocks: [
    ppB('hero', { layout: 'frame', height: 'm', title: '{{client.names}}', sub: '{{event.date}}', src: '' }),
    ppB('text', { align: 'center', text: 'Thank you for thinking of me for your day. Everything you need to decide is on this page.' }),
    ppB('gallery', { layout: 'grid', cols: 3, srcs: [] }),
    ppB('split', { side: 'left', src: '', title: 'A calm day', text: 'I build the photo timeline with you, so there is time for the two of you and nothing feels rushed. Your families get a short list and a clear plan.' }),
    ppB('quote', { layout: 'big', sample: 1, text: 'So gentle with our families, and the photos are everything we hoped for.', who: 'A past client' }),
    ppB('packages', { tone: 'card', title: 'Your options', note: 'Pick one. Extras are on the next step.' }),
    ppB('addons', { title: 'Extras' }),
    ppB('faq', { title: 'Good to know', items: [{ q: 'How do we book?', a: 'Choose an option, sign the agreement and pay the retainer, all on this page.' }, { q: 'Can we add hours later?', a: 'Yes, if the day still allows it. Tell me as early as you can.' }] }),
    ppB('cta', { title: 'I would love to be there', text: 'Choose an option and your date is held.', label: 'See the options' })] })],
  ['w-wild', 'Wild (matches the Wild website)', () => ({ style: { width: 'wide', headFont: 'Bricolage Grotesque', bodyFont: 'Public Sans', bg: '#0f1d18', card: '#172a23', ink: '#ece6d6', accent: '#9fd0e6', radius: 2, btn: 'pill' }, blocks: [
    ppB('hero', { layout: 'cover', height: 'l', kicker: 'Your elopement', title: '{{client.names}}', sub: '{{event.date}} · {{event.venue}}', src: '' }),
    ppB('text', { text: 'Hi {{client.firstName}},\n\nHere is the plan for your elopement: where we go, how the day runs, and what it costs. You bring the vows. I handle the rest.' }),
    ppB('columns', { title: 'How it goes', items: [{ q: 'Before', a: 'I help you choose the place, the time of day and the permits.' }, { q: 'The day', a: 'We hike, you say your vows, and I photograph all of it.' }, { q: 'After', a: 'A preview first, then your full gallery.' }] }),
    ppB('band', { height: 'l', text: 'No audience. No schedule but yours.', src: '' }),
    ppB('timeline', { title: 'A sample day', note: 'Yours is planned around the light and the trail.', items: [{ q: 'Sunrise', a: 'We meet at the trailhead with coffee and headlamps.' }, { q: 'Morning', a: 'Vows at the overlook, then portraits while the light is soft.' }, { q: 'Midday', a: 'A picnic, a rest, and a second location if you want one.' }, { q: 'Sunset', a: 'One more walk for the last light.' }] }),
    ppB('gallery', { layout: 'offset', cols: 2, srcs: [] }),
    ppB('packages', { layout: 'cards', title: 'Elopement packages' }),
    ppB('steps', { tone: 'card', title: 'To hold your date', items: PP_NEXT }),
    ppB('faq', { title: 'Questions', items: [{ q: 'What if the weather turns?', a: 'We keep a second place and a second time ready, and decide together that morning.' }, { q: 'Can family come?', a: 'Yes. Tell me how many, and I will plan a place that works for everyone.' }, { q: 'How hard is the hike?', a: 'As hard as you want it to be. There are places a short walk from the car.' }] })] })],
  ['w-mono', 'Mono (matches the Mono website)', () => ({ style: { width: 'narrow', headFont: 'Hanken Grotesk', bodyFont: 'Hanken Grotesk', bg: '#ffffff', card: '#f2f2f2', ink: '#0a0a0a', accent: '#0a0a0a', radius: 0, btn: 'square' }, blocks: [
    ppB('heading', { text: '{{client.names}}' }), ppB('text', { text: '{{event.date}}\n\nA proposal for your day: the coverage, the price, and how to book.' }), ppB('image', { wide: true, src: '' }),
    ppB('list', { cols: 1, title: 'Included', items: [{ q: 'Planning', a: 'A timeline we agree on.' }, { q: 'Coverage', a: 'As listed in your package.' }, { q: 'Delivery', a: 'On the date in your agreement.' }] }),
    ppB('gallery', { layout: 'strip', srcs: [] }),
    ppB('packages', { title: 'Coverage' }), ppB('steps', { title: '', items: [{ q: 'Choose', a: '' }, { q: 'Sign', a: '' }, { q: 'Pay the retainer', a: '' }] })] })]
];
const ppTemplates = () => (S.settings.proposalTpls = S.settings.proposalTpls || []);
/* The same starting designs, written for a business that is not weddings: no event date, no photos, plain words about the work. */
const PP_NEXT_OTHER = [{ q: 'Choose your option', a: 'Pick the one that fits.' }, { q: 'Sign the agreement', a: 'It is on this page and takes about two minutes.' }, { q: 'Make your first payment', a: 'That reserves your place, and we set the first session.' }];
const PP_STARTERS_OTHER = [
  ['full', 'Complete: the full pitch (start here)', () => ({ style: { width: 'wide', headFont: 'Fraunces', bodyFont: 'Hanken Grotesk', bg: '#fbfaf7', card: '#ffffff', ink: '#1d2a26', accent: '#1f6f5c', radius: 12, btn: 'soft' }, blocks: [
    ppB('hero', { layout: 'center', height: 'm', kicker: '{{studio.name}}', title: 'A proposal for {{client.firstName}}', sub: '', src: '' }),
    ppB('letter', { title: 'Hi {{client.firstName}},', text: 'Thank you for the time on our call. I wrote down where you are now and where you want to be, and this page is built around that.\n\nBelow is what we would work on, what you get, and what it costs. Nothing here is a surprise later.', sign: '{{studio.owner}}', src: '' }),
    ppB('list', { title: 'What you get, and why it matters', items: [{ q: 'A plan built around you', a: 'We start from where you are today, not from a template.' }, { q: 'One person to talk to', a: 'You work with me directly, from the first session to the last.' }, { q: 'Clear next steps', a: 'After every session you know what to do next, and why.' }, { q: 'Dates in writing', a: 'What happens and when is written in your agreement.' }] }),
    ppB('columns', { tone: 'card', title: 'How we work', items: [{ q: 'You know what happens next', a: 'Every step is laid out, from today to the finish.' }, { q: 'You are not a number', a: 'I take a limited number of clients so each one gets my full attention.' }, { q: 'No guesswork', a: 'You get a clear plan and help carrying it out.' }] }),
    ppB('packages', { layout: 'cards', star: 1, starLabel: 'Recommended', title: 'Your options', note: 'Pick the one that fits.' }),
    ppB('steps', { title: 'What happens next', items: PP_NEXT_OTHER }),
    ppB('faq', { title: 'Questions', items: [{ q: 'Can I change options later?', a: 'Yes. Tell me and I will update it.' }, { q: 'How do payments work?', a: 'The first payment starts the work. The rest follows the schedule shown before you pay.' }, { q: 'What if I need to pause?', a: 'Tell me as soon as you know and we will work out the dates.' }] }),
    ppB('cta', { tone: 'accent', title: 'Ready when you are', text: 'Choose an option and we get started.', label: 'See the options' })] })],
  ['letter', 'A personal letter', () => ({ style: { width: 'narrow', headFont: 'Libre Caslon Text', bodyFont: 'Public Sans', bg: '#eef1f4', card: '#ffffff', ink: '#1b2430', accent: '#2f4b7c', radius: 6, btn: 'soft' }, blocks: [
    ppB('hero', { layout: 'center', height: 's', kicker: 'For {{client.firstName}}', title: 'Here is what I would do with you', sub: '', src: '' }),
    ppB('letter', { title: '{{client.firstName}},', text: 'It was good to talk. You told me what you want to change and what has been getting in the way. I kept both in mind while I put this together.\n\nYou will find one page here, not a brochure. What we would do, what you get, and the price. If something is missing, write back and I will add it.', sign: '{{studio.owner}}', src: '' }),
    ppB('list', { cols: 1, title: 'What working with me looks like', items: [{ q: 'First', a: 'A kickoff call where we set the plan and the first steps.' }, { q: 'Each week', a: 'A session, clear next steps, and answers when you get stuck.' }, { q: 'Along the way', a: 'We look at the numbers together and change the plan when they say to.' }] }),
    ppB('packages', { title: 'The options', note: 'Each one includes everything above.' }),
    ppB('steps', { title: 'To get started', items: PP_NEXT_OTHER })] })],
  ['short', 'Short and direct', () => ({ style: { width: 'narrow', headFont: 'Bricolage Grotesque', bodyFont: 'Inter', bg: '#f7f7f5', card: '#ffffff', ink: '#16181d', accent: '#a16207', radius: 16, btn: 'pill' }, blocks: [
    ppB('hero', { layout: 'center', height: 's', kicker: '{{studio.name}}', title: 'Your proposal, {{client.firstName}}', sub: '', src: '' }),
    ppB('text', { align: 'left', text: 'Here are the options we talked about. Pick one, sign, and make the first payment. It takes a few minutes.' }),
    ppB('packages', { layout: 'cards', title: 'Your options', note: '' }),
    ppB('steps', { tone: 'card', title: 'To get started', items: PP_NEXT_OTHER })] })]
];
const ppKw = (wed, other) => (typeof S !== 'undefined' && S.settings && (S.settings.studio || {}).kind === 'other' ? other : wed);
const ppStarters = () => (typeof S !== 'undefined' && S.settings && (S.settings.studio || {}).kind === 'other' ? PP_STARTERS_OTHER : PP_STARTERS);
function ppStart(key) { const st = ppStarters().find(x => x[0] === key); if (st) return st[2](); const t = ppTemplates().find(x => x.id === key); if (!t) return null; const page = clone(t.page); page.blocks.forEach(b => { b.id = ppId(); }); return page; }
const ppStartOptions = () => [['', 'Plain: a note and the packages']].concat(ppStarters().map(s => [s[0], 'Designed: ' + s[1]])).concat(ppTemplates().map(t => [t.id, 'Your template: ' + t.name]));

/* ---------- the builder ---------- */
let PB = null, PBX = { tab: 'blocks', sel: null, dirty: false, phone: false };
const pbIn = (label, path, val, o = {}) => `<label class="field ${o.full ? 'full' : ''}"><span>${esc(label)}</span><input data-pb="${path}" id="pb-${path.replace(/\./g, '-')}" type="${o.type || 'text'}" value="${esc(val == null ? '' : val)}" ${o.attrs || ''}>${o.help ? `<small>${esc(o.help)}</small>` : ''}</label>`;
const pbArea = (label, path, val, o = {}) => `<label class="field full"><span>${esc(label)}</span><textarea data-pb="${path}" id="pb-${path.replace(/\./g, '-')}" style="min-height:${o.h || 80}px" ${o.attrs || ''}>${esc(val == null ? '' : val)}</textarea>${o.help ? `<small>${esc(o.help)}</small>` : ''}</label>`;
const pbSel = (label, path, list, val, o = {}) => `<label class="field ${o.full ? 'full' : ''}"><span>${esc(label)}</span><select data-pb="${path}" id="pb-${path.replace(/\./g, '-')}">${opts(list, val)}</select></label>`;
const pbPhoto = (label, path, val, many) => `<div class="field full"><span>${esc(label)}</span>${many ? `<textarea data-pb="${path}" id="pb-${path.replace(/\./g, '-')}" style="min-height:70px" placeholder="One photo link per line (https://)">${esc((val || []).join('\n'))}</textarea>` : `<input data-pb="${path}" id="pb-${path.replace(/\./g, '-')}" value="${esc(val || '')}" placeholder="https://">`}
  ${typeof pbUpload === 'function' ? `<label class="btn sm pb-up"><input type="file" accept="image/*" ${many ? 'multiple' : ''} data-chg="pb.up" data-path="${path}" data-many="${many ? 1 : ''}" id="pb-up-${path.replace(/\./g, '-')}">Upload ${many ? 'photos' : 'a photo'}</label>` : '<small>Paste a link to a photo that is already online. Uploading from your computer works once the CRM is on your own Cloudflare account.</small>'}</div>`;
const pbChk = (label, path, val) => `<label class="check full"><input type="checkbox" data-pb="${path}" id="pb-${path.replace(/\./g, '-')}" ${val ? 'checked' : ''}><span>${esc(label)}</span></label>`;
function pbOpen(prId) { const pr = S.proposals.find(x => x.id === prId); if (!pr) return; PB = { id: pr.id, tpl: false, title: pr.title, message: pr.message || '', packageIds: pr.packageIds.slice(), addonIds: pr.addonIds.slice(), contractTplId: pr.contractTplId, planTplId: pr.planTplId, page: clone(pr.page || ppStart('simple')) }; PBX = { tab: 'blocks', sel: null, dirty: !pr.page, phone: false }; closeModal(); go('proposal-edit'); }
function pbOpenTpl(id) { const t = ppTemplates().find(x => x.id === id); PB = { id: t ? t.id : '', tpl: true, title: t ? t.name : 'New template', packageIds: t && t.packageIds ? t.packageIds.filter(x => pkg(x)) : [], page: clone(t ? t.page : ppStart('simple')) }; PBX = { tab: 'blocks', sel: null, dirty: !t, phone: false }; closeModal(); go('proposal-edit'); }
/* The ready-made designs, shown as small pictures so they can be seen and chosen, not read from a list. */
const ppDesigns = () => ppStarters().map(s => [s[0], s[1].replace(/ \(.*$/, ''), s[2]().style || {}]);
function ppSwatchFonts() { if (typeof document === 'undefined') return; const fams = []; ppDesigns().forEach(d => [d[2].headFont, d[2].bodyFont].forEach(f => { if (f && PP_FONTS.includes(f) && !fams.includes(f)) fams.push(f); })); if (!fams.length || document.getElementById('pp-sw-fonts')) return; const l = document.createElement('link'); l.id = 'pp-sw-fonts'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?' + fams.map(f => 'family=' + f.replace(/ /g, '+') + ':wght@400;600').join('&') + '&display=swap'; document.head.appendChild(l); }
const ppSwatch = st => { const bg = st.bg || '#ffffff', card = st.card || '#f3f3f1', ink = st.ink || '#1c1c1c', acc = st.accent || '#1c1c1c', r = st.btn === 'pill' ? 99 : st.btn === 'square' ? 0 : 6, dark = parseInt(acc.slice(1, 3), 16) * .3 + parseInt(acc.slice(3, 5), 16) * .59 + parseInt(acc.slice(5, 7), 16) * .11 < 150;
  return `<div class="pp-sw" aria-hidden="true" style="background:${esc(bg)};color:${esc(ink)}"><b style="font-family:'${esc(st.headFont || 'inherit')}',serif">${ppKw('Ava &amp; Ryan', 'Jordan Lee')}</b><span style="font-family:'${esc(st.bodyFont || 'inherit')}',sans-serif">${ppKw('Your day, your way', 'Your plan, in plain words')}</span><i style="background:${esc(card)};border-radius:${Math.min(10, st.radius || 0)}px"><u style="background:${esc(ink)}"></u><u style="background:${esc(ink)}"></u></i><em style="background:${esc(acc)};color:${dark ? '#fff' : '#111'};border-radius:${r}px;font-family:'${esc(st.bodyFont || 'inherit')}',sans-serif">${ppKw('Book', 'Start')}</em></div>`; };
function ppPicker() { ppSwatchFonts(); const mine = ppTemplates();
  return `<div class="field full"><span>How the page looks</span><input type="hidden" name="start" id="f-start" value=""><div class="pp-pick" role="radiogroup" aria-label="How the page looks"><button type="button" class="pp-tile on" role="radio" aria-checked="true" data-act="pp.pick" data-k=""><div class="pp-sw plain" aria-hidden="true"><span>A note and your packages</span></div><b>Plain</b></button>${ppDesigns().map(d => `<button type="button" class="pp-tile" role="radio" aria-checked="false" data-act="pp.pick" data-k="${d[0]}">${ppSwatch(d[2])}<b>${esc(d[1])}</b></button>`).join('')}${mine.map(t => `<button type="button" class="pp-tile" role="radio" aria-checked="false" data-act="pp.pick" data-k="${esc(t.id)}">${ppSwatch(t.page.style || {})}<b>${esc(t.name)}</b></button>`).join('')}</div><small>Choose a design, then press "Design the page" to add your photos and words.</small></div>`; }
ACT['pp.pick'] = (d, el) => { const box = el.closest('.pp-pick'); box.querySelectorAll('.pp-tile').forEach(b => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }); box.parentNode.querySelector('#f-start').value = d.k || ''; const t = ppTemplates().find(x => x.id === d.k), f = box.closest('form'), ids = t && (t.packageIds || []).filter(x => pkg(x)); if (f && ids && ids.length) f.querySelectorAll('[name="packageIds[]"]').forEach(c => { c.checked = ids.includes(c.value); }); };
ACT['pp.tplFrom'] = d => { const st = ppStarters().find(x => x[0] === d.k); if (!st) return; PB = { id: '', tpl: true, title: st[1].replace(/ \(.*$/, ''), packageIds: [], page: ppStart(d.k) }; PBX = { tab: 'blocks', sel: null, dirty: true, phone: false }; closeModal(); go('proposal-edit'); };
const ppGallery = () => { ppSwatchFonts(); return `<h2 style="margin:0 0 10px">Ready-made designs</h2><div class="pp-gal">${ppDesigns().map(d => `<div class="card pp-gcard">${ppSwatch(d[2])}<div class="row between"><b>${esc(d[1])}</b><span class="row" style="gap:6px"><button class="btn sm ghost" data-act="pp.look" data-k="${d[0]}">Preview</button><button class="btn sm" data-act="pp.tplFrom" data-k="${d[0]}">Open</button></span></div></div>`).join('')}</div>`; };
/* A full preview of a ready-made design, for the studio only: sample photos, sample reviews and the studio's first two packages. */
function ppLook(key) { const page = ppStart(key); if (!page) return ''; const p = activeProjects()[0] || null, pks = S.packages.slice(0, 3);
  return `<div class="pp pp-look" style="${esc(ppVars(page.style))}"><div class="pp-in">${ppPage({ page }, p, { sample: true, packages: b => (pks.length ? ppPacks(pks, b, { sel: pks[0].id }) : '') })}</div></div>`; }
ACT['pp.look'] = d => { const st = ppStarters().find(x => x[0] === d.k); if (!st) return; openModal(st[1].replace(/ \(.*$/, ''), `<p class="small muted" style="margin-bottom:10px">The photos and the review are samples. Your clients never see them: you add your own.</p><div class="pp-look-box">${ppLook(d.k)}</div><div class="modal-foot"><button class="btn primary" data-act="pp.tplFrom" data-k="${esc(d.k)}">Open this design</button></div>`, { wide: true }); };
/* Photo spots that are still empty, and filling them all from one pick of files. */
const pbSpotList = () => { const out = []; if (!PB) return out; PB.page.blocks.forEach(b => { if (['hero', 'image', 'split', 'band'].includes(b.type) && !b.src) out.push({ b, many: false }); else if (b.type === 'gallery' && !(b.srcs || []).length) out.push({ b, many: true }); }); return out; };
const pbSpots = () => pbSpotList().length;
CHG['pb.fill'] = async (v, d, el) => {
  const files = Array.from(el.files || []).slice(0, 24), spots = pbSpotList(); if (!files.length || !spots.length || typeof pbUpload !== 'function') return; const lab = el.closest('label'); if (lab) lab.lastChild.textContent = 'Uploading…';
  try { const urls = []; for (const f of files) urls.push(await pbUpload(f)); const one = spots.filter(s => !s.many), many = spots.filter(s => s.many); one.forEach(s => { if (urls.length > many.length) s.b.src = urls.shift(); });
    many.forEach((s, i) => { const n = Math.ceil(urls.length / (many.length - i)); s.b.srcs = urls.splice(0, Math.min(8, n)); }); pbTouch(); const left = pbSpots(); toast(left ? `Photos added. ${left} ${left === 1 ? 'spot is' : 'spots are'} still empty.` : 'Photos added to every spot.'); render(); }
  catch (e) { toast(e.message || 'Those photos could not be uploaded.', 'bad'); render(); }
};
ACT['proposal.design'] = d => pbOpen(d.id);
ACT['pp.tplEdit'] = d => pbOpenTpl(d.id);
ACT['pp.tplDel'] = d => { S.settings.proposalTpls = ppTemplates().filter(t => t.id !== d.id); toast('Template deleted'); commit(); };
function pbBlockSettings(b, i) {
  const P = `page.blocks.${i}.`, align = pbSel('Line up', P + 'align', [['left', 'Left'], ['center', 'Centered']], b.align || 'left');
  const body = {
    hero: () => pbSel('Layout', P + 'layout', [['cover', 'Words over the photo'], ['center', 'Words centered on the photo'], ['split', 'Photo beside the words'], ['frame', 'Words above a framed photo']], b.layout || 'cover') + pbSel('Height', P + 'height', [['s', 'Short'], ['m', 'Medium'], ['l', 'Tall']], b.height || 'm') + pbIn('Small line above (optional)', P + 'kicker', b.kicker, { full: true }) + pbIn('Headline', P + 'title', b.title, { full: true }) + pbIn('Line under it', P + 'sub', b.sub, { full: true }) + pbPhoto('Cover photo', P + 'src', b.src) + pbChk('Show my logo', P + 'logo', b.logo),
    heading: () => pbIn('Heading', P + 'text', b.text, { full: true }) + align,
    text: () => pbArea('Text', P + 'text', b.text, { h: 120 }) + align,
    image: () => pbPhoto('Photo', P + 'src', b.src) + pbIn('Caption (optional)', P + 'caption', b.caption, { full: true }) + `<label class="check full"><input type="checkbox" data-pb="${P}wide" id="pb-${P.replace(/\./g, '-')}wide" ${b.wide ? 'checked' : ''}><span>Full width</span></label>`,
    gallery: () => pbSel('Layout', P + 'layout', [['grid', 'Even grid'], ['mosaic', 'One large, the rest small'], ['offset', 'Staggered'], ['strip', 'One row to swipe']], b.layout || 'grid') + (['mosaic', 'strip'].includes(b.layout) ? '' : pbSel('Photos across', P + 'cols', [[2, '2'], [3, '3'], [4, '4']], b.cols || 3)) + pbPhoto('Photos', P + 'srcs', b.srcs, true),
    split: () => pbPhoto('Photo', P + 'src', b.src) + pbSel('Photo on the', P + 'side', [['left', 'Left'], ['right', 'Right']], b.side || 'left') + pbIn('Heading', P + 'title', b.title, { full: true }) + pbArea('Text', P + 'text', b.text, { h: 100 }),
    video: () => pbIn('Video link', P + 'url', b.url, { full: true, attrs: 'placeholder="https://"', help: 'A YouTube or Vimeo link, or a link to an MP4 file.' }),
    quote: () => (b.sample ? '<p class="note small full">These are sample words. Clients do not see this block until you put in a real review.</p>' : '') + pbArea('What they said', P + 'text', b.text, { h: 80 }) + pbIn('Who said it', P + 'who', b.who, { full: true }) + pbSel('Size', P + 'layout', [['', 'Normal'], ['big', 'Large and centered']], b.layout || '') + pbPhoto('Their photo (optional)', P + 'src', b.src),
    band: () => pbPhoto('Photo', P + 'src', b.src) + pbIn('Words over the photo', P + 'text', b.text, { full: true }) + pbIn('Line under them (optional)', P + 'sub', b.sub, { full: true }) + pbSel('Height', P + 'height', [['s', 'Short'], ['m', 'Medium'], ['l', 'Tall']], b.height || 'm'),
    list: () => pbIn('Heading (optional)', P + 'title', b.title, { full: true }) + pbArea('One item per line, then a bar, then why it matters', P + 'items', (b.items || []).map(x => `${x.q} | ${x.a}`).join('\n'), { h: 130, attrs: 'placeholder="A plan made with you | So nothing is left to chance."' }) + pbSel('Columns', P + 'cols', [[2, 'Two'], [1, 'One']], Number(b.cols) === 1 ? 1 : 2),
    letter: () => pbIn('Greeting', P + 'title', b.title, { full: true }) + pbArea('Your note', P + 'text', b.text, { h: 160 }) + pbIn('Signed', P + 'sign', b.sign, { full: true }) + pbPhoto('Your photo (optional)', P + 'src', b.src),
    timeline: () => pbIn('Heading (optional)', P + 'title', b.title, { full: true }) + pbIn('Line under the heading (optional)', P + 'note', b.note, { full: true }) + pbArea('One line each: the time, then a bar, then what happens', P + 'items', (b.items || []).map(x => `${x.q} | ${x.a}`).join('\n'), { h: 130, attrs: 'placeholder="3:00 PM | First look and portraits"' }),
    cta: () => pbIn('Heading', P + 'title', b.title, { full: true }) + pbArea('Line under it (optional)', P + 'text', b.text, { h: 60 }) + pbIn('Words on the button', P + 'label', b.label, { full: true }) + '<p class="small muted full">The button takes the client to the packages.</p>',
    faq: () => pbIn('Heading (optional)', P + 'title', b.title, { full: true }) + pbArea('One question per line, then a bar, then the answer', P + 'items', (b.items || []).map(x => `${x.q} | ${x.a}`).join('\n'), { h: 130, attrs: 'placeholder="When do we get our photos? | Within eight weeks."' }),
    steps: () => pbIn('Heading (optional)', P + 'title', b.title, { full: true }) + pbArea('One step per line, then a bar, then a short description', P + 'items', (b.items || []).map(x => `${x.q} | ${x.a}`).join('\n'), { h: 130, attrs: 'placeholder="Pick a package | Choose the one that fits."' }),
    columns: () => pbIn('Heading (optional)', P + 'title', b.title, { full: true }) + pbArea('One column per line, then a bar, then its text (up to 6)', P + 'items', (b.items || []).map(x => `${x.q} | ${x.a}`).join('\n'), { h: 130, attrs: 'placeholder="Fast turnaround | Delivered within two weeks."' }),
    addons: () => pbIn('Heading', P + 'title', b.title, { full: true }) + pbArea('Line under the heading (optional)', P + 'note', b.note, { h: 60 }) + '<p class="small muted full">Shows your add-ons and their prices. The client picks them after choosing a package.</p>',
    button: () => pbIn('Words on the button', P + 'label', b.label) + pbIn('Link', P + 'url', b.url, { attrs: 'placeholder="https://"' }) + pbSel('Line up', P + 'align', [['center', 'Centered'], ['left', 'Left']], b.align || 'center'),
    divider: () => '<p class="small muted full">A thin line across the page.</p>',
    spacer: () => pbIn('Height in pixels', P + 'size', b.size || 32, { type: 'number', attrs: 'min="8" max="160" step="4"' }),
    packages: () => pbIn('Heading', P + 'title', b.title, { full: true }) + pbArea('Line under the heading (optional)', P + 'note', b.note, { h: 60 }) + pbSel('Layout', P + 'layout', [['', 'One under another'], ['cards', 'Side by side']], b.layout || '') + pbSel('Mark one as recommended', P + 'star', [['', 'None'], [0, 'The first'], [1, 'The second'], [2, 'The third']], b.star == null ? '' : b.star) + (b.star === '' || b.star == null ? '' : pbIn('Words on the mark', P + 'starLabel', b.starLabel || 'Recommended')) + `<p class="small muted full">${PB.tpl ? 'The packages are chosen on each proposal.' : 'Choose which packages to offer on the Offer tab.'}</p>`
  }[b.type];
  return `<div class="fb-set"><div class="fgrid" style="margin-top:10px">${body ? body() : ''}${PP_TONED.includes(b.type) ? pbSel('Background', P + 'tone', PP_TONES, b.tone || '') : ''}</div>${['hero', 'heading', 'text', 'split', 'quote', 'band', 'letter', 'cta'].includes(b.type) ? '<p class="small muted" style="margin-top:8px">Smart fields work here: <code>{{client.firstName}}</code>, <code>{{client.names}}</code>, <code>{{event.date}}</code>, <code>{{event.venue}}</code>.</p>' : ''}
    <div class="row" style="margin-top:10px"><button type="button" class="btn sm ghost" data-act="pb.move" data-i="${i}" data-dir="-1" ${i ? '' : 'disabled'}>Move up</button><button type="button" class="btn sm ghost" data-act="pb.move" data-i="${i}" data-dir="1" ${i < PB.page.blocks.length - 1 ? '' : 'disabled'}>Move down</button><button type="button" class="btn sm ghost" data-act="pb.dup" data-i="${i}" ${b.type === 'packages' ? 'disabled' : ''}>Copy</button><button type="button" class="btn sm danger" data-act="pb.rm" data-i="${i}" ${b.type === 'packages' ? 'disabled title="Every proposal needs its packages"' : ''}>Remove</button></div></div>`;
}
const pbLabel = b => (b.type === 'divider' ? 'Line' : b.type === 'spacer' ? 'Space' : String(b.title || b.text || b.label || b.caption || ppTypeName(b.type)).split('\n')[0].slice(0, 60));
function pbBlocksTab() {
  const has = PB.page.blocks.some(b => b.type === 'packages');
  return `${PB.tpl && S.packages.length > 1 ? `<div class="card" id="pb-tplpk"><div class="card-head"><h2>${kw('Packages on this page', 'Offers on this page')}</h2></div><p class="small muted" style="margin-bottom:8px">Ticked for you when you start a proposal from this page.</p><div class="stack tight">${S.packages.map(k => `<label class="check"><input type="checkbox" data-pbset="packageIds" value="${k.id}" ${(PB.packageIds || []).includes(k.id) ? 'checked' : ''}><span>${esc(k.name)} <span class="muted">${pkgMoney(k)}</span></span></label>`).join('')}</div></div>` : ''}<div class="card"><div class="card-head"><h2>Add a block</h2></div><div class="fb-pal">${PP_TYPES.filter(t => t[0] !== 'packages' || !has).map(t => `<button type="button" class="btn sm" draggable="true" data-act="pb.add" data-type="${t[0]}">${t[1]}</button>`).join('')}</div></div>
    <div class="fb-list" id="pb-list">${PB.page.blocks.map((b, i) => `<div class="fb-row ${PBX.sel === b.id ? 'on' : ''}" draggable="true" data-i="${i}"><div class="fb-row-head" data-act="pb.sel" data-id="${b.id}"><span class="fb-grip" aria-hidden="true">⠿</span><b class="grow fb-row-label">${esc(pbLabel(b))}</b><span class="tag">${esc(ppTypeName(b.type))}</span></div>${PBX.sel === b.id ? pbBlockSettings(b, i) : ''}</div>`).join('')}</div>`;
}
const PB_LOOKS = [['', 'My CRM colors', {}], ['paper', 'Warm paper', { bg: '#f6f2ec', card: '#ffffff', ink: '#2a2622', accent: '#8a5a3c' }], ['white', 'Gallery white', { bg: '#ffffff', card: '#f6f6f4', ink: '#151515', accent: '#151515' }], ['dark', 'Night', { bg: '#0f1014', card: '#191b22', ink: '#f2f2f5', accent: '#9ee37d' }], ['sage', 'Sage', { bg: '#eef1ea', card: '#ffffff', ink: '#26322b', accent: '#4f6f5a' }], ['blush', 'Blush', { bg: '#fbf1ee', card: '#ffffff', ink: '#3a2a2a', accent: '#b5546a' }]];
function pbColor(label, key) { const own = ppHex(PB.page.style[key]); return `<div class="fb-color"><input type="color" data-pb="page.style.${key}" id="pb-style-${key}" value="${esc(own || '#ffffff')}" aria-label="${esc(label)}"><span>${esc(label)}${own ? '' : ' <span class="muted small">(same as my CRM)</span>'}</span>${own ? `<button type="button" class="btn sm ghost" data-act="pb.unset" data-k="${key}">Reset</button>` : ''}</div>`; }
function pbDesignTab() {
  const st = PB.page.style, fonts = [['', 'Same as my CRM']].concat(myFontOpts(), PP_FONTS.map(f => [f, f]));
  return `<div class="card"><div class="card-head"><h2>Your brand</h2></div><p class="small muted" style="margin-bottom:10px">Use the colors and fonts from Customize, Brand, so this page matches your portal.</p><button type="button" class="btn" data-act="pb.brand" id="pb-brand">Use my brand</button></div>${typeof bmBox === 'function' ? bmBox('proposal') : ''}
    <div class="card"><div class="card-head"><h2>Start from a look</h2></div>${savedBrands().length ? `<p class="small muted">Your saved looks</p><div class="fb-pal" style="margin-bottom:10px" id="pb-mine">${savedBrands().map(b => `<button type="button" class="btn sm" data-act="pb.look" data-k="b:${esc(b.id)}">${esc(b.name || 'My look')}</button>`).join('')}</div>` : ''}<div class="fb-pal">${PB_LOOKS.map(l => `<button type="button" class="btn sm" data-act="pb.look" data-k="${l[0]}">${l[1]}</button>`).join('')}</div></div>
    <div class="card"><div class="card-head"><h2>Colors</h2></div><div class="fb-colors">${pbColor('Page background', 'bg')}${pbColor('Boxes and cards', 'card')}${pbColor('Text', 'ink')}${pbColor('Buttons and highlights', 'accent')}</div></div>
    <div class="card"><div class="card-head"><h2>Type and shape</h2></div><div class="fgrid">${pbSel('Heading font', 'page.style.headFont', fonts, st.headFont || '')}${pbSel('Text font', 'page.style.bodyFont', fonts, st.bodyFont || '')}${pbSel('Page width', 'page.style.width', [['narrow', 'Narrow'], ['medium', 'Medium'], ['wide', 'Wide']], st.width || 'medium')}${pbSel('Buttons', 'page.style.btn', [['', 'Same as my CRM'], ['pill', 'Rounded ends'], ['soft', 'Slightly rounded'], ['square', 'Square']], st.btn || '')}${pbIn('Corner roundness, 0 to 40', 'page.style.radius', st.radius == null ? '' : st.radius, { type: 'number', attrs: 'min="0" max="40" placeholder="Same as my CRM"' })}</div></div>`;
}
function pbOfferTab() {
  return `<div class="card"><div class="fgrid">${pbArea('Note shown if the page has no text of its own', 'message', PB.message, { h: 60 })}
    <div class="field full"><span>Packages to offer</span><div class="stack tight">${S.packages.map(k => `<label class="check"><input type="checkbox" data-pbset="packageIds" value="${k.id}" id="pb-pk-${k.id}" ${PB.packageIds.includes(k.id) ? 'checked' : ''}><span>${esc(k.name)} <span class="muted">${pkgMoney(k)}</span></span></label>`).join('')}</div></div>
    <div class="field full"><span>Add-ons they can pick</span><div class="stack tight">${S.addons.map(a => `<label class="check"><input type="checkbox" data-pbset="addonIds" value="${a.id}" id="pb-ad-${a.id}" ${PB.addonIds.includes(a.id) ? 'checked' : ''}><span>${esc(a.name)} <span class="muted">${money(a.price)}</span></span></label>`).join('') || '<span class="muted small">No add-ons yet. Add them under Templates.</span>'}</div></div>
    ${pbSel('Contract', 'contractTplId', tplChoices(), PB.contractTplId)}${pbSel('Payment plan', 'planTplId', S.planTpls.map(t => [t.id, t.name]), PB.planTplId)}</div></div>`;
}
const pbProject = () => { const pr = PB && !PB.tpl && S.proposals.find(x => x.id === PB.id); return pr ? proj(pr.projectId) : null; };
function pbPreviewHTML() {
  const p = pbProject() || activeProjects()[0] || null, pks = (PB.tpl ? ((PB.packageIds || []).length ? S.packages.filter(k => PB.packageIds.includes(k.id)) : S.packages.slice(0, 2)) : PB.packageIds.map(id => pkg(id)).filter(Boolean));
  const packs = b => `${pks.length ? ppPacks(pks, b, { sel: pks[0].id }) : '<p class="muted">Pick packages on the Offer tab.</p>'}<div class="modal-foot"><span class="btn primary">Continue</span></div>`;
  return `<div class="pp" style="${esc(ppVars(PB.page.style))}"><div class="pp-in">${ppPage({ page: PB.page }, p, { pick: true, sample: true, sel: PBX.sel, packages: packs })}</div></div>`;
}
function pbPreview() { const h = document.getElementById('pb-preview'); if (h && PB) h.innerHTML = pbPreviewHTML(); }
VIEWS['proposal-edit'] = () => {
  if (!PB) { setTimeout(() => go('documents'), 0); return ''; }
  const tabs = PB.tpl ? [['blocks', 'Blocks'], ['design', 'Design']] : [['blocks', 'Blocks'], ['design', 'Design'], ['offer', 'Offer']], p = pbProject();
  const tab = { blocks: pbBlocksTab, design: pbDesignTab, offer: pbOfferTab }[tabs.some(t => t[0] === PBX.tab) ? PBX.tab : 'blocks']();
  return `<a href="#" data-act="pb.back" class="back">‹ ${PB.tpl ? 'Templates' : esc(p ? p.name : 'Documents')}</a>
  <div class="page-head"><div class="grow" style="min-width:240px"><label class="field"><span>${PB.tpl ? 'Template name' : 'Proposal title'}</span><input data-pb="title" id="pb-title" value="${esc(PB.title)}" style="font-size:20px;font-weight:650"></label></div>
    <div class="row"><span class="small muted" id="pb-dirty">${PBX.dirty ? 'Unsaved changes' : 'Saved'}</span>${typeof pbUpload === 'function' && pbSpots() ? `<label class="btn pb-up" style="margin-top:0" id="pb-fill"><input type="file" accept="image/*" multiple data-chg="pb.fill">Add my photos</label>` : ''}${PB.tpl ? '' : '<button class="btn" data-act="pb.saveTpl">Save as a template</button>'}<button class="btn primary" data-act="pb.save">${PB.tpl ? 'Save template' : 'Save proposal'}</button></div></div>
  <div class="fb"><div class="fb-side"><div class="seg fb-tabs">${tabs.map(([k, l]) => `<button class="${PBX.tab === k ? 'on' : ''}" data-act="pb.tab" data-t="${k}">${l}</button>`).join('')}</div>${tab}</div>
    <div class="fb-main"><div class="fb-pv-head"><span class="small muted">${pbSpots() && ppCanSample() ? `Press a block to edit it. ${pbSpots()} photo ${pbSpots() === 1 ? 'spot shows a sample' : 'spots show samples'}: clients do not see those.` : 'What the client sees. Press a block to edit it.'}</span><div class="seg"><button class="${PBX.phone ? '' : 'on'}" data-act="pb.size" data-v="">Desktop</button><button class="${PBX.phone ? 'on' : ''}" data-act="pb.size" data-v="1">Phone</button></div></div><div class="fb-pv pb-pv ${PBX.phone ? 'phone' : ''}"><div id="pb-preview">${pbPreviewHTML()}</div></div></div></div>`;
};
function pbTouch() { PBX.dirty = true; const d = document.getElementById('pb-dirty'); if (d) d.textContent = 'Unsaved changes'; }
function pbSet(path, el) {
  const parts = path.split('.'), key = parts.pop(); let o = PB; parts.forEach(k => { o = o[k]; }); let v = el.type === 'checkbox' ? el.checked : el.value;
  if (key === 'srcs') v = String(v).split('\n').map(s => s.trim()).filter(Boolean).slice(0, 24);
  else if (key === 'items') v = String(v).split('\n').map(l => { const i = l.indexOf('|'); return i < 0 ? { q: l.trim(), a: '' } : { q: l.slice(0, i).trim(), a: l.slice(i + 1).trim() }; }).filter(x => x.q).slice(0, 20);
  else if (el.type === 'number') v = v === '' ? '' : Number(v);
  if (key === 'star' || key === 'cols') v = v === '' ? '' : Number(v);
  o[key] = v; if (o.sample && (key === 'text' || key === 'who')) delete o.sample; pbTouch();
}
document.addEventListener('input', e => {
  const el = e.target.closest && e.target.closest('[data-pb]'); if (!el || !PB || el.tagName === 'SELECT' || el.type === 'checkbox') return;
  pbSet(el.dataset.pb, el); pbPreview();
  const m = el.dataset.pb.match(/^page\.blocks\.(\d+)\./); if (m) { const r = document.querySelector(`#pb-list .fb-row[data-i="${m[1]}"] .fb-row-label`); if (r) r.textContent = pbLabel(PB.page.blocks[m[1]]); }
});
document.addEventListener('change', e => {
  const t = e.target, set = t.closest && t.closest('[data-pbset]'); if (set && PB) { const k = set.dataset.pbset; PB[k] = PB[k].filter(x => x !== set.value).concat(set.checked ? set.value : []); pbTouch(); return pbPreview(); }
  const el = t.closest && t.closest('[data-pb]'); if (!el || !PB) return; if (el.tagName === 'SELECT' || el.type === 'checkbox') { pbSet(el.dataset.pb, el); render(); } else if (el.type === 'color') render();
});
ACT['pb.tab'] = d => { PBX.tab = d.t; render(); };
ACT['pb.size'] = d => { PBX.phone = !!d.v; render(); };
ACT['pb.sel'] = d => { PBX.sel = PBX.sel === d.id ? null : d.id; render(); };
ACT['pb.pick'] = d => { if (!PB) return; PBX.tab = 'blocks'; PBX.sel = d.id; render(); const r = document.querySelector('#pb-list .fb-row.on'); if (r) r.scrollIntoView({ block: 'nearest' }); };
function pbNew(type) { const base = { hero: { title: '{{client.names}}', sub: '{{event.date}}', height: 'm', src: '' }, heading: { text: 'A heading' }, text: { text: 'Write a few lines here.' }, image: { src: '', caption: '' }, gallery: { srcs: [], cols: 3 }, split: { src: '', title: '', text: 'Write a few lines here.', side: 'left' }, video: { url: '' }, quote: { text: 'What a client said about working with you.', who: '' }, faq: { title: 'Questions', items: (S.settings.faqs || []).length ? S.settings.faqs.slice(0, 6).map(x => ({ q: x.q, a: x.a })) : [{ q: 'A question', a: 'Its answer' }] }, steps: { title: 'What happens next', items: [{ q: 'Pick a package', a: 'Choose the one that fits.' }, { q: 'Sign the agreement', a: 'It takes about two minutes.' }, { q: 'Pay the first payment', a: 'That holds your date.' }] }, columns: { title: '', items: [{ q: 'First point', a: 'A short line about it.' }, { q: 'Second point', a: 'A short line about it.' }, { q: 'Third point', a: 'A short line about it.' }] }, addons: { title: 'Add-ons', note: 'Add any of these on the next step.' }, button: { label: 'See more', url: '' }, band: { src: '', text: 'A line that matters to you', sub: '', height: 'm' }, list: { title: 'What you get', cols: 2, items: [{ q: 'First thing', a: 'Why it matters to them.' }, { q: 'Second thing', a: 'Why it matters to them.' }] }, letter: { title: 'Hi {{client.firstName}},', text: 'Write a few lines in your own voice.', sign: '{{studio.owner}}', src: '' }, timeline: { title: 'How the day runs', note: '', items: [{ q: '3:00 PM', a: 'First look and portraits' }, { q: '4:30 PM', a: 'Ceremony' }] }, cta: { title: 'Ready when you are', text: '', label: 'See the options' }, spacer: { size: 32 }, packages: { title: 'Choose your package' } }[type] || {}; return Object.assign({ id: ppId(), type }, clone(base)); }
function pbInsert(b, at) { if (PB.page.blocks.length >= 60) return toast('That is the most a page can hold.', 'bad'); PB.page.blocks.splice(at == null ? PB.page.blocks.length : at, 0, b); PBX.sel = b.id; PBX.tab = 'blocks'; pbTouch(); render(); }
ACT['pb.add'] = d => pbInsert(pbNew(d.type));
ACT['pb.rm'] = d => { PB.page.blocks.splice(Number(d.i), 1); PBX.sel = null; pbTouch(); render(); };
ACT['pb.dup'] = d => { const c = clone(PB.page.blocks[Number(d.i)]); c.id = ppId(); pbInsert(c, Number(d.i) + 1); };
ACT['pb.move'] = d => { const i = Number(d.i), j = i + Number(d.dir), bs = PB.page.blocks; if (j < 0 || j >= bs.length) return; bs.splice(j, 0, bs.splice(i, 1)[0]); pbTouch(); render(); };
ACT['pb.unset'] = d => { delete PB.page.style[d.k]; pbTouch(); render(); };
ACT['pb.brand'] = () => { ['bg', 'card', 'ink', 'accent', 'headFont', 'bodyFont', 'btn', 'radius'].forEach(k => delete PB.page.style[k]); pbTouch(); toast('This page now follows your brand.'); render(); };
ACT['pb.look'] = d => { const m = /^b:/.test(d.k) && pals().find(x => x[0] === d.k); if (m) { Object.assign(PB.page.style, { bg: m[2], card: m[3], ink: m[4], accent: m[5] }, m[6] ? { headFont: m[6] } : {}, m[7] ? { bodyFont: m[7] } : {}); pbTouch(); return render(); } const l = PB_LOOKS.find(x => x[0] === d.k); ['bg', 'card', 'ink', 'accent'].forEach(k => delete PB.page.style[k]); Object.assign(PB.page.style, l ? l[2] : {}); pbTouch(); render(); };
CHG['pb.up'] = async (v, d, el) => {
  const files = Array.from(el.files || []); if (!files.length || !PB || typeof pbUpload !== 'function') return; const lab = el.closest('label'), was = lab ? lab.lastChild.textContent : ''; if (lab) lab.lastChild.textContent = 'Uploading…';
  try { const urls = []; for (const f of files.slice(0, 12)) urls.push(await pbUpload(f)); const parts = d.path.split('.'), key = parts.pop(); let o = PB; parts.forEach(k => { o = o[k]; }); o[key] = d.many ? (o[key] || []).concat(urls).slice(0, 24) : urls[0]; pbTouch(); render(); }
  catch (e) { toast(e.message || 'That photo could not be uploaded.', 'bad'); if (lab) lab.lastChild.textContent = was; }
};
function pbClean() { PB.page.blocks.forEach(b => { if (b.src != null) b.src = ppUrl(b.src); if (b.srcs) b.srcs = b.srcs.map(ppUrl).filter(Boolean); }); ['bg', 'card', 'ink', 'accent'].forEach(k => { if (!ppHex(PB.page.style[k])) delete PB.page.style[k]; }); }
ACT['pb.save'] = () => {
  pbClean(); if (!PB.title.trim()) return toast('Give it a name first.', 'bad');
  if (PB.tpl) { let t = ppTemplates().find(x => x.id === PB.id); if (!t) { t = { id: uid('pt') }; ppTemplates().push(t); PB.id = t.id; } Object.assign(t, { name: PB.title.trim(), page: clone(PB.page), packageIds: (PB.packageIds || []).slice() }); }
  else { const pr = S.proposals.find(x => x.id === PB.id); if (!pr) return toast('This proposal no longer exists.', 'bad'); if (!PB.packageIds.length) { PBX.tab = 'offer'; render(); return toast('Pick at least one package to offer.', 'bad'); }
    Object.assign(pr, { title: PB.title.trim(), message: PB.message, page: clone(PB.page) }); if (pr.status !== 'accepted') Object.assign(pr, { packageIds: PB.packageIds.slice(), addonIds: PB.addonIds.slice(), contractTplId: PB.contractTplId, planTplId: PB.planTplId }); }
  PBX.dirty = false; const sp = pbSpots(); toast((PB.tpl ? 'Template saved' : 'Proposal saved') + (sp && !PB.tpl ? `. ${sp} photo ${sp === 1 ? 'spot is' : 'spots are'} still empty.` : '')); commit();
};
ACT['pb.saveTpl'] = () => openModal('Save as a template', `<form data-form="pb.saveTpl" class="stack">${fld('Template name', 'name', PB.title.replace(/^Proposal for .*/, 'My proposal'), { req: 1 })}<p class="small muted">Saves the blocks and the design. Packages are chosen on each proposal.</p>${foot('Save template')}</form>`);
FORM['pb.saveTpl'] = v => { pbClean(); ppTemplates().push({ id: uid('pt'), name: v.name, page: clone(PB.page) }); closeModal(); toast('Template saved. Pick it when you start a new proposal.'); save(); };
const pbLeave = () => { const p = pbProject(), tpl = PB && PB.tpl; PB = null; if (tpl) { V.f.tpl = 'proposals'; goBackOr('templates'); } else if (p) goBackOr('project-' + p.id, 'files'); else goBackOr('documents'); };
ACT['pb.back'] = () => { if (PBX.dirty) return confirmModal('Leave without saving?', 'Your changes to this page have not been saved.', 'pb.leave', {}, 'Leave'); pbLeave(); };
ACT['pb.leave'] = () => { closeModal(); pbLeave(); };
let pbDrag = null;
document.addEventListener('dragstart', e => { const row = e.target.closest?.('#pb-list .fb-row'), pal = e.target.closest?.('[data-act="pb.add"]'); if (!row && !pal) return; pbDrag = row ? { from: Number(row.dataset.i) } : { type: pal.dataset.type }; try { e.dataTransfer.setData('text/plain', 'block'); e.dataTransfer.effectAllowed = 'move'; } catch (x) { /* some browsers refuse */ } });
document.addEventListener('dragover', e => { if (!pbDrag) return; const row = e.target.closest?.('#pb-list .fb-row'), list = e.target.closest?.('#pb-list'); if (!row && !list) return; e.preventDefault(); document.querySelectorAll('#pb-list .fb-row.over').forEach(x => x.classList.remove('over')); if (row) row.classList.add('over'); });
document.addEventListener('drop', e => {
  if (!pbDrag || !PB) return; const row = e.target.closest?.('#pb-list .fb-row'), list = e.target.closest?.('#pb-list'); if (!row && !list) return; e.preventDefault();
  const bs = PB.page.blocks, to = row ? Number(row.dataset.i) : bs.length, d = pbDrag; pbDrag = null;
  if (d.type) { if (d.type === 'packages' && bs.some(b => b.type === 'packages')) return; return pbInsert(pbNew(d.type), to); }
  if (d.from === to) return render(); const b = bs.splice(d.from, 1)[0]; bs.splice(d.from < to ? to - 1 : to, 0, b); pbTouch(); render();
});
document.addEventListener('dragend', () => { pbDrag = null; document.querySelectorAll('#pb-list .fb-row.over').forEach(x => x.classList.remove('over')); });
