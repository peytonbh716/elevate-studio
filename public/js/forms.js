'use strict';
/* Forms: one renderer for the builder preview, the test form inside the CRM, the client portal and the public form page.
   It depends on nothing else in the app, so the public page loads only this file. Every name starts with "cf" or "CF",
   and every CSS class starts with "cf-", so a studio's custom CSS has stable things to point at. */

const CF_TYPES = [
  ['text', 'Short answer', 'q'], ['textarea', 'Long answer', 'q'], ['email', 'Email', 'q'], ['phone', 'Phone', 'q'], ['number', 'Number', 'q'], ['date', 'Date', 'q'],
  ['select', 'Dropdown', 'q'], ['radio', 'Single choice', 'q'], ['checks', 'Multiple choice', 'q'], ['checkbox', 'Checkbox', 'q'], ['file', 'File upload', 'q'],
  ['heading', 'Heading', 'l'], ['paragraph', 'Text', 'l'], ['statement', 'Message', 'l'], ['image', 'Image', 'l'], ['button', 'Button', 'l'], ['divider', 'Divider', 'l'], ['pagebreak', 'New page', 'l'],
  ['hidden', 'Hidden field', 't'], ['calc', 'Calculated number', 't']
];
// The choices ticked in one answer. They are kept as one line with commas between; a choice that has a comma of its own stays whole. The same function is in core.js.
function optPicks(v, opts) { let s = String(v == null ? '' : v); const out = [], l = (opts || []).map(String).filter(Boolean).sort((a, b) => b.length - a.length); while (s) { const hit = l.find(o => s === o || s.startsWith(o + ', ')); if (hit) { out.push(hit); s = s.slice(hit.length + 2); } else { const i = s.indexOf(', '); if (i < 0) { out.push(s); s = ''; } else { if (i) out.push(s.slice(0, i)); s = s.slice(i + 2); } } } return out; }
/* form-logic:start
   Everything that decides which question comes next, what a form works out, and where it ends. scripts/build.mjs copies this part into the
   server too, so the page and the server can never disagree. It uses only optPicks (core.js has the same one) and nothing of the page. */
const CF_LAYOUT = ['heading', 'paragraph', 'statement', 'image', 'button', 'divider', 'pagebreak', 'calc'];           // shown, never answered
/* Pages and logic. A "New page" field splits a form into pages. A choice question can carry rules: if the answer is X,
   end the form there (nothing is sent) or jump ahead to a page. The server walks the same path (formPath in ctx-extra.js). */
function cfPages(form) { const pages = [[]]; (form.fields || []).forEach(fl => { if (fl.type === 'pagebreak') pages.push([]); else if (fl.type !== 'calc') pages[pages.length - 1].push(fl); }); return pages; }
function cfNext(form, a, i) {
  const pages = cfPages(form); for (const fl of pages[i] || []) for (const r of fl.logic || []) { const v = String((a || {})[fl.id] || ''); if (!r || !r.is || !(fl.type === 'checks' ? optPicks(v, fl.options).includes(r.is) : v === r.is)) continue; if (r.then === 'end' || r.then === 'endurl') return 'end'; const to = Number(r.then) - 1; if (to > i && to < pages.length) return to; }
  if (cfEndRule(form, a, i)) return 'end';
  for (const r of form.rules || []) { if (!r || r.then !== 'page') continue; const to = Number(r.to) - 1; if (to > i && to < pages.length && cfHome(r, form) === i && cfHit(r, form, a)) return to; }
  return i + 1;
}
// The page a "skip ahead" rule belongs to: the last page any of its questions is on. It is checked as people leave that page.
function cfHome(rule, form) { const pages = cfPages(form); let h = -1; const look = (id, deep) => { const fl = id && (form.fields || []).find(x => x.id === id); if (!fl || deep > 20) return; if (fl.type === 'calc') return ((fl.calc || {}).parts || []).forEach(x => x && x.k !== 'n' && look(x.f, deep + 1)); h = Math.max(h, fl.type === 'hidden' ? 0 : pages.findIndex(pg => pg.includes(fl))); }; (rule.when || []).forEach(c => c && look(c.f, 0)); return h; }
// Does a rule's set of conditions match these answers? The same test the server runs (formRuleHit in engine.js).
function cfHit(rule, form, a, asked) {
  const when = (rule.when || []).filter(c => c && c.f), low = v => String(v == null ? '' : v).trim().toLowerCase();
  const ok = c => { const fl = (form.fields || []).find(x => x.id === c.f); if (!fl || (asked && c.op === 'not' && !asked(fl))) return false; if (CF_NUM_OPS.includes(c.op) || (fl.type === 'calc' && ['is', 'not', undefined].includes(c.op))) { const n = cfNum(fl, (a || {})[c.f]), m = cfParse(c.v); return n == null || m == null ? false : { gt: n > m, gte: n >= m, lt: n < m, lte: n <= m, not: n !== m }[c.op] ?? n === m; } const raw = low((a || {})[c.f]), list = fl.type === 'checks' ? optPicks(raw, (fl.options || []).map(low)) : [raw], v = low(c.v); return c.op === 'filled' ? !!raw : c.op === 'empty' ? !raw : c.op === 'has' ? !!v && raw.includes(v) : c.op === 'not' ? !list.includes(v) : list.includes(v); };
  return !!when.length && (rule.any ? when.some(ok) : when.every(ok));
}
// A rule on several answers that ends the form. It is only looked at once every question it reads has been shown (page i or earlier).
function cfEndRule(form, a, i) { const seen = {}; cfPages(form).slice(0, i + 1).forEach(pg => pg.forEach(fl => { seen[fl.id] = 1; })); (form.fields || []).forEach(fl => { if (fl.type === 'hidden') seen[fl.id] = 1; }); (form.fields || []).forEach(fl => { if (fl.type === 'calc' && ((fl.calc || {}).parts || []).every(x => x && (x.k === 'n' || seen[x.f]))) seen[fl.id] = 1; }); return (form.rules || []).find(r => r && r.then === 'end' && (r.when || []).filter(c => c && c.f).every(c => seen[c.f]) && cfHit(r, form, a)) || null; }
function cfPath(form, a) { const pages = cfPages(form), seen = []; let i = 0; while (i < pages.length) { seen.push(i); const n = cfNext(form, a, i); if (n === 'end') return { pages: seen, ended: true }; i = n; } return { pages: seen, ended: false }; }
function cfSteps(form) { return cfPages(form).map(pg => { const out = []; let cur = []; pg.forEach(fl => { cur.push(fl); if (fl.type === 'statement' || (!CF_LAYOUT.includes(fl.type) && fl.type !== 'hidden')) { out.push(cur); cur = []; } }); if (cur.length) { if (out.length) out[out.length - 1].push(...cur); else out.push(cur); } return out.length ? out : [[]]; }); }
const CF_NUM_OPS = ['gt', 'gte', 'lt', 'lte'];
// A number out of words: "$1,250.50" is 1250.5. Nothing in it, no number.
function cfParse(v) { if (typeof v === 'number') return isFinite(v) ? v : null; const m = /-?\d[\d,]*(?:\.\d+)?|-?\.\d+/.exec(String(v == null ? '' : v).replace(/(-)\s*[^\d\s.,-]+\s*(?=\d)/, '$1')); if (!m) return null; const n = Number(m[0].replace(/,/g, '')); return isFinite(n) ? n : null; }
/* The number behind an answer: what was typed in a number question, the hidden number of a choice (fl.num, fl.vals in the order of the choices; several
   picks are added up), or a calculated number. null when there is none. */
function cfNum(fl, v) {
  if (!fl || v == null || v === '') return null; if (!['select', 'radio', 'checks', 'checkbox'].includes(fl.type)) return ['number', 'calc', 'hidden'].includes(fl.type) ? cfParse(v) : null;
  if (!fl.num) return null; const val = i => { const x = (fl.vals || [])[i]; return x === '' || x == null || !isFinite(Number(x)) ? null : Number(x); }; if (fl.type === 'checkbox') return val(0);
  const l = (fl.type === 'checks' ? optPicks(v, fl.options) : [String(v)]).map(o => val((fl.options || []).indexOf(o))).filter(n => n != null); return l.length ? l.reduce((a, b) => a + b, 0) : null;
}
/* Calculated numbers: fields of type "calc" that nobody is asked. fl.calc.parts is worked out from left to right: [{ k: 'f', f }, { op: '-', k: 'f', f }, { op: '*', k: 'n', n }].
   A part may be a question or a calculated number made earlier. One without all its answers has no value, unless fl.calc.zero counts a blank as 0. */
function cfCalcText(fl, n, form) { const r = Math.round(n * 100) / 100 || 0, d = r % 1 ? 2 : 0, t = Math.abs(r).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: 2 }); if (fl.fmt === 'num') return (r < 0 ? '-' : '') + t; return (r < 0 ? '-' : '') + ((form && form.cur) || (typeof moneySign === 'function' && typeof S === 'object' && S && S.settings ? moneySign() : '$')) + t; }
function cfCalcs(form, a) {
  const l = (form.fields || []).filter(fl => fl.type === 'calc'); if (!l.length) return a; const out = Object.assign({}, a), val = {}; l.forEach(fl => delete out[fl.id]);
  l.forEach(fl => { const c = fl.calc || {}, parts = (c.parts || []).filter(x => x && (x.k === 'n' || x.f)); if (!parts.length) return; let n = null, ok = true;
    parts.forEach((x, i) => { if (!ok) return; let v; if (x.k === 'n') v = cfParse(x.n); else { const q = form.fields.find(y => y.id === x.f); v = !q ? null : q.type === 'calc' ? (q.id in val ? val[q.id] : null) : cfNum(q, out[x.f]); } if (v == null) { if (!c.zero) { ok = false; return; } v = 0; }
      if (!i) n = v; else if (x.op === '-') n -= v; else if (x.op === '*') n *= v; else if (x.op === '/') { if (!v) ok = false; else n /= v; } else n += v; });
    if (!ok || n == null || !isFinite(n)) return; val[fl.id] = n; out[fl.id] = cfCalcText(fl, n, form); });
  return out;
}
/* A choice can be worded in the visitor's own money. The server works out their country and sends fl.show, the words for each choice in the order of the
   choices. Only what people read changes: the answer that is sent and every rule still go by the choice as the studio wrote it. */
const cfChoice = (fl, v) => { const i = (fl.options || []).indexOf(v), s = i >= 0 && (fl.show || [])[i]; return s ? String(s) : String(v); };
const cfSeen = (fl, v) => !fl || !Array.isArray(fl.show) ? v : fl.type === 'checks' ? optPicks(v, fl.options).map(x => cfChoice(fl, x)).join(', ') : cfChoice(fl, v);
/* An earlier answer inside a later question: {{question id}}, {{question id:first}} for the first word of a name, and {{question id|words}} for what to say
   when there is no answer. Web addresses and link marks are taken out of an answer, so nothing somebody types can become a link. */
const CF_TOK = /\{\{\s*([\w-]{1,60})(:first)?\s*(?:\|([^{}]*))?\}\}/g, cfHasTok = t => typeof t === 'string' && t.includes('{{');
function cfFill(text, form, a) {
  if (!cfHasTok(text)) return text; let gap = false;
  const out = text.replace(CF_TOK, (m, id, first, other) => { const fl = (form.fields || []).find(x => x.id === id); let v = fl ? String((a || {})[id] == null ? '' : cfSeen(fl, a[id])).replace(/https?:\/\//gi, '').replace(/[[\]{}]/g, '').trim() : ''; if (first) v = v.split(/\s+/)[0]; v = v.slice(0, 200) || String(other || '').trim(); if (!v) gap = true; return v; });
  return gap ? out.replace(/ +([,.!?;:])/g, '$1').replace(/^[\s,]+/, '').replace(/ {2,}/g, ' ') : out;
}
/* Conversational logic, for forms that ask one question at a time. form.branches: { any, when: [conditions], then: 'show' | 'skip' | 'jump' | 'end', q, end }.
   form.ends: the endings { id, name, title, body, go: 'msg' | 'url' | 'cal', url, tag }. A form with neither walks exactly as it always did.
   cfWalk follows the answers from the top every time. Only questions on the way count, so an answer somebody gave before they went back and changed their
   path is never used or sent. A question that was never asked is not "is not X". seen: the steps shown. end: the ending reached. gone: an older "end the form, nothing is sent" rule. */
const cfTalk = form => !!form && form.flow === 'steps' && ((form.branches || []).length > 0 || (form.ends || []).length > 0);
const cfGroups = form => cfSteps(form).flatMap((sts, pg) => sts.map((g, st) => ({ pg, st, g })));
function cfWhere(form, G) {   // which step a question is on; a calculated number is as far along as the last question in it
  const at = {}; (G || cfGroups(form)).forEach((x, n) => x.g.forEach(fl => { at[fl.id] = n; })); const of = (id, deep) => { const fl = (form.fields || []).find(x => x.id === id); if (!fl || deep > 20) return -1; if (fl.type === 'hidden') return 0; if (fl.type !== 'calc') return at[id] == null ? -1 : at[id]; return Math.max(-1, ...((fl.calc || {}).parts || []).filter(x => x && x.k !== 'n').map(x => of(x.f, (deep || 0) + 1))); }; return id => of(id, 0);
}
const cfAfter = (r, where) => Math.max(-1, ...(r.when || []).filter(c => c && c.f).map(c => where(c.f)));
function cfWalk(form, raw) {
  const G = cfGroups(form), where = cfWhere(form, G), b = {}, seen = [], ends = form.ends || [], hits = [], got = {}; let end = null, gone = false, i = 0, hold = 0; const has = v => v != null && v !== '';
  (form.fields || []).forEach(fl => { if (fl.type === 'hidden' && has((raw || {})[fl.id])) b[fl.id] = raw[fl.id]; });
  const B = (form.branches || []).filter(r => r && (r.when || []).some(c => c && c.f) && (r.then === 'end' ? ends.some(e => e.id === r.end) : !!r.q)), now = () => cfCalcs(form, b), asked = fl => fl.type === 'hidden' || fl.type === 'calc' || !!got[fl.id], hit = r => cfHit(r, form, now(), asked);
  while (i < G.length) {
    // Jumped over: not asked, but a rule that ends here still counts.
    if (i < hold) { const r = B.find(x => x.then === 'end' && cfAfter(x, where) === i && hit(x)); if (r) { hits.push(r.id); end = ends.find(e => e.id === r.end); break; } i++; continue; }
    const ids = G[i].g.map(fl => fl.id), mine = k => B.filter(r => r.then === k && ids.includes(r.q)), show = mine('show'), yes = show.find(hit), off = mine('skip').find(hit);
    if (!off && (!show.length || yes)) { seen.push(i); ids.forEach(id => { got[id] = 1; if (has((raw || {})[id])) b[id] = raw[id]; }); if (yes) hits.push(yes.id); } else if (off) hits.push(off.id);
    const r = B.find(x => (x.then === 'end' || (x.then === 'jump' && where(x.q) > i)) && cfAfter(x, where) === i && hit(x));
    if (r) { hits.push(r.id); if (r.then === 'end') { end = ends.find(e => e.id === r.end); break; } hold = where(r.q); i++; continue; }
    if (i === G.length - 1 || G[i + 1].pg !== G[i].pg) { const n = cfNext(form, now(), G[i].pg); if (n === 'end') { gone = true; break; } const to = G.findIndex(x => x.pg >= n); if (to < 0) break; hold = to; i++; continue; }
    i++;
  }
  return { G, seen, a: now(), end, gone, hits };
}
// The answers that count, with every calculated number worked out.
const cfAnswers = (form, a) => cfTalk(form) ? cfWalk(form, a).a : cfCalcs(form, a);
// A question's words for the owner: what this person saw (with their answers), or the name of what goes in each gap.
const cfSaid = (t, form, a) => a ? cfFill(String(t || ''), form, a) : String(t || '').replace(CF_TOK, (m, id, first) => { const fl = ((form || {}).fields || []).find(x => x.id === id); return '[' + (fl ? (first ? 'first word of ' : '') + String(fl.label || fl.param || 'an answer').replace(CF_TOK, '…').slice(0, 30) : 'an answer') + ']'; });
// Was this question on the way these answers took? (A calculated number: was there enough to work it out.)
const cfAsked = (form, a, fl) => { if (fl.type === 'calc') return (a || {})[fl.id] != null; const w = cfWalk(form, a); return w.seen.some(i => w.G[i].g.includes(fl)); };
/* form-logic:end */
// What to show, and where to send them, when the form ends on page i.
function cfEnding(form, a, i) { for (const fl of cfPages(form)[i] || []) for (const r of fl.logic || []) { const v = String((a || {})[fl.id] || ''); if (r && r.is && (r.then === 'end' || r.then === 'endurl') && (fl.type === 'checks' ? optPicks(v, fl.options).includes(r.is) : v === r.is)) return { msg: '', url: r.then === 'endurl' ? r.url || '' : '' }; } const r = cfEndRule(form, a, i); return r ? { msg: r.msg || '', url: r.url || '' } : { msg: '', url: '' }; }
/* "One question at a time": each page is shown a question at a time. Text, images and hidden fields stay with the question
   after them. Pages and rules are unchanged, so cfPath above and the server's formPath still agree. */
// A Message is text with nothing to answer. One question at a time, it gets a screen of its own with its own button ("Okay").
const cfStepMsg = g => (g || []).some(fl => !CF_LAYOUT.includes(fl.type) && fl.type !== 'hidden') ? null : (g || []).find(fl => fl.type === 'statement') || null;
const cfStepBtn = g => { const m = cfStepMsg(g); return m ? String(m.btn || '').trim() || 'Okay' : 'Next'; };
/* One question at a time can fill the whole page with no card around it (style.open): big words, a line to type on, lettered choices that answer to
   the keyboard, and the progress along the top. New forms start that way. A form with a picture behind it keeps its card, so the words stay readable. */
const cfIsOpen = (form, o, st) => cfIsSteps(form, o) && st.open === true && !cfUrl(st.bgImage);
/* The question a form is partly sent from (form.partAt), when the owner chose one: nothing is saved before people move on from it. If that question was
   removed, the last contact question takes its place. */
const cfPoint = form => { if (!form.early || !form.partAt) return null; const l = form.fields || []; return l.find(x => x.id === form.partAt && !CF_LAYOUT.includes(x.type) && x.type !== 'hidden') || l.filter(x => ['email', 'phone', 'tel'].includes(x.type)).pop() || null; };
const cfIsSteps = (form, o) => !!(o && o.paged && form.flow === 'steps');
/* A calendar step. "after": shown once the form is sent. "gate": a time must be picked before the form is sent.
   "middle": shown after the first page; the rest of the questions follow. The page around the form draws the calendar. */
const cfBooking = (form, o) => { const b = form.booking, w = b && b.when; if (!o || !o.onCalendar || !['after', 'gate', 'middle'].includes(w)) return ''; return w === 'middle' && cfPages(form).length < 2 ? 'gate' : w; };
const CF_CHOICE = ['select', 'radio', 'checks'];
/* How the choices of a question are drawn: plain rows, a rounded box around each one, or buttons; and how many sit side by side.
   The form sets it for every question (style.optStyle, optCols, optDot) and one question can differ (its own optStyle, optCols).
   "One question at a time" has always boxed its choices, so boxes are where that kind of form starts. */
const CF_OPT_LOOKS = [['plain', 'Plain'], ['box', 'Boxes'], ['pill', 'Buttons']];
function cfOptLook(form, fl, steps) {
  const s = (form && form.style) || {}, ok = v => CF_OPT_LOOKS.some(x => x[0] === v) ? v : '', col = v => { const n = Math.round(Number(v)); return n >= 1 && n <= 3 ? n : 0; };
  const look = ok(fl && fl.optStyle) || ok(s.optStyle) || (steps ? 'box' : 'plain');
  return { look, cols: col(fl && fl.optCols) || col(s.optCols) || 1, dot: look === 'plain' ? true : look === 'pill' ? false : s.optDot !== false };
}
const cfOptClass = L => `cf-o-${L.look}${L.cols > 1 ? ' cf-oc-' + L.cols : ''}${L.dot ? '' : ' cf-o-nodot'}`;
/* Questions side by side: 1 to 3 columns for the whole form (style.qCols). A question takes one column unless it needs the room (a long answer,
   a heading, text) or has its own width: 'one', 'two' or 'full'. A narrow screen always gets fewer: the form measures its own space, not the window's.
   With one column nothing changes, and a question set to 'half' still pairs up as it always did. */
const cfCols = form => { const n = Math.round(Number(((form && form.style) || {}).qCols)); return form && form.flow === 'steps' ? 1 : n === 2 || n === 3 ? n : 1; };
const cfSpan = (fl, cols) => fl.width === 'full' ? cols : fl.width === 'two' ? Math.min(2, cols) : fl.width === 'one' || fl.width === 'half' ? 1 : fl.type === 'textarea' || CF_LAYOUT.includes(fl.type) || (fl.type === 'checkbox' && String(fl.label || '').length > 40) ? cols : 1;
// Questions that share a row and are each a single box line up along the bottom, so a label that wraps does not push its box out of line.
function cfRowEnds(list, cols) {
  const out = new Set(); let row = [], used = 0; const line = () => { if (row.length > 1 && row.every(fl => !fl.help && !['radio', 'checks', 'textarea', 'hidden'].includes(fl.type) && !CF_LAYOUT.includes(fl.type))) row.forEach(fl => out.add(fl.id)); row = []; used = 0; };
  (list || []).forEach(fl => { if (fl.type === 'hidden') return; const n = cfSpan(fl, cols); if (used + n > cols) line(); row.push(fl); used += n; }); line(); return out;
}
const CF_TRACKING = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'gclid', 'page_url', 'referrer'];
const CF_FONTS = ['Albert Sans', 'Sora', 'Inter', 'DM Sans', 'Jost', 'Hanken Grotesk', 'Montserrat', 'Poppins', 'Bricolage Grotesque', 'Lora', 'Playfair Display', 'Bodoni Moda', 'Cormorant Garamond'];
const CF_SYSTEM = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/* Starting designs, one per CRM theme. A form's own "style" settings override any of these. */
const CF_THEMES = {
  'prism-light': { pageBg: '#f3f5f9', formBg: '#ffffff', text: '#0d1020', muted: '#5e657b', label: '#0d1020', fieldBg: '#ffffff', fieldBorder: '#c9cedb', fieldText: '#0d1020', accent: '#b0249a', btnBg: '#9c8fff', btnText: '#0b0d14', radius: 12, btnRadius: 12, font: 'Albert Sans', headFont: 'Sora' },
  prism: { pageBg: '#07080d', formBg: '#12141d', text: '#f6f7fb', muted: '#9297ab', label: '#f6f7fb', fieldBg: '#1c1f2b', fieldBorder: '#3a3f52', fieldText: '#f6f7fb', accent: '#ff96e2', btnBg: '#9c8fff', btnText: '#0b0d14', radius: 12, btnRadius: 12, font: 'Albert Sans', headFont: 'Sora' },
  editorial: { pageBg: '#f6f4ef', formBg: '#fffdf8', text: '#1f1d1a', muted: '#746f67', label: '#1f1d1a', fieldBg: '#fffdf8', fieldBorder: '#b5b0a6', fieldText: '#1f1d1a', accent: '#1f1d1a', btnBg: '#1f1d1a', btnText: '#fffdf8', radius: 8, btnRadius: 6, font: 'Hanken Grotesk', headFont: 'Playfair Display' },
  trail: { pageBg: '#eff4ee', formBg: '#ffffff', text: '#12302a', muted: '#5b756c', label: '#12302a', fieldBg: '#ffffff', fieldBorder: '#b3c7b9', fieldText: '#12302a', accent: '#b4540e', btnBg: '#12302a', btnText: '#ffffff', radius: 16, btnRadius: 999, font: 'DM Sans', headFont: 'Bricolage Grotesque' },
  'editorial-dark': { pageBg: '#161412', formBg: '#1f1c19', text: '#f3eee4', muted: '#9b9488', label: '#f3eee4', fieldBg: '#2a2622', fieldBorder: '#554e45', fieldText: '#f3eee4', accent: '#e9dcc0', btnBg: '#f3eee4', btnText: '#161412', radius: 8, btnRadius: 6, font: 'Hanken Grotesk', headFont: 'Playfair Display' },
  'trail-dark': { pageBg: '#0d1f1b', formBg: '#14302a', text: '#eef6f0', muted: '#8fab9f', label: '#eef6f0', fieldBg: '#1b3d35', fieldBorder: '#3b6357', fieldText: '#eef6f0', accent: '#ffb07a', btnBg: '#ff8a3d', btnText: '#2a1200', radius: 22, btnRadius: 999, font: 'DM Sans', headFont: 'Bricolage Grotesque' },
  noir: { pageBg: '#000000', formBg: '#0d0d0d', text: '#f7f4ec', muted: '#a8a59c', label: '#f7f4ec', fieldBg: '#161616', fieldBorder: '#4a4842', fieldText: '#f7f4ec', accent: '#f7f4ec', btnBg: '#f7f4ec', btnText: '#000000', radius: 4, btnRadius: 4, font: 'Jost', headFont: 'Cormorant Garamond' }
};
const CF_BASE = { size: 16, width: 640, pad: 28, gap: 16, align: 'left', border: true, shadow: false, titleOn: false, showIntro: true, bgImage: '', logo: '', btnLabel: '', btnWidth: 'auto', btnAlign: 'left', btnSize: 'md', embedClear: true };

const cfEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cfUrl = u => /^https?:\/\/[^\s"'<>]+$/i.test(String(u || '').trim()) ? String(u).trim() : '';
// Text the studio wrote, with its web addresses made into links: a plain https:// address, or [words](https://address). In the builder it stays as typed.
const cfText = (s, o) => o && o.pick ? cfEsc(s) : cfEsc(s).replace(/\[([^\]\n]{1,120})\]\((https?:\/\/[^\s()<>]+(?:\([^\s()<>]*\)[^\s()<>]*)*)\)|(https?:\/\/[^\s<>]+)/gi, (all, words, to, bare) => {
  let u = to || bare, tail = ''; if (bare) { const m = /(?:&#39;|&quot;|&gt;|[.,!?;:)\]])+$/.exec(bare); if (m) { tail = m[0]; u = bare.slice(0, -tail.length); } } return `<a class="cf-a" href="${u}" target="_blank" rel="noopener">${words || u}</a>${tail}`; });
/* How big one file may be, in words. maxMB: 0 or nothing is no limit. */
const cfFileMax = fl => { const m = Number(fl.maxMB) || 0; return m ? `Any kind of file, up to ${m >= 1000 ? Math.round(m / 100) / 10 + ' GB' : m + ' MB'} each` : 'Any kind of file, any size'; };
/* Sends one file in pieces, a few at once, and tries a piece again when the connection drops. start() asks for a place to put it; say(0 to 1) is how far it is. */
async function cfSendFile(base, start, file, say) {
  const f = await start(), n = Math.max(1, Math.ceil(file.size / f.part)), got = new Array(n + 1).fill(0), at = `${base}/file/${encodeURIComponent(f.id)}`, k = '?k=' + encodeURIComponent(f.k), tell = () => { if (say) say(Math.min(1, got.reduce((a, b) => a + b, 0) / file.size)); };
  const one = i => new Promise((ok, no) => { const x = new XMLHttpRequest(), b = file.slice((i - 1) * f.part, Math.min(file.size, i * f.part)); x.open('POST', `${at}/part/${i}${k}`); x.upload.onprogress = e => { got[i] = e.loaded; tell(); }; x.onload = () => { if (x.status >= 200 && x.status < 300) { got[i] = b.size; tell(); return ok(); } let m = ''; try { m = JSON.parse(x.responseText).error; } catch (e) { /* no words came back */ } no(Object.assign(new Error(m || 'That file did not go through. Try again.'), { stop: x.status >= 400 && x.status < 500 && x.status !== 408 && x.status !== 429 })); }; x.onerror = x.ontimeout = () => no(new Error('The connection dropped. Check your internet and try again.')); x.send(b); });
  const send = async i => { for (let t = 0; ; t++) { try { return await one(i); } catch (e) { got[i] = 0; if (e.stop || t >= 5) throw e; await new Promise(r => setTimeout(r, Math.min(20000, 1000 * 2 ** t))); } } };
  let next = 1; const work = async () => { while (next <= n) await send(next++); }; await Promise.all([work(), work(), work()].slice(0, n));
  if (!f.whole) for (let t = 0; ; t++) { const r = await fetch(`${at}/done${k}`, { method: 'POST' }).catch(() => null), j = r ? await r.json().catch(() => ({})) : {}; if (r && r.ok) break; if (t > 4) throw new Error(j.error || 'That file did not go through. Try again.'); for (const i of j.missing || []) await send(i); await new Promise(x => setTimeout(x, 1000 * (t + 1))); }
  return { name: f.name, id: f.id, k: f.k };
}
const cfFileList = v => String(v || '').split(' | ').filter(Boolean);
const cfFileRows = v => cfFileList(v).map((n, i) => `<li><span>${cfEsc(n)}</span><button type="button" data-unfile="${i}" aria-label="Take off ${cfEsc(n)}">✕</button></li>`).join('');
const cfColor = c => /^[#a-zA-Z0-9(),.%\s-]{1,80}$/.test(String(c || '')) ? String(c) : '';

/* The finished design for a form: theme first, then whatever the studio changed. */
function cfStyle(form, look) {
  const st = Object.assign({}, CF_BASE, CF_THEMES[look] || CF_THEMES.prism, typeof brandForm === 'function' ? brandForm() : {}), own = (form && form.style) || {};
  Object.keys(own).forEach(k => { if (own[k] !== '' && own[k] != null) st[k] = own[k]; });
  const cols = cfCols(form); if (cols > 1 && !(Number(own.width) > 0)) st.width = cols === 3 ? 1040 : 780;   // room for the columns, unless the studio set a width
  return st;
}
const cfFontStack = f => !f || f === 'system' ? CF_SYSTEM : `"${String(f).replace(/["\\;{}<>]/g, '')}", ${CF_SYSTEM}`;
function cfFontsHref(st) {
  const fams = [st.font, st.headFont, st.labelFont, st.ansFont].filter((f, i, a) => f && f !== 'system' && CF_FONTS.includes(f) && a.indexOf(f) === i);
  return fams.length ? 'https://fonts.googleapis.com/css2?' + fams.map(f => 'family=' + f.replace(/ /g, '+') + ':wght@400;600;700').join('&') + '&display=swap' : '';
}
// The form's own background can be made see-through (0 to 100), so a website's colour shows through an embedded form.
function cfBg(st) { const c = cfColor(st.formBg), o = st.bgOpacity == null || st.bgOpacity === '' ? 100 : Math.min(100, Math.max(0, Number(st.bgOpacity) || 0)); return !c || o >= 100 ? c : o <= 0 ? 'transparent' : `color-mix(in srgb, ${c} ${o}%, transparent)`; }
/* Font, size, bold, italic and underline for the three kinds of text: the headline (t), the questions (l) and the answers (a).
   A value is written only when the studio chose one, so a form that never touched these looks exactly as it did. */
const CF_TEXT = [['t', 'title', 10, 96], ['l', 'label', 10, 48], ['a', 'ans', 10, 40]];
function cfTextVars(st) {
  const out = [];
  CF_TEXT.forEach(([p, k, lo, hi]) => { const s = Number(st[k + 'Size']);
    if (s > 0) out.push(`--cf-${p}size:${Math.min(hi, Math.max(lo, s))}px`);
    if (st[k + 'Bold'] === 'on' || st[k + 'Bold'] === 'off') out.push(`--cf-${p}weight:${st[k + 'Bold'] === 'on' ? 700 : 400}`);
    if (st[k + 'Italic'] === 'on') out.push(`--cf-${p}style:italic`);
    if (st[k + 'Under'] === 'on') out.push(`--cf-${p}deco:underline`);
    if (k !== 'title' && st[k + 'Font']) out.push(`--cf-${p}font:${cfFontStack(st[k + 'Font'])}`); });
  return out;
}
function cfVars(st, embed) {
  const n = (v, d) => Math.max(0, Number(v != null && v !== '' ? v : d) || 0), clear = embed && st.embedClear !== false, img = cfUrl(st.bgImage);
  return [
    `--cf-page:${clear ? 'transparent' : cfColor(st.pageBg)}`, `--cf-page-img:${img && !clear ? `url("${img}")` : 'none'}`, `--cf-bg:${cfBg(st)}`, `--cf-text:${cfColor(st.text)}`, `--cf-muted:${cfColor(st.muted)}`, `--cf-label:${cfColor(st.label)}`,
    `--cf-fbg:${cfColor(st.fieldBg)}`, `--cf-fborder:${cfColor(st.fieldBorder)}`, `--cf-ftext:${cfColor(st.fieldText)}`, `--cf-accent:${cfColor(st.accent)}`,
    `--cf-radius:${n(st.radius, 10)}px`, `--cf-font:${cfFontStack(st.font)}`, `--cf-head:${cfFontStack(st.headFont || st.font)}`, `--cf-size:${Math.min(24, Math.max(12, n(st.size, 16)))}px`,
    `--cf-width:${Math.min(1400, Math.max(280, n(st.width, 640)))}px`, `--cf-pad:${Math.min(80, n(st.pad, 28))}px`, `--cf-gap:${Math.min(48, n(st.gap, 16))}px`, `--cf-align:${st.align === 'center' ? 'center' : 'left'}`,
    `--cf-bw:${st.border ? 1 : 0}px`, `--cf-shadow:${st.shadow ? '0 12px 40px rgba(0,0,0,.14)' : 'none'}`, `--cf-outer:${embed ? 4 : 24}px`,
    `--cf-bbg:${cfColor(st.btnBg)}`, `--cf-btext:${cfColor(st.btnText)}`, `--cf-bradius:${n(st.btnRadius, 10)}px`, `--cf-bwidth:${st.btnWidth === 'full' ? '100%' : 'auto'}`,
    `--cf-bjust:${{ left: 'flex-start', center: 'center', right: 'flex-end' }[st.btnAlign] || 'flex-start'}`, `--cf-bpad:${st.btnSize === 'lg' ? '1em 2em' : st.btnSize === 'sm' ? '.5em 1em' : '.75em 1.5em'}`
  ].concat(st.qgap != null && st.qgap !== '' ? [`--cf-qgap:${Math.min(60, n(st.qgap, 8))}px`] : [], cfTextVars(st)).join(';');   // --cf-qgap: only when the studio chose a space between a question and its answers
}

const CF_CSS = `
.cf{font-family:var(--cf-font);color:var(--cf-text);font-size:var(--cf-size);line-height:1.5;background-color:var(--cf-page);background-image:var(--cf-page-img);background-size:cover;background-position:center;padding:var(--cf-outer);min-height:100%;-webkit-font-smoothing:antialiased;text-align:left}
.cf *,.cf *::before,.cf *::after{box-sizing:border-box}
.cf-box{container-type:inline-size;max-width:var(--cf-width);margin:0 auto;background:var(--cf-bg);padding:var(--cf-pad);border-radius:calc(var(--cf-radius) * 1.5);border:var(--cf-bw) solid var(--cf-fborder);box-shadow:var(--cf-shadow)}
.cf-logo{display:block;max-height:64px;max-width:60%;margin:0 0 16px}
.cf-title{font-family:var(--cf-head);font-size:min(var(--cf-tsize,1.75em),13vw);font-weight:var(--cf-tweight,700);font-style:var(--cf-tstyle,normal);text-decoration:var(--cf-tdeco,none);line-height:1.15;margin:0 0 .35em;text-align:var(--cf-align);text-wrap:balance}
.cf-intro{color:var(--cf-muted);margin:0 0 1.3em;text-align:var(--cf-align);white-space:pre-line}
.cf-grid{display:grid;grid-template-columns:1fr 1fr;gap:var(--cf-gap);margin:0;padding:0;border:0}
.cf-field{grid-column:1/-1;display:flex;flex-direction:column;gap:6px;min-width:0;margin:0;padding:0;border:0}
.cf-field.cf-half{grid-column:auto}
@container (max-width:480px){.cf-field.cf-half{grid-column:1/-1}}
.cf-grid.cf-q2{grid-template-columns:repeat(2,minmax(0,1fr))} .cf-grid.cf-q3{grid-template-columns:repeat(3,minmax(0,1fr))} .cf-field.cf-w1{grid-column:auto} .cf-field.cf-w2{grid-column:span 2} .cf-field.cf-end{align-self:end}
.cf-q2 .cf-w1 .cf-opts.cf-oc-3{grid-template-columns:repeat(2,minmax(0,1fr))} .cf-q3 .cf-w1 .cf-opts[class*="cf-oc-"]{grid-template-columns:minmax(0,1fr)}
@container (max-width:559px){.cf-grid.cf-q3{grid-template-columns:repeat(2,minmax(0,1fr))} .cf-q3 .cf-field.cf-end{align-self:auto}} @container (max-width:430px){.cf-field.cf-w1,.cf-field.cf-w2{grid-column:1/-1}}
.cf-label{font-family:var(--cf-lfont,inherit);font-weight:var(--cf-lweight,600);font-style:var(--cf-lstyle,normal);text-decoration:var(--cf-ldeco,none);color:var(--cf-label);font-size:var(--cf-lsize,.94em);padding:0}
/* The space under a question. Without a choice it is what it always was: 8px over choices, the field's own gap (6px, or 10px on a full page) over a box to type in.
   :where keeps these as weak as a plain class, so a form's own CSS still wins. */
.cf-field legend.cf-label{margin-bottom:var(--cf-qgap,8px)} :where(div.cf-field)>.cf-label{margin-bottom:calc(var(--cf-qgap,6px) - 6px)}
.cf-field.cf-t-hidden{grid-column:auto;font-size:.82em}
.cf-req{color:var(--cf-accent)}
.cf-help{color:var(--cf-muted);font-size:.86em} fieldset>.cf-cur{margin:-4px 0 8px}
.cf-input{width:100%;font:inherit;color:var(--cf-ftext);background:var(--cf-fbg);border:1px solid var(--cf-fborder);border-radius:var(--cf-radius);padding:.68em .85em;min-height:2.9em;margin:0}
.cf-req{display:inline-block;text-decoration:none}
.cf-cal{border:1px solid var(--cf-fborder);border-radius:var(--cf-radius);background:var(--cf-fbg);color:var(--cf-ftext);padding:10px;max-width:320px;width:100%} .cf-cal-top{display:flex;gap:6px;align-items:center;margin-bottom:6px} .cf-cal-top select{flex:1;min-width:0;font:inherit;font-size:.92em;color:inherit;background:var(--cf-fbg);border:1px solid var(--cf-fborder);border-radius:6px;padding:4px} .cf-cal button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;border-radius:6px} .cf-cal-top button{width:34px;height:34px;font-size:1.3em;line-height:1} .cf-cal-grid{display:grid;grid-template-columns:repeat(7,1fr);text-align:center} .cf-cal-grid i{font-style:normal;font-size:.78em;opacity:.65;padding:4px 0} .cf-cal-grid button{height:36px} .cf-cal button:hover{box-shadow:inset 0 0 0 1px var(--cf-accent)} .cf-cal button:focus-visible{outline:2px solid var(--cf-accent)} .cf-cal-grid button.on{background:var(--cf-accent);color:var(--cf-btext,#fff)} .cf-input[data-cal]{cursor:pointer}
.cf-input,.cf-opt{font-family:var(--cf-afont,inherit);font-size:var(--cf-asize,inherit);font-weight:var(--cf-aweight,inherit);font-style:var(--cf-astyle,inherit)} .cf-input,.cf-opt>span{text-decoration:var(--cf-adeco,none)}
input.cf-input{min-width:0;max-width:100%}
/* An iPhone gives a date box a width and height of its own unless it is told not to. */
input.cf-input[type=date],input.cf-input[type=time],input.cf-input[type=datetime-local],input.cf-input[type=month]{-webkit-appearance:none;appearance:none;display:block;box-sizing:border-box;text-align:left;line-height:1.4} .cf-input::-webkit-date-and-time-value{text-align:left;margin:0;min-height:1.4em}
textarea.cf-input{min-height:7em;resize:vertical}
select.cf-input{appearance:none;-webkit-appearance:none;padding-right:2.6em;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5 6 6.5 11 1.5' fill='none' stroke='%23808090' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right .95em center;background-size:12px 8px}
.cf-input::placeholder{color:var(--cf-muted);opacity:.8}
.cf :focus-visible{outline:2px solid var(--cf-accent);outline-offset:2px}
.cf-opts{display:flex;flex-direction:column;gap:9px}
.cf-opt{display:flex;gap:10px;align-items:flex-start;cursor:pointer}
.cf-opt input{accent-color:var(--cf-accent);width:1.15em;height:1.15em;margin:.2em 0 0;flex:none}
.cf-h{font-family:var(--cf-head);font-size:min(calc(var(--cf-tsize,1.75em) * .714),11vw);font-weight:var(--cf-tweight,700);font-style:var(--cf-tstyle,normal);text-decoration:var(--cf-tdeco,none);line-height:1.2;margin:.5em 0 0}
.cf-p{margin:0;white-space:pre-line}
.cf-msg{display:grid;gap:.5em} .cf-msg .cf-h{margin:0}
.cf-hr{border:0;border-top:1px solid var(--cf-fborder);margin:.3em 0;width:100%}
.cf-img{max-width:100%;height:auto;border-radius:var(--cf-radius);display:block}
.cf-pg{display:contents} .cf-pg[hidden]{display:none} .cf-back{font:inherit;cursor:pointer;background:none;border:1px solid var(--cf-fborder);color:var(--cf-text);border-radius:var(--cf-bradius);padding:var(--cf-bpad);margin-right:.6em} .cf-brk{display:block;border-top:2px dashed var(--cf-fborder);padding-top:.5em;text-align:center}
.cf-total{grid-column:1/-1;display:flex;justify-content:space-between;align-items:baseline;padding:14px 0 2px;border-top:1px solid var(--cf-line,currentColor)} .cf-total b{font-size:1.5em;font-variant-numeric:tabular-nums} .cf-pr{margin-left:auto;padding-left:12px;font-weight:600;font-variant-numeric:tabular-nums}
.cf-actions{grid-column:1/-1;display:flex;justify-content:var(--cf-bjust);margin-top:.4em}
.cf-btn{font:inherit;font-weight:650;cursor:pointer;border:0;background:var(--cf-bbg);color:var(--cf-btext);border-radius:var(--cf-bradius);padding:var(--cf-bpad);width:var(--cf-bwidth);min-height:2.9em}
.cf-lbtn{align-self:flex-start;display:inline-flex;align-items:center;justify-content:center;text-align:center;text-decoration:none;font-weight:650;cursor:pointer;background:var(--cf-bbg);color:var(--cf-btext);border-radius:var(--cf-bradius);padding:var(--cf-bpad);min-height:2.9em} .cf-lbtn:hover{filter:brightness(.93)} .cf-a{color:var(--cf-accent);text-decoration:underline;overflow-wrap:anywhere}
.cf-file{display:grid;gap:10px;justify-items:start} .cf-file>input[type=file]{position:absolute;opacity:0;width:1px;height:1px;pointer-events:none} .cf-file:focus-within .cf-up{outline:2px solid var(--cf-accent);outline-offset:2px} .cf-up{background:var(--cf-fbg);color:var(--cf-ftext);border:1px solid var(--cf-fborder)} .cf-file ul{list-style:none;margin:0;padding:0;display:grid;gap:6px;width:100%} .cf-file ul:empty{display:none} .cf-file li{display:flex;gap:10px;align-items:center;justify-content:space-between;border:1px solid var(--cf-fborder);border-radius:var(--cf-radius);padding:.4em .4em .4em .85em} .cf-file li span{min-width:0;overflow-wrap:anywhere} .cf-file li button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;min-width:40px;min-height:40px}
.cf-btn:hover{filter:brightness(.93)} .cf-btn[disabled]{opacity:.6;cursor:default}
.cf-error{grid-column:1/-1;color:#b3261e;background:#fdecea;border-radius:var(--cf-radius);padding:.6em .85em;font-size:.94em}
.cf-fe,.cf-ask{display:block;grid-column:1/-1;font-size:.92em;margin-top:.45em} .cf-fe{color:#b3261e;font-weight:600} .cf-ask{color:var(--cf-text,inherit);background:color-mix(in srgb,var(--cf-accent) 10%,transparent);border-radius:var(--cf-radius);padding:.6em .8em} .cf-ask button{font:inherit;font-weight:650;cursor:pointer;background:none;border:0;padding:.2em .1em;margin-right:.9em;color:inherit;text-decoration:underline;min-height:2em} .cf-bad .cf-input{border-color:#b3261e!important} .cf-bad .cf-label{color:#b3261e}
.cf-save{grid-column:1/-1;margin:.2em 0 0;font-size:.86em;color:var(--cf-muted);text-align:var(--cf-align)}
.cf-hp{position:absolute;left:-5000px;width:1px;height:1px;overflow:hidden}
.cf-done{text-align:var(--cf-align)} .cf-done .cf-title{margin-bottom:.3em} .cf-done p{margin:0;color:var(--cf-muted);white-space:pre-line}
.cf-st{grid-column:1/-1;display:grid;grid-template-columns:1fr;gap:var(--cf-gap);min-width:0} .cf-st[hidden]{display:none}
.cf-prog{height:4px;border-radius:4px;background:color-mix(in srgb,var(--cf-fborder) 55%,transparent);overflow:hidden;margin:0 0 1.4em} .cf-prog i{display:block;height:100%;width:0;background:var(--cf-accent);border-radius:4px}
.cf-steps .cf-st .cf-label{font-family:var(--cf-lfont,var(--cf-head));font-size:var(--cf-lsize,1.3em);line-height:1.25;font-weight:var(--cf-lweight,650);text-wrap:balance} .cf-steps .cf-st .cf-help{font-size:.95em}
.cf-opts.cf-oc-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))} .cf-opts.cf-oc-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
@container (max-width:540px){.cf-opts.cf-oc-3{grid-template-columns:repeat(2,minmax(0,1fr))}} @container (max-width:400px){.cf-opts.cf-oc-2,.cf-opts.cf-oc-3{grid-template-columns:minmax(0,1fr)}}
.cf-o-box .cf-opt,.cf-o-pill .cf-opt{position:relative;border:1px solid var(--cf-fborder);background:var(--cf-fbg);color:var(--cf-ftext);align-items:center;min-width:0} .cf-o-box .cf-opt>span,.cf-o-pill .cf-opt>span{min-width:0;overflow-wrap:anywhere}
.cf-o-box .cf-opt{border-radius:var(--cf-radius);padding:.7em .9em;min-height:2.9em} .cf-o-box .cf-opt input{margin:0}
.cf-o-box .cf-opt:has(input:checked){border-color:var(--cf-accent);box-shadow:0 0 0 1px var(--cf-accent);background:color-mix(in srgb,var(--cf-accent) 9%,var(--cf-fbg))}
.cf-o-box .cf-opt.cf-sel{border-color:var(--cf-accent);box-shadow:0 0 0 1px var(--cf-accent);background:color-mix(in srgb,var(--cf-accent) 9%,var(--cf-fbg))}
.cf-opts.cf-o-pill{flex-direction:row;flex-wrap:wrap;gap:8px} .cf-opts.cf-o-pill[class*="cf-oc-"] .cf-opt{justify-content:center;text-align:center}
.cf-o-pill .cf-opt{border-radius:999px;padding:.5em 1.1em;min-height:2.5em}
.cf-o-pill .cf-opt:has(input:checked){background:var(--cf-bbg,var(--cf-accent));border-color:var(--cf-bbg,var(--cf-accent));color:var(--cf-btext,#fff)}
.cf-o-pill .cf-opt.cf-sel{background:var(--cf-bbg,var(--cf-accent));border-color:var(--cf-bbg,var(--cf-accent));color:var(--cf-btext,#fff)}
.cf-o-pill .cf-opt input,.cf-o-nodot .cf-opt input{position:absolute;opacity:0;width:1px;height:1px;margin:0;pointer-events:none}
.cf-o-pill .cf-opt:has(input:focus-visible),.cf-o-nodot .cf-opt:has(input:focus-visible){outline:2px solid var(--cf-accent);outline-offset:2px}
@media (hover:hover){.cf-o-box .cf-opt:hover,.cf-o-pill .cf-opt:hover{border-color:color-mix(in srgb,var(--cf-accent) 60%,var(--cf-fborder))}}
.cf:not(.cf-embed):has(>.cf-steps){display:flex;flex-direction:column;justify-content:center} .cf-steps{width:100%}
.cf-steps.cf-started .cf-title,.cf-steps.cf-started .cf-intro{display:none}
.cf-steps .cf-actions{align-items:center;margin-top:.8em} .cf-hint{color:var(--cf-muted);font-size:.86em;margin-left:.9em}
@media (hover:none){.cf-hint{display:none}}
.cf-open{position:relative} .cf-open:not(.cf-embed){display:flex;flex-direction:column;justify-content:center} .cf-open>.cf-box{width:100%} .cf-open:not(.cf-embed){background:var(--cf-bg)} .cf-open .cf-box{background:none;border:0;box-shadow:none;padding:min(var(--cf-pad),20px) max(16px,min(6cqi,44px));max-width:max(var(--cf-width),720px)} .cf-open .cf-prog{position:absolute;left:0;right:0;top:0;margin:0;border-radius:0}
.cf-open.cf-embed .cf-box{padding-top:34px;padding-bottom:24px}
.cf-open .cf-field,.cf-open legend{position:relative} .cf-open .cf-field{gap:10px} :where(.cf-open div.cf-field)>.cf-label{margin-bottom:calc(var(--cf-qgap,10px) - 10px)} .cf-open .cf-st .cf-label{font-size:var(--cf-lsize,clamp(1.35em,4.4cqi,1.8em))} .cf-open .cf-title{font-size:min(var(--cf-tsize,2.3em),13vw)}
.cf-open :is(div.cf-field,legend)[data-n]::before{content:attr(data-n);position:absolute;right:calc(100% + 12px);top:.42em;font-size:18px;font-weight:600;color:var(--cf-accent);line-height:1.4;font-variant-numeric:tabular-nums} @container (max-width:640px){.cf-open :is(div.cf-field,legend)[data-n]::before{position:static;display:block;margin-bottom:-6px}}
.cf-open .cf-input{background-color:transparent;border:0;border-bottom:2px solid color-mix(in srgb,var(--cf-text) 28%,transparent);border-radius:0;padding:.4em 0;font-size:var(--cf-asize,1.35em);color:var(--cf-text)} .cf-open .cf-input:focus{outline:0;border-bottom-color:var(--cf-accent)} .cf-open textarea.cf-input{min-height:3.6em} .cf-open select.cf-input{padding-right:2em;background-position:right .3em center} .cf-open select.cf-input option{color:#16181f;background:#fff}
.cf-open .cf-opts{counter-reset:cfo} .cf-open .cf-o-box:not([class*="cf-oc-"]){align-items:flex-start} .cf-open .cf-o-box:not([class*="cf-oc-"]) .cf-opt{min-width:min(280px,100%);max-width:100%}
.cf-open .cf-o-box .cf-opt::before{counter-increment:cfo;content:counter(cfo,upper-alpha);flex:none;width:1.75em;height:1.75em;display:grid;place-items:center;border:1px solid var(--cf-fborder);border-radius:5px;font-size:.8em;font-weight:700} .cf-open .cf-o-box .cf-opt:has(input:checked)::before,.cf-open .cf-o-box .cf-opt.cf-sel::before{background:var(--cf-accent);border-color:var(--cf-accent);color:var(--cf-bbg-ink,#fff)}
.cf-open .cf-o-box .cf-opt input{position:absolute;opacity:0;width:1px;height:1px;margin:0;pointer-events:none} .cf-open .cf-o-box .cf-opt:has(input:focus-visible){outline:2px solid var(--cf-accent);outline-offset:2px}
.cf-steps .cf-btn,.cf-steps .cf-back{white-space:nowrap}
@container (max-width:480px){.cf-hint{display:none} .cf-steps .cf-actions{gap:10px;margin-top:.5em} .cf-steps .cf-back{margin:0;flex:none} .cf-steps .cf-btn{flex:1 1 auto;min-width:0;white-space:normal} .cf-steps .cf-st .cf-label{font-size:var(--cf-lsize,1.3em);line-height:1.22} .cf-steps .cf-opts:not(.cf-o-pill){gap:8px} .cf-steps .cf-o-box .cf-opt{padding:.6em .8em;gap:.7em;line-height:1.35;width:100%} .cf-open .cf-box{padding-top:28px;padding-bottom:20px}}
.cf-wait{color:var(--cf-muted);text-align:var(--cf-align)}
@keyframes cf-up{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}} @keyframes cf-down{from{opacity:0;transform:translateY(-18px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:no-preference){.cf-steps .cf-in{animation:cf-up .34s cubic-bezier(.2,.7,.2,1)} .cf-steps .cf-in-b{animation:cf-down .34s cubic-bezier(.2,.7,.2,1)} .cf-prog i{transition:width .35s ease} .cf-o-box .cf-opt,.cf-o-pill .cf-opt{transition:border-color .15s,box-shadow .15s,background-color .15s,color .15s}}
.cf-pick{cursor:pointer;border-radius:6px} .cf-pick:hover{outline:2px dashed var(--cf-accent);outline-offset:4px} .cf-on{outline:2px solid var(--cf-accent);outline-offset:4px}
.cf-empty{grid-column:1/-1;color:var(--cf-muted);border:1px dashed var(--cf-fborder);border-radius:var(--cf-radius);padding:1.4em;text-align:center}
.cf-inline{--cf-text:var(--ink);--cf-muted:var(--muted);--cf-label:var(--ink);--cf-fbg:var(--surface);--cf-fborder:var(--line-2);--cf-ftext:var(--ink);--cf-accent:var(--accent-text);--cf-radius:var(--r-md);--cf-gap:14px;--cf-head:var(--font-display,inherit);--cf-bbg:var(--accent);--cf-btext:var(--accent-ink);background:none;padding:0;font:inherit;color:inherit;min-height:0;container-type:inline-size;grid-column:1/-1}
@media (prefers-reduced-motion:no-preference){.cf-btn{transition:filter .15s}}
`;

/* One field. "val" is the answer so far (questionnaires can be reopened). */
function cfFieldHTML(fl, val, opt) {
  const o = opt || {}, id = 'a_' + fl.id, v = val == null ? '' : val, cols = o.cfCols || 1, sp = cols > 1 ? cfSpan(fl, cols) : 0, half = sp ? (sp < cols ? ' cf-w' + sp : '') + (o.cfEnds && o.cfEnds.has(fl.id) ? ' cf-end' : '') : fl.width === 'half' ? ' cf-half' : '', pick = o.pick ? ` cf-pick${o.sel === fl.id ? ' cf-on' : ''}` : '';
  const wrap = (inner, tag) => `<${tag || 'div'} class="cf-field field cf-t-${cfEsc(fl.type)}${half}${pick}" data-fid="${cfEsc(fl.id)}"${o.cfNum ? ` data-n="${o.cfNum}"` : ''}>${inner}</${tag || 'div'}>`;
  const req = fl.required ? ' required' : '', star = fl.required ? ' <span class="cf-req" aria-hidden="true">*</span>' : '', help = fl.help ? `<span class="cf-help">${cfEsc(fl.help)}</span>` : '', ph = fl.placeholder ? ` placeholder="${cfEsc(fl.placeholder)}"` : '';
  const label = `<label class="cf-label" for="${id}">${cfEsc(fl.label)}${star}</label>`, cur = fl.curSay ? `<span class="cf-help cf-cur">${cfEsc(fl.curSay)}</span>` : '';
  if (fl.type === 'calc') return '';
  if (fl.type === 'pagebreak') return o.pick ? wrap('<span class="cf-help cf-brk">New page starts here</span>') : '';
  if (fl.type === 'hidden') return o.pick ? wrap(`<span class="cf-help">Hidden field: ${cfEsc(fl.param || fl.label)}</span>`) : `<input type="hidden" id="${id}" name="${id}" value="${cfEsc(o.params && fl.param && o.params[fl.param] != null ? o.params[fl.param] : (fl.value || ''))}">`;
  if (fl.type === 'heading') return wrap(`<h2 class="cf-h">${cfEsc(fl.label)}</h2>`);
  if (fl.type === 'paragraph') return wrap(`<p class="cf-p">${cfText(fl.text || fl.label, o)}</p>`);
  if (fl.type === 'statement') return wrap(`<div class="cf-msg">${fl.label || o.pick ? `<h2 class="cf-h">${cfEsc(fl.label)}</h2>` : ''}${fl.text || o.pick ? `<p class="cf-p">${cfText(fl.text, o)}</p>` : ''}</div>`);
  if (fl.type === 'divider') return wrap('<hr class="cf-hr">');
  if (fl.type === 'image') return wrap(cfUrl(fl.src) ? `<img class="cf-img" src="${cfEsc(cfUrl(fl.src))}" alt="${cfEsc(fl.label)}">` : (o.pick ? '<span class="cf-help">Image: add its address</span>' : ''));
  if (fl.type === 'button') return wrap(cfUrl(fl.url) || o.pick ? `<a class="cf-lbtn"${o.pick ? '' : ` href="${cfEsc(cfUrl(fl.url))}" target="_blank" rel="noopener"`}>${cfEsc(fl.label || 'Open')}</a>${o.pick && !cfUrl(fl.url) ? '<span class="cf-help">Add where it goes, on the left</span>' : ''}` : '');
  if (fl.type === 'file') return wrap(`${label}<div class="cf-file"><ul>${cfFileRows(v)}</ul><label class="cf-lbtn cf-up" for="${id}_f">Choose files</label><input type="file" id="${id}_f" data-upload="${cfEsc(fl.id)}" multiple${o.pick ? ' disabled' : ''}><input type="hidden" id="${id}" name="${id}" value="${cfEsc(v)}"><span class="cf-help" role="status">${cfFileMax(fl)}</span></div>${help}`);
  if (fl.type === 'textarea') return wrap(`${label}<textarea class="cf-input" id="${id}" name="${id}"${ph}${req}>${cfEsc(v)}</textarea>${help}`);
  if (fl.type === 'select') return wrap(`${label}${cur}<select class="cf-input" id="${id}" name="${id}"${req}><option value="">${cfEsc(fl.placeholder || 'Choose one')}</option>${(fl.options || []).map(x => `<option value="${cfEsc(x)}"${String(x) === String(v) ? ' selected' : ''}>${cfEsc(cfChoice(fl, x))}${fl.priced && Number((fl.prices || [])[(fl.options || []).indexOf(x)]) && cfShows(o.cfForm || {}) ? ' (' + cfEsc(cfMoney(fl.prices[(fl.options || []).indexOf(x)], o.cfForm)) + ')' : ''}</option>`).join('')}</select>${help}`);
  if (fl.type === 'radio' || fl.type === 'checks') {
    const multi = fl.type === 'checks', picked = multi ? optPicks(v, fl.options) : [String(v)];
    return wrap(`<legend class="cf-label"${o.cfNum ? ` data-n="${o.cfNum}"` : ''}>${cfEsc(fl.label)}${star}</legend>${cur}<div class="cf-opts ${cfOptClass(cfOptLook(o.cfForm, fl, o.cfSteps))}"${multi && fl.required ? ' data-need="1"' : ''}>${(fl.options || []).map((x, i) => `<label class="cf-opt"><input type="${multi ? 'checkbox' : 'radio'}" name="${id}" id="${id}${i ? '_' + i : ''}" value="${cfEsc(x)}"${picked.includes(String(x)) ? ' checked' : ''}${!multi && fl.required ? ' required' : ''}><span>${cfEsc(cfChoice(fl, x))}</span>${fl.priced && Number((fl.prices || [])[i]) && cfShows(o.cfForm || {}) ? `<b class="cf-pr">${cfEsc(cfMoney(fl.prices[i], o.cfForm))}</b>` : ''}</label>`).join('')}</div>${help}`, 'fieldset');
  }
  if (fl.type === 'checkbox') { const one = `<label class="cf-opt"><input type="checkbox" id="${id}" name="${id}" value="Yes"${v ? ' checked' : ''}${req}><span>${cfEsc(fl.label)}${star}</span></label>`, L = cfOptLook(o.cfForm, null, o.cfSteps);
    return wrap(`${L.look === 'box' ? `<div class="cf-opts cf-o-box${L.dot ? '' : ' cf-o-nodot'}">${one}</div>` : one}${help}`); }   // a lone tick box follows the form's boxes, never its buttons
  const type = { email: 'email', phone: 'tel', date: 'date', number: 'number' }[fl.type] || 'text';
  return wrap(`${label}<input class="cf-input" id="${id}" name="${id}" type="${type}" value="${cfEsc(v)}"${type === 'date' && (o.cfForm || {}).pickDate ? ' data-cal="1"' : ''}${ph}${req}${fl.type === 'email' ? ' autocomplete="email"' : fl.type === 'phone' ? ' autocomplete="tel"' : ''}>${help}`);
}
const cfFieldsHTML = (form, answers, opt) => { const o = opt || {}; opt = Object.assign({}, o, { cfForm: form, cfSteps: cfIsSteps(form, o), cfCols: cfCols(form) }); if (opt.cfCols > 1) { opt.cfEnds = new Set(); cfPages(form).forEach(pg => cfRowEnds(pg, opt.cfCols).forEach(x => opt.cfEnds.add(x))); } if (!o.paged) return (form.fields || []).map(fl => cfFieldHTML(fl, (answers || {})[fl.id], opt)).join('');
  let num = 0; if (cfIsSteps(form, o)) return cfSteps(form).map((sts, i) => `<div class="cf-pg" data-pg="${i}"${i ? ' hidden' : ''}>${sts.map((grp, j) => `<div class="cf-st${!i && !j ? ' cf-in' : ''}" data-st="${j}"${j ? ' hidden' : ''}>${grp.map(fl => cfFieldHTML(Object.assign({}, fl, { width: '' }), (answers || {})[fl.id], Object.assign({}, opt, { cfNum: !(form.style || {}).qNums || CF_LAYOUT.includes(fl.type) || fl.type === 'hidden' ? 0 : ++num }))).join('')}</div>`).join('')}</div>`).join('');
  return cfPages(form).map((pg, i) => `<div class="cf-pg" data-pg="${i}"${i ? ' hidden' : ''}>${pg.map(fl => cfFieldHTML(fl, (answers || {})[fl.id], opt)).join('')}</div>`).join(''); };   // one page at a time on a live form

/* The whole form: logo, title, intro, fields and button. */
// What the picked answers add up to. Each choice can carry a price (fl.priced, fl.prices, in the order of the choices).
const cfHasPrices = form => (form.fields || []).some(fl => fl.priced && (fl.prices || []).some(n => Number(n)));
const cfCur = form => form.cur || (typeof moneySign === 'function' && typeof S === 'object' && S.settings ? moneySign() : '$');
const cfMoney = (n, form) => cfCur(form) + (Number(n) || 0).toLocaleString(undefined, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
function cfTotal(form, a) { let n = 0; (form.fields || []).forEach(fl => { if (!fl.priced) return; const v = String((a || {})[fl.id] || ''); if (!v) return; if (fl.type === 'checkbox') { n += Number((fl.prices || [])[0]) || 0; return; } const l = fl.type === 'checks' ? optPicks(v, fl.options) : [v]; (fl.options || []).forEach((o, i) => { if (l.includes(o)) n += Number((fl.prices || [])[i]) || 0; }); }); return Math.round(n * 100) / 100; }
const cfShows = form => form.showPrices !== false && cfHasPrices(form);
function cfHTML(form, opt) {
  const o = opt || {}, st = cfStyle(form, o.look), logo = cfUrl(st.logo);
  const calNext = ['gate', 'after'].includes(cfBooking(form, o));   // a calendar follows the last question, so the button is one more Next
  const label = calNext ? 'Next' : st.btnLabel || (form.kind === 'questionnaire' ? 'Submit' : 'Send'), steps = cfIsSteps(form, o), many = o.paged && (cfPages(form).length > 1 || (steps && cfSteps(form)[0].length > 1));
  return `<div class="cf${o.embed ? ' cf-embed' : ''}${cfIsOpen(form, o, st) ? ' cf-open' : ''}" style="${cfEsc(cfVars(st, o.embed))}"><div class="cf-box${steps ? ' cf-steps' : ''}">${steps && (form.style || {}).prog !== false ? '<div class="cf-prog" aria-hidden="true"><i></i></div>' : ''}
    ${logo ? `<img class="cf-logo" src="${cfEsc(logo)}" alt="">` : ''}${st.titleOn === true && form.name ? `<h1 class="cf-title">${cfEsc(form.name)}</h1>` : ''}${st.showIntro !== false && form.intro ? `<p class="cf-intro">${cfText(form.intro, o)}</p>` : ''}
    <form class="cf-form" data-form="${cfEsc(o.formAttr || 'pub.form')}" novalidate><div class="cf-grid${cfCols(form) > 1 ? ' cf-q' + cfCols(form) : ''}">${cfFieldsHTML(form, o.answers, o) || (o.pick ? '<div class="cf-empty">Add a field to get started.</div>' : '')}
      <div class="cf-hp" aria-hidden="true"><label>Leave this empty<input name="website_url" tabindex="-1" autocomplete="off"></label></div>
      <div class="cf-error" role="alert" hidden></div>
      ${cfShows(form) ? `<div class="cf-total" aria-live="polite"><span>Total so far</span><b>${cfEsc(cfMoney(cfTotal(form, o.answers), form))}</b></div>` : ''}
      <div class="cf-actions">${o.paged ? '<button class="cf-back" type="button" hidden>Back</button>' : ''}<button class="cf-btn btn primary" type="submit" data-send="${cfEsc(label)}">${cfEsc(many ? 'Next' : label)}</button>${steps ? '<span class="cf-hint">or press Enter</span>' : ''}</div></div></form></div></div>`;
}
// Puts earlier answers into the words of one question that is already on the page.
function cfRetext(el, fl, form, a) {
  const q = s => el.querySelector(s), t = k => cfFill(fl[k], form, a), star = fl.required ? ' <span class="cf-req" aria-hidden="true">*</span>' : '', put = (x, h) => { if (x && x.innerHTML !== h) x.innerHTML = h; };
  if (cfHasTok(fl.label)) { if (fl.type === 'checkbox') put(q('.cf-opt > span'), cfEsc(t('label')) + star); else if (fl.type === 'heading' || fl.type === 'statement') put(q('.cf-h'), cfEsc(t('label'))); else if (fl.type === 'button') put(q('.cf-lbtn'), cfEsc(t('label'))); else put(q('.cf-label'), cfEsc(t('label')) + star); }
  if (cfHasTok(fl.text)) put(q('.cf-p'), cfText(t('text'))); if (cfHasTok(fl.help)) { const h = el.querySelectorAll('.cf-help'); put(h[h.length - 1], cfEsc(t('help'))); }
  if (cfHasTok(fl.placeholder)) { const i = q('.cf-input'); if (i && i.tagName !== 'SELECT') i.placeholder = t('placeholder'); else if (i && i.options[0]) i.options[0].textContent = t('placeholder'); }
}
// An ending of the studio's own: its heading and message, with the answers in them.
function cfFinishHTML(form, opt, e, a) {
  const o = opt || {}, st = cfStyle(form, o.look), body = cfFill(e.body || '', form, a), url = e.go === 'url' ? cfUrl(e.url) : '';
  return `<div class="cf${o.embed ? ' cf-embed' : ''}${cfIsOpen(form, o, st) ? ' cf-open' : ''}" style="${cfEsc(cfVars(st, o.embed))}"><div class="cf-box cf-done" data-end="${cfEsc(e.id || '')}"><h1 class="cf-title">${cfEsc(cfFill(e.title || '', form, a) || form.thanks || 'Thank you!')}</h1>${body ? `<p>${cfText(body)}</p>` : ''}${url ? `<p style="margin-top:1em"><a class="cf-lbtn" href="${cfEsc(url)}" target="_top" rel="noopener">Continue</a></p>` : ''}</div></div>`;
}
// The screen someone sees when their answer ends the form early. Nothing was sent.
function cfEndHTML(form, opt, msg) {
  const o = opt || {}, st = cfStyle(form, o.look);
  return `<div class="cf${o.embed ? ' cf-embed' : ''}${cfIsOpen(form, o, st) ? ' cf-open' : ''}" style="${cfEsc(cfVars(st, o.embed))}"><div class="cf-box cf-done cf-ended"><h1 class="cf-title">${cfEsc(form.endTitle || 'Thank you')}</h1><p>${cfEsc(msg || form.endBody || 'Based on your answers, we are not the right fit. Thank you for your interest.')}</p></div></div>`;
}
function cfDoneHTML(form, opt, thanks, note, a) {
  const o = opt || {}, st = cfStyle(form, o.look), got = cfAnswers(form, a || o.answers || {}); thanks = cfFill(thanks || form.thanks || '', form, got);
  if (note) return `<div class="cf${o.embed ? ' cf-embed' : ''}${cfIsOpen(form, o, st) ? ' cf-open' : ''}" style="${cfEsc(cfVars(st, o.embed))}"><div class="cf-box cf-done cf-note"><h1 class="cf-title">${cfEsc(thanks || 'Thank you!')}</h1><p>${cfEsc(cfFill(note, form, got))}</p></div></div>`;
  return `<div class="cf${o.embed ? ' cf-embed' : ''}${cfIsOpen(form, o, st) ? ' cf-open' : ''}" style="${cfEsc(cfVars(st, o.embed))}"><div class="cf-box cf-done"><h1 class="cf-title">${cfEsc(thanks || 'Thank you!')}</h1>${form.thanksBody ? `<p>${cfText(cfFill(form.thanksBody, form, got))}</p>` : ''}</div></div>`;
}

/* Reads the answers out of a rendered form. Works inside a shadow root too. */
function cfRead(root, form) {
  const a = {}, q = s => root.querySelector(s), all = s => Array.from(root.querySelectorAll(s));
  (form.fields || []).forEach(fl => {
    if (CF_LAYOUT.includes(fl.type)) return; const id = 'a_' + fl.id; let v = '';
    if (fl.type === 'checks') v = all(`input[name="${id}"]:checked`).map(x => x.value).join(', ');
    else if (fl.type === 'radio') v = (q(`input[name="${id}"]:checked`) || {}).value || '';
    else if (fl.type === 'checkbox') v = (q(`[name="${id}"]`) || {}).checked ? 'Yes' : '';
    else v = String((q(`[name="${id}"]`) || {}).value || '').trim();
    if (v) a[fl.id] = v;
  });
  return a;
}
const cfMissing = (form, a, onlyPage) => { const pages = cfPages(form), path = cfPath(form, a), use = onlyPage != null ? [onlyPage] : path.ended ? [] : path.pages;   // a page nobody was sent to asks for nothing
  return use.flatMap(i => pages[i] || []).filter(fl => fl.required && !CF_LAYOUT.includes(fl.type) && fl.type !== 'hidden' && !a[fl.id]).map(fl => cfFill(fl.label, form, a)); };

/* ---------- typing mistakes ----------
   An address whose ending is one slip away from a well-known one ("gmial.com") is asked about once. Endings that are real themselves
   (ymail.com, mail.com, me.com) are never questioned, and nobody is ever stopped: they can say it is right. */
const CF_MAIL = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com', 'comcast.net', 'live.com', 'msn.com', 'verizon.net', 'sbcglobal.net', 'bellsouth.net', 'charter.net', 'protonmail.com', 'googlemail.com', 'yahoo.co.uk', 'hotmail.co.uk', 'btinternet.com'];
const CF_MAIL_OK = ['ymail.com', 'mail.com', 'email.com', 'gmx.com', 'gmx.net', 'me.com', 'mac.com', 'att.net', 'cox.net', 'hey.com', 'proton.me', 'pm.me', 'live.ca', 'live.co.uk', 'live.nl', 'live.fr', 'live.it', 'live.se', 'hotmail.ca', 'hotmail.fr', 'hotmail.it', 'hotmail.es', 'hotmail.de', 'hotmail.nl', 'hotmail.se', 'yahoo.ca', 'yahoo.fr', 'yahoo.it', 'yahoo.es', 'yahoo.de', 'yahoo.in', 'outlook.fr', 'outlook.es', 'outlook.de', 'outlook.it', 'aol.de', 'aol.fr', 'aim.com', 'rocketmail.com', 'fastmail.com', 'zoho.com', 'love.com', 'olive.com', 'wahoo.com', 'gail.com', 'mailo.com'];
// How many slips apart two words are: a letter changed, missing, extra, or two swapped.
function cfSlips(a, b) { const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (x, i) => [i].concat(Array(n).fill(0))); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) { const c = a[i - 1] === b[j - 1] ? 0 : 1; d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } return d[m][n]; }
function cfMailFix(v) {
  const m = /^([^\s@]+)@([^\s@]+)$/.exec(String(v || '').trim()); if (!m) return ''; const dom = m[2].toLowerCase(); if (CF_MAIL.includes(dom) || CF_MAIL_OK.includes(dom)) return '';
  const end = dom.replace(/\.(con|cmo|ocm|vom|xom|comm|coom|cim|c0m)$/, '.com').replace(/\.(nte|ent|nett)$/, '.net').replace(/,/g, '.'); if (end !== dom) return m[1] + '@' + (CF_MAIL.find(x => x !== end && cfSlips(end, x) <= 1) || end);
  let best = '', far = 9; CF_MAIL.forEach(x => { const n = cfSlips(dom, x); if (n < far) { far = n; best = x; } }); const far0 = best.length >= 11 ? 2 : 1;
  if (CF_MAIL.includes(dom + 'm')) return m[1] + '@' + dom + 'm';
  return best.length >= 9 && far <= far0 && (dom[0] === best[0] || (dom[0] === best[1] && dom[1] === best[0])) ? m[1] + '@' + best : '';
}
// What to ask about an answer before it is sent, or null. fl.day: the date of their event.
function cfAsk(fl, v, now) {
  if (!v) return null; if (fl.type === 'email') { const to = cfMailFix(v); return to ? { say: `Did you mean ${to}?`, yes: 'Yes, use that', no: 'No, it is right', to } : null; }
  if (fl.type === 'date' && (fl.day || fl.map === 'project.eventDate') && /^\d{4}-\d\d-\d\d$/.test(v)) { const d = new Date(now || Date.now()), t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, nice = new Date(v + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    if (v < t) return { say: `${nice} has already passed. Is that the right date?`, yes: 'Change it', no: 'Yes, it is right', to: '' }; if (Number(v.slice(0, 4)) > d.getFullYear() + 10) return { say: `${nice} is a long way off. Is that the right year?`, yes: 'Change it', no: 'Yes, it is right', to: '' }; } return null;
}
/* Values for hidden fields, taken from the page address. "page_url" and "referrer" are filled in for you. */
function cfParams(search, extra) {
  const out = {}; try { new URLSearchParams(search || '').forEach((v, k) => { if (k !== 'embed') out[k] = String(v).slice(0, 500); }); } catch (e) { /* no address to read */ }
  const x = extra || {};
  if (out._page) { out.page_url = out._page; delete out._page; } else if (x.page) out.page_url = x.page;
  if (out._ref) { out.referrer = out._ref; delete out._ref; } else if (x.ref) out.referrer = x.ref;
  return out;
}

/* Puts a form on the page. With { shadow: true } it lives in its own box, so its design and custom CSS cannot leak into
   the page around it. onSubmit(answers, honeypot) may return a promise; resolve to { thanks } or throw an Error. */
/* A small calendar under a date question, for forms with "open a calendar" switched on (form.pickDate). It is our own because a
   browser will not open its built-in one from inside a frame on another website, which is where most forms live. Typing the date
   still works. On a phone the phone's own date wheel opens by itself, so nothing is drawn there. */
const CF_MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], cfPad = n => String(n).padStart(2, '0');
function cfCalendar(root, moved) {
  if (root.__cal) return; root.__cal = true; let at = null, box = null, inp = null;
  const shut = () => { if (box) box.remove(); box = inp = null; moved(); }, val = () => (/^(\d{4})-(\d\d)-(\d\d)$/.exec(inp.value) || []).slice(1).map(Number);
  const draw = () => {
    const [y, m] = at, on = val(), now = new Date(), lead = new Date(y, m - 1, 1).getDay(), n = new Date(y, m, 0).getDate(), ys = []; for (let i = Math.min(now.getFullYear(), y); i <= Math.max(now.getFullYear() + 6, y); i++) ys.push(i);
    box.innerHTML = `<div class="cf-cal-top"><button type="button" data-by="-1" aria-label="Month before">\u2039</button><select aria-label="Month" data-k="m">${CF_MON.map((x, i) => `<option value="${i + 1}"${i + 1 === m ? ' selected' : ''}>${x}</option>`).join('')}</select><select aria-label="Year" data-k="y">${ys.map(x => `<option${x === y ? ' selected' : ''}>${x}</option>`).join('')}</select><button type="button" data-by="1" aria-label="Month after">\u203a</button></div><div class="cf-cal-grid">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x => `<i aria-hidden="true">${x}</i>`).join('')}${'<span></span>'.repeat(lead)}${Array.from({ length: n }, (_, i) => { const d = i + 1, me = on[0] === y && on[1] === m && on[2] === d; return `<button type="button" data-d="${d}" aria-label="${CF_MON[m - 1]} ${d}, ${y}"${me ? ' class="on" aria-pressed="true"' : ''}>${d}</button>`; }).join('')}</div>`; moved();
  };
  const open = el => { if (inp === el) return; if (box) box.remove(); inp = el; const v = val(), now = new Date(); at = v.length && v[0] > 1900 ? [v[0], v[1]] : [now.getFullYear(), now.getMonth() + 1]; box = document.createElement('div'); box.className = 'cf-cal'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Calendar'); el.insertAdjacentElement('afterend', box); draw(); };
  root.addEventListener('click', e => {
    const t = e.target; if (box && box.contains(t)) { e.preventDefault(); e.stopPropagation(); const b = t.closest('button'); if (!b) return; if (b.dataset.by) { const d = new Date(at[0], at[1] - 1 + Number(b.dataset.by), 1); at = [d.getFullYear(), d.getMonth() + 1]; return draw(); } inp.value = `${at[0]}-${cfPad(at[1])}-${cfPad(Number(b.dataset.d))}`; const el = inp; shut(); ['input', 'change'].forEach(n => el.dispatchEvent(new Event(n, { bubbles: true, composed: true }))); return; }
    if (t.matches && t.matches('input[data-cal]') && !(window.matchMedia && matchMedia('(pointer: coarse)').matches)) return open(t); if (box && !(t.closest && t.closest('label') && t.closest('label').htmlFor === inp.id)) shut();
  }, true);
  root.addEventListener('change', e => { if (box && box.contains(e.target)) { e.stopPropagation(); at[e.target.dataset.k === 'm' ? 1 : 0] = Number(e.target.value); draw(); } }, true);
  root.addEventListener('input', e => { if (box && box.contains(e.target)) return e.stopPropagation(); if (inp && e.target === inp) { const v = val(); if (v.length && v[0] > 1900) { at = [v[0], v[1]]; draw(); } } }, true);
  root.addEventListener('keydown', e => { if (box && e.key === 'Escape') { e.stopPropagation(); shut(); } });
}
function cfMount(host, form, opt) {
  if (!(opt || {}).pick && !(opt || {}).onFile && (form.fields || []).some(x => x.type === 'file')) form = Object.assign({}, form, { fields: form.fields.filter(x => x.type !== 'file') });   // a page that cannot take files leaves those questions out
  const o = opt || {}, st = cfStyle(form, o.look);
  const root = o.shadow ? (host.shadowRoot || host.attachShadow({ mode: 'open' })) : host;
  const css = `<style>${CF_CSS}${o.shadow ? ':host{display:block}' : ''}</style>${form.css && o.css !== false ? `<style>${String(form.css).replace(/<\/style/gi, '')}</style>` : ''}`;
  const href = cfFontsHref(st);
  // Fonts the studio uploaded come with the form (the public page) and load from the CRM's own address.
  if (Array.isArray(form.fonts) && form.fonts.length && typeof document !== 'undefined' && !document.getElementById('cf-my-fonts')) { const fs = document.createElement('style'); fs.id = 'cf-my-fonts'; fs.textContent = form.fonts.filter(f => f && /^[A-Za-z0-9 ]{2,40}$/.test(f.name || '') && /^\/api\/public\/asset\/[\w.-]+$/.test(f.url || '')).map(f => `@font-face{font-family:"${f.name}";src:url("${f.url}");font-display:swap}`).join(''); document.head.appendChild(fs); }
  if (href && typeof document !== 'undefined' && !document.querySelector(`link[href="${href}"]`)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); }
  const sel = box => (box || root).querySelectorAll('.cf-opt').forEach(l => { const i = l.querySelector('input'); l.classList.toggle('cf-sel', !!(i && i.checked)); });
  const draw = html => { root.innerHTML = css + html; sel(); if (o.onDraw) o.onDraw(root); };
  if (!o.pick && o.paged == null) o.paged = true;   // a live form shows one page at a time; the builder's preview shows them all
  const talk = cfTalk(form), toks = ((form.fields || []).some(fl => ['label', 'text', 'help', 'placeholder', 'btn'].some(k => cfHasTok(fl[k]))) || cfHasTok((form.style || {}).btnLabel)) && !o.pick;
  const retext = (f, g) => { if (!toks || !f) return; const a = cfAnswers(form, cfRead(f, form)); (g || form.fields || []).forEach(fl => { const el = f.querySelector(`.cf-field[data-fid="${fl.id}"]`); if (el) cfRetext(el, fl, form, a); }); const b = f.querySelector('.cf-btn'); if (b && !o.paged && cfHasTok(b.dataset.send)) b.textContent = cfFill(b.dataset.send, form, a); };
  let pg = 0, stp = 0, booked = false, resume = '', busy = false, earlyDone = false; const trail = [];
  /* "Save their details as soon as they give them": once an email or phone number has been given, what they have answered so far is saved as a lead.
     After that every answer is added to the same lead as they go, and once more when they leave the page, so someone who stops halfway keeps everything
     they gave. One save runs at a time and only the newest answers wait behind it. Nothing here ever holds the visitor up. */
  let earlyP = null, earlyN = 0, earlyWas = '', earlyNext = null, earlyAt = 0; const reach = a => (form.fields || []).some(fl => (fl.type === 'email' || fl.type === 'phone' || fl.type === 'tel') && a[fl.id]);
  const point = cfPoint(form), ptAt = point ? (form.fields || []).indexOf(point) : -1; let past = !point;
  // Have they moved on from the chosen question? Also true when a rule took them past it.
  const passing = (n, k) => { if (past) return; const at = k ? groups[n].slice(0, k).flat() : cfPages(form).slice(0, n).flat(); if (at.some(fl => (form.fields || []).indexOf(fl) >= ptAt)) past = true; };
  const earlyOn = () => !!form.early && past && !!o.onSubmit && !o.pick && !earlyDone && cfBooking(form, o) !== 'middle';
  const early = (a, hp, now) => {
    const say = JSON.stringify(a); if (!earlyOn() || earlyN >= 90 || !reach(a) || say === earlyWas) return earlyP; earlyNext = { a, hp, say }; earlyWas = say; if (now) earlyAt = 0; if (earlyP) return earlyP;
    const run = async () => { while (earlyNext && !earlyDone) { const wait = resume ? 1200 - (Date.now() - earlyAt) : 0; if (wait > 0) await new Promise(r => setTimeout(r, wait)); const n = earlyNext; if (!n || earlyDone) break; earlyNext = null; earlyAt = Date.now(); earlyN++; try { const r = await o.onSubmit(n.a, n.hp, { part: true, resume: resume }); if (r && r.resume) resume = r.resume; else earlyDone = true; } catch (x) { if (earlyWas === n.say) earlyWas = ''; /* tried again with the next answer; everything is sent at the end anyway */ } } earlyP = null; };
    return (earlyP = run()); };
  // The finished form is about to go: nothing more is saved behind it, and a save already on its way is waited for.
  const earlyStop = async () => { earlyNext = null; const p = earlyP; if (p) { earlyAt = 0; await p; } };
  const steps = cfIsSteps(form, o), groups = steps ? cfSteps(form) : null, book = cfBooking(form, o);
  draw(cfHTML(form, o)); if (form.pickDate && (!o.pick)) cfCalendar(root, () => { if (o.onDraw) o.onDraw(root); });
  if (root.__cf) root.removeEventListener('submit', root.__cf.submit), root.removeEventListener('click', root.__cf.click), root.removeEventListener('change', root.__cf.change);
  // The calendar is drawn by the page around the form. True once a time is booked, false if they came back to the questions.
  const calendar = async (f, a, back) => { const btn = f && f.querySelector('.cf-btn'); if (btn) btn.disabled = true; try { return (await o.onCalendar(a, { back: !!back })) !== false; } finally { if (btn) btn.disabled = false; } };
  const submit = async e => {
    const f = e.target.closest('form.cf-form'); if (!f) return; e.preventDefault(); e.stopPropagation(); if (busy) return;
    if (o.pick) { if (o.onNext) o.onNext(); return; }   // the builder's preview never sends anything
    const err = f.querySelector('.cf-error'), btn = f.querySelector('.cf-btn'), hp = (f.querySelector('[name="website_url"]') || {}).value || '';
    let a = cfAnswers(form, cfRead(f, form)), ending = null;
    const box = (steps && f.querySelector(`.cf-pg[data-pg="${pg}"] .cf-st[data-st="${stp}"]`)) || (o.paged && f.querySelector(`.cf-pg[data-pg="${pg}"]`)) || f;
    const miss = steps ? (groups[pg][stp] || []).filter(fl => fl.required && !CF_LAYOUT.includes(fl.type) && fl.type !== 'hidden' && !a[fl.id]).map(fl => cfFill(fl.label, form, a)) : cfMissing(form, a, o.paged ? pg : null);
    clearMarks(box); if (!o.pick) { const n = check(box, a); if (n) { err.textContent = n > 1 ? `Check the ${n} answers marked above.` : steps ? 'Check this answer.' : 'Check the answer marked above.'; err.hidden = n < 2 && !!box.querySelector('.cf-ask,.cf-fe'); return; } }
    const bad = Array.from(box.querySelectorAll('.cf-input,input[type=radio],input[type=checkbox]')).find(x => !x.checkValidity());
    if (miss.length || bad) { err.textContent = miss.length ? (steps ? 'Please answer this one.' : 'Please answer: ' + miss.join(', ')) : 'Check the highlighted answer.'; err.hidden = false; if (bad && !miss.length && bad.reportValidity) bad.reportValidity(); return; }
    err.hidden = true;
    if (talk) {
      const w = cfWalk(form, a), cur = w.G.findIndex(x => x.pg === pg && x.st === stp), nx = w.seen.find(i => i > cur); a = w.a; if (o.onPath) o.onPath(w, cur, nx);
      if (nx != null) { const to = w.G[nx];
        if (book === 'middle' && pg === 0 && to.pg > 0 && !booked) { busy = true; try { if (!(await calendar(f, a, true))) return; booked = true; try { const r = await o.onSubmit(a, hp, { part: true }); resume = (r && r.resume) || ''; } catch (x) { /* the booking is made; the full form is sent at the end */ } } finally { busy = false; } }
        passing(to.pg, to.st); early(a, hp, to.pg !== pg); trail.push([pg, stp]); show(f, to.pg, to.st); if (o.onStep) o.onStep(); return; }
      if (w.gone) { busy = true; try { const e = cfEnding(form, a, pg); draw(cfEndHTML(form, o, e.msg)); if (earlyP || resume) { early(a, hp, true); if (earlyP) await Promise.race([earlyP, new Promise(r => setTimeout(r, 2500))]); } if (o.onEnd) o.onEnd(a, e); } finally { busy = false; } return; }
      ending = w.end;
    }
    if (!talk && steps && stp < groups[pg].length - 1) { passing(pg, stp + 1); early(a, hp); trail.push([pg, stp]); show(f, pg, stp + 1); if (o.onStep) o.onStep(); return; }   // saved behind the scenes: nobody waits for it
    busy = true;
    try {
      if (o.paged && !talk) {
        const n = cfNext(form, a, pg), last = cfPages(form).length - 1;
        if (n === 'end') { const e = cfEnding(form, a, pg); draw(cfEndHTML(form, o, e.msg)); if (earlyP || resume) { early(a, hp, true); if (earlyP) await Promise.race([earlyP, new Promise(r => setTimeout(r, 2500))]); } if (o.onEnd) o.onEnd(a, e); return; }
        if (n <= last) {
          if (book === 'middle' && pg === 0 && !booked) {   // contact details first, then the calendar, then the rest
            if (!(await calendar(f, a, true))) return; booked = true;
            try { const r = await o.onSubmit(a, hp, { part: true }); resume = (r && r.resume) || ''; } catch (x) { /* the booking is made; the full form is sent at the end */ }
          }
          passing(n, 0); early(a, hp, true); trail.push([pg, stp]); show(f, n, 0); if (o.onStep) o.onStep(); return;
        }
      }
      if (!o.paged) { const pth = cfPath(form, a); if (pth.ended) { const e = cfEnding(form, a, pth.pages[pth.pages.length - 1]); draw(cfEndHTML(form, o, e.msg)); if (o.onEnd) o.onEnd(a, e); return; } }   // a form on one page ends here, before anything is sent
      if (!o.onSubmit) return;
      // "Must pick a time": people a rule sends elsewhere (not a fit, say) skip the calendar and are sent straight on.
      if (book === 'gate' && !booked && !ending) { let ruled = false; try { const pk = await o.onSubmit(a, hp, { peek: true }); ruled = !!(pk && pk.ruled); } catch (x) { /* could not ask: show the calendar */ } if (!ruled) { if (!(await calendar(f, a, true))) return; booked = true; } }
      btn.disabled = true; await earlyStop();   // the finished form goes to the lead that was just started
      try {
        const r = await o.onSubmit(a, hp, Object.assign({ files: sentFiles() }, resume ? { resume: resume } : {})); if (r && r.keep) { btn.disabled = false; return; }
        if (o.onSaved) o.onSaved(a, r || {});
        // One of the form's own endings: a message, another page, or a calendar. What it says comes back from the server with the answers in it.
        if (ending) { const e = Object.assign({}, ending, (r && r.end) || {});
          if (e.go === 'cal' && o.onCalendar) { draw(`<div class="cf${o.embed ? ' cf-embed' : ''}${cfIsOpen(form, o, st) ? ' cf-open' : ''}" style="${cfEsc(cfVars(st, o.embed))}"><div class="cf-box cf-wait"><p>One step left: pick a time that works for you.</p><button type="button" class="cf-btn" data-cal-open>Pick a time</button></div></div>`); await o.onCalendar(a, { back: false, end: e.id }); }
          draw(cfFinishHTML(form, o, e, a)); if (o.onDone) o.onDone(a, { ending: e, redirect: e.go === 'url' ? e.url : '', note: e.title || e.body ? 1 : '' }); return; }
        // Someone a rule sends elsewhere (not a fit, say) goes straight there and is never shown the calendar.
        if (book === 'after' && !(r && r.ruled)) { draw(`<div class="cf${o.embed ? ' cf-embed' : ''}${cfIsOpen(form, o, st) ? ' cf-open' : ''}" style="${cfEsc(cfVars(st, o.embed))}"><div class="cf-box cf-wait"><p>One step left: pick a time that works for you.</p><button type="button" class="cf-btn" data-cal-open>Pick a time</button></div></div>`); await o.onCalendar(a, { back: false }); }
        draw(cfDoneHTML(form, o, r && r.thanks, r && r.note, a)); if (o.onDone) o.onDone(a, r || {});
      } catch (x) { err.textContent = x.message || 'That did not work. Try again.'; err.hidden = false; btn.disabled = false; }
    } finally { busy = false; }
  };
  /* Every problem is said under its own question, and the first one gets the cursor. A likely slip (cfAsk) is asked about once per answer. */
  const okd = {}, fieldAt = (box, id) => box.querySelector(`.cf-field[data-fid="${id}"]`), unmark = el => { if (!el) return; el.classList.remove('cf-bad'); el.querySelectorAll('.cf-fe,.cf-ask').forEach(x => x.remove()); el.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid')); }, clearMarks = box => box.querySelectorAll('.cf-field').forEach(unmark);
  const mark = (el, say) => { unmark(el); el.classList.add('cf-bad'); const s = document.createElement('span'); s.className = 'cf-fe'; s.setAttribute('role', 'alert'); s.textContent = say; el.appendChild(s); const i = el.querySelector('.cf-input,input'); if (i) i.setAttribute('aria-invalid', 'true'); };
  const ask = (el, fl, q) => { unmark(el); const s = document.createElement('span'), b = (t, k) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.dataset.cfask = k; x.dataset.id = fl.id; x.dataset.to = q.to; return x; }, p = document.createElement('span'); s.className = 'cf-ask'; s.setAttribute('role', 'alert'); p.textContent = q.say + ' '; s.append(p, document.createElement('br'), b(q.yes, 'y'), b(q.no, 'n')); el.appendChild(s); if (o.onDraw) o.onDraw(root); };
  const check = (box, a) => { let n = 0, first = null; (form.fields || []).forEach(fl => { if (CF_LAYOUT.includes(fl.type) || fl.type === 'hidden') return; const el = fieldAt(box, fl.id); if (!el) return; const v = a[fl.id], ins = Array.from(el.querySelectorAll('.cf-input,input[type=radio],input[type=checkbox]')), off = ins.find(x => !x.checkValidity()); let say = '';
      if (fl.required && !v) say = off && off.validity && off.validity.badInput ? 'This is not a full answer yet.' : fl.type === 'checkbox' ? 'Please tick this.' : ['select', 'radio', 'checks'].includes(fl.type) ? 'Please choose one.' : fl.type === 'file' ? 'Please add a file.' : 'Please fill this in.'; else if (off && !(off.validity || {}).valueMissing) say = fl.type === 'email' ? 'This does not look like an email address.' : fl.type === 'date' ? 'This is not a full date yet.' : fl.type === 'number' ? 'This should be a number.' : 'Check this answer.';
      if (say) { mark(el, say); n++; first = first || el; return; } const q = okd[fl.id] === v ? null : cfAsk(fl, v); if (q) { ask(el, fl, q); okd[fl.id] = v; n++; first = first || el; } });
    if (first) { const i = first.querySelector('.cf-ask button') || first.querySelector('.cf-input,input:not([type=hidden])'); if (i && i.focus) i.focus(); if (first.scrollIntoView && !steps) first.scrollIntoView({ block: 'center' }); if (o.onDraw) o.onDraw(root); } return n; };
  const answerAsk = e => { const b = e.target.closest && e.target.closest('[data-cfask]'); if (!b) return; e.preventDefault(); e.stopPropagation(); const el = b.closest('.cf-field'), i = el.querySelector('.cf-input'), f = b.closest('form'), y = b.dataset.cfask === 'y'; unmark(el); const er = f.querySelector('.cf-error'); if (er) er.hidden = true; if (y && b.dataset.to) { i.value = b.dataset.to; okd[b.dataset.id] = i.value; i.dispatchEvent(new Event('input', { bubbles: true, composed: true })); } else if (y) { delete okd[b.dataset.id]; i.focus(); return; }
    if (steps && f.requestSubmit) f.requestSubmit(); else i.focus(); };
  // A mark goes as soon as they start to fix it. An email is looked at when they leave the box, so the question comes while it is fresh.
  const fixing = e => { const el = e.target.closest && e.target.closest('.cf-field.cf-bad, .cf-field:has(.cf-ask)'); if (el && !e.target.closest('.cf-ask')) unmark(el); };
  const leaving = e => { const t = e.target; if (o.pick || steps || !t || t.type !== 'email' || !t.value.trim() || !t.checkValidity()) return; const el = t.closest('.cf-field'), fl = (form.fields || []).find(x => el && x.id === el.dataset.fid), v = t.value.trim(); if (!fl || okd[fl.id] === v) return; const q = cfAsk(fl, v); if (q) { okd[fl.id] = v; ask(el, fl, q); } };
  // The first save on a form without steps comes when they leave the email or phone box. After that each answer is saved shortly after it is given.
  let earlyT = 0; const hpOf = f => (f.querySelector('[name="website_url"]') || {}).value || '';
  const keepPoint = e => { const t = e.target; if (steps || past || form.hold || !form.early || !o.onSubmit || !t || !t.closest) return; const el = t.closest('.cf-field'); if (!el || el.dataset.fid !== point.id || !(t.type === 'radio' || t.type === 'checkbox' ? t.checked : String(t.value || '').trim()) || !t.checkValidity()) return; const f = t.closest('form.cf-form'); setTimeout(() => { if (past || busy || !f.isConnected || f.querySelector('.cf-ask')) return; past = true; early(cfRead(f, form), hpOf(f)); }, 600); };
  // form.hold (a form for the email list): nobody is added until they press Next themselves.
  const keepEarly = e => { const t = e.target; if (steps || form.hold || resume || !earlyOn() || !t || !['email', 'tel'].includes(t.type) || !t.value.trim() || !t.checkValidity()) return; const f = t.closest('form.cf-form'); setTimeout(() => { if (busy || !f.isConnected || f.querySelector('.cf-ask')) return; early(cfRead(f, form), hpOf(f)); }, 600); };
  const keepMore = e => { if (!resume || !earlyOn()) return; const f = e.target.closest && e.target.closest('form.cf-form'); if (!f) return; clearTimeout(earlyT); earlyT = setTimeout(() => { if (!busy && f.isConnected) early(cfRead(f, form), hpOf(f)); }, 500); };
  const keepLast = () => { if (!resume || !earlyOn() || busy) return; const f = root.querySelector('form.cf-form'); if (!f) return; const a = cfRead(f, form), say = JSON.stringify(a); if (say === earlyWas && !earlyNext) return; earlyWas = say; earlyNext = null; try { Promise.resolve(o.onSubmit(a, hpOf(f), { part: true, resume: resume, leaving: true })).catch(() => { }); } catch (x) { /* they are gone */ } };
  if (form.early && !o.pick && typeof window !== 'undefined') { root.addEventListener('change', keepMore); window.addEventListener('pagehide', keepLast); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') keepLast(); }); }
  if (!o.pick) { root.addEventListener('click', answerAsk, true); root.addEventListener('input', fixing); root.addEventListener('focusout', leaving); root.addEventListener('focusout', keepEarly); if (point) root.addEventListener('focusout', keepPoint); }
  const flat = groups ? groups.reduce((n, g) => n + g.length, 0) : 0, before = i => groups.slice(0, i).reduce((n, g) => n + g.length, 0);
  const show = (f, n, k, backwards) => {
    pg = n; stp = k || 0; f.querySelectorAll('.cf-pg').forEach(el => { el.hidden = Number(el.dataset.pg) !== n; });
    retext(f, steps ? groups[n][stp] : cfPages(form)[n]);
    const back = f.querySelector('.cf-back'), btn = f.querySelector('.cf-btn'), top = f.closest('.cf-box'), lastPg = n >= cfPages(form).length - 1; if (back) back.hidden = !trail.length;
    if (steps) {
      let cur = null; f.querySelectorAll(`.cf-pg[data-pg="${n}"] .cf-st`).forEach(el => { const on = Number(el.dataset.st) === stp; el.hidden = !on; el.classList.remove('cf-in', 'cf-in-b'); if (on) cur = el; });
      if (cur) { void cur.offsetWidth; cur.classList.add(backwards ? 'cf-in-b' : 'cf-in'); const first = cur.querySelector('.cf-input, input[type=radio], input[type=checkbox]'); if (first && first.focus) try { first.focus({ preventScroll: true }); } catch (x) { /* nothing to focus */ } if (!first && btn && cfStepMsg(groups[n][stp])) try { btn.focus({ preventScroll: true }); } catch (x) { /* Enter still works once they click */ } }
      btn.textContent = lastPg && stp >= groups[n].length - 1 ? cfFill(btn.dataset.send, form, toks ? cfAnswers(form, cfRead(f, form)) : {}) : cfFill(cfStepBtn(groups[n][stp]), form, toks ? cfAnswers(form, cfRead(f, form)) : {});
      const bar = top && top.querySelector('.cf-prog i'); if (bar) bar.style.width = Math.round(100 * (before(n) + stp) / Math.max(1, flat)) + '%';
      if (top) top.classList.toggle('cf-started', before(n) + stp > 0); if (o.onDraw) o.onDraw(root); if (!o.pick && top && top.scrollIntoView && top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: 'start' }); return;   // a long question before this one: start at the top again
    }
    btn.textContent = lastPg ? cfFill(btn.dataset.send, form, toks ? cfAnswers(form, cfRead(f, form)) : {}) : 'Next'; if (top && top.scrollIntoView) top.scrollIntoView({ block: 'start' });
  };
  const click = e => { const bk = e.target.closest && e.target.closest('.cf-back'); if (bk) { e.preventDefault(); if (o.pick) { if (o.onBack) o.onBack(); return; } if (trail.length && !busy) { const t = trail.pop(); show(bk.closest('form'), t[0], t[1], true); } return; }
    if (!o.onPick) return; const el = e.target.closest('.cf-pick'); if (!el) return;
    if (!e.target.closest('select, option, input, textarea')) e.preventDefault();   // answer boxes still work in the builder; a click anywhere on a question picks it
    o.onPick(el.dataset.fid); };
  // One question at a time: picking a single choice moves on by itself.
  /* All questions on one page, with a calendar after them: picking an answer to the last question moves on by itself, as long as
     everything asked for is filled in. Nobody has to find the button. A typed last answer moves on once they leave the box, unless they went to
     another question to change it. */
  const sentFiles = () => Object.keys(ups).flatMap(id => ups[id]).filter(x => x && x.id).map(x => ({ id: x.id, k: x.k }));
  const lastPick = e => { const t = e.target, f = t && t.closest && t.closest('form.cf-form'); if (!f || busy || !book || book === 'middle' || t.type === 'checkbox' || t.type === 'file' || t.type === 'hidden' || !/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || !t.value) return; const typed = !(t.type === 'radio' || t.tagName === 'SELECT');
    if (o.paged && pg < cfPages(form).length - 1) return; const qs = Array.from(f.querySelectorAll('.cf-pg:not([hidden]) .cf-field, .cf-grid > .cf-field')).filter(x => !/cf-t-(hidden|heading|paragraph|statement|image|button|divider)/.test(x.className) && !x.hidden && x.offsetParent !== null);
    if (!qs.length || qs[qs.length - 1] !== t.closest('.cf-field')) return; const a = cfRead(f, form); if (cfMissing(form, a, o.paged ? pg : null).length) return;
    if (typed && !t.checkValidity()) return;
    setTimeout(() => { const at = root.activeElement || document.activeElement; if (e.type === 'focusout' && at === t) return; if (typed && at && at !== t && f.contains(at) && /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(at.tagName)) return; if (!busy && f.isConnected && f.requestSubmit) f.requestSubmit(); }, typed ? 250 : 350); };
  const addUp = f => { const el = f && f.querySelector('.cf-total b'); if (el) el.textContent = cfMoney(cfTotal(form, cfRead(f, form)), form); };
  const change = e => { const t0 = e.target; if (t0 && t0.closest) addUp(t0.closest('form.cf-form')); if (toks && !steps && t0 && t0.closest) retext(t0.closest('form.cf-form')); if (t0 && (t0.type === 'radio' || t0.type === 'checkbox') && t0.closest) sel(t0.closest('.cf-field')); if (o.pick) return; if (!steps) return lastPick(e); const t = e.target; if (!t || !t.closest || !(t.type === 'radio' || t.tagName === 'SELECT') || !t.value) return; const f = t.closest('form.cf-form'), box = t.closest('.cf-st'); if (!f || !box || box.querySelectorAll('.cf-field:not(.cf-t-hidden):not(.cf-t-heading):not(.cf-t-paragraph):not(.cf-t-image):not(.cf-t-button):not(.cf-t-statement):not(.cf-t-divider)').length !== 1) return; setTimeout(() => { if (!box.hidden && f.requestSubmit) f.requestSubmit(); }, 260); };
  // The full-page look: press A, B, C to pick a choice.
  if (!o.pick && cfIsOpen(form, o, cfStyle(form, o.look))) { const keys = e => { const host = root.host || root; if (!host.isConnected) return document.removeEventListener('keydown', keys); if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || busy || !/^[a-z]$/i.test(e.key || '')) return;
    const at = root.activeElement || document.activeElement; if (at && (at.tagName === 'TEXTAREA' || at.tagName === 'SELECT' || at.isContentEditable || (at.tagName === 'INPUT' && !/^(radio|checkbox)$/.test(at.type)))) return; const out = document.activeElement; if (out && out !== host && out !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(out.tagName) && !host.contains(out)) return;
    const list = root.querySelectorAll('.cf-pg:not([hidden]) .cf-st:not([hidden]) .cf-opts .cf-opt input'), t = list[e.key.toUpperCase().charCodeAt(0) - 65]; if (t && host.offsetParent !== null) { e.preventDefault(); t.click(); } }; document.addEventListener('keydown', keys); }
  // Files are sent as soon as they are chosen; the answer keeps their names. The form waits for them.
  const fileSet = (box, list) => { box.querySelector('input[type=hidden]').value = list.join(' | '); box.querySelector('ul').innerHTML = cfFileRows(list.join(' | ')); const er = box.closest('form').querySelector('.cf-error'); if (er) er.hidden = true; if (o.onDraw) o.onDraw(root); };
  const ups = {}; let going = 0;   // question id -> what arrived, in the order it is listed; and how many are still on their way
  const files = async e => { const t = e.target; if (!t || !t.dataset || !t.dataset.upload || !o.onFile) return; e.stopPropagation(); const box = t.closest('.cf-file'), say = box.querySelector('[role=status]'), got = Array.from(t.files || []), fl = form.fields.find(x => x.id === t.dataset.upload); t.value = ''; if (!got.length || !fl) return;
    const btns = () => root.querySelectorAll('.cf-btn'); going++; btns().forEach(b => { b.disabled = true; }); t.disabled = true; let bad = ''; const max = (Number(fl.maxMB) || 0) * 1e6;
    for (const [i, x] of got.slice(0, 40).entries()) { const pre = got.length > 1 ? `${i + 1} of ${got.length}: ` : ''; if (!x.size) { bad = `${x.name} is empty.`; continue; } if (max && x.size > max) { bad = `${x.name} is too big. ${cfFileMax(fl)}.`; continue; } say.textContent = `${pre}Sending ${x.name}`;
      try { const r = await o.onFile(x, fl, p => { say.textContent = `${pre}Sending ${x.name}, ${Math.floor(p * 100)}%`; }), now = cfFileList(box.querySelector('input[type=hidden]').value); (ups[fl.id] = ups[fl.id] || []).push(r || {}); fileSet(box, now.concat((r && r.name) || x.name)); } catch (y) { bad = y.message || 'That file did not go through. Try again.'; } }
    going--; t.disabled = false; if (!going) btns().forEach(b => { b.disabled = false; }); say.textContent = bad || cfFileMax(fl); };
  const upLeave = e => { if (going) { e.preventDefault(); e.returnValue = ''; } }; if (o.onFile && !o.pick && typeof window !== 'undefined') window.addEventListener('beforeunload', upLeave);
  root.addEventListener('change', files); root.addEventListener('click', e => { const u = e.target.closest && e.target.closest('[data-unfile]'); if (!u || o.pick) return; e.preventDefault(); const box = u.closest('.cf-file'), l = cfFileList(box.querySelector('input[type=hidden]').value); const n = Number(u.dataset.unfile), id = box.querySelector('input[type=file]').dataset.upload, list = ups[id] || [], was = l.length - list.length, off = n >= was ? list.splice(n - was, 1)[0] : null; l.splice(n, 1); fileSet(box, l); if (off && o.onUnfile) o.onUnfile(off); });
  root.addEventListener('change', change); if (!steps && !o.pick && book) root.addEventListener('focusout', e => { const t = e.target; if (t && t.type !== 'radio' && t.tagName !== 'SELECT') lastPick(e); });   // back in the last box and out again, without a change
  root.addEventListener('submit', submit); root.addEventListener('click', click); root.__cf = { submit, click, change };
  { const f = root.querySelector('form.cf-form'); if (f) { if (toks) retext(f); if (talk && !o.pick) { const w = cfWalk(form, cfAnswers(form, cfRead(f, form))), to = w.G[w.seen[0]]; if (w.seen[0] > 0 && to) show(f, to.pg, to.st); if (o.onPath) o.onPath(w, -1, w.seen[0]); } } }
  return root;
}

/* The same stylesheet on normal app pages, for questionnaires shown inside the client portal. */
if (typeof document !== 'undefined' && !document.getElementById('cf-css')) { const s = document.createElement('style'); s.id = 'cf-css'; s.textContent = CF_CSS; document.head.appendChild(s); }
