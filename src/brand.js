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
  const page = String(html || ''), styles = (page.match(/<style[^>]*>[\s\S]*?<\/style>/gi) || []).join('\n'), inline = (page.match(/\sstyle="[^"]{0,400}"/gi) || []).slice(0, 600).join(';\n');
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
  const abs = u => { try { const x = new URL(String(u).replace(/&amp;/g, '&'), base); return x.protocol === 'https:' ? x.toString().slice(0, 600) : ''; } catch (e) { return ''; } };
  const imgs = page.match(/<img\b[^>]{0,600}>/gi) || [], lg = imgs.find(t => /logo/i.test(t) && /\ssrc=["'][^"']+["']/i.test(t) && !/\.svg\b.*data:|^data:/i.test(t));
  const logo = lg ? abs((/\ssrc=["']([^"']+)["']/i.exec(lg) || [])[1]) : '';
  return { bg: pageBg, ink, accent, surface: lum(pageBg) > 0.4 ? (pageBg === '#ffffff' ? '#ffffff' : mix(pageBg, '#ffffff', 0.6)) : mix(pageBg, '#ffffff', 0.07), bodyFont: ff(body) || fams[fams.length > 1 ? 1 : 0] || '', headFont: ff(head) || fams[0] || '', fonts: fams.slice(0, 8), logo: /^https:\/\/\S+\.(png|jpe?g|webp|svg|gif)(\?\S*)?$/i.test(logo) ? logo : '', colors: Object.keys(any).length };
}
