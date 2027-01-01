/* "Match my website": reads a studio's own website and picks out its colors, fonts and logo. No AI: it counts what the
   page's own styles use. It is a best guess, so the CRM always shows the result first and the owner chooses to use it. */
const hex2 = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
export function toHex(v) {
  const s = String(v || '').trim().toLowerCase(); let m;
  if ((m = /^#([0-9a-f]{3})$/.exec(s))) return '#' + m[1].split('').map(c => c + c).join('');
  if ((m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(s))) return m[2] && parseInt(m[2], 16) < 128 ? '' : '#' + m[1];
  if ((m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(s))) { const a = m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]); return a < 0.5 ? '' : '#' + hex2(+m[1]) + hex2(+m[2]) + hex2(+m[3]); }
  return s === 'white' ? '#ffffff' : s === 'black' ? '#000000' : '';
}
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lum = h => { const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const sat = h => { const [r, g, b] = rgb(h).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); };
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => hex2(v + (y[i] - v) * t)).join(''); };
const COLOR = /#[0-9a-f]{3,8}\b|rgba?\([^)]{5,40}\)/i;
const top = (map, ok) => Object.keys(map).filter(ok || (() => true)).sort((a, b) => map[b] - map[a])[0] || '';
const firstFont = v => { const f = String(v || '').split(',')[0].replace(/["']/g, '').replace(/!important/i, '').trim(); return /^(inherit|initial|unset|var\(|-apple-system|system-ui|sans-serif|serif|monospace|blinkmacsystemfont)/i.test(f) || f.length > 40 ? '' : f; };
export function brandFrom(html, css, base) {
  const page = String(html || ''), styles = (page.match(/<style[^>]*>[\s\S]*?<\/style>/gi) || []).join('\n').replace(/<\/?style[^>]*>/gi, '\n'), inline = (page.match(/\sstyle="[^"]{0,400}"/gi) || []).slice(0, 600).join(';\n');
  const all = (String(css || '') + '\n' + styles).slice(0, 5e5), bg = {}, fg = {}, any = {}; let m;
  const add = (map, v, w) => { const t = COLOR.exec(v) || /\b(white|black)\b/i.exec(v), h = t ? toHex(t[0]) : ''; if (h) { map[h] = (map[h] || 0) + w; any[h] = (any[h] || 0) + w; } };
  const prop = /(background(?:-color)?|color|border(?:-[a-z]+)?-color|fill)\s*:\s*([^;}{]{1,120})/gi;
  while ((m = prop.exec(all + '\n' + inline))) { const p = m[1].toLowerCase(); if (p === 'color') add(fg, m[2], 1); else if (p.startsWith('background')) add(bg, m[2], 1); else add({}, m[2], 0.5); }
  const vars = /--[\w-]{1,40}\s*:\s*(#[0-9a-f]{3,8}\b|rgba?\([^)]{5,40}\))/gi; while ((m = vars.exec(all))) add({}, m[1], 2);
  const body = (/(?:^|[}\s,])body\s*(?:,[^{}]{0,80})?\{([^}]{0,1500})\}/i.exec(all) || [])[1] || '', head = (/(?:^|[}\s,])h1\s*(?:,[^{}]{0,120})?\{([^}]{0,1500})\}/i.exec(all) || [])[1] || '';
  const one = (rule, re) => { const x = re.exec(rule); const t = x && (COLOR.exec(x[1]) || /\b(white|black)\b/i.exec(x[1])); return t ? toHex(t[0]) : ''; };
  const theme = toHex((/<meta[^>]+name=["']theme-color["'][^>]+content=["']([^"']+)["']/i.exec(page) || [])[1] || '');
  const pageBg = one(body, /background(?:-color)?\s*:\s*([^;]+)/i) || top(bg, h => lum(h) > 0.85 || lum(h) < 0.03) || '#ffffff';
  const ink = [one(body, /(?:^|;|\s)color\s*:\s*([^;]+)/i), top(fg, h => contrast(h, pageBg) >= 7), top(fg, h => contrast(h, pageBg) >= 4.5)].find(h => h && contrast(h, pageBg) >= 4.5) || (lum(pageBg) > 0.4 ? '#111111' : '#ffffff');
  const vivid = h => sat(h) >= 0.22 && lum(h) > 0.02 && lum(h) < 0.8 && contrast(h, pageBg) >= 1.6;
  const score = {}; Object.keys(any).forEach(h => { if (vivid(h)) score[h] = any[h] + (bg[h] || 0) * 2; });
  const accent = (theme && vivid(theme) ? theme : '') || top(score) || top(bg, h => h !== pageBg && contrast(h, pageBg) >= 3) || ink;
  const fams = []; const gf = /fonts\.googleapis\.com\/css2?\?([^"'\s)>]+)/gi; while ((m = gf.exec(page + all))) m[1].replace(/&amp;/g, '&').split('&').forEach(q => { if (/^family=/.test(q)) decodeURIComponent(q.slice(7)).split('|').forEach(f => { const n = f.split(':')[0].replace(/\+/g, ' ').trim(); if (n && !fams.includes(n)) fams.push(n); }); });
  const ff = r => firstFont((/font-family\s*:\s*([^;}]+)/i.exec(r) || [])[1]);
  /* The page builders name their text styles: Showit's title and paragraph, Squarespace's and Elementor's heading and body variables. Those say what the
     owner really chose. A list of loaded fonts does not (the first one is often a handwritten accent), so it is only the last resort. */
  const named = re => firstFont((re.exec(all) || [])[1]), rule = sel => { const x = new RegExp(sel + '\\s*(?:,[^{}]{0,120})?\\{([^{}]{0,1500})\\}', 'i').exec(all); return x ? x[1] : ''; };
  const title = rule('\\.st-d-title'), para = rule('\\.st-d-paragraph'), h2 = rule('(?:^|[}\\s,])h2'), p = rule('(?:^|[}\\s,])p');
  const headFont = ff(title) || named(/--heading-font-font-family\s*:\s*([^;}]+)/i) || named(/--e-global-typography-primary-font-family\s*:\s*([^;}]+)/i) || ff(head) || ff(h2), bodyFont = ff(para) || named(/--body-font-font-family\s*:\s*([^;}]+)/i) || named(/--e-global-typography-text-font-family\s*:\s*([^;}]+)/i) || ff(body) || ff(p);
  const abs = u => { try { const x = new URL(String(u).replace(/&amp;/g, '&'), base); return x.protocol === 'https:' ? x.toString().slice(0, 600) : ''; } catch (e) { return ''; } };
  const imgs = page.match(/<img\b[^>]{0,600}>/gi) || [], lg = imgs.find(t => /logo/i.test(t) && /\ssrc=["'][^"']+["']/i.test(t) && !/\.svg\b.*data:|^data:/i.test(t));
  const logo = lg ? abs((/\ssrc=["']([^"']+)["']/i.exec(lg) || [])[1]) : '';
  return { bg: pageBg, ink, accent, surface: lum(pageBg) > 0.4 ? (pageBg === '#ffffff' ? '#ffffff' : mix(pageBg, '#ffffff', 0.6)) : mix(pageBg, '#ffffff', 0.07), bodyFont: bodyFont || (headFont ? '' : fams[fams.length > 1 ? 1 : 0]) || '', headFont: headFont || (bodyFont ? '' : fams[0]) || '', fonts: fams.slice(0, 8), logo: /^https:\/\/\S+\.(png|jpe?g|webp|svg|gif)(\?\S*)?$/i.test(logo) ? logo : '', colors: Object.keys(any).length };
}

/* ---------- "Set up from my website" ----------
   Reads what the pages say and picks out packages, prices and questions with their answers. Nothing is worked out or guessed: a
   price is only ever a number written on the page next to that package's name, and a package with no number there comes back with
   none. The owner sees all of it and ticks what to keep. */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: ', ', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', hellip: '...', bull: '', middot: '', pound: '£', euro: '€', dollar: '$' };
const deEnt = s => s.replace(/&#(x?)([0-9a-f]{1,6});/gi, (m, x, n) => { const c = parseInt(n, x ? 16 : 10); return c === 8217 || c === 8216 ? "'" : c === 8220 || c === 8221 ? '"' : c === 8211 ? '-' : c > 31 && c < 0x110000 ? String.fromCodePoint(c) : ' '; }).replace(/&([a-z]{2,8});/gi, (m, n) => (n.toLowerCase() in ENT ? ENT[n.toLowerCase()] : ' '));
// The page as lines: { k: 'h' heading | 'l' list item | 's' a line that opens an answer | 't' text, v: words, n: heading level }.
export function pageLines(html) {
  const h = String(html || '').replace(/<(script|style|noscript|svg|head|template|select)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/[\x00-\x20]+/g, ' ')   // a line break typed in the page's code is only a space, as in a browser
    // A heading split over several boxes ("The / Wedding Day / Option") is one heading.
    .replace(/<h([1-6])\b[^>]*>([\s\S]{0,4000}?)<\/h\1>/gi, (m, n, t) => '\n\x01' + n + t.replace(/<(?:br|\/?(?:p|div|section|li|ul))\b[^>]*>/gi, ' ').replace(/<[^>]+>/g, '') + '\n').replace(/<li\b[^>]*>(?:\s*<(?:p|div|span)\b[^>]*>)*/gi, '\n\x02').replace(/<(summary|dt|button)\b[^>]*>/gi, '\n\x03').replace(/<br\s*\/?>/gi, ' \x04 ').replace(/<\/?(p|div|section|article|header|footer|main|nav|ul|ol|li|tr|td|h[1-6]|details|summary|dt|dd|button|figure|blockquote)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, '');
  const out = []; deEnt(h).split('\n').forEach(raw => { const c = raw.charCodeAt(0), head = c === 1, v0 = raw.replace(/[\x01-\x03]/g, '').slice(head ? 1 : 0); (head || c === 2 ? [v0.replace(/\x04/g, ' ')] : v0.split('\x04')).forEach(x => { const v = x.replace(/[\s\u00a0\u200b]+/g, ' ').trim(); if (v) out.push({ k: head ? 'h' : c === 2 ? 'l' : c === 3 ? 's' : 't', n: head ? Number(raw[1]) : 0, v }); }); });
  return out;
}
/* A price the way people write it: €3500, €3.500, 3 500 €, 3500 EUR, US$4,500, $4.5k, "from £2,900". */
const CURS = { '€': 'EUR', eur: 'EUR', euro: 'EUR', euros: 'EUR', '£': 'GBP', gbp: 'GBP', '$': '$', usd: 'USD', 'us$': 'USD', 'a$': 'AUD', 'au$': 'AUD', aud: 'AUD', 'c$': 'CAD', 'ca$': 'CAD', cad: 'CAD', 'nz$': 'NZD', nzd: 'NZD', 's$': 'SGD', sgd: 'SGD', 'hk$': 'HKD', hkd: 'HKD', 'mx$': 'MXN', mxn: 'MXN', chf: 'CHF', zar: 'ZAR', inr: 'INR', '₹': 'INR', jpy: 'JPY', '¥': 'JPY', sek: 'SEK', nok: 'NOK', dkk: 'DKK', aed: 'AED', pln: 'PLN' }, C_RE = '(?:US|AU|CA|NZ|HK|MX|A|C|S)\\$|[$£€₹¥]|\\b(?:USD|EUR|GBP|CAD|AUD|NZD|SGD|HKD|MXN|CHF|ZAR|INR|JPY|SEK|NOK|DKK|AED|PLN|euros?)\\b', N_RE = '\\d{1,3}(?:[.,\\u00a0 ]\\d{3})+(?:[.,]\\d{2})?(?!\\d)|\\d+(?:[.,]\\d{1,2})?(?!\\d)';
const PRICE = new RegExp(`(start(?:s|ing)?(?: at| from)?|from|begin(?:s|ning)?(?: at)?)?\\s*:?\\s*(?:(${C_RE})\\s?(${N_RE})|(?<![\\d.,])(${N_RE})\\s?(${C_RE})(?![a-z]|\\s?\\d))(\\s?k\\b)?`, 'i');
const toNum = t => { const v = String(t).replace(/[\s\u00a0]/g, ''), d = /[.,](\d{1,2})$/.exec(v); return Number((d ? v.slice(0, -d[0].length) : v).replace(/[.,]/g, '') + (d ? '.' + d[1] : '')); };
const readPrice = t => { const m = PRICE.exec(t); if (!m) return null; const n = toNum(m[3] || m[4]) * (m[6] ? 1000 : 1), c = String(m[2] || m[5] || '').toLowerCase(); return n >= 20 && n < 1e6 ? { price: n, from: !!m[1], cur: CURS[c] || '' } : null; };
const priceOnly = t => PRICE.test(t) && t.replace(PRICE, '').replace(/\b(from|starting|starts?|at|only|just|prices?|pricing|investment|total|fee|rate|per|day|person|plus|incl(uding|uded)?|excl(uding|uded)?|tax|vat|usd|eur|gbp|cad|aud|nzd|sgd|hkd|mxn|chf|zar|inr|jpy|sek|nok|dkk|aed|pln|and|up|the|is|for|a)\b/gi, '').replace(/[^a-z]/gi, '').length < 3, GENERIC = /^(pric(e|es|ing)|investment|packages?|collections?|services?|faqs?|questions?|frequently asked.*|contact.*|about.*|home|menu|portfolio|galler(y|ies)|testimonials?|reviews?|kind words|blog|instagram|let'?s .*|get in touch|book now|inquire.*|the (details|process|experience)|how it works|check (your|my|the|our)? ?(date|availability).*|what'?s included|includes?|add-?ons?|extras?|welcome|hello|hi)[.!:]?$/i;
const ASKS = /^(how|what|when|where|who|why|do|does|did|can|could|will|would|is|are|should|which|may|if|have|has)\b/i, JUNK = /^(book( now)?|inquire( now| here)?|learn more|read more|contact( me| us)?|get started|view .*|see .*|click here|choose|select|menu|close|open)[.!]?$/i;
export function siteFacts(pages) {
  const packs = [], sums = [], faqs = [], extras = [], seen = new Set(), seenQ = new Set(), all = [];
  const addPack = p => { const key = p.name.toLowerCase().replace(/[^a-z0-9]/g, ''); if (!key || seen.has(key)) { const was = packs.find(x => x.name.toLowerCase().replace(/[^a-z0-9]/g, '') === key); if (was && was.price == null && p.price != null) { Object.assign(was, p); return; } if (was && key && p.price != null && was.price !== p.price && was.page !== p.page) { const w = deEnt(String(p.page).split(/[?#]/)[0].split('/').filter(Boolean).pop() || '').replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').slice(0, 30); if (!packs.some(x => x.price === p.price && x.page === p.page && x.name.startsWith(p.name))) packs.push(Object.assign({}, p, { name: `${p.name} (${w})`.slice(0, 80) })); } return; } /* the same name on two pages with two prices: both are kept, told apart by the page */ seen.add(key); packs.push(p); };
  const addFaq = (q, a, url) => { q = String(q || '').replace(/\s+/g, ' ').replace(/^[\d.)\s+-]+/, '').trim(); a = String(a || '').replace(/\s+/g, ' ').trim(); const key = q.toLowerCase().replace(/[^a-z0-9]/g, ''); if (q.length < 8 || q.length > 200 || a.length < 12 || seenQ.has(key)) return; seenQ.add(key); faqs.push({ q, a: a.slice(0, 900), page: url }); };
  for (const pg of pages) {
    const html = String(pg.text || '').slice(0, 9e5), low = html.length ? html : '';
    for (const m of low.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]{2,60000}?)<\/script>/gi)) { let j; try { j = JSON.parse(m[1]); } catch (e) { continue; }
      const walk = (o, d) => { if (!o || typeof o !== 'object' || d > 6) return; if (Array.isArray(o)) return o.slice(0, 60).forEach(x => walk(x, d + 1)); const t = String(o['@type'] || '');
        if (/FAQPage/.test(t)) [].concat(o.mainEntity || []).slice(0, 40).forEach(x => x && addFaq(deEnt(String(x.name || '')), deEnt(String((x.acceptedAnswer || {}).text || '').replace(/<[^>]+>/g, ' ')), pg.url));
        const of = [].concat(o.offers || [])[0]; if (/Product|Service/.test(t) && o.name && of && Number(of.price) >= 20) addPack({ name: deEnt(String(o.name)).slice(0, 80), price: Number(of.price), from: false, desc: deEnt(String(o.description || '').replace(/<[^>]+>/g, ' ')).slice(0, 400), page: pg.url }); Object.keys(o).forEach(k => walk(o[k], d + 1)); }; walk(j, 0); }
    const L = (Array.isArray(pg.lines) ? pg.lines : pageLines(html)).slice(0, 2500); let sect = 0; all.push(L.map(x => x.v).join(' ').slice(0, 40000)); const priced = !!pg.lines || /pric|invest|package|collection|service|rate|offer/i.test(pg.url), addX = (name, pr, on) => { name = name.replace(/^[^\p{L}\d]+/u, '').replace(/[\s:,|(+–-]+$/, '').trim(); if (name.length < 3 || name.length > 70 || GENERIC.test(name) || extras.some(x => x.name.toLowerCase() === name.toLowerCase())) return; extras.push({ name, price: pr.price, cur: pr.cur, on: !!on, page: pg.url }); };
    for (let i = 0; i < L.length; i++) {
      const x = L[i]; if (x.k === 'h' && !priceOnly(x.v)) { if (/^(optional |popular |our )?(add|extra|enhance|upgrade|[aà] la carte)/i.test(x.v) && !/^extraordinary/i.test(x.v)) { sect = x.n || 9; continue; } if (sect && x.n && x.n <= sect) sect = 0; }
      if (/\?$/.test(x.v) && ASKS.test(x.v.replace(/^[\d.)\s]+/, ''))) { const a = []; for (let j = i + 1; j < L.length && a.length < 6; j++) { if (L[j].k === 'h' || L[j].k === 's' || /\?$/.test(L[j].v)) break; if (!JUNK.test(L[j].v) && !/^[+×–-]$/.test(L[j].v)) a.push(L[j].v); } addFaq(x.v, a.join(' '), pg.url); continue; }
      if (x.k !== 'h' && x.v.length < 110 && PRICE.test(x.v) && !priceOnly(x.v)) { const pr = readPrice(x.v), m = PRICE.exec(x.v); if (pr && !pr.from && m.index > 2 && !/[a-z]{2}/i.test(x.v.slice(m.index + m[0].length).replace(/\b(each|per \w+|extra|additional|hour|day|plus|tax|vat)\b/gi, '')) && !/\b(value|worth|save|off|deposit|retainer|start|packages?|collections?|invest|prices?|pricing|total)/i.test(x.v)) addX(x.v.slice(0, m.index), pr, sect); }
      if (x.k !== 'h' || x.v.length > 70 || x.v.length < 3 || GENERIC.test(x.v) || priceOnly(x.v) || /\?$/.test(x.v)) continue;
      let got = readPrice(x.v), alt = null, line = ''; const items = [], text = [];
      for (let j = i + 1; j < L.length && j < i + 28; j++) { const y = L[j]; if (y.k === 'h' && !priceOnly(y.v) && (y.n <= x.n || !/^(includes?|what'?s included|details)/i.test(y.v))) break; const pr = y.v.length > 90 || /\b(save|off|deposit|retainer|worth|valued?)\b/i.test(y.v) ? null : readPrice(y.v); if (pr && !got) { const only = priceOnly(y.v); if (only || (pr.from && y.v.length < 60) || /\b(invest|price|total|package|collection|rate|fee)/i.test(y.v)) { got = pr; line = y.v; if (only || y.v.length < 60) continue; } else if (!alt && y.v.length < 60) alt = pr; } else if (pr && got && y.v.length < 90) continue; if (JUNK.test(y.v) || y.k === 'h' || y.k === 's') continue; (y.k === 'l' ? items : text).push(y.v); }
      if (!got) got = alt;
      // "Elopement prices from €2,800" says where prices start. It is kept as one line to fill in, and dropped if a real package has that price.
      if (got && got.from && /\b(prices?|pricing|investment|rates|packages?|collections?)\b/i.test(x.v)) { const nm = x.v.replace(PRICE, ' ').split(/\b(?:prices?|pricing|investment|rates|packages?|collections?)\b/i)[0].replace(/[^\p{L}\d &'-]+/gu, ' ').trim(); if (nm.length > 2 && nm.length < 50) sums.push({ name: nm, price: got.price, from: true, cur: got.cur, desc: '', page: pg.url, sum: true }); continue; }
      if (got && got.from && !items.length && text.join('').length < 20 && /\b(packages?|prices?|collections?|coverage|weddings?|elopements?)\b/i.test(line)) continue;   // "Packages start at" is a line about prices, not a package
      const name = x.v.replace(PRICE, '').replace(/[\s:,|–-]+$/, '').trim(); if (name.length < 3 || GENERIC.test(name)) continue; if (!got && !(priced && items.length >= 3)) continue; if (got && !priced && !items.length && !text.length) continue;
      if (sect) { if (got) addX(name, got, true); continue; }
      addPack({ name: name.slice(0, 80), price: got ? got.price : null, from: !!(got && got.from), cur: got ? got.cur : '', desc: (items.length ? items.join(', ') : text.join(text.length > 1 && text.every(t => t.length < 70 && !/[.!?]$/.test(t)) ? ', ' : ' ')).slice(0, 400), page: pg.url });
    }
  }
  sums.forEach(p => { if (!packs.some(x => x.price === p.price)) addPack(p); });
  const words = all.join(' ').toLowerCase(), n = w => (words.match(new RegExp('\\b' + w, 'g')) || []).length;
  const w = n('wedding') + n('elopement') + n('bride') + n('ceremony'), ph = n('photo'), fi = n('film') + n('video'), cur = packs.concat(extras).map(x => x.cur).filter(Boolean), top = cur.length ? cur.sort((a, b) => cur.filter(x => x === b).length - cur.filter(x => x === a).length)[0] : '';
  return { packages: packs.sort((a, b) => (a.price == null) - (b.price == null)).slice(0, 16), extras: extras.filter(x => !packs.some(p => p.name.toLowerCase() === x.name.toLowerCase())).slice(0, 20), faqs: faqs.slice(0, 20), cur: top, n: { w, ph, fi, words: words.split(/\s+/).filter(Boolean).length }, kind: w >= 3 ? 'wedding' : 'other', does: { photo: ph > 2, film: fi > 2 } };
}
/* Website builders such as Wix put a megabyte of code in front of the words. Everything that is not page content goes first, so the part that is
   read is the part people see. Structured data (ld+json) stays: it can hold questions, answers and prices. */
export function slimPage(html) {
  const h = String(html || ''), re = /<(script|style|svg|noscript|iframe)\b/gi, out = []; let at = 0, m;
  while ((m = re.exec(h))) { const tag = m[1].toLowerCase(), open = h.indexOf('>', m.index); if (open < 0) break; let end = h.indexOf('</' + tag, open); if (end < 0) end = h.indexOf('</' + tag.toUpperCase(), open); if (end < 0) { out.push(h.slice(at, m.index)); at = open + 1; re.lastIndex = at; continue; }
    const close = h.indexOf('>', end), stop = close < 0 ? h.length : close + 1; if (tag === 'script' && /ld\+json/i.test(h.slice(m.index, open))) { re.lastIndex = stop; continue; } out.push(h.slice(at, m.index)); at = stop; re.lastIndex = stop; }
  out.push(h.slice(at)); return out.join(' ');
}
/* A price list as plain text, or the lines of a PDF, turned into the same kind of lines a web page gives. */
export function textLines(text) {
  const raw = String(text || '').replace(/\r/g, '').slice(0, 60000).split('\n').map(x => x.replace(/[\s\u00a0]+/g, ' ').trim()), out = [];
  raw.forEach((v, i) => { if (!v) return; const bul = /^[•●▪◦·*–—-]\s*/.exec(v); if (bul) return out.push({ k: 'l', n: 0, v: v.slice(bul[0].length) }); const own = v.replace(PRICE, '').trim(), next = raw.slice(i + 1).find(Boolean) || '';
    const head = own.length >= 3 && own.length <= 60 && !/[.,;:]$/.test(own) && own.split(' ').length <= 8 && (i === 0 || !raw[i - 1] || own === own.toUpperCase() && /[A-Z]{3}/.test(own) || (PRICE.test(v) && !/^\d/.test(own) && /^[•●▪◦·*–—-]/.test(next))); out.push({ k: head ? 'h' : 't', n: head ? 3 : 0, v }); });
  return out;
}
export const cleanLines = list => (Array.isArray(list) ? list : []).slice(0, 2500).map(x => ({ k: ['h', 'l', 't'].includes(x && x.k) ? x.k : 't', n: Math.min(6, Math.max(0, Number(x && x.n) || 0)), v: String((x && x.v) || '').replace(/[\x00-\x1f<>]+/g, ' ').trim().slice(0, 600) })).filter(x => x.v);
// The pages worth reading next: prices, questions, services, about. Same website only.
export function sitePages(html, url) {
  const out = [], host = new URL(url).host; for (const m of String(html || '').matchAll(/<a\b[^>]{0,600}?href=["']([^"'#]{1,300})["'][^>]*>([\s\S]{0,300}?)<\/a>/gi)) { let u; try { u = new URL(m[1].replace(/&amp;/g, '&'), url); } catch (e) { continue; } if (u.host !== host || !/^https?:$/.test(u.protocol) || /\.(jpg|jpeg|png|pdf|webp|zip)$/i.test(u.pathname)) continue; u.hash = ''; u.search = ''; const k = u.toString().replace(/\/$/, ''), t = (u.pathname + ' ' + m[2].replace(/<[^>]+>/g, ' ')).toLowerCase(); if (k === url.replace(/[#?].*$/, '').replace(/\/$/, '') || out.some(x => x.k === k)) continue; const s = /pric|invest|package|collection|rates|cost|quote/.test(t) ? 5 : /faq|question/.test(t) ? 4 : /service|offer|wedding|elope|session|coach|program/.test(t) ? 3 : /about|experience|info|detail/.test(t) ? 2 : 0; if (s && !/blog|journal|post|category|\/20\d\d\//.test(t)) out.push({ k, s }); }
  return out.sort((a, b) => b.s - a.s).slice(0, 5).map(x => x.k);
}
