/* Conversational forms, the builder's side: answers inside questions, numbers behind choices, calculated numbers, logic and endings.
   The rules themselves (which question comes next, what is worked out) are the "form-logic" part of forms.js, shared with the server.
   Everything here edits FB, the form that is open in formbuilder.js:
     fl.num, fl.vals        a number behind each choice
     fields of type "calc"  a calculated number (fl.calc.parts, fl.fmt)
     FB.branches            show, skip, jump and ending rules
     FB.ends                the form's own endings
     {{question id|words}}  an answer inside any text. People see a chip with its name, never the code. */

/* ---------- answers inside text ---------- */
const ftName = (id, first) => { const fl = FB && FB.fields.find(x => x.id === id); return !fl ? 'Removed question' : first && fl.map === 'contact.name' ? 'First name' : (first ? 'First word of ' : '') + (cfSaid(fl.label, FB) || fl.param || fbTypeName(fl.type)).slice(0, 34); };
const ftChip = (raw, id, first, other) => `<span class="fb-tok${FB && FB.fields.some(x => x.id === id) ? '' : ' gone'}" contenteditable="false" data-tok="${esc(raw)}" title="Press to change it">${esc(ftName(id, first))}${other ? `<i> or “${esc(other)}”</i>` : ''}</span>`;
// Text with its answers drawn as chips.
function ftHTML(t) { let out = '', at = 0; String(t || '').replace(CF_TOK, (m, id, first, other, i) => { out += esc(String(t).slice(at, i)) + ftChip(m, id, !!first, String(other || '').trim()); at = i + m.length; return m; }); return out + esc(String(t || '').slice(at)); }
// The other way round: what was typed, with each chip as the code it stands for.
function ftRead(node) { let out = ''; node.childNodes.forEach(n => { if (n.nodeType === 3) out += n.nodeValue; else if (n.nodeType !== 1) return; else if (n.dataset && n.dataset.tok) out += n.dataset.tok; else if (n.tagName === 'BR') out += '\n'; else { if (/^(DIV|P)$/.test(n.tagName) && out && !out.endsWith('\n')) out += '\n'; out += ftRead(n); } }); return out.replace(/\u00a0/g, ' ').replace(/\u200b/g, ''); }
const ftGet = path => path.split('.').reduce((o, k) => (o == null ? o : o[k]), FB);
/* A text box that can hold answers. Plain until it has one, then a box with chips. o: { multi, ph, help, attrs } */
function ftText(label, path, val, o = {}) {
  const id = 'fb-' + path.replace(/\./g, '-'), ins = ftSources(path).length ? `<button type="button" class="linkbtn ft-ins" data-act="ft.menu" data-p="${path}">Insert an answer</button>` : '', head = `<span class="ft-head"><span id="${id}-l">${esc(label)}</span>${ins}</span>`;
  const box = cfHasTok(val) ? `<div class="inp ft-box${o.multi ? ' multi' : ''}" contenteditable="true" role="textbox" aria-labelledby="${id}-l" id="${id}" data-ft="${path}" ${o.multi ? 'data-multi="1" aria-multiline="true"' : ''}>${ftHTML(val)}</div>` : o.multi ? `<textarea data-fb="${path}" id="${id}" aria-labelledby="${id}-l" style="min-height:${o.h || 80}px" ${o.attrs || ''}>${esc(val == null ? '' : val)}</textarea>` : `<input type="text" data-fb="${path}" id="${id}" aria-labelledby="${id}-l" value="${esc(val == null ? '' : val)}" ${o.attrs || ''}>`;
  return `<div class="field full">${head}${box}${o.help ? `<small>${esc(o.help)}</small>` : ''}</div>`;
}
/* What can go into the text at this path: answers to questions that come before it, calculated numbers that are ready by then, and hidden fields.
   [[code, name, group], ...] */
function ftSources(path) {
  const m = /^fields\.(\d+)\./.exec(path), G = cfGroups(FB), where = cfWhere(FB, G), me = m && FB.fields[Number(m[1])], all = cfPages(FB).flat(), here = me ? all.indexOf(me) : 1e9, step = me ? where(me.id) : 1e9, out = [];
  if (me && (me.type === 'calc' || me.type === 'hidden')) return out;
  FB.fields.forEach(fl => {
    if (fl === me) return; const nm = ftName(fl.id);
    if (fl.type === 'calc') { const w = where(fl.id); if (w >= 0 && w < step) out.push([`{{${fl.id}}}`, nm, 'Calculated numbers']); return; }
    if (fl.type === 'hidden') { out.push([`{{${fl.id}}}`, nm, 'Hidden fields']); return; }
    if (CF_LAYOUT.includes(fl.type) || fl.type === 'file' || all.indexOf(fl) >= here || (FB.flow === 'steps' && where(fl.id) >= step)) return;
    if (fl.map === 'contact.name' || (fl.type === 'text' && /\bname\b/i.test(fl.label || ''))) out.push([`{{${fl.id}:first}}`, ftName(fl.id, true), 'Answers']);
    out.push([`{{${fl.id}}}`, fl.map === 'contact.name' ? 'Full name' : nm, 'Answers']);
  });
  return out;
}
/* Where the caret was last, so an answer goes where they were typing. Counted in the text with codes, which is what is saved. */
let FTC = { path: '', at: -1 };
function ftMark(el) {
  if (!FB || !el) return; const path = el.dataset.fb || el.dataset.ft || el.dataset.ed; if (!path) return;
  if (el.selectionStart != null) { FTC = { path, at: el.selectionStart }; return; }
  const root = el.getRootNode(), s = root.getSelection ? root.getSelection() : window.getSelection(); if (!s || !s.rangeCount) return; const r = s.getRangeAt(0); if (!el.contains(r.endContainer)) return;
  const q = document.createRange(); q.setStart(el, 0); q.setEnd(r.endContainer, r.endOffset); FTC = { path, at: ftRead(q.cloneContents()).length };
}
['keyup', 'mouseup', 'input'].forEach(k => document.addEventListener(k, e => { const t = e.target && e.target.closest && e.target.closest('[data-ft],input[data-fb],textarea[data-fb]'); if (t) ftMark(t); }));
document.addEventListener('input', e => { const el = e.target.closest && e.target.closest('[data-ft]'); if (!el || !FB) return; const v = ftRead(el); fbPut(el.dataset.ft, el.dataset.multi ? v.replace(/\n$/, '') : v.replace(/\s*\n\s*/g, ' ')); fbPreview(); ftRow(el.dataset.ft); });
document.addEventListener('keydown', e => { const el = e.target.closest && e.target.closest('[data-ft]'); if (!el) return; if (e.key === 'Enter') { e.preventDefault(); if (el.dataset.multi) document.execCommand('insertLineBreak'); } });
document.addEventListener('paste', e => { const el = e.target.closest && e.target.closest('[data-ft]'); if (!el) return; e.preventDefault(); document.execCommand('insertText', false, ((e.clipboardData || {}).getData ? e.clipboardData.getData('text/plain') : '') || ''); });
// The question list on the left shows the new words while they are typed.
const ftRow = path => { const m = /^fields\.(\d+)\.label$/.exec(path), r = m && document.querySelector(`.fb-row[data-i="${m[1]}"] .fb-row-label`); if (r) r.textContent = cfSaid(FB.fields[m[1]].label, FB) || fbTypeName(FB.fields[m[1]].type); };
/* The small window: first the list of answers, then what to say when that answer is blank. */
function ftPop(html, near) {
  ftShut(); const b = document.createElement('div'); b.className = 'ft-pop'; b.id = 'ft-pop'; b.setAttribute('role', 'dialog'); b.innerHTML = html; document.body.appendChild(b);
  { const q = near.getBoundingClientRect(); if ((q.top < 0 || q.bottom > window.innerHeight) && near.scrollIntoView) near.scrollIntoView({ block: 'center' }); }
  const r = near.getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight; b.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px'; b.style.top = Math.max(8, Math.min(window.innerHeight - h - 8, r.bottom + h + 12 > window.innerHeight && r.top - h - 6 > 0 ? r.top - h - 6 : r.bottom + 6)) + 'px'; return b;
}
const ftShut = () => { const b = document.getElementById('ft-pop'); if (b) b.remove(); };
document.addEventListener('mousedown', e => { if (!e.target.closest || !e.target.closest('#ft-pop')) ftShut(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('ft-pop')) { e.stopPropagation(); ftShut(); } }, true);
ACT['ft.menu'] = (d, el) => {
  const l = ftSources(d.p), groups = [...new Set(l.map(x => x[2]))];
  ftPop(`<div class="ft-list">${groups.map(g => `<h4>${g}</h4>${l.filter(x => x[2] === g).map(x => `<button type="button" data-act="ft.put" data-p="${d.p}" data-t="${esc(x[0])}">${esc(x[1])}</button>`).join('')}`).join('')}</div>`, el || document.querySelector(`.ft-ins[data-p="${d.p}"]`));
};
ACT['ft.put'] = d => {
  const t = String(ftGet(d.p) || ''), at = FTC.path === d.p && FTC.at >= 0 ? Math.min(FTC.at, t.length) : t.length, pre = t.slice(0, at), post = t.slice(at), gap = pre && !/[\s("“$]$/.test(pre) ? ' ' : '', tail = post && !/^[\s,.!?;:)”"']/.test(post) ? ' ' : '';
  const first = /:first\}\}$/.test(d.t), put = first ? d.t.replace('}}', '|there}}') : d.t, n = (pre.match(CF_TOK) || []).length; fbPut(d.p, pre + gap + put + tail + post); FTC = { path: d.p, at: (pre + gap + put).length }; ftShut(); render(); ftEdit(d.p, n);
};
// One chip, by its place in the text: what it says when blank, and taking it out again.
function ftEdit(path, n, near) {
  const l = []; String(ftGet(path) || '').replace(CF_TOK, (m, id, first, other, i) => { l.push({ m, id, first: !!first, other: String(other || '').trim(), i }); return m; }); const x = l[n]; if (!x) return;
  const at = near || document.querySelectorAll(`[data-ft="${path}"] .fb-tok`)[n] || document.querySelector(`[data-ft="${path}"]`) || document.getElementById('fb-preview'); if (!at) return;
  const b = ftPop(`<div class="ft-one"><b>${esc(ftName(x.id, x.first))}</b><label class="field"><span>If they left it blank, say</span><input id="ft-other" maxlength="80" value="${esc(x.other)}" placeholder="Nothing"></label><div class="row between" style="margin-top:10px"><button type="button" class="btn sm ghost" data-act="ft.out" data-p="${path}" data-n="${n}">Take it out</button><button type="button" class="btn sm primary" data-act="ft.ok">Done</button></div></div>`, at);
  const inp = b.querySelector('#ft-other'); inp.addEventListener('input', () => { const v = inp.value.replace(/[{}|]/g, ''), now = String(ftGet(path)); let k = -1; fbPut(path, now.replace(CF_TOK, (m, id, first) => ++k === n ? `{{${id}${first || ''}${v.trim() ? '|' + v.trim() : ''}}}` : m)); const box = document.querySelector(`[data-ft="${path}"]`); if (box) box.innerHTML = ftHTML(ftGet(path)); fbPreview(); });
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ftShut(); } }); if (typeof matchMedia === 'function' && matchMedia('(hover:hover)').matches) { inp.focus(); inp.select(); }
}
ACT['ft.ok'] = () => ftShut();
ACT['ft.out'] = d => { let k = -1; fbPut(d.p, String(ftGet(d.p)).replace(CF_TOK, m => ++k === Number(d.n) ? '' : m).replace(/ {2,}/g, ' ').replace(/ ([,.!?;:])/g, '$1')); ftShut(); render(); };
document.addEventListener('click', e => { const c = e.target.closest && e.target.closest('[data-ft] .fb-tok'); if (!c) return; const box = c.closest('[data-ft]'); ftEdit(box.dataset.ft, [...box.querySelectorAll('.fb-tok')].indexOf(c), c); });

/* ---------- a number behind each choice ---------- */
// "$250K" is 250000, "$1.5M" is 1500000, "$3,000 to $5,000" is 3000. Only a start: the owner sees and changes them.
function ftGuess(o) { const m = /(-?\d[\d,]*(?:\.\d+)?)\s*(k|m|mm|thousand|million|b|billion)?\b/i.exec(String(o || '')); if (!m) return ''; const n = Number(m[1].replace(/,/g, '')), u = (m[2] || '').toLowerCase()[0]; return isFinite(n) ? n * (u === 'k' || u === 't' ? 1e3 : u === 'm' ? 1e6 : u === 'b' ? 1e9 : 1) : ''; }
function ftNumsOn(fl) { fl.num = true; if (!Array.isArray(fl.vals) || !fl.vals.some(v => v !== '' && v != null)) fl.vals = fl.type === 'checkbox' ? [1] : (fl.options || []).map(ftGuess); }
function ftVals(fl, p, t) {
  const list = t === 'checkbox' ? ['When it is ticked'] : fl.options || []; if (fl.num && !Array.isArray(fl.vals)) fl.vals = [];
  return `<div style="margin-top:10px" id="ft-vals">${fbChk('Give each choice a number, for math and logic', p + 'num', fl.num)}${fl.num ? `<div class="fb-prices">${list.map((o, j) => `<label><span>${esc(o)}</span><input type="number" step="any" inputmode="decimal" data-fb="${p}vals.${j}" value="${esc((fl.vals || [])[j] ?? '')}" placeholder="None" aria-label="Number behind ${esc(o)}"></label>`).join('')}</div><p class="small muted">People never see these.${t === 'checks' ? ' If they pick more than one, the numbers are added up.' : ''}</p>` : ''}</div>`;
}
/* Choices were typed, added or taken away: the numbers and prices stay with their own choice, and rules follow a choice that was only reworded. */
function ftOpts(fl, was, now) {
  was = was || []; now = now || [];
  ['vals', 'prices'].forEach(k => { if (!Array.isArray(fl[k])) return; if (was.length !== now.length) { const old = fl[k]; fl[k] = now.map(o => { const i = was.indexOf(o); return i >= 0 && old[i] != null ? old[i] : k === 'vals' ? ftGuess(o) : ''; }); } });
  Object.keys(fl.curs || {}).forEach(c => { const old = fl.curs[c] || [], from = curNow(); fl.curs[c] = now.map((o, i) => { const j = was.length === now.length ? i : was.indexOf(o); return j >= 0 && old[j] != null && (was[j] === o || old[j] !== curWords(was[j], from, c)) ? old[j] : curWords(o, from, c); }); });   // words nobody changed follow the choice
  if (was.length !== now.length) return; const ch = now.map((o, i) => i).filter(i => was[i] !== now[i]); if (ch.length !== 1) return; const a = was[ch[0]], b = now[ch[0]];
  ['branches', 'rules', 'metaRules', 'fits'].forEach(k => (FB[k] || []).forEach(r => (r.when || []).forEach(c => { if (c && c.f === fl.id && c.v === a) c.v = b; }))); (fl.logic || []).forEach(r => { if (r && r.is === a) r.is = b; });
}

/* ---------- calculated numbers ---------- */
const FT_OPS = [['+', 'plus'], ['-', 'minus'], ['*', 'times'], ['/', 'divided by']];
const ftCalcs = () => FB.fields.filter(f => f.type === 'calc');
// Questions and earlier calculated numbers a formula can use. A choice question without numbers is offered too: picking it turns them on.
const ftNumQs = me => { const stop = me ? FB.fields.indexOf(me) : 1e9; return FB.fields.filter((f, i) => f.type === 'calc' ? i < stop : f.type === 'number' || f.type === 'hidden' || ['select', 'radio', 'checks', 'checkbox'].includes(f.type)).map(f => [f.id, ftName(f.id) + (f.type === 'calc' ? ' (calculated)' : '')]); };
function ftCalcPanel(fl, i) {
  const c = fl.calc = fl.calc || { parts: [] }, parts = c.parts, p = `fields.${i}.calc.parts.`, src = ftNumQs(fl);
  const row = (x, j) => `<div class="ft-part">${j ? `<select class="inp" data-fb="${p}${j}.op" aria-label="What to do">${opts(FT_OPS, x.op || '+')}</select>` : '<span class="small muted">Start with</span>'}<select class="inp" data-chg="ft.part" data-i="${i}" data-j="${j}" aria-label="Number ${j + 1}">${opts([['', 'Choose']].concat(src, [['__n', 'A number I type']]), x.k === 'n' ? '__n' : x.f || '')}</select>${x.k === 'n' ? `<input class="inp" type="number" step="any" data-fb="${p}${j}.n" value="${esc(x.n ?? '')}" aria-label="The number">` : ''}${j ? `<button type="button" class="btn sm ghost" data-act="ft.partRm" data-i="${i}" data-j="${j}" aria-label="Remove this step">✕</button>` : ''}</div>`;
  return `<div class="fb-set" id="ft-calc"><div class="fbt-kind">${fbIco('calc')}<b>Calculated number</b></div>${fbIn('Name (only you see this)', `fields.${i}.label`, fl.label, { full: 1, attrs: 'maxlength="60" placeholder="Gap"' })}
    <h4 style="margin:14px 0 6px">How to work it out</h4>${parts.map(row).join('')}<div class="row" style="margin-top:8px"><button type="button" class="btn sm" data-act="ft.partAdd" data-i="${i}">Add a step</button></div>${parts.length > 2 ? '<p class="small muted" style="margin-top:6px">Worked out from the top down.</p>' : ''}
    <div class="fgrid" style="margin-top:14px">${fbSel('Show it as', `fields.${i}.fmt`, [['', `Money (${cfCalcText({}, 250000, FB)})`], ['num', 'A plain number (250,000)']], fl.fmt || '', { full: 1 })}</div><div style="margin-top:10px">${fbChk('Count a blank answer as 0', `fields.${i}.calc.zero`, c.zero)}</div>
    ${ftExample(fl)}<p class="small muted" style="margin-top:10px">Use it in any later question with Insert an answer, and in Logic. It is saved with their answers.</p>${FB.kind === 'lead' ? fbSaveTo(fl, i) : ''}
    <div class="row fb-set-foot"><button type="button" class="btn sm danger" data-act="fb.rm" data-i="${i}">Delete</button></div></div>`;
}
// One worked example, with real choices from the form.
function ftExample(fl) {
  const a = {}, used = new Set(), walk = x => ((x.calc || {}).parts || []).forEach(y => { if (!y || y.k === 'n' || used.has(y.f)) return; used.add(y.f); const q = FB.fields.find(z => z.id === y.f); if (q && q.type === 'calc') walk(q); }); walk(fl);
  let n = 0; const said = []; [...used].forEach(id => { const q = FB.fields.find(z => z.id === id); if (!q || q.type === 'calc') return; const o = ['select', 'radio', 'checks'].includes(q.type) ? (q.options || []).filter((x, k) => (q.vals || [])[k] !== '' && (q.vals || [])[k] != null) : q.type === 'checkbox' ? ['Yes'] : [String(n ? 2 : 10)], v = n++ ? o[0] : o[o.length - 1]; if (v) { a[id] = v; said.push('“' + v + '”'); } });
  const v = cfCalcs(FB, a)[fl.id]; return v != null && said.length ? `<div class="note small" id="ft-example" style="margin-top:12px"><span>For example, ${esc(said.join(' and '))} shows <b>${esc(v)}</b>.</span></div>` : ((fl.calc || {}).parts || []).some(x => x.f) ? '<p class="small muted" style="margin-top:12px">It has no value until each part has a number.</p>' : '';
}
ACT['ft.calcAdd'] = () => { if (ftCalcs().length >= 20) return toast('A form can have up to 20 calculated numbers.', 'bad'); const fl = { id: uid('fl'), type: 'calc', label: ftCalcs().length ? 'Calculated number ' + (ftCalcs().length + 1) : 'Calculated number', fmt: '', map: '', required: false, options: [], calc: { parts: [{ k: 'f', f: '' }, { op: '-', k: 'f', f: '' }] } }; FB.fields.push(fl); FBX.sel = fl.id; FBX.selShown = fl.id; FBX.tab = 'fields'; fbTouch(); render(); fbToSide(); const el = document.getElementById(`fb-fields-${FB.fields.length - 1}-label`); if (el && window.innerWidth > 980) { el.focus(); el.select(); } };
ACT['ft.partAdd'] = d => { const c = FB.fields[Number(d.i)].calc; if (c.parts.length >= 12) return toast('That is the most steps one number can have.', 'bad'); c.parts.push({ op: '+', k: 'f', f: '' }); fbTouch(); render(); };
ACT['ft.partRm'] = d => { FB.fields[Number(d.i)].calc.parts.splice(Number(d.j), 1); fbTouch(); render(); };
CHG['ft.part'] = (v, d) => { const x = FB.fields[Number(d.i)].calc.parts[Number(d.j)]; if (v === '__n') { x.k = 'n'; x.f = ''; if (x.n == null) x.n = 1; } else { x.k = 'f'; x.f = v; delete x.n; const q = FB.fields.find(f => f.id === v); if (q && !formHasNum(q) && ['select', 'radio', 'checks', 'checkbox'].includes(q.type)) { ftNumsOn(q); toast(`The choices of "${ftName(q.id)}" now have numbers. Open it to check them.`); } } fbTouch(); render(); };

/* ---------- logic: show, skip, jump, or end ---------- */
const FT_THENS = [['show', 'Show a question'], ['skip', 'Skip a question'], ['jump', 'Jump ahead to a question'], ['end', 'Go to an ending']];
const ftSteps = () => FB.flow === 'steps';
// What a show, skip or jump rule can point at: each question, and each Message, since they have a screen of their own.
const ftTargets = () => cfPages(FB).flat().filter(f => f.type === 'statement' || (!CF_LAYOUT.includes(f.type) && f.type !== 'hidden')).map((f, i) => [f.id, `${i + 1}. ${ftName(f.id)}`]);
const ftEndName = id => { const e = (FB.ends || []).find(x => x.id === id); return e ? e.name || 'Ending' : ''; };
const ftThenText = r => r.then === 'end' ? `go to <b>${esc(ftEndName(r.end) || 'an ending you choose')}</b>` : `${{ show: 'show', skip: 'skip', jump: 'jump to' }[r.then]} <b>${esc(r.q ? ftName(r.q) : 'a question you choose')}</b>`;
// Why a rule cannot work as it stands, or ''.
function ftWrong(r) {
  const w = (r.when || []).filter(c => c && c.f), where = cfWhere(FB); if (!w.length) return 'needs a question to look at'; if (w.some(c => !FB.fields.some(f => f.id === c.f))) return 'looks at a question that was removed';
  for (const c of w) { const fl = FB.fields.find(f => f.id === c.f); if (['filled', 'empty'].includes(c.op)) continue; if (c.v === '' || c.v == null) return 'needs an answer to compare with'; if ((FORM_NUMS.some(o => o[0] === c.op) || fl.type === 'calc') && cfParse(c.v) == null) return 'needs a number to compare with'; if (['is', 'not'].includes(c.op || 'is') && CF_CHOICE.includes(fl.type) && !(fl.options || []).some(o => String(o).trim().toLowerCase() === String(c.v).trim().toLowerCase())) return `looks for "${c.v}", which is no longer a choice`; }
  if (r.then === 'end') return ftEndName(r.end) ? '' : 'needs an ending'; if (!r.q) return 'needs a question to ' + (r.then === 'jump' ? 'jump to' : r.then); const t = where(r.q), a = cfAfter(r, where); if (t < 0) return 'points at a question that was removed';
  return t <= a ? (r.then === 'jump' ? 'can only jump to a question that comes after the ones it looks at' : 'looks at a question that comes after the one it ' + r.then + 's') : '';
}
function ftRule(r, i) {
  const open = FBX.brOpen === r.id, P = `branches.${i}.`, bad = ftWrong(r), n = (r.when || []).length, same = (FB.branches || []).length;
  return `<div class="fb-go ft-rule${open ? ' on' : ''}" data-br="${r.id}"><div class="fb-go-head"><div class="grow" style="min-width:0"><div class="small" style="line-height:1.45">If ${fbCondText(r)}, ${ftThenText(r)}</div>${bad && !open ? `<div class="small fb-go-miss">It ${esc(bad)}.</div>` : ''}</div><button type="button" class="btn sm${open ? ' primary' : ''}" data-act="ft.brOpen" data-id="${r.id}">${open ? 'Done' : 'Edit'}</button></div>
    ${open ? `<div class="fb-go-body"><div class="small muted" style="margin-bottom:6px">If</div>${(r.when || []).map((c, j) => (j ? `<div class="ft-and"><select class="inp" data-fb="${P}any" aria-label="And or or">${opts([['', 'and'], ['1', 'or']], r.any ? '1' : '')}</select></div>` : '') + fbCondRow('branches', i, c, j)).join('')}
      <div class="row" style="margin-top:8px"><button type="button" class="btn sm" data-act="ft.cond" data-i="${i}">${n ? 'Add another' : 'Choose an answer'}</button>${n > 2 ? `<span class="small muted">${r.any ? 'Any one of these is enough.' : 'All of these must be true.'}</span>` : ''}</div>
      <div class="fgrid" style="margin-top:12px">${fbSel('Then', P + 'then', FT_THENS, r.then || 'show')}${r.then === 'end' ? `<label class="field"><span>Which ending</span><select data-chg="ft.brEnd" data-i="${i}">${opts([['', 'Choose']].concat((FB.ends || []).map(e => [e.id, e.name || 'Ending']), [['__new', '+ New ending']]), r.end || '')}</select></label>` : fbSel('Which question', P + 'q', [['', 'Choose']].concat(ftTargets()), r.q || '')}</div>
      ${r.then === 'show' ? '<p class="small muted" style="margin-top:8px">It stays hidden for everyone else. With several rules for one question, any match shows it.</p>' : ''}<p class="small fb-go-miss ft-bad">${bad ? `It ${esc(bad)}.` : ''}</p>
      <div class="row" style="margin-top:10px">${i && same > 1 ? `<button type="button" class="btn sm ghost" data-act="ft.brUp" data-i="${i}">Move up</button>` : ''}<button type="button" class="btn sm ghost" data-act="ft.brCopy" data-i="${i}">Make a copy</button><button type="button" class="btn sm ghost" data-act="ft.brDel" data-i="${i}">Remove</button></div></div>` : ''}</div>`;
}
const ftOffNote = () => ftSteps() || !(FB.branches || []).length && !(FB.ends || []).length ? '' : '<div class="note small" id="ft-off" style="margin-bottom:10px"><span><b>This form shows its questions all together</b>, so these rules and endings are not used.</span><button type="button" class="btn sm" data-act="fb.flow" data-v="steps">Make it conversational</button></div>';
function ftLogicBody() {
  const l = FB.branches || [];
  return `${ftOffNote()}<p class="small" style="margin-bottom:10px">Show, skip or jump to a question, or go to an ending, based on answers or calculated numbers.</p>${l.map(ftRule).join('')}<div class="row" style="margin-top:10px"><button type="button" class="btn sm" data-act="ft.brAdd" id="ft-br-add">Add a rule</button></div>${l.length > 1 ? '<p class="small muted" style="margin-top:10px">Checked from the top. For jumps and endings, the first match is used.</p>' : ''}`;
}
// Typing the answer of a rule updates its sentence and its warning in place.
document.addEventListener('input', e => { const el = e.target.closest && e.target.closest('[data-fb^="branches."]'), card = el && el.closest('.ft-rule'); if (!card || !FB || el.tagName === 'SELECT') return; const r = (FB.branches || []).find(x => x.id === card.dataset.br); if (!r) return; const bad = ftWrong(r), say = card.querySelector('.fb-go-head .small'), w = card.querySelector('.ft-bad'); say.innerHTML = `If ${fbCondText(r)}, ${ftThenText(r)}`; if (w) { w.textContent = bad ? `It ${bad}.` : ''; } });
// On a question: the rules that touch it, and the three ways to start one from here.
function ftLogicOne(fl, i) {
  const l = (FB.branches || []).map((r, k) => [r, k]).filter(([r]) => (r.then !== 'end' && r.q === fl.id) || (r.when || []).some(c => c && c.f === fl.id)), where = cfWhere(FB), first = where(fl.id) <= 0, b = (k, t) => `<button type="button" class="btn sm" data-act="ft.brAdd" data-q="${fl.id}" data-k="${k}">${t}</button>`;
  return `<div id="ft-one">${l.map(([r, k]) => ftRule(r, k)).join('')}<div class="ft-starts">${first ? '' : b('show', 'Only show this if…') + b('skip', 'Skip this if…')}${fl.type === 'statement' ? '' : b('jump', 'Jump ahead on an answer') + b('end', 'End on an answer')}</div></div>`;
}
ACT['ft.brAdd'] = d => {
  FB.branches = FB.branches || []; if (FB.branches.length >= 60) return toast('A form can have up to 60 rules.', 'bad'); const at = d.q && ftTargets().findIndex(x => x[0] === d.q), prev = d.q && at > 0 ? ftTargets().slice(0, at).map(x => FB.fields.find(f => f.id === x[0])).filter(f => f.type !== 'statement').pop() : null;
  const k = d.k || 'show', r = { id: uid('br'), any: '', then: k, q: k === 'show' || k === 'skip' ? d.q || '' : '', end: k === 'end' && (FB.ends || []).length === 1 ? FB.ends[0].id : '', when: [{ f: k === 'jump' || k === 'end' ? d.q || '' : prev ? prev.id : '', op: 'is', v: '' }] }; FB.branches.push(r); FBX.brOpen = r.id; fbTouch(); render(); const el = document.querySelector(`[data-br="${r.id}"]`); if (el) el.scrollIntoView({ block: 'nearest' });
};
ACT['ft.brOpen'] = d => { FBX.brOpen = FBX.brOpen === d.id ? '' : d.id; render(); };
ACT['ft.brDel'] = d => { FB.branches.splice(Number(d.i), 1); FBX.brOpen = ''; fbTouch(); render(); };
ACT['ft.brCopy'] = d => { if (FB.branches.length >= 60) return toast('A form can have up to 60 rules.', 'bad'); const c = clone(FB.branches[Number(d.i)]); c.id = uid('br'); FB.branches.splice(Number(d.i) + 1, 0, c); FBX.brOpen = c.id; fbTouch(); render(); };
ACT['ft.brUp'] = d => { const i = Number(d.i); if (i < 1) return; FB.branches.splice(i - 1, 0, FB.branches.splice(i, 1)[0]); fbTouch(); render(); };
ACT['ft.cond'] = d => { const r = FB.branches[Number(d.i)]; r.when = r.when || []; if (r.when.length >= 8) return toast('One rule can look at up to 8 answers.', 'bad'); r.when.push({ f: '', op: 'is', v: '' }); fbTouch(); render(); };
ACT['ft.condDel'] = d => { FB.branches[Number(d.i)].when.splice(Number(d.j), 1); fbTouch(); render(); };
CHG['ft.brEnd'] = (v, d) => { const r = FB.branches[Number(d.i)]; r.end = v === '__new' ? ftEndNew().id : v; fbTouch(); render(); };

/* ---------- endings ---------- */
function ftEndNew() { FB.ends = FB.ends || []; const e = { id: uid('en'), name: 'Ending ' + (FB.ends.length + 1), title: 'Thank you', body: '', go: 'msg', url: '', tag: '' }; FB.ends.push(e); return e; }
const FT_GO = { msg: 'Shows a message', url: 'Goes to a page', cal: 'Shows a calendar' };
function ftEndPanel(e, i) {
  const P = `ends.${i}.`, mine = (FB.branches || []).map((r, k) => [r, k]).filter(x => x[0].then === 'end' && x[0].end === e.id), lead = FB.kind === 'lead', types = (S.settings.sessionTypes || []).filter(t => !t.off), c = e.cal = e.go === 'cal' ? e.cal || { with: types.length ? 'elevate' : 'calendly', typeId: types.length === 1 ? types[0].id : '', url: '', show: '' } : e.cal || {}, own = typeof calBooking === 'function' ? calBooking() : '';
  return `${ftOffNote()}<div class="fb-set" id="ft-end"><div class="fbt-kind">${fbIco('end')}<b>Ending</b></div>${fbIn('Name (only you see this)', P + 'name', e.name, { full: 1, attrs: 'maxlength="60" placeholder="Not a fit"' })}
    <div class="fgrid" style="margin-top:10px">${fbSel('What happens', P + 'go', [['msg', 'Show a message'], ['url', 'Send them to a web page'], ...(lead ? [['cal', 'Show a booking calendar']] : [])], e.go || 'msg', { full: 1 })}
    ${e.go === 'url' ? fbIn('The page', P + 'url', e.url, { full: 1, attrs: 'placeholder="https://yourwebsite.com/next-step"' }) : ''}
    ${e.go === 'cal' ? fbSel('Which calendar', P + 'cal.with', [['elevate', 'My Elevate scheduler'], ['calendly', 'Calendly']], c.with || 'elevate', { full: 1 }) + (c.with === 'calendly' ? fbIn('Calendly link', P + 'cal.url', c.url, { full: 1, attrs: `placeholder="${esc(own || 'https://calendly.com/you/call')}"`, help: own ? 'Leave empty to use the Calendly link from Integrations.' : '' }) : fbSel('Which kind of call', P + 'cal.typeId', [['', 'Choose one']].concat(types.map(t => [t.id, t.name])), c.typeId || '', { full: 1 })) + fbSel('How the calendar shows', P + 'cal.show', [['', 'In place of the form'], ['over', 'In a window over the page']], c.show || '', { full: 1 }) : ''}
    ${ftText(e.go === 'cal' ? 'Heading after they book' : 'Heading', P + 'title', e.title, { attrs: 'maxlength="300"' })}${ftText(e.go === 'url' ? 'Message before they go (optional)' : e.go === 'cal' ? 'Message after they book' : 'Message', P + 'body', e.body, { multi: true, h: 90, attrs: 'maxlength="3000"', help: e.go === 'url' ? 'With a heading or a message, it shows for 4 seconds, then they are sent on. Leave both empty to send them right away.' : 'A web address becomes a link by itself. For words that link, type [your words](https://address).' })}
    ${lead ? fbIn('Tag them (optional)', P + 'tag', e.tag, { full: 1, attrs: 'maxlength="40" placeholder="Follow up later"', help: 'The tag goes on the person, so you can find them or start a workflow.' }) : ''}</div>
    <p class="small muted" style="margin-top:10px">Their answers are saved.</p><h4 style="margin:16px 0 6px">Who ends up here</h4>${mine.length ? mine.map(([r, k]) => ftRule(r, k)).join('') : '<p class="small muted">Nobody yet. Add a rule that leads here.</p>'}<div class="row" style="margin-top:8px"><button type="button" class="btn sm" data-act="ft.endRule" data-id="${e.id}">Add a rule</button></div>
    <div class="row fb-set-foot"><button type="button" class="btn sm" data-act="ft.endDup" data-i="${i}">Duplicate</button><button type="button" class="btn sm danger" data-act="ft.endDel" data-i="${i}">Delete</button></div></div>`;
}
ACT['ft.endAdd'] = () => { if ((FB.ends || []).length >= 20) return toast('A form can have up to 20 endings.', 'bad'); const e = ftEndNew(); fbTouch(); ACT['ft.endOpen']({ id: e.id }); const el = document.getElementById(`fb-ends-${FB.ends.length - 1}-name`); if (el && window.innerWidth > 980) { el.focus(); el.select(); } };
ACT['ft.endOpen'] = d => { FBX.tab = 'ending'; FBX.endId = d.id; FBX.sel = null; FBX.adding = false; FBX.view = 'build'; FBX.mode = 'edit'; render(); fbToSide(); };
ACT['ft.endDup'] = d => { if (FB.ends.length >= 20) return toast('A form can have up to 20 endings.', 'bad'); const c = clone(FB.ends[Number(d.i)]); c.id = uid('en'); c.name = (c.name || 'Ending') + ' copy'; FB.ends.push(c); fbTouch(); ACT['ft.endOpen']({ id: c.id }); };
ACT['ft.endDel'] = d => { const e = FB.ends.splice(Number(d.i), 1)[0], n = (FB.branches || []).length; FB.branches = (FB.branches || []).filter(r => !(r.then === 'end' && r.end === e.id)); FBX.tab = 'after'; FBX.endId = ''; fbTouch(); if (n !== FB.branches.length) toast('The rules that led there were removed too.'); render(); };
ACT['ft.endRule'] = d => { ACT['ft.brAdd']({ k: 'end' }); const r = FB.branches[FB.branches.length - 1]; r.end = d.id; render(); };
ACT['ft.logic'] = () => { FBX.tab = 'logic'; FBX.sel = null; FBX.view = 'build'; render(); fbToSide(); };
// The left side, under the questions: what is worked out, and the rules.
function ftLeft() {
  const calcs = ftCalcs(), on = FBX.tab === 'fields', n = (FB.branches || []).length; if (!ftSteps() && !calcs.length && !n && !(FB.ends || []).length) return '';
  return `<div class="fbt-lh" style="margin-top:14px"><b>Logic and math</b></div><button type="button" class="fbt-end${FBX.tab === 'logic' ? ' on' : ''}" data-act="ft.logic" id="ft-logic">${fbIco('logic')}<span class="grow"><b>Logic</b><small>${n ? n + (n === 1 ? ' rule' : ' rules') : 'Show, skip, jump or end'}</small></span></button>
    ${calcs.map(f => `<button type="button" class="fbt-end${on && FBX.sel === f.id ? ' on' : ''}" data-act="fb.sel" data-id="${f.id}">${fbIco('calc')}<span class="grow"><b>${esc(f.label || 'Calculated number')}</b><small>Calculated number</small></span></button>`).join('')}
    <button type="button" class="fbt-end ft-add" data-act="ft.calcAdd" id="ft-calc-add"><span class="fbt-ico c-gray" aria-hidden="true"><i>+</i></span><span class="grow"><b>Add a calculated number</b></span></button>`;
}
function ftLeftEnds() {
  const l = FB.ends || []; if (!ftSteps() && !l.length) return '';
  return `<div class="fbt-lh" style="margin-top:14px"><b>Other endings</b></div>${l.map(e => `<button type="button" class="fbt-end${FBX.tab === 'ending' && FBX.endId === e.id ? ' on' : ''}" data-act="ft.endOpen" data-id="${e.id}">${fbIco('end')}<span class="grow"><b>${esc(e.name || 'Ending')}</b><small>${FT_GO[e.go || 'msg']}</small></span></button>`).join('')}<button type="button" class="fbt-end ft-add" data-act="ft.endAdd" id="ft-end-add"><span class="fbt-ico c-gray" aria-hidden="true"><i>+</i></span><span class="grow"><b>Add an ending</b></span></button>`;
}

/* ---------- preview: what the form did with these answers ---------- */
function ftPath(w, done) {
  const box = document.getElementById('ft-path'); if (!box) return; const a = w.a, calcs = ftCalcs(), B = FB.branches || [], row = (k, v) => `<div class="ft-kv"><span>${k}</span><b>${v}</b></div>`, qs = w.seen.flatMap(i => w.G[i].g).filter(fl => a[fl.id] != null && !CF_LAYOUT.includes(fl.type));
  box.innerHTML = `<h3>This test</h3>${qs.length ? qs.map(fl => { const n = ['select', 'radio', 'checks', 'checkbox'].includes(fl.type) ? cfNum(fl, a[fl.id]) : null; return row(esc(cfSaid(fl.label, FB, a)), esc(a[fl.id]) + (n == null ? '' : ` <i>(${n.toLocaleString('en-US')})</i>`)); }).join('') : '<p class="small muted">Answer a question and it shows here, with the math and the rules it used.</p>'}
    ${calcs.length ? `<h4>Calculated</h4>${calcs.map(fl => row(esc(fl.label || 'Calculated number'), a[fl.id] == null ? '<i>Not yet</i>' : esc(a[fl.id]))).join('')}` : ''}
    ${w.hits.length ? `<h4>Rules used</h4>${[...new Set(w.hits)].map(id => B.find(r => r.id === id)).filter(Boolean).map(r => `<p class="small">If ${fbCondText(r)}, ${ftThenText(r)}</p>`).join('')}` : ''}
    ${done ? `<h4>Ending</h4><p class="small" id="ft-path-end"><b>${w.end ? esc(w.end.name || 'Ending') : w.gone ? 'Ended early, nothing is sent' : 'The usual thank-you'}</b>${w.end && w.end.go === 'url' ? '. Goes to ' + esc(fbShort(w.end.url) || 'a page you choose') : ''}${w.end && w.end.tag ? '. Tagged “' + esc(w.end.tag) + '”' : ''}</p>` : ''}`;
}

/* ---------- checks before saving ---------- */
function ftProblems() {
  const out = [], where = cfWhere(FB), on = ftSteps();
  ftCalcs().forEach(fl => { const nm = '"' + (fl.label || 'Calculated number') + '"', parts = (fl.calc || {}).parts || [], at = FB.fields.indexOf(fl); if (!String(fl.label || '').trim()) out.push('Give each calculated number a name.'); if (!parts.length || parts.some(x => x.k !== 'n' && !x.f)) out.push(`${nm} has a step with nothing chosen.`); else if (parts.some(x => x.k === 'n' && (x.n === '' || x.n == null))) out.push(`${nm} has an empty number.`); else if (parts.some(x => x.k !== 'n' && !FB.fields.some(f => f.id === x.f))) out.push(`${nm} uses a question that was removed.`); else if (parts.some(x => { const f = x.k !== 'n' && FB.fields.find(y => y.id === x.f); return f && f.type === 'calc' && FB.fields.indexOf(f) > at; })) out.push(`${nm} uses a number that is worked out after it.`); else if (parts.some(x => { const f = x.k !== 'n' && FB.fields.find(y => y.id === x.f); return f && f.type !== 'hidden' && !formHasNum(f); })) out.push(`${nm} uses a question whose choices have no numbers.`); });
  const look = (t, path, nm) => { if (!cfHasTok(t)) return; const ok = new Set(ftSources(path).map(x => x[0].replace(/[{}]|:first/g, ''))); String(t).replace(CF_TOK, (m, id) => { if (!FB.fields.some(f => f.id === id)) out.push(`${nm} uses an answer that was removed.`); else if (!ok.has(id)) out.push(`${nm} uses the answer to "${ftName(id)}", which comes later.`); return m; }); };
  FB.fields.forEach((fl, i) => ['label', 'text', 'help', 'placeholder', 'btn'].forEach(k => look(fl[k], `fields.${i}.${k}`, '"' + (cfSaid(fl.label, FB) || fbTypeName(fl.type)).slice(0, 50) + '"')));
  if (!on) return out;
  (FB.branches || []).forEach((r, i) => { const bad = ftWrong(r); if (bad) out.push(`Logic rule ${i + 1} ${bad}.`); });
  (FB.ends || []).forEach(e => { const nm = 'The ending "' + (e.name || 'Ending') + '"', c = e.cal || {}; look(e.title, 'ends', nm); look(e.body, 'ends', nm); if (e.go === 'url' && !/^https:\/\//i.test(e.url || '')) out.push(nm + ' needs a page that starts with https://'); if (e.go === 'cal' && c.with !== 'calendly' && !(S.settings.sessionTypes || []).some(t => t.id === c.typeId && !t.off)) out.push(nm + ' needs a kind of call for its calendar.'); if (e.go === 'cal' && c.with === 'calendly' && !(c.url ? calLinkOk(String(c.url).trim()) : calBooking())) out.push(nm + ' needs a Calendly link like https://calendly.com/you/call'); });
  return out;
}
function ftClean(f) {
  f.ends = (f.ends || []).map(e => { const x = Object.assign({}, e, { url: e.go === 'url' ? cfUrl(e.url) : '', tag: String(e.tag || '').trim() }); if (x.go !== 'cal') delete x.cal; else x.cal = { with: (x.cal || {}).with === 'calendly' ? 'calendly' : 'elevate', typeId: (x.cal || {}).typeId || '', url: String((x.cal || {}).url || '').trim(), show: (x.cal || {}).show || '' }; return x; });
  if (!f.ends.length) delete f.ends; if (!(f.branches || []).length) delete f.branches; f.fields.forEach(fl => { if (!fl.num) { delete fl.num; delete fl.vals; } if (!fl.money || !CF_CHOICE.includes(fl.type)) { delete fl.money; delete fl.curs; } });
}
