'use strict';
/* ---------- utilities ---------- */
const $ = (s, r = document) => r.querySelector(s);
/* email-markup:start */
/* Email text carries a little markup, so one string works as plain text and as a designed email:
   **bold**, *italic*, __underline__, a line starting with "> " (a quote), [words](https://link), ![description](https://image).
   The server sends both forms (src/worker.js, sendOne). Only https images and http(s) or mailto links are let through. */
/* Font, size and colour inside a text: {f:Georgia;s:14;c:#aa0000}words{/}. The three marks are the only ones read; anything else in braces stays as typed. */
const FMT_RX = /\{((?:[fsc]:[\w ,#-]{1,40};?){1,3})\}|\{\/\}/g, FMT_FONTS = ['Arial', 'Helvetica', 'Verdana', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Garamond', 'Palatino', 'Courier New', 'Brush Script MT'];
function fmtMarks(s) { let open = 0; const out = s.replace(FMT_RX, (m, x) => { if (!x) { if (!open) return ''; open--; return '</span></font>'; } const o = {}; x.split(';').forEach(y => { const i = y.indexOf(':'); if (i > 0) o[y.slice(0, i)] = y.slice(i + 1).trim(); }); const f = FMT_FONTS.includes(o.f) ? o.f : '', z = Math.round(Number(o.s) || 0), c = /^#[0-9a-f]{6}$/i.test(o.c || '') ? o.c : ''; open++; return `<font${f ? ` face="${f}"` : ''}${c ? ` color="${c}"` : ''}><span${z >= 8 && z <= 72 ? ` data-fs="${z}" style="font-size:${z}px"` : ''}>`; }); return out + '</span></font>'.repeat(open); }
const fmtStrip = t => String(t ?? '').replace(FMT_RX, '').replace(/^(#\+ |## ?|# |~ |- )?\{al:\w+\}/gm, '$1');
// The studio's own color; the words on it are black or white, whichever reads. mailBtnColor (below) knows the brand in the app; a sent email carries its color.
const BTN_SIZE = { s: '8px 14px;font-size:13px', m: '10px 18px;font-size:14px', l: '13px 24px' };   // no size on an older button: Large, as it always was
function mailBtn(t, col, u, z) { const c = col || (typeof mailBtnColor === 'function' ? mailBtnColor() : '#1a1a1a'), n = parseInt(c.slice(1), 16), lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return `<a href="${u}" data-btn="${col || ''}"${BTN_SIZE[z] ? ` data-sz="${z}"` : ''} style="display:inline-block;padding:${BTN_SIZE[z] || BTN_SIZE.l};margin:6px 0;background:${c};color:${lum > 0.6 ? '#111111' : '#ffffff'};border-radius:8px;text-decoration:none;font-weight:600">${t}</a>`; }
function emailInline(s) {   // s is already HTML-escaped
  s = fmtMarks(s);
  const keep = [], hold = h => { keep.push(h); return '\u0001' + (keep.length - 1) + '\u0002'; }, url = '(?:(?!&quot;|&#39;|&lt;|&gt;)[^\\s<)\\u0001])+';
  s = s.replace(new RegExp('!\\[([^\\]\\n]*)\\]\\((https:\\/\\/' + url + ')\\)', 'g'), (m, alt, u) => { const w = /^(.*)\|(\d{2,4})$/.exec(alt); return hold(`<img src="${u}" alt="${w ? w[1] : alt}"${w ? ` width="${w[2]}"` : ''} style="${w ? `width:${w[2]}px;` : ''}max-width:100%;height:auto;border:0">`); });
  // A button: [button:Words](address), with a color and a size when it has them: [button:Words|#aa3322|m](address). In a template the address can still be a field such as {{portal.link}}.
  s = s.replace(new RegExp('\\[button:([^\\]|\\n]+)(?:\\|(#[0-9a-fA-F]{6}))?(?:\\|([sml]))?\\]\\(((?:https?:\\/\\/|mailto:|\\{\\{)' + url + ')\\)', 'g'), (m, t, col, z, u) => hold(mailBtn(t.trim(), col, u, z)));
  s = s.replace(new RegExp('\\[([^\\]\\n]+)\\]\\(((?:https?:\\/\\/|mailto:)' + url + ')\\)', 'g'), (m, t, u) => hold(`<a href="${u}">${t}</a>`));
  s = s.replace(new RegExp('https?:\\/\\/' + url, 'g'), u => { const end = /[.,;:!?]+$/.exec(u), clean = end ? u.slice(0, -end[0].length) : u; return hold(`<a href="${clean}">${clean}</a>`) + (end ? end[0] : ''); });
  s = s.replace(/\*\*([^*\s](?:[^\n]*?[^*\s])?)\*\*/g, '<b>$1</b>').replace(/__([^_\s](?:[^\n]*?[^_\s])?)__/g, '<u>$1</u>').replace(/\*([^*\s](?:[^\n]*?[^*\s])?)\*/g, '<i>$1</i>');
  for (let i = 0; i < 2; i++) s = s.replace(/\u0001(\d+)\u0002/g, (m, k) => keep[Number(k)]);
  return s;
}
function emailHtml(text) {
  // What follows {foot} (the address and the unsubscribe link) is laid out on its own, so a centered or side-by-side signature never pulls it in.
  const foot = String(text ?? '').indexOf('\n{foot}\n'); if (foot >= 0) return emailHtml(String(text).slice(0, foot)) + '<br><br>' + emailHtml(String(text).slice(foot + 8));
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), out = []; let quote = [];
  const flush = () => { if (quote.length) out.push(`<blockquote style="margin:6px 0;padding:2px 0 2px 12px;border-left:3px solid #c9c9c9;color:#555">${quote.join('<br>')}</blockquote>`); quote = []; };
  String(text ?? '').replace(/[\u0001\u0002]/g, '').replace(/\r\n?/g, '\n').split('\n').forEach(l => { const m = /^>\s?(.*)$/.exec(l); if (m) quote.push(emailInline(E(m[1]))); else { flush(); const al = /^\{al:(center|right)\}(.*)$/.exec(l); out.push(al ? `<div align="${al[1]}" style="text-align:${al[1]}">${emailInline(E(al[2])) || '<br>'}</div>` : emailInline(E(l.replace(/^\{al:\w+\}/, ''))) + '<br>'); } });
  flush(); const all = out.join('').replace(/(<br>)+$/, ''), mid = all.indexOf('{mid}');
  // Everything after {mid} is centered, with the first picture on a line of its own at the top.
  if (mid >= 0) { const rest = all.slice(mid + 5).replace(/^(<br>)+/, ''), pic = /<img [^>]*>/.exec(rest); return all.slice(0, mid) + `<table width="100%" cellpadding="0" cellspacing="0" border="0" data-mid="1"><tr><td align="center" style="text-align:center">${pic ? pic[0] + '<br>' + rest.replace(pic[0], '').replace(/^(<br>)+/, '') : rest}</td></tr></table>`; }
  const at = all.indexOf('{side}'); if (at < 0) return all;
  // Side by side: the first picture after {side} goes on the left, the words after it on the right. A table, because mail apps ignore anything newer.
  const rest = all.slice(at + 6).replace(/^(<br>)+/, ''), img = /<img [^>]*>/.exec(rest); if (!img) return all.slice(0, at) + rest;
  return all.slice(0, at) + `<table cellpadding="0" cellspacing="0" border="0" data-side="1"><tr><td valign="middle" style="padding:0 16px 0 0">${img[0]}</td><td valign="middle">${rest.replace(img[0], '').replace(/^(<br>)+|(<br>)+$/g, '')}</td></tr></table>`;
}
// The same email with the markup taken out, for mail apps that show plain text.
function emailPlain(text) {
  return fmtStrip(text).replace(/\n\{foot\}\n/g, '\n\n').replace(/\{(side|mid)\}\n?/g, '').replace(/!\[([^\]\n]*)\]\(https:\/\/[^\s)]+\)/g, (m, alt) => alt.replace(/\|\d{2,4}$/, '')).replace(/\[button:([^\]|\n]+)(?:\|#[0-9a-fA-F]{6})?(?:\|[sml])?\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g, (m, t, u) => `${t.trim()}: ${u.replace(/^mailto:/, '')}`).replace(/\[button:([^\]|\n]+)(?:\|#[0-9a-fA-F]{6})?(?:\|[sml])?\]\([^)\n]*\)/g, '$1').replace(/\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g, (m, t, u) => t === u || 'mailto:' + t === u ? t : `${t} (${u.replace(/^mailto:/, '')})`)
    .replace(/\*\*([^*\s](?:[^\n]*?[^*\s])?)\*\*/g, '$1').replace(/__([^_\s](?:[^\n]*?[^_\s])?)__/g, '$1').replace(/\*([^*\s](?:[^\n]*?[^*\s])?)\*/g, '$1');
}
/* email-markup:end */
/* site-paths:start */
/* The addresses of a website's pages, and where old addresses lead. One set of rules for the builder, the server and assistants.
   A page's address is up to six parts, like "about" or "blog/2024/3/12/ava-and-ryan". SITE_TAKEN are the ones Elevate answers itself. */
const SITE_TAKEN = /^(api|app|login|crew|healthz|js|css|help|help-video|data|vendor|lightroom|doc-designs|gallery-designs|site-demo|connect|connected|join|authorize|oauth|\.well-known|mcp|g|p|f|q|d|a|v|m|s|job|call|cal|share|subscribe|unsubscribe|confirm|previous|site)(\/|$)|^book\/|^(embed\.js|sw\.js|manifest\.webmanifest|sitemap\.xml|robots\.txt|icon[\w.-]*)$/;
const sitePathOk = v => typeof v === 'string' && v.length <= 150 && /^[a-z0-9][a-z0-9_-]*(\/[a-z0-9][a-z0-9_-]*){0,5}$/.test(v) && !SITE_TAKEN.test(v);
// "/Blog/My%20Post/" and "blog/my post" are the same address. What comes back has no slash at either end; '' is the front page.
function siteNorm(v) { v = String(v == null ? '' : v).replace(/[?#].*$/, ''); try { v = decodeURIComponent(v); } catch (e) { /* kept as it was typed */ } return v.toLowerCase().replace(/[\u0000-\u001f\\]+/g, '').trim().replace(/\/+/g, '/').replace(/^\/|\/$/g, '').slice(0, 300); }
// What a person typed or pasted: a whole web address, or only the end of one.
const siteTyped = v => siteNorm(String(v || '').trim().replace(/^https?:\/\/[^/?#]*/i, '').replace(/^(www\.)?([a-z0-9-]+\.)+[a-z]{2,24}(?=\/|$)/i, ''));
// Every old address has one place to go: { f: 'old-page', t: 'pricing' }. f may end in /* for a whole folder; t may too, and then keeps the rest. t is '/' for the front page, or a web address.
const siteRedir = l => (Array.isArray(l) ? l : []).filter(r => r && typeof r.f === 'string' && r.f && typeof r.t === 'string' && r.t).slice(0, 1000);
/* Where an address leads now: a path, a web address, or null. has(path) says whether a page lives there. Followed up to five times, so a page moved twice
   still takes one hop, and a circle leads nowhere. */
function siteGoes(list, path, has) {
  const l = siteRedir(list), seen = {}; let at = path, hit = null;
  for (let i = 0; i < 5; i++) {
    if (seen[at]) return null; seen[at] = 1;
    let r = l.find(x => x.f === at), rest = ''; if (!r) { r = l.filter(x => x.f.endsWith('/*') && (at === x.f.slice(0, -2) || at.startsWith(x.f.slice(0, -1)))).sort((a, b) => b.f.length - a.f.length)[0]; if (r) rest = at.slice(r.f.length - 1); }
    if (!r) return hit; if (/^https:\/\//.test(r.t)) return r.t;
    at = siteNorm(r.t.endsWith('/*') ? r.t.slice(0, -1) + rest : r.t); if (at === path) return null; hit = at; if (has && has(at)) return hit;
  }
  return null;
}
// Sends one old address somewhere, and keeps the list tidy: what led to the old one now leads to the new one, and nothing leads away from a page in use.
function siteSend(list, f, t) { const to = t === '' ? '/' : t, l = siteRedir(list).filter(r => r.f !== f && r.f !== to).map(r => (r.t === f ? { f: r.f, t: to } : r)).filter(r => r.f !== r.t); if (f && t != null && f !== to) l.push({ f, t: to }); return l; }
/* site-paths:end */
const mailBtnColor = () => { try { const b = brandNow(), v = hexOf(b.accent) || hexOf((b.colors || {}).accent) || hexOf(((S.settings.custom || {}).brand || {}).accent); return v || '#1a1a1a'; } catch (e) { return '#1a1a1a'; } };
// Before an email leaves, its buttons take the studio's color of today. A button whose address never filled in (no private page yet) becomes plain words.
const BTN_RX = /\[button:([^\]|\n]+)(\|#[0-9a-fA-F]{6})?(\|[sml])?\]\(([^)\n]*)\)/g, btnLive = u => /^(https?:\/\/|mailto:)\S+$/.test(String(u).trim());
const mailBtns = t => String(t == null ? '' : t).replace(BTN_RX, (m, w, col, z, u) => (btnLive(u) ? `[button:${w}${col || '|' + mailBtnColor()}${z || ''}](${u.trim()})` : w));
// The words on buttons that lead nowhere, so the studio hears about it before the email goes.
const deadBtns = t => [...String(t || '').matchAll(BTN_RX)].filter(m => !btnLive(m[4])).map(m => m[1].trim());
/* The button for the document that goes with an email. In a template {{file.words}} and {{file.link}} change to match whatever is being sent. */
const FILE_WORDS = { proposal: 'View your proposal', contract: 'Sign your contract', invoice: 'Pay your invoice', form: 'Fill out your questionnaire' };
const fileFields = (f, link) => (f && FILE_WORDS[f.kind] ? { 'file.words': FILE_WORDS[f.kind], 'file.link': link + (f.id ? `#${f.kind}-${f.id}` : ''), ...(f.kind === 'form' && f.id ? { 'form.link': `${link}#form-${f.id}` } : {}) } : {});
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p = 'x') => p + Math.random().toString(36).slice(2, 9);
const endDot = s => { s = String(s == null ? '' : s).trim(); return /[.!?]$/.test(s) ? s : s + '.'; };   // ends a sentence with a name such as "Smith Co." without a second period
const clone = o => JSON.parse(JSON.stringify(o));
const r2n = n => Math.round((Number(n) || 0) * 100) / 100;
/* ---------- currencies ----------
   Every amount is kept as a plain number in the studio's own currency (S.settings.currency). Inside Elevate "cents" always means that number times 100, in every
   currency; only the payment services are told something else (stripeOut and stripeIn in worker.js). CUR_WHOLE has no smaller unit, so r2, which rounds
   every amount of money, rounds those to whole numbers. Use r2n for a number that is not the studio's money. */
const CUR_TOP = ['USD', 'CAD', 'GBP', 'EUR', 'AUD', 'NZD', 'CHF', 'ZAR', 'MXN', 'SGD', 'JPY'];
const CUR_ALL = 'AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BRL BSD BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CVE CZK DJF DKK DOP DZD EGP ETB EUR FJD FKP GBP GEL GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR ISK JMD JOD JPY KES KGS KHR KMF KRW KWD KYD KZT LAK LBP LKR LRD LSL MAD MDL MGA MKD MMK MNT MOP MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SEK SGD SHP SLE SOS SRD SZL THB TJS TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VND VUV WST XAF XCD XOF XPF YER ZAR ZMW'.split(' ');
const CUR_WHOLE = ['BIF', 'CLP', 'DJF', 'GNF', 'HUF', 'ISK', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'TWD', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF'];
const curOk = c => CUR_ALL.includes(c), curNow = () => { const c = S && S.settings && S.settings.currency; return curOk(c) ? c : 'USD'; }, curWhole = () => CUR_WHOLE.includes(curNow());
// Roughly how many of this currency make one dollar, to the nearest 1, 10, 100... Only for limits and suggested amounts (tips, late fees), never for a price.
const CUR_SIZE = { 10: 'CNY CZK DKK DOP EGP ETB GTQ HKD HNL MAD MDL MOP MUR MVR MXN NAD NIO NOK BWP SCR SEK SRD SZL LSL THB TWD TRY UAH UYU ZAR ZMW'.split(' '), 100: 'AFN ALL AMD BDT CVE DJF DZD GMD GYD HTG HUF INR ISK JMD JPY KES KGS KMF KZT LKR LRD MKD MZN NPR PHP PKR RSD RUB VUV XPF YER'.split(' '), 1000: 'AOA ARS BIF CDF CLP COP CRC KHR KRW MGA MMK MNT MWK NGN PYG RWF SOS TZS UGX XAF XOF'.split(' '), 10000: 'GNF IDR LAK LBP UZS VND'.split(' ') };
const curSize = () => { const c = curNow(), k = Object.keys(CUR_SIZE).find(x => CUR_SIZE[x].includes(c)); return Number(k) || 1; };
// PayPal and Square take fewer currencies than Stripe. A button is never shown for one they would refuse.
const CUR_PAY = { paypal: 'AUD BRL CAD CHF CNY CZK DKK EUR GBP HKD HUF ILS JPY MXN MYR NOK NZD PHP PLN SEK SGD THB TWD USD'.split(' '), square: ['AUD', 'CAD', 'EUR', 'GBP', 'JPY', 'USD'] };
const payTakes = k => !CUR_PAY[k] || CUR_PAY[k].includes(curNow());
/* Where the gallery store sends prints: S.settings.store.ship is a list of country codes, or 'all'. Until the owner chooses, it is the country the currency belongs to.
   LANDS is what Stripe's checkout can ask an address for. Stripe takes none for AS CC CU CX FM HM IR KP MH MP NF PW SY UM VI, and SD only on newer accounts. */
const LANDS = 'AD AE AF AG AI AL AM AO AR AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CD CF CG CH CI CK CL CM CN CO CR CV CW CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IS IT JE JM JO JP KE KG KH KI KM KN KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MK ML MM MN MO MQ MR MS MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PY QA RE RO RS RU RW SA SB SC SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VN VU WF WS XK YE YT ZA ZM ZW'.split(' ');
const LAND_EU = 'AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'.split(' '), LAND_EURO = LAND_EU.filter(c => !['CZ', 'DK', 'HU', 'PL', 'RO', 'SE'].includes(c));
const LAND_X = { EUR: LAND_EURO, XOF: 'BF BJ CI GW ML NE SN TG'.split(' '), XAF: 'CF CG CM GA GQ TD'.split(' '), XCD: 'AG AI DM GD KN LC MS VC'.split(' '), XPF: ['NC', 'PF', 'WF'] };
function landHome() { const c = curNow(), one = c.slice(0, 2); return LAND_X[c] || (LANDS.includes(one) ? [one] : ['US']); }   // a currency code starts with its country's code
// The currency people use in a country, or '' when it is not known here. Most currency codes start with the country's own.
const LAND_MORE = { EUR: 'AD MC SM VA ME XK'.split(' '), GBP: ['GG', 'IM', 'JE'], CHF: ['LI'], USD: 'AS EC FM GU MH MP PR PW SV TC TL UM VG VI'.split(' '), DKK: ['FO', 'GL'], AUD: ['CC', 'CX', 'KI', 'NF', 'NR', 'TV'], NZD: ['CK', 'NU', 'PN', 'TK'] };
const curOfLand = land => { const l = String(land || '').toUpperCase(); if (!/^[A-Z]{2}$/.test(l)) return ''; for (const m of [LAND_X, LAND_MORE]) { const hit = Object.keys(m).find(c => m[c].includes(l)); if (hit) return hit; } return CUR_ALL.find(c => c.slice(0, 2) === l) || ''; };
/* A choice like "$2k-$5k" in another currency, as a start the owner checks and changes ("Show prices in each visitor's own currency" on a form).
   CUR_RATE is roughly what one US dollar was worth in January 2027. It only fills in these words. Never use it to charge, add up or convert real money. */
const CUR_RATE = { USD: 1, CAD: 1.4, GBP: 0.75, AUD: 1.5, EUR: 0.88, NZD: 1.72, CHF: 0.8, SEK: 9.5, NOK: 10, DKK: 6.5, ZAR: 17.5, INR: 88, MXN: 18.5, SGD: 1.3, HKD: 7.8, AED: 3.67, JPY: 150, BRL: 5.4, PHP: 58, PLN: 3.7 };
const curSign = c => { try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(0).replace(/[\d.,\s]+/g, '') || '$'; } catch (e) { return '$'; } };
// A round number close to n: 6.9 is 7, 13.8 is 14, 34 is 35, 6,870 is 7,000.
const curRound = n => { if (!(n > 0)) return 0; const p = Math.pow(10, Math.floor(Math.log10(n))), m = n / p, step = m < 2 ? (n >= 10 ? 0.1 : 0.5) : n >= 10 ? 0.5 : 1; return Number((Math.round(m / step) * step * p).toFixed(2)); };
function curWords(text, from, to) {
  const k = CUR_RATE[to] / CUR_RATE[from]; if (!k || from === to) return String(text || ''); const a = curSign(from), b = curSign(to), esc1 = a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return String(text || '').replace(new RegExp(`(${esc1}\\s?)?(\\d[\\d,]*(?:\\.\\d+)?)(\\s?[kKmM]\\b)?`, 'g'), (all, sign, num, unit) => { const n = curRound(Number(num.replace(/,/g, '')) * k); return (sign ? b + (b.length > 1 && !/\s$/.test(sign) ? ' ' : '') : '') + n.toLocaleString('en-US') + (unit || ''); }).replace(new RegExp('\\b' + from + '\\b', 'g'), to);
}
function shipTo() { const v = ((S.settings || {}).store || {}).ship; if (v === 'all') return LANDS; const l = Array.isArray(v) ? v.filter(c => LANDS.includes(c)) : []; return l.length ? l : landHome(); }
const r2 = n => (curWhole() ? Math.round(Number(n) || 0) : r2n(n));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const nowISO = () => new Date().toISOString();
// The calendar day a saved moment falls on, in the studio's own time. A moment saved at 8pm in Tennessee is already "tomorrow" in
// its stored (UTC) form, so the day is never read straight off the saved text.
const dayOf = v => { const t = String(v || ''); if (/T\d\d:\d\d.*Z$/.test(t)) { const d = new Date(t); if (!isNaN(d)) return ymd(d); } return t.slice(0, 10); };
const pd = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
const addMonths = (s, n) => { const d = pd(s), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return ymd(d); };
const dayDiff = (a, b) => Math.round((pd(a) - pd(b)) / 864e5);
const fmtD = (s, opt) => s ? pd(s).toLocaleDateString('en-US', opt || { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
/* An event can run over several days: eventDate is the first and eventEnd (only then) the last. Everything that asks "is this day taken" goes through these.
   A last day before the first, or more than a month on, is a leftover from a date that moved and is not used. */
const EV_MAX = 31;
const lastDay = p => (p && p.eventDate && p.eventEnd > p.eventDate && dayDiff(p.eventEnd, p.eventDate) < EV_MAX ? p.eventEnd : (p && p.eventDate) || '');
const evDays = p => (p && p.eventDate ? Array.from({ length: dayDiff(lastDay(p), p.eventDate) + 1 }, (x, i) => addDays(p.eventDate, i)) : []);
const evOn = (p, d) => !!(p && p.eventDate && d) && d >= p.eventDate && d <= lastDay(p);
const evMeet = (a, b) => !!(a && b && a.eventDate && b.eventDate) && a.eventDate <= lastDay(b) && b.eventDate <= lastDay(a);
const evShort = p => { const a = p.eventDate, z = lastDay(p); return z === a ? fmtD(a) : a.slice(0, 7) === z.slice(0, 7) ? `${fmtD(a, { month: 'short', day: 'numeric' })}-${Number(z.slice(8))}, ${a.slice(0, 4)}` : a.slice(0, 4) === z.slice(0, 4) ? `${fmtD(a, { month: 'short', day: 'numeric' })} to ${fmtD(z)}` : `${fmtD(a)} to ${fmtD(z)}`; };
const evLong = p => { const a = p.eventDate, z = lastDay(p); return z === a ? fmtLong(a) : `${a.slice(0, 4) === z.slice(0, 4) ? fmtD(a, { weekday: 'long', month: 'long', day: 'numeric' }) : fmtLong(a)} to ${fmtLong(z)}`; };
const fmtLong = s => s ? pd(s).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : 'date to be set';
const fmtDT = iso => iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';
const fmtT = iso => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const hm = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const hmStr = mins => `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
const hm12 = mins => { const h = Math.floor(mins / 60), m = mins % 60; return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`; };
const first = n => String(n || '').trim().split(/\s+/)[0] || '';
/* ---------- looks: the studio picks one, and its clients see it too ---------- */
const LOOKS = [
  { id: 'prism', name: 'Neon', note: 'Glass over soft light, blue into pink', fonts: 'family=Instrument+Sans:wdth,wght@75..100,400..700&family=Sora:wght@700..800', sw: ['#07080d', '#f6f7fb', 'linear-gradient(105deg,#62d4ff,#9c8fff 45%,#ff6fd8)'] },
  { id: 'editorial', name: 'Cover Story', note: 'Soft paper and ink, magazine serif', fonts: 'family=Playfair+Display:ital,wght@0,400..800;1,400..800&family=Hanken+Grotesk:wght@400..700', sw: ['#f6f4ef', '#1f1d1a', '#1f1d1a'] },
  { id: 'trail', name: 'Trailhead', note: 'Pine green and sunrise orange', fonts: 'family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=DM+Sans:opsz,wght@9..40,400..700', sw: ['#eff4ee', '#12302a', '#ff8a3d'] }
];
// A studio's own logo or tab icon: a file it uploaded here, or an image on the web.
const brandImg = v => (/^https:\/\/[^\s"'<>]+$/i.test(v || '') || /^\/api\/public\/asset\/[\w.-]+$/.test(v || '') ? v : '');
/* A studio's own font files (Customize, Brand): the name it is picked by and the stored file. A font file is not code, and
   it is only ever loaded from this CRM's own address. Every font list offers these beside the built-in ones. */
const fontLabel = v => { const n = String(v || '').replace(/[^A-Za-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40).trim(); return n.length >= 2 ? n : ''; };
function myFonts() { let b = null; try { b = (S.settings.custom || {}).brand || (S.settings.studio || {}).brand; } catch (e) { b = null; } const l = b && b.myFonts; return Array.isArray(l) ? l.filter(f => f && f.name && fontLabel(f.name) === f.name && /^\/api\/public\/asset\/[\w.-]+$/.test(f.url || '')).slice(0, 6) : []; }
const isMyFont = n => !!n && myFonts().some(f => f.name === n), myFontOpts = () => myFonts().map(f => [f.name, f.name + ' (your font)']);
const myFontCss = list => (list || []).map(f => `@font-face{font-family:"${f.name}";src:url("${f.url}");font-display:swap}`).join('');
function myFontsOn() { if (typeof document === 'undefined') return; const css = myFontCss(myFonts()); let el = document.getElementById('my-fonts'); if (!css) { if (el) el.remove(); return; } if (!el) { el = document.createElement('style'); el.id = 'my-fonts'; document.head.appendChild(el); } if (el.textContent !== css) el.textContent = css; }
/* A studio's own colors and fonts, laid over the theme. Text on buttons is picked for contrast, and the highlight
   color is only used for text where it stays readable. */
/* What clients see can differ from what the owner works in: a dark CRM and a white client side, say.
   studio.clientLook is the theme for client pages (empty: the same as the CRM). brand.only === 'clients' keeps the brand's colors and fonts off the CRM. */
const clientLook = () => { const st = (S.settings && S.settings.studio) || {}; return st.clientLook || st.look || ''; };
// The portal's design: the studio's own, with anything set for this one client laid over it.
function portalCfg(p) {
  // A page with a design of its own: the steps around it (signing, paying) wear that design's colors and fonts.
  const dz = p && typeof portalDesign === 'function' ? portalDesign(p) : null; if (dz) { const k = docStyle(dz), b0 = (S.settings.custom || {}).portal || {}; return Object.assign({}, b0, { style: { bg: k.bg, card: k.card, ink: k.ink, accent: k.accent, headFont: k.headFont, bodyFont: k.bodyFont, radius: k.radius } }); }
  const base = (S.settings.custom || {}).portal || (S.settings.studio || {}).portal || {}, o = p && p.portalLook; if (!o) return base; const out = Object.assign({}, base);
  ['cover', 'src', 'kicker', 'title', 'note'].forEach(k => { if (o[k]) out[k] = o[k]; }); const st = {}; Object.keys(o.style || {}).forEach(k => { if (o.style[k] !== '' && o.style[k] != null) st[k] = o.style[k]; }); out.style = Object.assign({}, base.style, st); return out;
}
// Ready-made colors for client pages and forms: page, cards, text, buttons.
const PALETTES = [['white', 'White', '#ffffff', '#ffffff', '#1c1c1c', '#1c1c1c'], ['cream', 'Warm beige', '#f5efe6', '#fffdf9', '#2e2823', '#8a6b4f'], ['sage', 'Sage', '#eef1ea', '#ffffff', '#27302a', '#5d7360'], ['blush', 'Blush', '#faf0ee', '#ffffff', '#3a2a2a', '#a5605c'], ['navy', 'Navy', '#f3f5f8', '#ffffff', '#15233b', '#1f3a68'], ['char', 'Charcoal', '#1a1a1a', '#262626', '#f4f1ea', '#e6d3b3']];
/* The studio's brand is set once (Customize, Brand) and offered first wherever colors are picked, with any looks saved beside it.
   Each is a color set like the ones above, with its two fonts added: page, cards, text, buttons, heading font, text font. */
const hexOf = v => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : ''), brandNow = () => { try { return (S.settings.custom || {}).brand || (S.settings.studio || {}).brand || {}; } catch (e) { return {}; } };
const hexLum = h => { const n = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))); return 0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2]; };
const hexMix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) + (parseInt(b.slice(i, i + 2), 16) - parseInt(a.slice(i, i + 2), 16)) * t).toString(16).padStart(2, '0')).join('');
const BRAND_KEYS = ['accent', 'bg', 'surface', 'ink', 'headFont', 'font'], brandSet = b => BRAND_KEYS.some(k => b && b[k]);
function brandPal(b, id, name) { const bg = hexOf(b.bg) || '#ffffff', card = hexOf(b.surface) || (hexLum(bg) > 0.4 ? '#ffffff' : hexMix(bg, '#ffffff', 0.08)), ink = hexOf(b.ink) || (hexLum(card) > 0.4 ? '#1c1c1c' : '#f6f6f6'); return [id, name, bg, card, ink, hexOf(b.accent) || ink, b.headFont || '', b.font || '']; }
const savedBrands = () => { try { return ((S.settings.custom || {}).brands || []).filter(b => b && b.id); } catch (e) { return []; } };
const pals = () => (brandSet(brandNow()) ? [brandPal(brandNow(), 'brand', 'My brand')] : []).concat(savedBrands().map(b => brandPal(b, 'b:' + b.id, b.name || 'My look')), PALETTES);
// A form that follows the brand: only what the brand sets, under whatever the form itself changes. Off until the owner asks for it, so a form that is already live never changes by itself.
function brandForm() {
  const b = brandNow(); if (b.forms !== 'on' || !brandSet(b)) return {}; const o = {}; if (b.headFont) o.headFont = b.headFont; if (b.font) o.font = b.font;
  if (hexOf(b.bg) || hexOf(b.surface) || hexOf(b.ink)) { const x = brandPal(b); Object.assign(o, { pageBg: x[2], formBg: x[3], text: x[4], label: x[4], muted: hexMix(x[4], x[3], 0.35), fieldBg: x[3], fieldBorder: hexMix(x[4], x[3], 0.72), fieldText: x[4] }); }
  if (hexOf(b.accent)) Object.assign(o, { accent: b.accent, btnBg: b.accent, btnText: hexLum(b.accent) > 0.4 ? '#111111' : '#ffffff' }); return o;
}
const palTiles = (act, on) => `<div class="pals">${pals().map(x => `<button type="button" class="pal${on === x[0] ? ' on' : ''}" data-act="${act}" data-k="${x[0]}" aria-pressed="${on === x[0]}"><span class="pal-sw" style="background:${x[2]}"><i style="background:${x[3]};color:${x[4]}">Aa</i><u style="background:${x[5]}"></u></span>${x[1]}</button>`).join('')}</div>`;
const palOf = st => (pals().find(x => st && st.bg === x[2] && st.card === x[3] && st.ink === x[4] && st.accent === x[5]) || [''])[0];
const onClientPage = () => typeof document !== 'undefined' && !!document.body && document.body.classList.contains('public');
function applyBrand(asClient) {
  if (typeof document === 'undefined') return; const st = document.documentElement.style; let has = null; try { has = S && S.settings; } catch (e) { has = null; }   // runs once before the data exists
  const b0 = (has && ((S.settings.custom || {}).brand || (S.settings.studio || {}).brand)) || {}, b = b0.only === 'clients' && !asClient && !onClientPage() ? {} : b0, hex = v => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : '');
  const lum = h => { const n = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))); return 0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2]; };
  const con = (x, y) => (Math.max(lum(x), lum(y)) + 0.05) / (Math.min(lum(x), lum(y)) + 0.05), set = (k, v) => (v ? st.setProperty(k, v) : st.removeProperty(k));
  const bg = hex(b.bg), sf = hex(b.surface), ink = hex(b.ink), ac = hex(b.accent);
  // A studio's own page colors: client pages drop the see-through cards and light buttons of the look, which only suit the look's own colors.
  { const r = document.documentElement; if (onClientPage() && (bg || sf || ink)) r.dataset.branded = '1'; else delete r.dataset.branded; if (ac && (asClient || onClientPage())) { set('--hero', ac); set('--hero-ink', lum(ac) > 0.4 ? '#111111' : '#ffffff'); set('--hero-muted', lum(ac) > 0.4 ? 'rgba(17,17,17,.72)' : 'rgba(255,255,255,.8)'); } else ['--hero', '--hero-ink', '--hero-muted'].forEach(k => st.removeProperty(k)); }
  ['--bg', '--surface', '--ink', '--ink-2', '--muted', '--accent', '--btn-bg', '--accent-ink', '--accent-text', '--accent-soft', '--surface-2', '--font-display', '--font-body'].forEach(k => st.removeProperty(k));
  const css = getComputedStyle(document.documentElement), theme = k => { const v = css.getPropertyValue(k).trim(); return hex(v) || '#ffffff'; };
  set('--bg', bg); set('--surface', sf); if (bg || sf) set('--surface-2', `color-mix(in srgb, ${ink || theme('--ink')} 7%, ${sf || bg})`);
  if (ink) { set('--ink', ink); set('--ink-2', `color-mix(in srgb, ${ink} 78%, ${bg || theme('--bg')})`); set('--muted', `color-mix(in srgb, ${ink} 62%, ${bg || theme('--bg')})`); }
  if (ac) { const on = sf || bg || theme('--surface'); set('--accent', ac); set('--btn-bg', ac); set('--accent-ink', lum(ac) > 0.4 ? '#111111' : '#ffffff'); set('--accent-text', con(ac, on) >= 4.5 ? ac : (ink || theme('--ink'))); set('--accent-soft', `color-mix(in srgb, ${ac} 14%, ${on})`); }
  const fams = [b.headFont, b.font].filter(Boolean).map(f => String(f).replace(/[^\w ]/g, '')), stack = ', system-ui, -apple-system, "Segoe UI", sans-serif';
  if (b.headFont) set('--font-display', `"${fams[0]}"${stack}`); if (b.font) set('--font-body', `"${String(b.font).replace(/[^\w ]/g, '')}"${stack}`);
  myFontsOn(); const web = fams.filter(f => !isMyFont(f));   // a font the studio uploaded comes from here, not from Google
  let link = document.getElementById('brand-fonts'); const href = web.length ? 'https://fonts.googleapis.com/css2?' + web.filter((f, i) => web.indexOf(f) === i).map(f => 'family=' + f.replace(/ /g, '+') + ':wght@400;600;700').join('&') + '&display=swap' : '';
  if (href) { if (!link) { link = document.createElement('link'); link.id = 'brand-fonts'; link.rel = 'stylesheet'; document.head.appendChild(link); } if (link.getAttribute('href') !== href) link.setAttribute('href', href); } else if (link) link.remove();
}
/* The client side's colors and fonts as one line of CSS, for previews drawn inside the CRM. Empty when client pages look the same as the CRM.
   It dresses the page as a client sees it for an instant, reads every design value, and puts the page back; nothing is drawn in between. */
const CV = { key: '', css: '' };
function clientVars() {
  if (typeof document === 'undefined' || onClientPage()) return ''; const st = S.settings.studio || {}, b = (S.settings.custom || {}).brand || {}, look = lookFix(clientLook()); if (lookFix(st.look) === look && b.only !== 'clients') return '';
  const key = JSON.stringify([st.look, look, b]); if (CV.key === key) return CV.css; const root = document.documentElement, was = ['data-theme', 'data-mode', 'style'].map(k => [k, root.getAttribute(k)]), names = new Set();
  for (const sh of document.styleSheets) { let rs = null; try { rs = sh.cssRules; } catch (e) { continue; } for (const x of rs || []) if (x.style && /^(:root|html)/.test(x.selectorText || '')) for (let i = 0; i < x.style.length; i++) if (x.style[i].startsWith('--')) names.add(x.style[i]); }
  ['--accent-ink', '--accent-text', '--accent-soft'].forEach(n => names.add(n));
  try { setLook(look); applyBrand(true); const cs = getComputedStyle(root); CV.css = Array.from(names).map(n => [n, cs.getPropertyValue(n).trim()]).filter(x => x[1]).map(x => x[0] + ':' + x[1]).join(';') + ';background:' + (cs.getPropertyValue('--bg').trim() || '#fff') + ';color:' + cs.getPropertyValue('--ink').trim() + ';color-scheme:' + (lookDark(look || 'prism') ? 'dark' : 'light'); }
  finally { was.forEach(([k, v]) => (v == null ? root.removeAttribute(k) : root.setAttribute(k, v))); }
  CV.key = key; if (lookOf(look).id !== lookOf(st.look).id) { let l = document.getElementById('client-look-fonts'); if (!l) { l = document.createElement('link'); l.id = 'client-look-fonts'; l.rel = 'stylesheet'; document.head.appendChild(l); } l.href = 'https://fonts.googleapis.com/css2?' + lookOf(look).fonts + '&display=swap'; }
  return CV.css;
}
// Neon comes dark or light. The light one is saved as 'prism-light' so it travels everywhere a theme does (client pages too).
// Every look comes on a light or a dark background. The saved name carries it: 'prism' is dark and 'prism-light' light;
// 'editorial' and 'trail' are light and 'editorial-dark' and 'trail-dark' dark. Black Tie (the old 'noir') is now Cover Story, dark.
const lookFix = id => (id === 'noir' ? 'editorial-dark' : String(id || '')), lookBase = id => lookFix(id).replace(/-(light|dark)$/, ''), lookDark = id => { id = lookFix(id); return id === 'prism' || /-dark$/.test(id); };
const lookId = (base, dark) => (base === 'prism' ? (dark ? 'prism' : 'prism-light') : dark ? base + '-dark' : base);
const lookOf = id => LOOKS.find(l => l.id === lookBase(id)) || LOOKS[0];
function setLook(id) {
  id = lookFix(id); const look = lookOf(id), root = document.documentElement, theme = id === 'prism-light' ? id : look.id === LOOKS[0].id ? '' : look.id;
  if (look.id !== 'prism' && lookDark(id)) root.setAttribute('data-mode', 'dark'); else root.removeAttribute('data-mode');
  if (!theme) root.removeAttribute('data-theme'); else if (root.getAttribute('data-theme') !== theme) root.setAttribute('data-theme', theme);
  return [look, theme];
}
function applyLook(id) {
  if (typeof document === 'undefined') return; const [look, theme] = setLook(id);
  const href = 'https://fonts.googleapis.com/css2?' + look.fonts + '&display=swap'; let link = document.getElementById('look-fonts');
  if (!link) { link = document.createElement('link'); link.id = 'look-fonts'; link.rel = 'stylesheet'; document.head.appendChild(link); }
  if (link.getAttribute('href') !== href) link.setAttribute('href', href);
  try { localStorage.setItem('crm-look', theme || look.id); } catch (e) { /* storage can be unavailable; the look still applies */ }
  applyBrand();
}
// Use the last look straight away so the page does not flash the default while data loads.
if (typeof document !== 'undefined') { let last = ''; try { last = localStorage.getItem('crm-look') || ''; } catch (e) { last = ''; } applyLook(last); }

function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 6e4);
  if (m < 1) return 'just now'; if (m < 60) return m + 'm ago'; if (m < 1440) return Math.round(m / 60) + 'h ago';
  const d = Math.round(m / 1440); return d < 45 ? d + 'd ago' : fmtD(dayOf(iso), { month: 'short', day: 'numeric' });
}
function dur(mins) { if (mins == null) return '—'; if (mins < 60) return Math.round(mins) + ' min'; if (mins < 1440) return (mins / 60).toFixed(mins < 600 ? 1 : 0) + ' hr'; return (mins / 1440).toFixed(1) + ' days'; }
function money(n) {
  const v = Number(n) || 0; const whole = curWhole() || Math.abs(Math.round(v * 100) % 100) === 0;
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: S.settings.currency || 'USD', minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(v); }
  catch (e) { return '$' + v.toFixed(whole ? 0 : 2); }
}
async function sha256(text) {
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  catch (e) { return null; }
}
const csvCell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const toCSV = rows => rows.map(r => r.map(csvCell).join(',')).join('\n');

/* ---------- state ---------- */
const KEYS = ['settings', 'contacts', 'projects', 'invoices', 'contracts', 'proposals', 'forms', 'formSends', 'emailTpls', 'contractTpls', 'planTpls', 'packages', 'addons', 'workflows', 'runs', 'tasks', 'messages', 'appts', 'expenses', 'time', 'texts', 'hub', 'subscribers', 'campaigns', 'agreements', 'orders', 'autolog', 'igPeople'];
let S = {};
/* True when this code runs in the hosted app (a real server keeps the data and runs automations). */
const HOSTED = typeof window !== 'undefined' && !!window.__HOSTED__;
const V = { route: 'dashboard', id: null, tab: 'overview', mode: 'studio', portalProject: null, pipeView: 'board', calMonth: null, f: {}, lf: { show: 'all', q: '', stage: '', src: '', sort: 'created', dir: -1, more: {}, n: 100, view: '' } };

/* ---------- saving one record at a time ----------
   Two copies of the data can change at once: this browser and the server (another person, a client signing, an automation).
   merge3 keeps both sets of changes. base is what both started from, mine is this side, theirs is the other side.
   A value changed on one side only is kept. Changed on both sides: mine wins. Lists of records (objects with an id) merge record by record. */
const isPlainObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const isRecList = a => Array.isArray(a) && a.every(x => isPlainObj(x) && x.id != null);
function merge3(base, mine, theirs) {
  const jm = JSON.stringify(mine), jb = JSON.stringify(base), jt = JSON.stringify(theirs);
  if (jm === jb || jm === jt) return theirs;
  if (jt === jb) return mine;
  if (isRecList(mine) && isRecList(theirs) && (mine.length || theirs.length) && (base == null || isRecList(base))) {
    const b = new Map((base || []).map(x => [x.id, x])), m = new Map(mine.map(x => [x.id, x])), t = new Map(theirs.map(x => [x.id, x])), out = [], seen = new Set();
    for (const x of theirs) {                                   // their order is kept; my new records are added after it
      seen.add(x.id);
      if (m.has(x.id)) out.push(merge3(b.get(x.id), m.get(x.id), x));
      else if (!b.has(x.id)) out.push(x);                       // new on their side
      // else: I deleted it
    }
    mine.forEach((x, i) => {                                    // new on my side goes where I put it (one they deleted stays deleted)
      if (seen.has(x.id) || b.has(x.id)) return;
      const j = i ? out.findIndex(o => o.id === mine[i - 1].id) : -1;
      if (!i) out.unshift(x); else if (j < 0) out.push(x); else out.splice(j + 1, 0, x);
    });
    return out;
  }
  if (isPlainObj(mine) && isPlainObj(theirs)) {
    const b = isPlainObj(base) ? base : {}, out = {};
    for (const k of new Set(Object.keys(theirs).concat(Object.keys(mine)))) {
      if (k === '__proto__') continue;
      const inM = k in mine, inT = k in theirs, inB = k in b;
      if (inM && inT) out[k] = merge3(b[k], mine[k], theirs[k]);
      else if (inM) { if (!inB || JSON.stringify(mine[k]) !== JSON.stringify(b[k])) out[k] = mine[k]; }      // they removed it, unless I changed it
      else if (!inB) out[k] = theirs[k];                                                                    // new on their side (one I removed stays removed)
    }
    return out;
  }
  return mine;
}
/* The parts of `mine` that differ from `base`, as { b, v }: two small copies that merge3 turns back into the same result. Objects are gone into, and
   lists of records when the same records are still in the same order. Anything else that changed is sent whole. null: nothing changed. */
function partOf(base, mine) {
  if (JSON.stringify(base) === JSON.stringify(mine)) return null;
  if (isPlainObj(base) && isPlainObj(mine)) {
    const b = {}, v = {};
    for (const k of new Set(Object.keys(base).concat(Object.keys(mine)))) {
      if (k === '__proto__') continue; const inB = k in base, inM = k in mine; if (!inM) { b[k] = base[k]; continue; } if (!inB) { v[k] = mine[k]; continue; }
      const x = partOf(base[k], mine[k]); if (x) { b[k] = x.b; v[k] = x.v; }
    }
    return { b, v };
  }
  if (isRecList(base) && isRecList(mine) && base.length > 1 && base.length === mine.length && base.every((x, i) => x.id === mine[i].id) && new Set(base.map(x => x.id)).size === base.length) {
    const b = [], v = []; base.forEach((x, i) => { const y = partOf(x, mine[i]); if (y) { b.push(Object.assign({ id: x.id }, y.b)); v.push(Object.assign({ id: x.id }, y.v)); } }); if (b.length) return { b, v };
  }
  return { b: base, v: mine };
}
// Something I changed a piece of may be gone, or be something else, by the time my piece arrives. Then the piece is dropped: it must never come back as a stump.
function partFit(b, v, theirs) {
  for (const k of Object.keys(v)) {
    if (!(k in b)) continue; const x = b[k], y = v[k], t = theirs[k], box = z => isPlainObj(z) || isRecList(z); if (!box(x) || !box(y)) continue;
    if (isPlainObj(x) && isPlainObj(y)) { if (isPlainObj(t)) partFit(x, y, t); else { delete b[k]; delete v[k]; } }
    else if (isRecList(x) && isRecList(y)) { if (!isRecList(t)) { delete b[k]; delete v[k]; } else { const m = new Map(t.map(r => [r.id, r])), bx = new Map(x.map(r => [r.id, r])); y.forEach(r => { if (m.has(r.id) && bx.has(r.id)) partFit(bx.get(r.id), r, m.get(r.id)); }); } }
  }
}
/* Makes the list `cur` hold exactly what `next` holds, but keeps the same objects for records that still exist,
   so a screen or dialog that is holding one of them keeps working. */
function adoptList(cur, next) {
  if (!Array.isArray(cur) || !isRecList(cur) || !isRecList(next)) return next;
  const have = new Map(cur.map(x => [x.id, x]));
  const out = next.map(n => { const o = have.get(n.id); if (!o) return n; if (JSON.stringify(o) !== JSON.stringify(n)) { for (const k of Object.keys(o)) delete o[k]; Object.assign(o, n); } return o; });
  cur.splice(0, cur.length, ...out); return cur;
}
/* What changed in one list since `baseRecs` (a Map of id -> saved text): records to save, records to delete, and the new order if it was rearranged.
   Returns null when the list cannot be saved record by record (a record without an id, or two with the same id). */
function listChanges(list, baseRecs, baseOrder) {
  const put = [], ids = [], now = new Map();
  for (let i = 0; i < list.length; i++) {
    const r = list[i]; if (!isPlainObj(r) || r.id == null || now.has(r.id)) return null;
    const j = JSON.stringify(r), was = baseRecs.get(r.id); now.set(r.id, j); ids.push(r.id);
    if (was === undefined) put.push({ v: r, after: i ? list[i - 1].id : null }); else if (was !== j) put.push({ v: r, b: JSON.parse(was) });
  }
  const del = []; for (const id of baseRecs.keys()) if (!now.has(id)) del.push(id);
  const kept = ids.filter(id => baseRecs.has(id)), was = baseOrder.filter(id => now.has(id)), moved = kept.some((id, i) => id !== was[i]);
  return { put, del, order: moved ? ids : null, recs: now, ids };
}

/* lookups */
// By id, through an index kept per list. The record found is always checked, and anything not where the index says is looked for the long way, so a
// list that was reordered or edited in place can never give a wrong answer.
const BY_ID = new WeakMap();
function byId(list, id) {
  if (id == null || !Array.isArray(list)) return undefined; let x = BY_ID.get(list);
  if (!x || x.n !== list.length) { x = { n: list.length, at: new Map() }; for (let i = 0; i < list.length; i++) { const k = list[i] && list[i].id; if (!x.at.has(k)) x.at.set(k, i); } BY_ID.set(list, x); }
  const r = list[x.at.get(id)]; return r && r.id === id ? r : list.find(y => y && y.id === id);
}
const proj = id => byId(S.projects, id);
const contact = id => byId(S.contacts, id);
const contactOf = p => contact(p.contactId) || { name: 'Unknown', email: '' };
const stage = id => S.settings.stages.find(s => s.id === id) || S.settings.stages[0];
const stageIdx = id => S.settings.stages.findIndex(s => s.id === id);
const stagesOn = () => S.settings.stages.filter(s => !s.off);   // the steps this studio uses, in order
// The choices ticked in one form answer (the same function is in forms.js, for the public form page).
function optPicks(v, opts) { let s = String(v == null ? '' : v); const out = [], l = (opts || []).map(String).filter(Boolean).sort((a, b) => b.length - a.length); while (s) { const hit = l.find(o => s === o || s.startsWith(o + ', ')); if (hit) { out.push(hit); s = s.slice(hit.length + 2); } else { const i = s.indexOf(', '); if (i < 0) { out.push(s); s = ''; } else { if (i) out.push(s.slice(0, i)); s = s.slice(i + 2); } } } return out; }
const signersOf = c => (c.signers && c.signers.length ? c.signers : null);
// An offer can have a price now and an amount every month after that ("monthly"). pkgMoney says both in one line.
const pkgMonthly = k => Math.max(0, Number(k && k.monthly) || 0), pkgMoney = k => money(k.price) + (pkgMonthly(k) ? ', then ' + money(pkgMonthly(k)) + ' a month' : '');
const pkg = id => S.packages.find(x => x.id === id) || (/^cx/.test(id || '') ? S.proposals.flatMap(q => q.custom || []).find(x => x.id === id) : undefined);   // cx…: a price made for one proposal (from form answers), kept on that proposal
/* What a package includes: one thing per line. A line can be a small heading ("# Deliverables"), and hold bold, italic or underlined words with the same
   marks as emails and contracts. Every other line is a bullet. */
const pkgLines = k => { const d = String((k && k.desc) || '').trim(); return (/\n/.test(d) ? d.split('\n') : k && k.own ? [d] : d.split(/,\s+/)).map(x => x.replace(/^(?:[-•]|#\+|##)\s*/, m => (m[0] === '#' ? '# ' : '')).trim()).filter(x => x && x !== '#'); };
const incPlain = l => fmtStrip(l).replace(/^#\s*/, '').replace(/\*\*|__/g, '').trim();
const pkgFlat = k => pkgLines(k).filter(l => l[0] !== '#').map(incPlain).join(', ');
const incText = l => (l || []).map(x => (x[0] === '#' ? x : '- ' + x)).join('\n');   // for the editor
const incLines = v => pkgLines({ desc: String(v || '') + '\n' }).slice(0, 60);
const incMarks = l => emailInline(esc(l));
const incList = x => { const l = x.inc || []; if (!l.length) return ''; let out = '', ul = []; const put = () => { if (ul.length) out += `<ul>${ul.join('')}</ul>`; ul = []; }; l.forEach(y => { if (y[0] === '#') { put(); out += `<b class="inc-h">${incMarks(y.slice(1).trim())}</b>`; } else ul.push(`<li>${incMarks(y)}</li>`); }); put(); return `<div class="inc">${out}</div>`; };
// The same words inside a contract or an email: headings become bold lines, so they never look like a section of the contract.
const pkgWords = k => { const d = String((k && k.desc) || ''), l = pkgLines(k); return /(^|\n)# /.test(d) ? l.map(x => (x[0] === '#' ? (/\*\*/.test(x) ? x.slice(1).trim() : `**${x.slice(1).trim()}**`) : '- ' + x)).join('\n') : d; };
const fullNames = c => (c.partnerName ? `${c.name} and ${c.partnerName}` : c.name);   // for a contract: everyone's whole name
const coupleName = c => c.partnerName ? `${first(c.name)} & ${first(c.partnerName)}` : c.name;
/* What a lead or project is called on every screen. A name the owner typed (or that came over from another CRM) is shown as it is.
   A name Elevate made from the contact is drawn the way the business chose (S.settings.naming), so changing that choice, or fixing a
   contact's name, changes every card at once and nothing has to be renamed. */
const NAMINGS = [['', 'The names: Mark & Emily'], ['event', "The names and the event: Mark & Emily's Wedding"], ['person', 'The main contact: Mark Ellis']];
function projAuto(p, c) {
  if (p.nameOwn) return false; const low = s => String(s || '').toLowerCase().trim(), t = low(p.type); let n = low(p.name); if (!n) return true; if (t && n.endsWith(' ' + t)) n = n.slice(0, -t.length).trim();
  const own = new Set((low(c.name) + ' ' + low(c.partnerName) + ' & and').split(/\s+/)); return n.split(/\s+/).every(w => own.has(w));
}
function projLabel(p) {
  if (!p) return ''; const c = contactOf(p), n = String(p.name || '').trim(); if (!c.name || c.name === 'Unknown') return n || 'Unknown'; if (!projAuto(p, c)) return n;
  const k = S.settings.naming || '', pair = coupleName(c), t = String(p.type || ''); if (k === 'person') return c.name; return k === 'event' && t && t !== 'Event' ? `${pair}'s ${t}` : pair;
}
// The contact, when the name on the card is not already theirs (a planner, a parent, a business).
const projWho = p => { const c = contactOf(p), l = projLabel(p).toLowerCase(); return c.name && c.name !== 'Unknown' && !l.includes(first(c.name).toLowerCase()) ? c.name : ''; };
const activeProjects = () => S.projects.filter(p => p.status === 'active');

/* ---------- capabilities + storage ---------- */
const CAP = { db: null, user: null, sample: null, downloads: null, mcp: null, uid: null, storage: 'memory', col: null };
const LS_KEY = 'studio-crm-v1';
/* Shown at the bottom of the side rail. Set url to an https:// address to make it a link, or clear text to hide it. */
const ELEVATE_URL = 'https://elevatecrm.co/';   // where "Made with Elevate" on client pages points
const CREDIT = { text: '', url: '' };   // a line under the menu and each page; empty shows nothing
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej({ code: 'timeout' }), ms))]);
async function initCaps() {
  const use = n => (window.claude && typeof window.claude.use === 'function') ? Promise.resolve(window.claude.use(n)).catch(() => null) : Promise.resolve(null);
  const [db, user, sample, downloads, mcp] = await Promise.all(['db', 'user', 'sample', 'downloads', 'mcp'].map(use));
  Object.assign(CAP, { db, user, sample, downloads, mcp });
  if (user) { try { CAP.uid = await user.id(); } catch (e) { CAP.uid = null; } }
}
async function loadState() {
  let data = null;
  if (CAP.db && CAP.uid) {
    try {
      CAP.col = CAP.db.collection('data/users/' + CAP.uid);
      const snaps = await withTimeout(Promise.all(KEYS.map(k => CAP.col.doc('crm_' + k).get())), 10000);
      CAP.storage = 'cloud';
      if (snaps.some(s => s.exists)) { data = {}; snaps.forEach((s, i) => { if (s.exists) data[KEYS[i]] = clone(s.data().v); }); }
    } catch (e) { CAP.col = null; CAP.storage = 'local'; CAP.loadError = true; }
  }
  if (CAP.storage !== 'cloud') {
    try { const raw = localStorage.getItem(LS_KEY); CAP.storage = 'local'; if (raw) data = JSON.parse(raw); } catch (e) { CAP.storage = 'memory'; }
  }
  return data;
}
const lastJSON = {}; let flushTimer = null, flushing = false, dirtyAgain = false, saveWarned = false;
function save() { clearTimeout(flushTimer); flushTimer = setTimeout(flush, 500); }
async function flush() {
  if (flushing) { dirtyAgain = true; return; }
  flushing = true;
  try {
    if (CAP.storage === 'cloud') {
      for (const k of KEYS) {
        const j = JSON.stringify(S[k]); if (j === lastJSON[k]) continue;
        if (j.length > 250000) { if (!saveWarned) { saveWarned = true; toast(`Your ${k} list is too large to save in one piece. Archive or delete old items.`, 'bad'); } continue; }
        await CAP.col.doc('crm_' + k).set({ v: JSON.parse(j) }); lastJSON[k] = j;
      }
    } else if (CAP.storage === 'local') {
      localStorage.setItem(LS_KEY, JSON.stringify(S));
    }
  } catch (e) {
    if (!saveWarned) { saveWarned = true; toast(e && e.code === 'quota_exceeded' ? 'Storage is full, so new changes are not being saved. Delete old records to free space.' : 'Could not save your last change. It stays on screen until you reload.', 'bad'); }
  }
  flushing = false;
  if (dirtyAgain) { dirtyAgain = false; flush(); }
}
function storageLabel() {
  return { server: 'Saved to your studio account', cloud: 'Saved to your Claude account', local: 'Saved in this browser only', memory: 'Not saved: this view cannot store data' }[CAP.storage];
}

/* ---------- files out ---------- */
async function saveFile(filename, data) {
  // On the studio's own site the browser saves the file. A CSV starts with a mark that tells Excel it is UTF-8, so accents and other alphabets open correctly.
  if (!CAP.downloads && HOSTED && typeof document !== 'undefined' && typeof Blob !== 'undefined') { const blob = data instanceof Blob ? data : new Blob([/\.csv$/i.test(filename) ? '\ufeff' : '', data], { type: /\.csv$/i.test(filename) ? 'text/csv;charset=utf-8' : /\.doc$/i.test(filename) ? 'application/msword' : 'application/octet-stream' }), a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast('Saved ' + filename); return; }
  if (!CAP.downloads) { showCopyModal(filename, data); return; }
  try { await CAP.downloads.save({ filename, data }); toast('Saved ' + filename); }
  catch (e) {
    if (e && e.code === 'declined') return;
    if (e && e.code === 'rate_limited') return toast('Another save prompt is open. Finish that one first.', 'bad');
    showCopyModal(filename, data);
  }
}
/* ---------- one moment, two clocks ----------
   Bookings are kept as the studio's own wall-clock time ("2026-12-29T10:00"). Someone booking from another time zone has to see theirs.
   These work from the zone's name alone, so they give the same answer on the server, in the CRM and on a client's phone. */
const zoneOk = tz => { try { return !!tz && /^[A-Za-z0-9_+\-\/]{2,60}$/.test(tz) && !!new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch (e) { return false; } };
const studioTz = () => { const z = ((S.settings || {}).studio || {}).tz || ''; return zoneOk(z) ? z : ''; };
function zMs(local, tz) {   // the exact moment a wall-clock time stands for in that zone
  const [y, m, d, h, mi] = String(local).match(/\d+/g).map(Number), guess = Date.UTC(y, m - 1, d, h || 0, mi || 0), f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  const off = ms => { const p = {}; f.formatToParts(ms).forEach(x => { p[x.type] = Number(x.value); }); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms; }; return guess - off(guess - off(guess));
}
// The other way round: a moment as the wall-clock time in that zone, "2026-12-29T10:00".
const zFmt = {}; function zAt(ms, tz) { const f = zFmt[tz] || (zFmt[tz] = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })), p = {}; f.formatToParts(ms).forEach(x => { p[x.type] = x.value; }); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; }
const zMove = (local, from, to) => zAt(zMs(local, from), to);
const zUtc = (local, tz) => { const s = zMs(local, tz), p = n => String(n).padStart(2, '0'), r = Math.floor(s / 864e5), z = r + 719468, era = Math.floor(z / 146097), doe = z - era * 146097, yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365), doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100)), mp = Math.floor((5 * doy + 2) / 153), day = doy - Math.floor((153 * mp + 2) / 5) + 1, mo = mp < 10 ? mp + 3 : mp - 9, yr = yoe + era * 400 + (mo <= 2 ? 1 : 0), t = Math.floor((s - r * 864e5) / 6e4); return `${yr}${p(mo)}${p(day)}T${p(Math.floor(t / 60))}${p(t % 60)}00Z`; };
function zSay(local, from, to) {   // that moment as someone in the zone `to` would say it
  const ms = zMs(local, from), f = o => new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: to }, o)); let zone = '';
  for (const k of ['longGeneric', 'short']) { try { zone = (f({ timeZoneName: k }).formatToParts(ms).find(x => x.type === 'timeZoneName') || {}).value || ''; if (zone) break; } catch (e) { /* an older browser: the short name */ } }
  return { day: f({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(ms), dow: f({ weekday: 'short' }).format(ms), time: f({ hour: 'numeric', minute: '2-digit' }).format(ms).replace(/\u202f/g, ' '), zone: zone.replace(/( Standard| Daylight)? Time$/, ' time') };
}
/* When a booking is, in words. Held online or by phone, the client's own time comes first. In person, it is the time at the place. */
function whenSay(local, tz, place) {
  const mine = studioTz(), away = v => !v || /video|zoom|meet|online|virtual|web|call|teams|skype|facetime|phone|https?:/i.test(v), here = { day: fmtLong(local.slice(0, 10)), time: hm12(hm(local.slice(11))), zone: '' };
  if (!mine) return { main: `${here.day} at ${here.time}`, alt: '', day: here.day, clock: here.time };
  const a = zSay(local, mine, mine), b = zoneOk(tz) && tz !== mine ? zSay(local, mine, tz) : null, two = b && (b.time !== a.time || b.day !== a.day), w = z => `${z.time} ${z.zone}`.trim();
  if (!two) return { main: `${a.day} at ${w(a)}`, alt: '', day: a.day, clock: w(a) };
  const [x, y] = away(place) ? [b, a] : [a, b]; return { main: `${x.day} at ${w(x)}`, alt: `${x.day === y.day ? '' : y.dow + ' '}${w(y)}`, day: x.day, clock: w(x) };
}
const apptSay = a => { const w = whenSay(a.start, a.tz, a.location); return w.main + (w.alt ? ` (${w.alt})` : ''); };
function gcalLink(title, startLocal, endLocal, desc, loc) {
  const allDay = startLocal.length <= 10, tz = studioTz();
  const f = s => (tz ? zUtc(s, tz) : s.replace(/[-:]/g, '').slice(0, 13) + '00');   // with the zone, so it lands at the right hour in anyone's calendar
  const dates = allDay ? startLocal.replace(/-/g, '') + '/' + addDays(startLocal, 1).replace(/-/g, '') : f(startLocal) + '/' + f(endLocal);
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates, details: desc || '', location: loc || '' });
  return 'https://calendar.google.com/calendar/render?' + q.toString();
}

// Pressing anywhere on a date or time opens its calendar, not only the small icon at the end.
if (typeof document !== 'undefined') document.addEventListener('click', e => { const i = e.target; if (i && i.matches && i.matches('input[type=date],input[type=datetime-local],input[type=time],input[type=month]') && !i.readOnly && !i.disabled && i.showPicker) try { i.showPicker(); } catch (x) { /* the browser opens it its own way */ } });
