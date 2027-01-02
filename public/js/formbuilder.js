'use strict';
/* Forms list and the form builder. The builder edits a copy (FB) and only writes it back when the studio presses Save.
   The preview on the right is the real renderer from forms.js inside its own box, so what you see is what clients get.
   Text on it can be typed into, fields can be dragged, and the Flow map shows where each answer leads. */

const FIELD_MAPS = [['', 'Do not copy anywhere'], ['contact.name', 'Contact name'], ['contact.partnerName', "Partner's name"], ['contact.email', 'Contact email'], ['contact.phone', 'Contact phone'], ['contact.address', 'Mailing address'], ['project.eventDate', 'Event date'], ['project.venue', 'Location'], ['project.services', 'Services wanted'], ['project.budget', 'Budget'], ['project.source', 'Lead source'], ['project.referrer', 'Who referred them'], ['project.notes', 'Project notes']];
/* Which sections a group opens. The left side has no tabs: every setting is in one list of sections that fold open. */
const FB_GROUPS = { fields: ['General', 'Add a field', 'Fields'], design: ['Match my website', 'Colors', 'Submit button'], after: ['Calendar', 'After someone submits', 'Skip ahead or end the form early', 'Send an event to Meta', 'Spam protection', 'Ad tracking', 'Custom code'], share: ['Share'] };
let FB = null, FBX = { sel: null, dirty: false, open: {}, view: 'build', mode: 'edit', step: 0 };
const cfLook = () => clientLook() || 'prism';   // a form follows the client pages, not the CRM
const fbTypeName = t => (CF_TYPES.find(x => x[0] === t) || [t, t])[1];

/* ---------- list ---------- */
VIEWS.forms = () => `<div class="page-head"><div><h1>Forms</h1><p>Build any form and call it what you like. It can bring new leads into your pipeline, or collect answers from people you already work with.</p></div><div class="row"><button class="btn" data-act="cfi.open" id="form-mine">Use the form on my website</button>${HOSTED && ME.user && ME.user.role === 'owner' ? '<button class="btn" data-act="mlf.open" id="form-meta">Meta lead forms</button>' : ''}<button class="btn primary" data-act="form.new" id="form-new">New form</button></div></div>
  ${typeof draftStrip === 'function' ? draftStrip('form') : ''}<div class="stack tight" style="max-width:860px">${S.forms.map(f => { const n = S.formSends.filter(x => x.formId === f.id && x.status === 'submitted' && !x.list).length + (Number(f.listN) || 0), q = f.fields.filter(x => !CF_LAYOUT.includes(x.type) && x.type !== 'hidden').length, url = HOSTED && f.kind === 'lead' && f.token ? PORTAL_BASE + '/f/' + f.token : '';
    return `<div class="card frow" data-form-row="${f.id}"><div class="grow"><b>${esc(f.name)}</b><div class="small muted">${formListOnly(f) ? 'Adds people to your email list' : f.kind === 'lead' ? 'Adds new leads' : 'For people you already work with'} · ${q} question${q === 1 ? '' : 's'} · ${n} response${n === 1 ? '' : 's'}</div></div>${url ? `<button class="btn sm ghost" data-act="copy" data-text="${esc(url)}">Copy link</button><a class="btn sm ghost" href="${esc(url)}" target="_blank" rel="noopener">Open</a>` : f.kind === 'lead' ? `<button class="btn sm ghost" data-act="form.public" data-id="${f.id}">Test</button>` : ''}${f.kind === 'lead' && f.token && HOSTED ? `<button class="btn sm ghost" data-act="form.results" data-id="${f.id}">Results</button>` : ''}<button class="btn sm" data-act="form.edit" data-id="${f.id}">Edit</button></div>`; }).join('')}</div>
  ${HOSTED ? '' : '<div class="note" style="margin-top:14px">This preview runs inside Claude, so a form has no public link here. In the Cloudflare version every form that adds leads gets a share link and a code snippet to embed it on your website.</div>'}`;
// A new inquiry form starts from one of three ready forms, so nobody faces an empty page.
// A new form starts from a ready one, so nobody faces an empty page. Which ones are offered first depends on the kind of business;
// the name is only a starting point and can be changed to anything.
const FORM_STARTS = [['contact', 'lead', 'Contact form', 'Name, email, phone and a message. The simplest way for someone to reach you.'], ['apply', 'lead', 'Application', 'Contact details and a few questions, so you know who is a fit before you talk.'],
  ['simple', 'lead', 'Event inquiry', 'Name, email, event date and a message.'], ['detailed', 'lead', 'Detailed event inquiry', 'Adds partner, phone, location, what they want, budget and how they found you.'],
  ['call', 'lead', 'Form with a call booking', 'A short form, then your calendar so they can book a call right away.'], ['q', 'questionnaire', 'Questionnaire', 'Questions for someone you already work with. You send it from their page.'], ['blank', 'lead', 'Blank form', 'Just a name and an email. Build the rest yourself.']];
const formStartsNow = () => { const wed = S.settings.studio.kind !== 'other', order = wed ? ['simple', 'detailed', 'contact', 'call', 'apply', 'q', 'blank'] : ['contact', 'apply', 'call', 'q', 'blank']; return order.map(k => FORM_STARTS.find(x => x[0] === k)); };
function formStart(kind, k) {
  const F = (label, type, map, required, options) => ({ id: uid('fl'), label, type, map: map || '', required: !!required, options: options || [] });
  if (kind !== 'lead') return { fields: [F('Your answer', 'textarea')] };
  const simple = [F('Your name', 'text', 'contact.name', 1), F('Email', 'email', 'contact.email', 1), F('Event date', 'date', 'project.eventDate'), F('Tell us about your plans', 'textarea', 'project.notes')];
  const contact = [F('Your name', 'text', 'contact.name', 1), F('Email', 'email', 'contact.email', 1), F('Phone', 'phone', 'contact.phone'), F('How can we help?', 'textarea', 'project.notes')];
  if (k === 'contact') return { fields: contact }; if (k === 'blank') return { fields: contact.slice(0, 2) };
  if (k === 'apply') return { fields: contact.slice(0, 3).concat([F('What are you looking for help with?', 'textarea', 'project.notes', 1), F('When would you want to start?', 'radio', '', 1, ['Right away', 'Within a month', 'In a few months', 'Just looking'])]) };
  if (k === 'detailed') return { fields: [F('Your name', 'text', 'contact.name', 1), F("Partner's name (if any)", 'text', 'contact.partnerName'), F('Email', 'email', 'contact.email', 1), F('Phone', 'phone', 'contact.phone'), F('Event date', 'date', 'project.eventDate'), F('Venue or location', 'text', 'project.venue'), F('What are you looking for?', 'radio', 'project.services', 1, ['Photography', 'Videography', 'Photo + video (both)']), F('Budget', 'select', 'project.budget', 0, ['Under $3,000', '$3,000 to $5,000', '$5,000 to $8,000', '$8,000+']), F('How did you hear about us?', 'select', 'project.source', 0, ['Instagram', 'Google', 'Referral', 'The Knot', 'Venue referral', 'Other']), F('Tell us about your day', 'textarea', 'project.notes')] };
  if (k === 'call') { const t = (S.settings.sessionTypes || []).find(x => !x.off); return { fields: S.settings.studio.kind === 'other' ? contact : simple, booking: { when: 'after', with: t ? 'elevate' : 'calendly', typeId: t ? t.id : '', url: '' } }; }
  return { fields: simple };
}
ACT['form.new'] = d => {
  if (!d.k) return openModal('New form', `<p class="small muted" style="margin-bottom:12px">Pick the closest one. You can rename it and change every question afterwards.</p><label class="check" style="margin-bottom:14px"><input type="checkbox" id="fn-early" checked><span><b>Save people who start but never finish</b><span class="small muted" style="display:block">On forms that bring in leads. Once they give an email or phone number they are in your pipeline, tagged, so you can follow up. </span></span></label><div class="stack tight">${formStartsNow().map(([k, kind, name, about]) => `<button type="button" class="card frow form-start" data-act="form.new" data-kind="${kind}" data-k="${k}"><span class="grow"><b>${name}</b><span class="small muted" style="display:block">${about}</span></span><span class="btn sm">Use this</span></button>`).join('')}</div>`, { noFocus: true });
  const keepEarly = (document.getElementById('fn-early') || { checked: true }).checked;
  const st = formStart(d.kind, d.k), f = Object.assign({ id: uid('fm'), kind: d.kind, name: (FORM_STARTS.find(x => x[0] === d.k) || [0, 0, d.kind === 'lead' ? 'New form' : 'Questionnaire'])[2], intro: '', thanks: 'Thank you!', thanksBody: '', redirect: '', css: '', code: '', style: {} }, st); if (d.kind === 'lead') { f.flow = 'steps'; f.style = Object.assign({ open: true }, f.style); if (keepEarly) f.early = true; }   // new forms ask one question at a time; the switch is above the form
  if (S.forms.some(x => x.name === f.name)) { let n = 2; while (S.forms.some(x => x.name === f.name + ' ' + n)) n++; f.name += ' ' + n; }
  closeModal(); S.forms.push(f); commit(); fbOpen(f.id);
};
function fbOpen(id) { const f = S.forms.find(x => x.id === id); if (!f) return go('forms'); FB = clone(f); FB.style = FB.style || {}; FB.fields = FB.fields || []; FB.booking = FB.booking || {}; FB.list = FB.list || {}; FB.metaRules = FB.metaRules || []; FB.rules = FB.rules || []; FB.fits = FB.fits || []; FB.spam = Object.assign({ dup: true, check: true }, FB.spam || {}); FBX = { sel: null, dirty: false, open: {}, view: 'build', mode: 'edit', step: 0 }; go('form-edit'); }
ACT['form.edit'] = d => fbOpen(d.id);
ACT['form.results'] = d => { fbOpen(d.id); if (FB) { FBX.view = 'stats'; fbStatsLoad(true); render(); } };

/* ---------- builder ---------- */
const fbIn = (label, path, val, o = {}) => `<label class="field ${o.full ? 'full' : ''}"><span>${esc(label)}</span><input data-fb="${path}" id="fb-${path.replace(/\./g, '-')}" type="${o.type || 'text'}" value="${esc(val == null ? '' : val)}" ${o.attrs || ''}>${o.help ? `<small>${esc(o.help)}</small>` : ''}</label>`;
const fbArea = (label, path, val, o = {}) => `<label class="field full"><span>${esc(label)}</span><textarea data-fb="${path}" id="fb-${path.replace(/\./g, '-')}" style="min-height:${o.h || 80}px${o.mono ? ';font:12.5px/1.45 ui-monospace,monospace' : ''}" ${o.attrs || ''}>${esc(val == null ? '' : val)}</textarea>${o.help ? `<small>${esc(o.help)}</small>` : ''}</label>`;
const fbSel = (label, path, list, val, o = {}) => `<label class="field ${o.full ? 'full' : ''}"><span>${esc(label)}</span><select data-fb="${path}" id="fb-${path.replace(/\./g, '-')}">${opts(list, val)}</select></label>`;
const fbChk = (label, path, on) => `<label class="check"><input type="checkbox" data-fb="${path}" id="fb-${path.replace(/\./g, '-')}" ${on ? 'checked' : ''}><span>${esc(label)}</span></label>`;
/* A colour: the swatch shows the colour in use. "Default" appears once the studio has changed it, and puts the theme's back. */
function fbColor(label, key) {
  const own = FB.style[key], cur = cfStyle(FB, cfLook())[key], hex = /^#[0-9a-f]{6}$/i.test(cur) ? cur : '#000000';
  return `<div class="fb-color"><input type="color" data-fb="style.${key}" id="fb-style-${key}" value="${esc(hex)}" aria-label="${esc(label)}"><span>${esc(label)}</span>${own ? `<button type="button" class="btn sm ghost" data-act="fb.unset" data-k="${key}">Default</button>` : ''}</div>`;
}
// Logic on a choice question: "if the answer is X, end the form or jump to a page".
function fbLogic(fl, i) {
  if (!['select', 'radio', 'checks', 'checkbox'].includes(fl.type)) return ''; const choices = fl.type === 'checkbox' ? ['Yes'] : (fl.options || []), pages = cfPages(FB).length, rules = fl.logic || [];
  const thens = [['end', 'End the form here (nothing is sent)'], ['endurl', 'End the form (nothing is sent) and send them to a page'], ['url', 'After they submit, send them to a page'], ['meta', 'After they submit, send an event to Meta']].concat(Array.from({ length: pages }, (x, n) => [String(n + 1), 'Go to page ' + (n + 1)]).slice(1));
  return `<div class="fb-logic">${rules.map((r, j) => `<div class="row nowrap" style="margin-top:6px;align-items:flex-end">${fbSel('If the answer is', `fields.${i}.logic.${j}.is`, [['', 'Choose']].concat(choices.map(c => [c, c])), r.is || '')}${fbSel('then', `fields.${i}.logic.${j}.then`, thens, r.then || 'end')}<button type="button" class="btn sm ghost" data-act="fb.ruleRm" data-i="${i}" data-j="${j}" aria-label="Remove rule">✕</button></div>${r.then === 'url' || r.then === 'endurl' ? fbIn('Page to send them to', `fields.${i}.logic.${j}.url`, r.url || '', { attrs: 'placeholder="https://yourwebsite.com/next-step"' }) : r.then === 'meta' ? fbIn('Event name', `fields.${i}.logic.${j}.event`, r.event || '', { attrs: 'list="fb-mev" maxlength="50" placeholder="Qualified Lead"' }) : ''}`).join('')}
    <div class="row" style="margin-top:8px"><button type="button" class="btn sm" data-act="fb.ruleAdd" data-i="${i}">Add a rule</button>${pages < 2 ? '<span class="small muted">To send people to another page, add a "New page" field first.</span>' : ''}</div></div>`;
}
ACT['fb.ruleAdd'] = d => { const fl = FB.fields[Number(d.i)]; (fl.logic = fl.logic || []).push({ is: '', then: 'end' }); fbTouch(); render(); };
ACT['fb.ruleRm'] = d => { const fl = FB.fields[Number(d.i)]; fl.logic.splice(Number(d.j), 1); fbTouch(); render(); };
// What a question's answer is saved to, in plain words ("their email").
const fbMapName = m => { const x = fieldMapsNow().find(y => y[0] === m); return x && m ? x[1].replace(/^Your field: /, '').replace(/^Contact /, 'their ').replace(/^Partner's name$/, "their partner's name").toLowerCase() : ''; };
// Where an answer is kept on the lead: a standard field, one of the owner's own fields, or a new one named right here.
function fbSaveTo(fl, i) {
  const own = czFields().find(f => fl.map && fl.map.split('.')[1] === f.id) || null, making = FBX.newField === fl.id;
  const list = [['', 'Only keep it with their form answers']].concat(fieldMapsNow().slice(1).map(([k, l]) => [k, l.replace(/^Your field: /, '')]), [['__new', '+ New field of your own']]);
  return `<div class="fb-saveto"><label class="field full"><span>Save the answer to</span><select data-chg="fb.saveTo" data-i="${i}" id="fb-saveto-${i}">${opts(list, making ? '__new' : own ? own.on + '.' + own.id : (fl.map || ''))}</select></label>
    ${making ? `<div class="fb-newfield"><label class="field full"><span>Name of the new field</span><input id="fb-nf-name" maxlength="40" value="${esc(String(fl.label || '').replace(/[?:]\s*$/, '').slice(0, 40))}"></label>
      <label class="check"><input type="checkbox" id="fb-nf-card" checked><span>Show it on pipeline cards</span></label>
      <p class="small muted">It also shows on each lead's page. Rename or remove it later in Setup, Customize, Your own fields.</p>
      <div class="row" style="gap:8px"><button type="button" class="btn sm primary" data-act="fb.fieldNew" data-i="${i}">Create field</button><button type="button" class="btn sm ghost" data-act="fb.fieldCancel">Cancel</button></div></div>`
    : own ? `<label class="check"><input type="checkbox" data-chg="cz.pick" data-g="card" data-k="${own.id}" ${cardWant().includes(own.id) ? 'checked' : ''}><span>Show "${esc(own.label)}" on pipeline cards</span></label><p class="small muted">${own.on === 'contact' ? 'It is kept on the person, so every lead of theirs shows it.' : 'It shows on each lead\'s page.'}</p>`
    : fl.map ? '' : '<p class="small muted">Pick a field to see this answer on the lead\'s page and pipeline card.</p>'}</div>`;
}
CHG['fb.saveTo'] = (v, d) => { const fl = FB.fields[Number(d.i)]; if (!fl) return; if (v === '__new') { FBX.newField = fl.id; render(); const el = document.getElementById('fb-nf-name'); if (el) { el.focus(); el.select(); } return; } FBX.newField = null; fl.map = v; fbTouch(); render(); };
ACT['fb.fieldCancel'] = () => { FBX.newField = null; render(); };
ACT['fb.fieldNew'] = d => {
  const fl = FB.fields[Number(d.i)], el = document.getElementById('fb-nf-name'), card = document.getElementById('fb-nf-card'); if (!fl || !el) return;
  const label = el.value.trim().slice(0, 40); if (!label) return toast('Give the field a name.', 'bad');
  const c = czEdit(); c.fields = c.fields || [];
  let f = c.fields.find(x => x.label.toLowerCase() === label.toLowerCase());
  if (!f) { if (c.fields.length >= 30) return toast('That is the most fields you can add.', 'bad'); f = { id: 'cf_' + uid('').replace(/\W/g, ''), label, type: fl.type === 'date' ? 'date' : fl.type === 'number' ? 'number' : 'text', on: 'project', options: [] }; c.fields.push(f); }
  if (card && card.checked && !cardWant().includes(f.id)) c.card = { fields: cardWant().concat([f.id]), v2: true, size: (c.card || {}).size || '' };
  fl.map = f.on + '.' + f.id; FBX.newField = null; fbTouch(); commit(); toast('"' + label + '" is now a field on every lead');
};
// One question: what most people change is shown, and the rest waits under "More options".
function fbFieldSettings(fl, i) {
  const p = `fields.${i}.`, t = fl.type, q = !CF_LAYOUT.includes(t) && t !== 'hidden', choice = CF_CHOICE.includes(t);
  if (t === 'calc') return ftCalcPanel(fl, i);
  const sw = (label, k, on, note) => `<label class="check"><input type="checkbox" data-chg="fb.kind" data-i="${i}" data-k="${k}" ${on ? 'checked' : ''}><span>${label}${note ? ` <span class="muted">${note}</span>` : ''}</span></label>`;
  const main = `<div class="fgrid">
    ${t === 'divider' ? '<p class="small muted full">A thin line between two parts of the form.</p>' : t === 'pagebreak' ? '<p class="small muted full">Everything below this starts on a new page. People press Next to get there.</p>' : (['image', 'hidden', 'paragraph', 'file'].includes(t) ? fbIn : ftText)(t === 'hidden' ? 'Name (only you see this)' : t === 'heading' ? 'Heading' : t === 'statement' ? 'Headline (leave empty for none)' : t === 'image' ? 'Description of the image' : t === 'button' ? 'Words on the button' : t === 'paragraph' ? 'Name (only you see this)' : 'Question', p + 'label', fl.label, { full: 1 })}
    ${t === 'paragraph' || t === 'statement' ? ftText('Text', p + 'text', fl.text, { multi: true, h: 90 }) + '<p class="small muted full">A web address becomes a link by itself. For words that link, type [your words](https://address).</p>' : ''}
    ${t === 'button' ? fbIn('Where it goes', p + 'url', fl.url, { full: 1, attrs: 'placeholder="https://"', help: 'It opens in a new tab, so what they typed stays put.' }) : ''}
    ${t === 'file' ? fbSel('Biggest file', p + 'maxMB', [['0', 'Any size'], ['25', '25 MB'], ['100', '100 MB'], ['1000', '1 GB'], ['10000', '10 GB']], String(Number(fl.maxMB) || 0)) + `<p class="small muted full" id="fb-file-note">They can add several, of any kind. You find them on the person's page, under Documents and payments.${HOSTED ? ` Files over 10 MB need Cloudflare's file storage, the same as galleries. <button type="button" class="linkish" style="text-decoration:underline" data-act="go" data-to="delivery">Check mine</button>` : ''}</p>` : ''}
    ${t === 'statement' ? ftText('Button text', p + 'btn', fl.btn, { full: 1, attrs: 'maxlength="40" placeholder="Okay"', help: 'One question at a time: this message gets its own screen, and people press this button to go on. All together: the message just sits between the questions, with no button.' }) : ''}
    ${t === 'image' ? fbIn('Image address', p + 'src', fl.src, { full: 1, attrs: 'placeholder="https://"', help: 'Paste the web address of an image, starting with https://' }) : ''}
    ${t === 'hidden' ? fbIn('Read this from the page address', p + 'param', fl.param, { attrs: 'placeholder="utm_source"', help: 'For example utm_source reads ?utm_source=facebook' }) + fbIn('Value if it is missing', p + 'value', fl.value) + fbSel('Save it to', p + 'map', fieldMapsNow(), fl.map || '') : ''}
    ${choice ? fbArea('Choices, one per line', p + 'options', (fl.options || []).join('\n'), { h: 96 }) : ''}</div>
    ${choice || t === 'checkbox' ? ftVals(fl, p, t) + fbPrices(fl, p, t) : ''}${choice && !fl.priced ? fbMoney(fl, p, i) : ''}
    ${choice ? `<div class="stack tight" style="margin-top:10px">${sw('Let them pick more than one', 'multi', t === 'checks')}${t === 'checks' ? '' : sw('Show the choices as a dropdown list', 'drop', t === 'select', 'Good for long lists.')}</div>${t === 'select' ? '' : fbOptOne(fl, i)}` : ''}
    ${q ? `<div style="margin-top:10px">${fbChk(t === 'checkbox' ? 'They must tick this to send the form' : 'Required', p + 'required', fl.required)}</div>` : ''}
    ${t === 'date' ? `<div style="margin-top:10px">${fbChk('Open a calendar when they click a date box', 'pickDate', FB.pickDate)}<small class="muted" style="display:block;margin:4px 0 0 28px">For every date question on this form. They can still type the date.</small></div>` : ''}
    ${q && cfCols(FB) > 1 ? fbWidthRow(fl, i) : ''}
    ${q ? fbSaveTo(fl, i) : ''}`;
  const more = q ? `<div class="fgrid">${ftText('Help text under the question', p + 'help', fl.help, { full: 1 })}
    ${!['radio', 'checks', 'checkbox', 'date', 'file'].includes(t) ? fbIn(t === 'select' ? 'Text for the empty choice' : 'Example shown inside the box', p + 'placeholder', fl.placeholder, { full: 1 }) : ''}
    ${cfCols(FB) > 1 ? '' : fbSel('Width', p + 'width', [['full', 'Full width'], ['half', 'Half width']], fl.width === 'half' || fl.width === 'one' ? 'half' : 'full')}</div>` : '';
  const head = q ? `<label class="fbt-kind field">${fbIco(t)}<select data-fb="${p}type" id="fb-fields-${i}-type" aria-label="Kind of question">${opts(CF_TYPES.filter(x => x[2] === 'q').map(x => [x[0], x[1]]), t)}</select></label>` : `<div class="fbt-kind">${fbIco(t)}<b>${esc(fbTypeName(t))}</b></div>`, steps = FB.flow === 'steps', own = (fl.logic || []).length > 0, logic = q && (!steps || own) ? fbLogic(fl, i) : '', talk = (steps && (q || t === 'statement')) ? fbSec('Logic', ftLogicOne(fl, i), true, { key: 'Talk logic' }) : '';
  return `<div class="fb-set">${head}${main}${more ? fbSec('Help text and more', more, false, { key: 'More options' }) : ''}${talk}${logic ? fbSec(steps ? 'Older rules on this answer' : 'Skip or end on an answer', logic, (fl.logic || []).length > 0, { key: 'Logic' }) : ''}
    <div class="row fb-set-foot"><button type="button" class="btn sm" data-act="fb.dup" data-i="${i}">Duplicate</button><button type="button" class="btn sm danger" data-act="fb.rm" data-i="${i}">Delete</button></div></div>`;
}
// "Choice" is one kind of question with two switches. Underneath it is still a single choice, a multiple choice or a dropdown.
CHG['fb.kind'] = (v, d) => { const fl = FB.fields[Number(d.i)]; if (!fl) return; fl.type = d.k === 'multi' ? (v ? 'checks' : 'radio') : (v ? 'select' : 'radio'); fbTouch(); render(); };
ACT['fb.done'] = () => { FBX.sel = null; FBX.adding = false; render(); };
/* One section of the left side. It remembers whether it is open, so a redraw never folds it shut. */
// A price for each answer. The form adds them up, and the answers can become a draft proposal.
function fbPrices(fl, p, t) { const list = t === 'checkbox' ? ['When it is ticked'] : fl.options || []; if (fl.priced && !Array.isArray(fl.prices)) fl.prices = []; return `<div style="margin-top:10px">${fbChk('These answers have a price', p + 'priced', fl.priced)}${fl.priced ? `<div class="fb-prices">${list.map((o, j) => `<label><span>${esc(o)}</span><input type="number" min="0" step="0.01" inputmode="decimal" data-fb="${p}prices.${j}" value="${esc((fl.prices || [])[j] || '')}" placeholder="0" aria-label="Price of ${esc(o)}"></label>`).join('')}</div>${fbChk('Show the prices and a running total on the form', 'showPrices', FB.showPrices !== false)}<p class="small muted">Open the answers on the lead to turn them into a draft proposal with one press.</p>` : ''}</div>`; }
/* Price ranges in the visitor's own currency. fl.curs holds the words for each currency, in the order of the choices. They start as a rough, rounded
   conversion (curWords) and the owner changes what they like. The answer that is saved is always the choice as written above. */
const FB_CURS = ['USD', 'CAD', 'GBP', 'AUD', 'EUR'], fbCurName = c => { try { return new Intl.DisplayNames(['en'], { type: 'currency' }).of(c) || c; } catch (e) { return c; } };
const fbCurFill = (fl, c) => (fl.options || []).map(o => curWords(o, curNow(), c));
function fbMoney(fl, p, i) {
  const home = curNow(), on = Object.keys(fl.curs || {}), more = Object.keys(CUR_RATE).filter(c => c !== home && !on.includes(c)), live = (S.forms.find(f => f.id === FB.id) || {}).token, url = live && typeof PORTAL_BASE === 'string' && PORTAL_BASE && FB.kind === 'lead' ? PORTAL_BASE + '/f/' + live : '';
  const head = `<label class="check"><input type="checkbox" data-chg="fb.money" data-i="${i}" id="fb-money" ${fl.money ? 'checked' : ''}><span>Show prices in each visitor's own currency</span></label>`; if (!fl.money) return `<div style="margin-top:10px">${head}</div>`;
  return `<div style="margin-top:10px" id="fb-money-box">${head}<p class="small muted" style="margin:6px 0">Someone in London sees pounds, someone in Sydney sees Australian dollars. These are rough, rounded amounts, so check them. Everyone else sees your choices above, marked ${esc(home)}. Your answers and rules always use your choices above.</p>
    ${on.map(c => `<div class="fb-cur"><div class="row" style="justify-content:space-between"><b class="small">${esc(fbCurName(c))} (${esc(c)})</b><button type="button" class="btn sm ghost" data-act="fb.curRm" data-i="${i}" data-c="${esc(c)}" aria-label="Remove ${esc(fbCurName(c))}">Remove</button></div><div class="fb-prices fb-curs">${(fl.options || []).map((o, j) => `<label><span>${esc(o)}</span><input class="inp" type="text" maxlength="200" data-fb="${p}curs.${c}.${j}" value="${esc((fl.curs[c] || [])[j] || '')}" placeholder="${esc(o)}" aria-label="${esc(o)} in ${esc(c)}"></label>`).join('')}</div></div>`).join('')}
    ${more.length ? `<label class="field" style="margin-top:8px"><span>Add a currency</span><select data-chg="fb.curAdd" data-i="${i}" id="fb-cur-add">${opts([['', 'Choose one']].concat(more.map(c => [c, `${fbCurName(c)} (${c})`])), '')}</select></label>` : ''}
    ${url && on.length ? `<p class="small muted" style="margin-top:8px">Save, then see it in ${on.map(c => `<a href="${esc(url + '?cur=' + c)}" target="_blank" rel="noopener">${esc(c)}</a>`).join(', ')}.</p>` : ''}</div>`;
}
CHG['fb.money'] = (v, d) => { const fl = FB.fields[Number(d.i)]; if (!fl) return; if (v) { fl.money = true; if (!Object.keys(fl.curs || {}).length) { fl.curs = {}; FB_CURS.filter(c => c !== curNow() && CUR_RATE[curNow()]).forEach(c => { fl.curs[c] = fbCurFill(fl, c); }); } } else delete fl.money; fbTouch(); render(); };
CHG['fb.curAdd'] = (v, d) => { const fl = FB.fields[Number(d.i)]; if (!fl || !CUR_RATE[v]) return; (fl.curs = fl.curs || {})[v] = CUR_RATE[curNow()] ? fbCurFill(fl, v) : (fl.options || []).map(() => ''); fbTouch(); render(); };
ACT['fb.curRm'] = d => { const fl = FB.fields[Number(d.i)]; if (!fl || !fl.curs) return; delete fl.curs[d.c]; fbTouch(); render(); };
const fbSec = (title, body, open, o = {}) => `<details class="fb-sec" data-sec="${o.key || title}"${o.id ? ` id="${o.id}"` : ''} ${(FBX.open || {})[o.key || title] != null ? (FBX.open[o.key || title] ? 'open' : '') : open ? 'open' : ''}><summary>${title}${o.note ? `<span class="fbx-note">${o.note}</span>` : ''}</summary><div class="fb-sec-body">${body}</div></details>`;
/* Questions side by side. Set for the whole form here; one question can take more room (fbWidthRow). The drawing rules are cfCols and cfSpan in forms.js. */
function fbColsRow() {
  const n = cfCols(FB); return `<div class="fbx-cols" id="fb-cols"><span class="small">Columns</span><div class="seg fb-oseg" role="group" aria-label="Columns of questions">${[1, 2, 3].map(c => `<button type="button" class="${n === c ? 'on' : ''}" data-act="fb.cols" data-v="${c}" aria-pressed="${n === c}">${c}</button>`).join('')}</div></div>`;
}
ACT['fb.cols'] = d => {
  const n = Number(d.v), was = cfCols(FB); if (n > 1) { if (was === 1) FB.fields.forEach(f => { if (f.width === 'full') delete f.width; }); FB.style.qCols = n;   // "Full width" was simply the default with one column
    if (Number(FB.style.width) < (n === 3 ? 900 : 700)) delete FB.style.width; } else delete FB.style.qCols;
  fbTouch(); render();
};
function fbWidthRow(fl, i) {
  const cols = cfCols(FB), sp = cfSpan(fl, cols), b = (v, label, on) => `<button type="button" class="${on ? 'on' : ''}" data-act="fb.width" data-i="${i}" data-v="${v}" aria-pressed="${on}">${label}</button>`;
  return `<div class="fb-orow" id="fb-width"><span class="small">Width</span><div class="seg fb-oseg">${b('one', '1 column', sp === 1)}${cols === 3 ? b('two', '2 columns', sp === 2) : ''}${b('full', 'Full row', sp === cols)}</div></div>`;
}
ACT['fb.width'] = d => { const fl = FB.fields[Number(d.i)]; if (!fl) return; fl.width = d.v; fbTouch(); render(); };
// People who start and never finish: not kept, kept from a question the owner picks, or kept as soon as there is an email or phone number.
const fbPointQs = () => FB.fields.filter(f => !CF_LAYOUT.includes(f.type) && f.type !== 'hidden');
function fbKeep() {
  const how = !FB.early ? '' : FB.partAt ? 'point' : 'all', pt = cfPoint(FB), mail = fbPointQs().findIndex(f => ['email', 'phone', 'tel'].includes(f.type)), before = pt && (mail < 0 || fbPointQs().indexOf(pt) < mail);
  return `<div class="fgrid" style="margin-top:12px"><label class="field full"><span>People who start but do not finish</span><select data-chg="fb.keep" id="fb-keep">${opts([['', 'Do not save them'], ['point', 'Partial submit after a question I choose'], ['all', 'Save as soon as they give an email or phone']], how)}</select></label>
    ${how === 'point' ? `<label class="field full"><span>Partial submit after</span><select data-chg="fb.keepAt" id="fb-keep-at">${opts(fbPointQs().map(f => [f.id, f.label || fbTypeName(f.type)]), pt ? pt.id : '')}</select></label>` : ''}</div>
    ${before ? '<p class="small" style="color:var(--bad);margin-top:6px">Choose the email or phone question, or one after it. Nobody can be saved without one of those.</p>' : ''}
    ${how ? `<p class="small muted" style="margin-top:6px">${how === 'point' ? 'When they press Next on that question, everything so far goes to your pipeline by itself. They see nothing about it and carry on. Nothing is saved before that.' : 'They go to your pipeline the moment they give an email or phone number.'} Answers after that are added to the same lead, tagged "Started a form, not finished". The tag comes off when they send the form.</p>` : ''}`;
}
CHG['fb.keep'] = v => { if (v) FB.early = true; else delete FB.early; if (v === 'point') { const l = fbPointQs(), c = l.filter(f => ['email', 'phone', 'tel'].includes(f.type)).pop() || l[l.length - 1]; if (c) FB.partAt = c.id; } else delete FB.partAt; fbTouch(); render(); };
CHG['fb.keepAt'] = v => { FB.partAt = v; fbTouch(); render(); };
function fbGeneral() {
  const pls = S.settings.pipelines || [], lo = formListOnly(FB), tell = `<div style="margin-top:12px"><label class="check"><input type="checkbox" data-chg="fb.tell" id="fb-tell" ${FB.alert === false ? '' : 'checked'}><span>Tell me when someone sends this form</span></label><p class="small muted" style="margin:4px 0 0 28px">The email shows everything they answered.</p></div>`;
  if (FB.kind === 'lead') { const goes = `<label class="field full"><span>People who send this form go to</span><select data-chg="fb.goes" id="fb-goes">${opts([['', 'A pipeline, as a lead'], ['list', 'My email list only']], lo ? 'list' : '')}</select></label>`;
    if (lo) return `<div class="fgrid">${goes}${fbIn('Tag them', 'list.tag', (FB.list || {}).tag, { full: 1, attrs: `maxlength="40" placeholder="${esc(FB.name || 'Form name')}"`, help: 'Lets you email just these people, or start a sequence for them.' })}</div><p class="small muted" style="margin-top:8px">To email them by itself, use a sequence that starts with their tag. They do not show in your pipeline, unless you choose some of them below.</p>${fbFits()}${cfPages(FB).length > 1 || FB.flow === 'steps' ? `<div style="margin-top:12px"><label class="check"><input type="checkbox" data-chg="fb.keep" id="fb-keep-list" ${FB.early ? 'checked' : ''}><span>Add them as soon as they press Next after their email</span></label><p class="small muted" style="margin:4px 0 0 28px">They are on your list and get your emails even if they never finish the other questions. Events for Meta still wait until the whole form is sent.</p></div>` : ''}${tell}`;
    return `<div class="fgrid">${goes}</div>` + fbGeneralLead(pls) + tell; }
  return '';
}
/* "Put the best ones in a pipeline": FB.fits (listFit in engine.js). */
const fitStages = id => stagesOn().filter(s => s.only ? s.only === id : (() => { const pl = (S.settings.pipelines || []).find(x => x.id === id) || {}; return !(pl.stages || []).length || pl.stages.includes(s.id); })());
function fbFits() {
  const pls = S.settings.pipelines || [], saved = S.forms.find(f => f.id === FB.id), n = saved && !FBX.dirty ? listFitted(saved).length : 0; if (!pls.length) return '';
  return `<div style="margin-top:16px" id="fb-fits"><b class="small">Put the best ones in a pipeline</b><p class="small muted" style="margin:4px 0 0">Everyone still goes on your list. People whose answers match also get a card, so you can reach out. They get no automatic reply, and they are not counted as an inquiry.</p>
    ${(FB.fits || []).map((r, i) => `<div class="fb-rule"><div class="fgrid">${fbSel('Pipeline', `fits.${i}.pipe`, pls.map(x => [x.id, x.name]), r.pipe || '').replace('data-fb="', 'data-fit="1" data-fb="')}${fbSel('Stage', `fits.${i}.stage`, [['', 'The first stage']].concat(fitStages(r.pipe).map(s => [s.id, s.name])), r.stage || '')}${fbSel('Add a card when', `fits.${i}.any`, [['', 'Every line below is true'], ['1', 'Any line below is true']], r.any ? '1' : '')}</div>${(r.when || []).map((c, j) => fbCondRow('fits', i, c, j)).join('') || '<p class="small muted" style="margin-top:8px">No conditions: everyone who finishes the form gets a card.</p>'}<div class="row" style="margin-top:10px"><button type="button" class="btn sm" data-act="fb.ftCond" data-i="${i}">Add a condition</button><button type="button" class="btn sm ghost" data-act="fb.ftDel" data-i="${i}">Remove</button></div></div>`).join('')}
    <div class="row" style="margin-top:10px">${(FB.fits || []).length < 5 ? `<button type="button" class="btn sm" data-act="fb.ftAdd" id="fb-ft-add">${(FB.fits || []).length ? 'Add another pipeline' : 'Choose who gets a card'}</button>` : ''}${n ? `<button type="button" class="btn sm" data-act="fb.ftPast" id="fb-ft-past">Add ${n} ${n === 1 ? 'person' : 'people'} already on your list who fit${n === 1 ? 's' : ''}</button>` : ''}</div></div>`;
}
ACT['fb.ftAdd'] = () => { const pl = (S.settings.pipelines || [])[0]; if (!pl) return; const m = (FB.metaRules || []).find(r => (r.when || []).some(c => c.f)); FB.fits.push({ id: uid('ft'), pipe: pl.id, stage: '', any: m ? m.any || '' : '', when: m ? clone(m.when) : [{ f: '', op: 'is', v: '' }] }); fbTouch(); render(); };   // starts from who the form already tells Meta about
ACT['fb.ftDel'] = d => { FB.fits.splice(Number(d.i), 1); fbTouch(); render(); };
ACT['fb.ftCond'] = d => { const r = FB.fits[Number(d.i)]; if (!r) return; r.when = r.when || []; if (r.when.length < 10) r.when.push({ f: '', op: 'is', v: '' }); fbTouch(); render(); };
ACT['fb.ftCondDel'] = d => { const r = FB.fits[Number(d.i)]; if (!r) return; r.when.splice(Number(d.j), 1); fbTouch(); render(); };
ACT['fb.ftPast'] = () => { const f = S.forms.find(x => x.id === FB.id); if (!f) return; const l = listFitted(f); let n = 0; l.forEach(y => { if (listFit(f, y.answers)) n++; }); toast(n ? `${n} ${n === 1 ? 'person is' : 'people are'} in your pipeline now` : 'Nobody new to add'); commit(); };
CHG['fb.tell'] = v => { if (v) delete FB.alert; else FB.alert = false; fbTouch(); render(); };
CHG['fb.goes'] = v => { if (v === 'list') { FB.only = 'list'; FB.list = Object.assign({ tag: '' }, FB.list, { mode: (FB.list || {}).mode || 'all' }); } else delete FB.only; fbTouch(); render(); };
function fbGeneralLead(pls) {
  return `<div class="fgrid">${FB.kind === 'lead' ? fbSel('Pipeline the leads go to', 'pipe', [['', homePipe() ? 'Where new leads usually start (' + homePipe().name + ')' : 'Main']].concat(pls.map(x => [x.id, x.name])), pls.some(x => x.id === FB.pipe) ? FB.pipe : '') + fbIn('What your emails call these leads', 'alertAs', FB.alertAs, { attrs: `maxlength="60" placeholder="${esc(formLabel(Object.assign({}, FB, { alertAs: '' })))}"`, help: FB.known ? 'The subject says this, then their name. Leave it empty to use the form\'s name.' : 'The subject says "New ... lead" with this in the middle. Leave it empty to use the form\'s name.' }) : ''}</div>${FB.kind === 'lead' ? `<div style="margin-top:12px">${fbChk('This form is for people I already know', 'known', FB.known)}<p class="small muted" style="margin:4px 0 0 28px">For members, clients or vendors. Each one gets a card in the pipeline above. They are not counted as new leads, and your new lead emails do not start.</p></div>` + fbKeep() : ''}`;
}
/* ---------- match my website: read the studio's site and offer its colors, fonts and logo ---------- */
const BM = { url: '', busy: false, got: null, err: '' };
const bmLum = h => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4))); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const bmMix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) + (parseInt(b.slice(i, i + 2), 16) - parseInt(a.slice(i, i + 2), 16)) * t).toString(16).padStart(2, '0')).join('');
const bmFont = n => CF_FONTS.find(f => f.toLowerCase() === String(n || '').toLowerCase()) || '';
// target: "form" (this form only) or "brand" (the booking page, the client portal and the CRM).
function bmBox(target, bare) {
  if (!HOSTED || typeof api !== 'function') return '';
  const g = BM.got, sw = (c, l) => `<span class="bm-sw"><i style="background:${esc(c)}"></i>${esc(l)}</span>`, hf = g && bmFont(g.headFont), bf = g && bmFont(g.bodyFont), other = g && [g.headFont, g.bodyFont].filter((f, i, a) => f && !bmFont(f) && a.indexOf(f) === i);
  return `${bare ? '<div class="bm">' : '<div class="card bm"><div class="card-head"><h2>Match my website</h2></div>'}<p class="small muted" style="margin-bottom:10px">Reads your website and picks out its colors, fonts and logo. You see the result before anything changes.${target === 'brand' ? ' <button type="button" class="linkish" data-act="sw.open" id="bm-more" style="text-decoration:underline">Read my packages, prices and questions too</button>' : ''}</p>
    <div class="row nowrap"><input class="inp grow" id="bm-url" value="${esc(BM.url || S.settings.studio.website || '')}" placeholder="yourwebsite.com" aria-label="Your website address"><button type="button" class="btn" data-act="bm.read" data-target="${target}" ${BM.busy ? 'disabled' : ''}>${BM.busy ? 'Reading…' : 'Read my website'}</button></div>
    ${BM.err ? `<div class="note" id="bm-shot" style="margin-top:10px"><div><p class="small"><b>${esc(BM.err)}</b></p><p class="small" style="margin:4px 0 10px">Use a picture of your website instead. Open your home page, take a screenshot, and add it here. Elevate takes the colors from it. The picture stays on your device.</p><label class="btn sm primary"><input type="file" accept="image/*" hidden data-chg="bm.shot" id="bm-file">Add a screenshot</label></div></div>` : ''}
    ${g ? `<div class="bm-got"><div class="row" style="gap:14px;margin:12px 0 8px">${sw(g.bg, 'Background')}${sw(g.surface, 'Cards')}${sw(g.ink, 'Text')}${sw(g.accent, 'Buttons')}</div>
      <p class="small">${g.pic ? '' : hf || bf ? `Fonts: ${esc([hf && hf + ' (headings)', bf && bf + ' (text)'].filter(Boolean).join(', '))}.` : 'Fonts: keeping yours.'}${other && other.length ? ` Your site uses ${esc(other.join(' and '))}, which ${other.length === 1 ? 'is' : 'are'} not in the font list, so ${other.length === 1 ? 'that one stays' : 'those stay'} as now.` : ''}${g.pic ? ' A picture does not say which fonts or logo you use. Pick those below.' : g.logo ? ' A logo was found.' : ' No logo was found.'}</p>
      <div class="row" style="margin-top:10px"><button type="button" class="btn primary" data-act="bm.use" data-target="${target}">${target === 'form' ? 'Use on this form' : target === 'proposal' ? 'Use on this page' : 'Use these'}</button><button type="button" class="btn ghost" data-act="bm.clear">Not now</button></div></div>` : ''}</div>`;
}
ACT['bm.read'] = async d => {
  const el = document.getElementById('bm-url'); BM.url = el ? el.value.trim() : BM.url; if (!BM.url) return toast('Type your website address.', 'bad');
  BM.busy = true; BM.err = ''; BM.got = null; render();
  try { BM.got = await api('POST', '/api/brand/match', { url: BM.url }); } catch (e) { BM.err = e.message || 'That website could not be read.'; }
  BM.busy = false; render();
};
/* The colors of a website, taken from a screenshot in this browser. Only flat areas count (a pixel that matches its neighbours), so a photo on the
   page does not decide anything: backgrounds, bars, buttons and letters are flat, photos are not. */
function bmPicture(px, w, h) {
  const at = (x, y) => (y * w + x) * 4, flat = {}, any = {}, put = (m, k, i) => { const o = m[k] || (m[k] = { n: 0, r: 0, g: 0, b: 0 }); o.n++; o.r += px[i]; o.g += px[i + 1]; o.b += px[i + 2]; }, near = (i, j) => Math.abs(px[i] - px[j]) + Math.abs(px[i + 1] - px[j + 1]) + Math.abs(px[i + 2] - px[j + 2]) < 5;
  for (let y = 0; y < h - 2; y++) for (let x = 0; x < w - 2; x++) { const i = at(x, y), k = (px[i] >> 4) + ',' + (px[i + 1] >> 4) + ',' + (px[i + 2] >> 4); put(any, k, i); if (near(i, at(x + 2, y)) && near(i, at(x, y + 2)) && near(i, at(x + 1, y + 1))) put(flat, k, i); }
  const list = m => Object.values(m).map(o => ({ n: o.n, c: '#' + [o.r, o.g, o.b].map(v => Math.round(v / o.n).toString(16).padStart(2, '0')).join('') })).sort((a, b) => b.n - a.n), F = list(flat), A = list(any), min = w * h * 0.0015, con = (a, b) => { const x = bmLum(a), y = bmLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }, sat = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), mx = Math.max(...v); return mx ? (mx - Math.min(...v)) / mx : 0; };
  if (!F.length || F[0].n < min) return null; const big = F.filter(x => x.n >= min), light = big.find(x => bmLum(x.c) > 0.6), bg = (light && light.n > big[0].n * 0.12 ? light : big[0]).c;
  const ink = (A.find(x => con(x.c, bg) >= 9 && sat(x.c) < 0.6) || A.find(x => con(x.c, bg) >= 7) || { c: bmLum(bg) > 0.4 ? '#111111' : '#ffffff' }).c, accent = (big.find(x => x.c !== bg && sat(x.c) >= 0.2 && con(x.c, bg) >= 1.8) || big.find(x => x.c !== bg && con(x.c, bg) >= 3) || { c: ink }).c;
  return { bg, ink, accent, surface: bmLum(bg) > 0.4 ? bmMix(bg, '#ffffff', 0.6) : bmMix(bg, '#ffffff', 0.07), bodyFont: '', headFont: '', fonts: [], logo: '', pic: true };
}
async function bmShot(f) { try { const b = await createImageBitmap(f), k = Math.min(1, 900 / b.width), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.min(6000, Math.round(b.height * k)); const x = c.getContext('2d'); x.drawImage(b, 0, 0, c.width, Math.round(b.height * k)); return bmPicture(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height); } catch (e) { return null; } }
CHG['bm.shot'] = async (v, d, el) => { const f = el.files && el.files[0]; if (!f) return; const g = await bmShot(f); if (g) { BM.got = g; BM.err = ''; render(); } else toast('No colors could be read from that picture. Try a screenshot of a page with more plain background on it.', 'bad'); };
ACT['bm.clear'] = () => { BM.got = null; BM.err = ''; render(); };
ACT['bm.use'] = d => {
  const g = BM.got; if (!g || ![g.bg, g.ink, g.accent, g.surface].every(c => /^#[0-9a-f]{6}$/.test(c))) return; const hf = bmFont(g.headFont), bf = bmFont(g.bodyFont);
  if (d.target === 'proposal' && typeof PB !== 'undefined' && PB) {
    Object.assign(PB.page.style, { bg: g.bg, card: g.surface, ink: g.ink, accent: g.accent }); if (PP_FONTS.includes(g.headFont)) PB.page.style.headFont = g.headFont; if (PP_FONTS.includes(g.bodyFont)) PB.page.style.bodyFont = g.bodyFont; pbTouch(); toast('Applied to this page. Save it to keep it.');
  } else if (d.target === 'form' && FB) {
    Object.assign(FB.style, { pageBg: g.bg, formBg: g.surface, text: g.ink, label: g.ink, muted: bmMix(g.ink, g.surface, 0.35), fieldBg: g.surface, fieldBorder: bmMix(g.ink, g.surface, 0.72), fieldText: g.ink, accent: g.accent, btnBg: g.accent, btnText: bmLum(g.accent) > 0.4 ? '#111111' : '#ffffff' });
    if (hf) FB.style.headFont = hf; if (bf) FB.style.font = bf; if (g.logo && !FB.style.logo) FB.style.logo = g.logo; fbTouch(); toast('Applied to this form. Save the form to keep it.');
  } else {
    const b = czGroup('brand'); if (!brandSet(b) && b.forms == null) b.forms = 'on'; if (!b.accent && !b.bg && !b.ink) b.only = 'clients';   // a website's colors are for clients; the CRM keeps its own theme unless the owner ticks the box
    Object.assign(b, { accent: g.accent, bg: g.bg, surface: g.surface, ink: g.ink }); if (hf) b.headFont = hf; if (bf) b.font = bf; if (g.logo && !b.logo) b.logo = g.logo; toast(b.only === 'clients' ? 'Your client pages now use these. Your CRM keeps its own theme.' : 'Brand updated'); commit();
  }
  BM.got = null; render();
};
// One kind of text on the form: its font, its size, and bold, italic, underline. "bold" says whether that kind is bold until changed.
function fbText(title, k, fontKey, fonts, bold, lo, hi, note) {
  const s = FB.style, tg = (key, on, label, name, css) => `<button type="button" class="btn sm fbx-tg${on ? ' on' : ''}" data-act="fb.tg" data-k="${key}" data-on="${on ? 1 : ''}" aria-pressed="${on}" aria-label="${name}" title="${name}" style="${css}">${label}</button>`;
  return `<div class="fbx-text" id="fbx-text-${k}"><b>${title}</b>${note ? `<span class="small muted">${note}</span>` : ''}<div class="fbx-text-row"><select class="inp" data-fb="style.${fontKey}" id="fb-style-${fontKey}" aria-label="${title} font">${opts([['', 'Same as the form']].concat(fonts.slice(1)), s[fontKey] || '')}</select>
    <input class="inp" type="number" data-fb="style.${k}Size" id="fb-style-${k}Size" value="${esc(s[k + 'Size'] != null ? s[k + 'Size'] : '')}" min="${lo}" max="${hi}" placeholder="Size" aria-label="${title} size in pixels">
    <div class="fbx-tgs">${tg(k + 'Bold', s[k + 'Bold'] ? s[k + 'Bold'] === 'on' : bold, 'B', 'Bold', 'font-weight:800')}${tg(k + 'Italic', s[k + 'Italic'] === 'on', 'I', 'Italic', 'font-style:italic')}${tg(k + 'Under', s[k + 'Under'] === 'on', 'U', 'Underline', 'text-decoration:underline')}</div></div></div>`;
}
ACT['fb.tg'] = d => { FB.style[d.k] = d.on ? 'off' : 'on'; fbTouch(); render(); };
const fbPalStyle = x => ({ pageBg: x[2], formBg: x[3], text: x[4], label: x[4], muted: bmMix(x[4], x[3], 0.35), fieldBg: x[3], fieldBorder: bmMix(x[4], x[3], 0.72), fieldText: x[4], accent: x[5], btnBg: x[5], btnText: bmLum(x[5]) > 0.4 ? '#111111' : '#ffffff', ...(x[6] ? { headFont: x[6] } : {}), ...(x[7] ? { font: x[7] } : {}) });
const fbPalNow = () => (pals().find(x => { const s = fbPalStyle(x); return ['pageBg', 'formBg', 'text', 'btnBg'].every(k => FB.style[k] === s[k]); }) || [''])[0];
ACT['fb.pal'] = d => { const x = pals().find(y => y[0] === d.k), s = fbPalStyle(x); if (fbPalNow() === d.k) Object.keys(s).forEach(k => delete FB.style[k]); else Object.assign(FB.style, s); fbTouch(); render(); };
function fbDesignSecs() {
  const st = cfStyle(FB, cfLook()), fonts = [['', 'Theme font'], ['system', 'System font']].concat(myFontOpts(), CF_FONTS.map(f => [f, f])), bm = bmBox('form', true);
  const own = Object.keys(FB.style || {}).filter(k => k !== 'btnLabel' && k !== 'titleOn' && k !== 'showIntro' && k !== 'qCols' && k !== 'open' && FB.style[k] !== '' && FB.style[k] != null).length > 0 || !!FB.css, lookName = typeof lookOf === 'function' ? lookOf(cfLook()).name : '';
  return `<p class="small fb-look-now">${own ? 'This form has its own design changes.' : brandNow().forms === 'on' && brandSet(brandNow()) ? 'This form follows your brand. Change it once under Customize, Brand, and every form changes with it.' : `This form matches your client pages${lookName ? ' (' + esc(lookName) + ')' : ''}. Your CRM can stay dark while your forms are light: pick colors here for this form, or change every form under Setup, Customize, What clients see.`}</p>
    ${own ? '<div class="row" style="margin-bottom:10px"><button type="button" class="btn sm" data-act="fb.resetStyle">Go back to my look</button></div>' : ''}
    <div id="fb-pals"><b class="small">Pick colors for this form</b>${palTiles('fb.pal', fbPalNow())}</div>
    ${bm ? `<div class="fb-look-site">${bm}</div>` : ''}
    <p class="small muted fb-fine">Fine-tune the design (optional)</p>
    ${fbSec('Answer choices', fbOptBody(), false, { key: 'Answer choices' })}
    ${fbSec('Colors', `<div class="fb-colors">${fbColor('Page background', 'pageBg')}${fbColor('Form background', 'formBg')}${fbColor('Text', 'text')}${fbColor('Question labels', 'label')}${fbColor('Help text', 'muted')}${fbColor('Answer box', 'fieldBg')}${fbColor('Answer box border', 'fieldBorder')}${fbColor('Answer text', 'fieldText')}${fbColor('Accent', 'accent')}</div><div class="fgrid" style="margin-top:12px">${fbIn('Form background: how solid (0 is see-through)', 'style.bgOpacity', st.bgOpacity == null || st.bgOpacity === '' ? 100 : st.bgOpacity, { type: 'range', full: 1, attrs: 'min="0" max="100" step="5"' })}</div>`)}
    ${fbSec('Submit button', `<div class="fgrid">${ftText('Button text', 'style.btnLabel', FB.style.btnLabel, { attrs: `placeholder="${FB.kind === 'lead' ? 'Send inquiry' : 'Submit'}"` })}</div><div class="fb-colors" style="margin:10px 0">${fbColor('Button color', 'btnBg')}${fbColor('Button text color', 'btnText')}</div><div class="fgrid">${fbIn('Corner roundness', 'style.btnRadius', st.btnRadius, { type: 'number', attrs: 'min="0" max="999"' })}${fbSel('Size', 'style.btnSize', [['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large']], st.btnSize)}${fbSel('Width', 'style.btnWidth', [['auto', 'Fits the text'], ['full', 'Full width']], st.btnWidth)}${fbSel('Position', 'style.btnAlign', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']], st.btnAlign)}</div>`)}
    ${fbSec('Text', `<div class="fgrid">${fbSel('Font for the whole form', 'style.font', fonts, FB.style.font || '')}${fbIn('Text size for the whole form', 'style.size', st.size, { type: 'number', attrs: 'min="12" max="24"' })}${fbSel('Headline position', 'style.align', [['left', 'Left'], ['center', 'Center']], st.align)}</div>
      ${fbText('Headline', 'title', 'headFont', fonts, true, 10, 96, 'The form name when it is shown, and every Heading you add.')}${fbText('Questions', 'label', 'labelFont', fonts, true, 10, 48)}${fbText('Answers', 'ans', 'ansFont', fonts, false, 10, 40, 'The choices people pick from and the text they type.')}`)}
    ${fbSec('Layout', `<div class="fgrid">${fbIn('Form width', 'style.width', st.width, { type: 'number', attrs: 'min="280" max="1400" step="10"' })}${fbIn('Space inside the form', 'style.pad', st.pad, { type: 'number', attrs: 'min="0" max="80"' })}${fbIn('Space between fields', 'style.gap', st.gap, { type: 'number', attrs: 'min="0" max="48"' })}${fbIn('Space between question and answers', 'style.qgap', FB.style.qgap, { type: 'number', attrs: 'min="0" max="60" placeholder="Standard"', help: 'Leave empty for the standard space.' })}${fbIn('Corner roundness', 'style.radius', st.radius, { type: 'number', attrs: 'min="0" max="40"' })}${fbIn('Logo image address', 'style.logo', FB.style.logo, { full: 1, attrs: 'placeholder="https://"' })}${fbIn('Background image address', 'style.bgImage', FB.style.bgImage, { full: 1, attrs: 'placeholder="https://"' })}</div><div class="stack tight" style="margin-top:10px">${fbChk('Border around the form', 'style.border', !!st.border)}${fbChk('Shadow under the form', 'style.shadow', !!st.shadow)}${fbChk('No page background when the form is on my website', 'style.embedClear', st.embedClear !== false)}</div>`)}`;
}
/* How the answers to a choice question look: plain rows, a rounded box around each, or buttons, and how many sit side by side.
   Set here for the whole form; one question can differ (fbOptOne). The drawing rules are cfOptLook and the .cf-o-* styles in forms.js. */
const fbOptNow = () => cfOptLook(FB, null, FB.flow === 'steps');
function fbOptBody() {
  const L = fbOptNow(), has = FB.fields.some(f => f.type === 'radio' || f.type === 'checks' || f.type === 'checkbox'), others = S.forms.filter(f => f.id !== FB.id).length;
  const tile = x => `<button type="button" class="fb-otile${L.look === x[0] ? ' on' : ''}" data-act="fb.opt" data-k="optStyle" data-v="${x[0]}" aria-pressed="${L.look === x[0]}"><span class="fb-odraw fb-odraw-${x[0]}" aria-hidden="true"><i></i><i></i></span><b>${x[1]}</b></button>`;
  const col = c => `<button type="button" class="${L.cols === c ? 'on' : ''}" data-act="fb.opt" data-k="optCols" data-v="${c}" aria-pressed="${L.cols === c}">${c === 1 ? 'One per line' : c + ' across'}</button>`;
  return `<p class="small muted" style="margin-bottom:10px">How the answers to a choice question look, on every question of this form. One question can differ: click it and set its own look.</p>
    <div class="fb-otiles" id="fb-otiles">${CF_OPT_LOOKS.map(tile).join('')}</div>
    <div class="fb-orow"><span class="small">Side by side</span><div class="seg fb-oseg" id="fb-ocols">${[1, 2, 3].map(col).join('')}</div></div>
    ${L.look === 'box' ? `<div style="margin-top:10px">${fbChk('Show the dot or tick inside each box', 'style.optDot', L.dot)}</div>` : ''}
    ${has ? '' : '<p class="small muted" style="margin-top:10px">This form has no choice question yet. Add one to see the difference.</p>'}
    ${others ? `<div class="row" style="margin-top:12px"><button type="button" class="btn sm" id="fb-oall" data-act="fb.optAll">Use this on all my forms</button></div>` : ''}`;
}
ACT['fb.opt'] = d => { FB.style[d.k] = d.k === 'optCols' ? Number(d.v) : d.v; if (d.k === 'optStyle') FB.fields.forEach(f => { if (f.optStyle === d.v) delete f.optStyle; }); fbTouch(); render(); };
// The same answer look on every other form. Those forms are saved straight away; this one is saved with its Save button like any other change.
ACT['fb.optAll'] = () => { const L = fbOptNow(); let n = 0; S.forms.forEach(f => { if (f.id === FB.id) return; f.style = Object.assign({}, f.style, { optStyle: L.look, optCols: L.cols, optDot: L.dot }); n++; });
  Object.assign(FB.style, { optStyle: L.look, optCols: L.cols, optDot: L.dot }); fbTouch(); if (n) commit(); toast(n ? `Your other ${n === 1 ? 'form now looks' : n + ' forms now look'} the same. Save this one to keep it here too.` : 'This is your only form.'); render(); };
// One question's own look. "Same as the form" clears it.
function fbOptOne(fl, i) {
  const F = fbOptNow(), cur = CF_OPT_LOOKS.some(x => x[0] === fl.optStyle) ? fl.optStyle : '', cc = [1, 2, 3].includes(Number(fl.optCols)) ? Number(fl.optCols) : 0, name = (CF_OPT_LOOKS.find(x => x[0] === F.look) || ['', 'Plain'])[1].toLowerCase();
  const b = (k, v, label, on) => `<button type="button" class="${on ? 'on' : ''}" data-act="fb.optOne" data-i="${i}" data-k="${k}" data-v="${v}" aria-pressed="${on}">${label}</button>`;
  return `<div class="fb-oone" id="fb-oone"><b class="small">Look of these choices</b>
    <div class="seg fb-oseg" id="fb-oone-look">${b('optStyle', '', 'As the form', !cur)}${CF_OPT_LOOKS.map(x => b('optStyle', x[0], x[1], cur === x[0])).join('')}</div>
    <div class="seg fb-oseg" id="fb-oone-cols">${b('optCols', '', 'As the form', !cc)}${[1, 2, 3].map(c => b('optCols', c, c === 1 ? '1 per line' : c + ' across', cc === c)).join('')}</div>
    <p class="small muted">The form uses ${name}${F.cols > 1 ? ', ' + F.cols + ' across' : ''}. <button type="button" class="linkbtn" data-act="fb.optForm">Change it for the whole form</button></p></div>`;
}
ACT['fb.optOne'] = d => { const fl = FB.fields[Number(d.i)]; if (!fl) return; if (d.v === '') delete fl[d.k]; else fl[d.k] = d.k === 'optCols' ? Number(d.v) : d.v; fbTouch(); render(); };
ACT['fb.optForm'] = () => { FBX.sel = null; FBX.adding = false; FBX.tab = 'design'; FBX.open = Object.assign(FBX.open || {}, { 'Match my website': true, 'Answer choices': true }); render(); const el = document.querySelector('.fb-sec[data-sec="Answer choices"]'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' }); };
// The calendar step of an inquiry form.
function fbCalendar() {
  const b = FB.booking || {}, types = (S.settings.sessionTypes || []).filter(t => !t.off), mine = typeof calBooking === 'function' ? calBooking() : '';
  const about = { after: 'As soon as the last question is answered, their answers are saved and the calendar shows, on the same page. They only see the calendar. If they do not book, you still have the lead. People you send somewhere else by their answers (below) never see the calendar.', gate: 'The calendar is the last step. The form is sent only once a time is booked. People you send somewhere else by their answers (below) skip the calendar and are sent straight on.', middle: 'The calendar shows after the first page. Once a time is booked, the rest of the questions follow. Put a "New page" field where the calendar should come.' }[b.when] || '';
  const how = b.when === 'after' || b.when === 'gate' ? ' The last button reads "Next". Answering the last question opens the calendar by itself.' : '';
  return `<div class="fgrid">${fbSel('Should they book a call when they finish?', 'booking.when', [['', 'No'], ['after', 'Yes. Save their answers, then show my calendar'], ['gate', 'Yes, and nothing is sent unless they pick a time'], ['middle', 'Yes, after the first page, then more questions']], b.when || '', { full: 1 })}
    ${b.when ? fbSel('Which calendar', 'booking.with', [['elevate', 'My Elevate scheduler'], ['calendly', 'Calendly']], b.with || 'calendly') : ''}
    ${b.when && b.with !== 'elevate' ? fbIn('Calendly link', 'booking.url', b.url, { attrs: `placeholder="${esc(mine || 'https://calendly.com/you/call')}"`, help: mine ? 'Leave empty to use the Calendly link from Integrations.' : '' }) : ''}
    ${b.when && b.with === 'elevate' ? fbSel('Which kind of call', 'booking.typeId', [['', 'Choose one']].concat(types.map(t => [t.id, t.name])), b.typeId || '') : ''}
    ${b.when ? fbSel('How the calendar shows', 'booking.show', [['', 'In place of the form'], ['over', 'In a window over the page']], b.show || '') : ''}</div>
    ${about ? `<p class="small muted" style="margin-top:10px">${about}${how} Their name and email are filled in on the calendar for them.${FB.redirect ? ' They are sent to your other page when it is all done.' : ''}</p>` : ''}`;
}
ACT['fb.calHere'] = () => { const u = String(FB.redirect || '').split('#')[0]; if (!calLinkOk(u)) return toast('That Calendly link has something in it Elevate cannot use. Copy the plain link from Calendly.', 'bad'); FB.booking = { when: 'after', with: 'calendly', url: u, typeId: '' }; FB.redirect = ''; fbTouch(); render(); toast('The calendar now opens in the form'); };
const fbQs = () => FB.fields.filter(f => (f.type === 'calc' || !CF_LAYOUT.includes(f.type)) && (f.label || f.param));
// One "question, compares, answer" line of a rule. list is "rules" or "metaRules".
function fbCondRow(list, i, c, j) {
  const qs = fbQs(), fl = qs.find(x => x.id === c.f), P = `${list}.${i}.when.${j}.`, noV = c.op === 'filled' || c.op === 'empty', num = formHasNum(fl), asNum = fl && (fl.type === 'calc' || FORM_NUMS.some(o => o[0] === c.op)), ticks = fl && fl.type === 'checkbox' ? ['Yes'] : fl && fl.options || [];
  return `<div class="fb-cond"><select class="inp" data-fb="${P}f" aria-label="Question">${opts([['', 'Choose a question']].concat(qs.map(x => [x.id, (cfSaid(x.label, FB) || x.param) + (x.type === 'calc' ? ' (calculated)' : '')])), c.f || '')}</select><select class="inp" data-fb="${P}op" aria-label="How it compares">${opts(fl && fl.type === 'calc' ? FORM_OPS.filter(o => o[0] !== 'has').concat(FORM_NUMS) : num ? FORM_OPS.concat(FORM_NUMS) : FORM_OPS, c.op || 'is')}</select>${noV ? '<span></span>' : ticks.length && !asNum && c.op !== 'has' ? `<select class="inp" data-fb="${P}v" aria-label="Answer">${opts([['', 'Choose an answer']].concat(ticks.map(x => [x, x])), c.v || '')}</select>` : `<input class="inp" data-fb="${P}v" value="${esc(c.v ?? '')}" placeholder="${asNum ? '100,000' : 'Answer'}" ${asNum ? 'inputmode="decimal" ' : ''}aria-label="Answer">`}<button type="button" class="btn sm ghost" data-act="${{ rules: 'fb.rlCondDel', branches: 'ft.condDel', fits: 'fb.ftCondDel' }[list] || 'fb.mrCondDel'}" data-i="${i}" data-j="${j}" aria-label="Remove this condition">Remove</button></div>`;
}
const FB_THENS = [['url', 'After they submit, send them to a page'], ['end', 'End the form without sending it'], ['page', 'Skip ahead to a later page']];
const fbThen = r => r.then === 'end' ? 'end' : r.then === 'page' ? 'page' : 'url';
const fbPageList = () => [['', 'Choose a page']].concat(cfPages(FB).map((x, n) => [String(n + 1), 'Page ' + (n + 1)]).slice(1));
/* For a lead form: rules on several answers, events sent to Meta when the answers match, and spam protection. */
function fbLeadSecs() {
  const rules = FB.metaRules || [], rl = FB.rules || [], metaOn = typeof ME === 'undefined' || !ME || !!(ME.config || {}).meta, chk = (label, path, on) => `<label class="check"><input type="checkbox" data-fb="${path}" id="fb-${path.replace(/\./g, '-')}" ${on ? 'checked' : ''}><span>${label}</span></label>`;
  return { rules: FB.flow === 'steps' && !rl.some(r => fbThen(r) !== 'url') ? '' : fbSec('Skip ahead or end the form early', `<div id="fb-rules"><p class="small" style="margin-bottom:10px">This is for the middle of the form: jump people to a later page, or stop the form before it is sent, based on their answers. Sending people to a different page after they submit is not set here. That is under After sending, "Send some people somewhere else". Rules are checked from the top and the first one that matches is used. The Flow map shows where each one leads.</p>
    ${rl.map((r, i) => fbThen(r) === 'url' ? '' : `<div class="fb-rule"><div class="fgrid">${fbSel('When', `rules.${i}.any`, [['', 'Every line below is true'], ['1', 'Any line below is true']], r.any ? '1' : '')}${fbSel('Then', `rules.${i}.then`, FB_THENS.slice(1), fbThen(r))}${fbThen(r) === 'page' ? fbSel('Page to skip to', `rules.${i}.to`, fbPageList(), String(r.to || '')) : fbIn(r.then === 'end' ? 'Send them to this page (optional)' : 'Page to send them to', `rules.${i}.url`, r.url || '', { attrs: 'placeholder="https://yourwebsite.com/next-step"' })}${r.then === 'end' ? fbIn('Or show this message', `rules.${i}.msg`, r.msg || '', { attrs: 'maxlength="600" placeholder="Thanks for your interest. We are not the right fit for this one."' }) : ''}</div>${(r.when || []).map((c, j) => fbCondRow('rules', i, c, j)).join('')}<div class="row" style="margin-top:10px"><button type="button" class="btn sm" data-act="fb.rlCond" data-i="${i}">Add a condition</button><button type="button" class="btn sm ghost" data-act="fb.rlDel" data-i="${i}">Remove this rule</button></div></div>`).join('')}
    <div class="row" style="margin-top:10px"><button type="button" class="btn sm" data-act="fb.rlAdd" id="fb-rl-add">Add a rule</button></div></div>`),
  meta: fbSec('Send an event to Meta', `<p class="small" style="margin-bottom:10px">Tell Meta when a lead is the kind you want, so your ads find more of them. An event is sent only when the answers match its conditions.</p>${metaOn ? '' : '<p class="note small" style="margin-bottom:10px">Meta is not connected yet. Connect it under Setup, Integrations, and these events start sending.</p>'}
    <datalist id="fb-mev"><option value="Qualified Lead">${META_EVENTS.map(e => `<option value="${e[0]}">`).join('')}</datalist>
    ${rules.map((r, i) => `<div class="fb-rule"><div class="fgrid">${fbIn('Event name', `metaRules.${i}.event`, r.event, { attrs: 'list="fb-mev" maxlength="50" placeholder="Qualified Lead"' })}${fbSel('Send it when', `metaRules.${i}.any`, [['', 'Every line below is true'], ['1', 'Any line below is true']], r.any ? '1' : '')}</div>${(r.when || []).map((c, j) => fbCondRow('metaRules', i, c, j)).join('') || '<p class="small muted" style="margin-top:8px">No conditions: it is sent for every lead from this form.</p>'}<div class="row" style="margin-top:10px"><button type="button" class="btn sm" data-act="fb.mrCond" data-i="${i}">Add a condition</button><button type="button" class="btn sm ghost" data-act="fb.mrDel" data-i="${i}">Remove this event</button></div></div>`).join('')}
    <div class="row" style="margin-top:10px"><button type="button" class="btn sm" data-act="fb.mrAdd" id="fb-mr-add">Add an event</button></div>`),
  spam: fbSec('Spam protection', `${FB.blocked ? `<p style="margin-bottom:8px">${pill(FB.blocked + ' blocked so far', 'good')}</p>` : ''}<p class="small" style="margin-bottom:10px">Bots are stopped without a puzzle: a hidden trap, and a check that the form was not sent faster than a person can type. That part is always on.</p>
    <div class="stack tight">${chk('One lead per person: if someone sends this form again within a day, their lead is updated', 'spam.dup', FB.spam.dup !== false)}${chk('Refuse email addresses and phone numbers that cannot be real', 'spam.check', FB.spam.check !== false)}</div><p class="small muted" style="margin-top:8px">With Twilio connected, each phone number is also checked with the phone network before the lead is saved.</p>`) };
}
ACT['fb.rlAdd'] = () => { FB.rules = FB.rules || []; if (FB.rules.length >= 20) return toast('A form can have up to 20 of these rules.', 'bad'); FB.rules.push({ id: uid('rl'), then: 'end', url: '', msg: '', any: '', when: [{ f: '', op: 'is', v: '' }, { f: '', op: 'is', v: '' }] }); fbTouch(); render(); };
ACT['fb.rlDel'] = d => { FB.rules.splice(Number(d.i), 1); fbTouch(); render(); };
ACT['fb.rlCond'] = d => { const r = (FB.rules || [])[Number(d.i)]; if (!r) return; r.when = r.when || []; if (r.when.length < 8) r.when.push({ f: '', op: 'is', v: '' }); fbTouch(); render(); };
ACT['fb.rlCondDel'] = d => { const r = (FB.rules || [])[Number(d.i)]; if (!r) return; r.when.splice(Number(d.j), 1); fbTouch(); render(); };
ACT['fb.mrAdd'] = () => { if (FB.metaRules.length >= 10) return toast('A form can send up to 10 events.', 'bad'); FB.metaRules.push({ id: uid('mr'), event: 'Qualified Lead', any: '', when: [{ f: '', op: 'is', v: '' }] }); fbTouch(); render(); };
ACT['fb.mrDel'] = d => { FB.metaRules.splice(Number(d.i), 1); fbTouch(); render(); };
ACT['fb.mrCond'] = d => { const r = FB.metaRules[Number(d.i)]; if (!r) return; r.when = r.when || []; if (r.when.length < 8) r.when.push({ f: '', op: 'is', v: '' }); fbTouch(); render(); };
ACT['fb.mrCondDel'] = d => { const r = FB.metaRules[Number(d.i)]; if (!r) return; r.when.splice(Number(d.j), 1); fbTouch(); render(); };
// Does any answer end the form early? Only then are the two "ended early" messages worth showing.
const fbEnds = () => FB.fields.some(f => (f.logic || []).some(r => r.then === 'end' || r.then === 'endurl')) || (FB.rules || []).some(r => r.then === 'end');
function fbAfterBody() {
  return `<div class="fgrid">${ftText('Thank-you heading', 'thanks', FB.thanks)}${ftText('Thank-you message', 'thanksBody', FB.thanksBody, { multi: true, h: 70 })}
    ${fbIn('Or send them to a page on your website (optional)', 'redirect', FB.redirect, { full: 1, attrs: 'placeholder="https://yourwebsite.com/thank-you"', help: 'Leave empty to show the thank-you message.' })}${FB.kind === 'lead' && !(FB.booking || {}).when && /^https:\/\/calendly\.com\//i.test(FB.redirect || '') ? '<div class="note full" id="fb-calhere"><span><b>This sends people to a separate Calendly page.</b> The calendar can open right where the form is instead, and their answers are saved first.</span><button type="button" class="btn sm primary" data-act="fb.calHere">Show it in the form</button></div>' : ''}
    ${fbEnds() ? fbIn('Heading when an answer ends the form early', 'endTitle', FB.endTitle, { full: 1, attrs: 'placeholder="Thank you"' }) + fbArea('Message when an answer ends the form early', 'endBody', FB.endBody, { h: 70, attrs: 'placeholder="Based on your answers, we are not the right fit. Thank you for your interest."' }) : ''}</div>`;
}
/* Email list: people who send this form join it. With "only if they tick a box", the box is an ordinary question on the form
   (listAgree marks it), so it can be moved and reworded like any other. */
function fbListBox() {
  const has = FB.fields.findIndex(x => x.listAgree); if (FB.list.mode === 'agree' && has < 0) { const at = FB.fields.length; FB.fields.splice(at, 0, { id: uid('fl'), type: 'checkbox', label: 'Yes, email me tips and offers. I can unsubscribe any time.', map: '', required: false, options: [], listAgree: true }); }
  else if (FB.list.mode !== 'agree' && has >= 0) fbStruct(() => FB.fields.splice(has, 1));
}
// Everyone who already sent this form and is not on the list yet.
function fbListPast() {
  const have = new Set((S.subscribers || []).map(s => s.email)), out = new Map(); S.formSends.forEach(x => { if (x.formId !== FB.id || x.part || x.status !== 'submitted') return; const p = proj(x.projectId), c = p && contactOf(p), m = String((c && c.email) || '').trim().toLowerCase(); if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m) && !have.has(m)) out.set(m, c.name || ''); });
  return [...out];
}
function fbListBody() {
  const L = FB.list || {}, n = L.mode === 'all' ? fbListPast().length : 0;
  return `<div class="fgrid">${fbSel('Add people to my email list?', 'list.mode', [['', 'No'], ['all', 'Yes, everyone who sends this form'], ['agree', 'Only if they tick a box']], L.mode || '', { full: 1 })}${L.mode ? fbIn('Tag them', 'list.tag', L.tag, { full: 1, attrs: `maxlength="40" placeholder="${esc(FB.name || 'Form name')}"`, help: 'Lets you email just these people, or start a sequence for them.' }) : ''}</div>
    ${L.mode ? `<p class="small muted" style="margin-top:10px">${L.mode === 'agree' ? 'A tick box was added at the end of your questions. You can move it or change its words.' : 'Every email to your list has an unsubscribe link.'} Someone who unsubscribed ${L.mode === 'agree' ? 'only comes back if they tick the box' : 'stays off the list'}.</p><div class="row" style="margin-top:10px">${n ? `<button type="button" class="btn sm" data-act="fb.listPast" id="fb-list-past">Add the ${n.toLocaleString()} ${n === 1 ? 'person' : 'people'} who already sent it</button>` : ''}<button type="button" class="btn sm ghost" data-act="fb.listGo">Open Email list</button></div>` : ''}`;
}
ACT['fb.listPast'] = () => { const all = fbListPast(), tag = String(FB.list.tag || FB.name || '').trim(); let n = 0; all.forEach(([email, name]) => { const r = listJoin({ email, name, tags: [tag], source: 'Form: ' + FB.name }); if (r && r.joined) n++; }); toast(`${n} ${n === 1 ? 'person' : 'people'} added to your email list`); commit(); render(); };
ACT['fb.listGo'] = () => { V.listTab = 'campaigns'; if (FBX.dirty) return toast('Save the form first.', 'bad'); FB = null; go('list'); };
/* "Send some people somewhere else": after the form is sent and the lead is saved, people whose answers match go to another
   page. These are the form's rules with then "url"; everyone else gets the thank-you message or the page above. */
function fbGoBody() {
  const rl = FB.rules || [], mine = rl.map((r, i) => [r, i]).filter(x => fbThen(x[0]) === 'url'), open = FBX.goOpen;
  const card = ([r, i], n) => { const on = open === r.id, ok = /^https:\/\//i.test(r.url || '');
    return `<div class="fb-go${on ? ' on' : ''}"><div class="fb-go-head"><span class="fb-go-n">${n + 1}</span><div class="grow" style="min-width:0"><div class="fb-go-name">${esc(fbRuleName(r, n))}</div><div class="small ${ok ? 'muted' : 'fb-go-miss'}">${ok ? 'Goes to ' + esc(fbShort(r.url)) : r.url ? 'The page has to start with https://' : 'Choose the page to send them to'}${ok && r.msg ? ', after a short message' : ''}</div></div><button type="button" class="btn sm${on ? ' primary' : ''}" data-act="fb.goOpen" data-id="${r.id}">${on ? 'Done' : 'Edit'}</button></div>
      ${on ? `<div class="fb-go-body"><div class="fgrid" style="margin-bottom:10px">${fbIn('Name', `rules.${i}.name`, r.name || '', { full: 1, attrs: 'maxlength="60" placeholder="' + esc(fbRuleName({}, n)) + ', or a name like Not a fit"' })}</div><div class="small muted" style="margin-bottom:6px">Send them when they answer</div>${(r.when || []).map((c, j) => fbCondRow('rules', i, c, j)).join('')}
        <div class="row" style="margin-top:8px"><button type="button" class="btn sm" data-act="fb.rlCond" data-i="${i}">Add another answer</button></div>
        <div class="fgrid" style="margin-top:10px">${(r.when || []).length > 1 ? fbSel('Send them when', `rules.${i}.any`, [['1', 'Any one of these answers is given'], ['', 'All of these answers are given']], r.any ? '1' : '') : ''}${fbIn('Send them to this page', `rules.${i}.url`, r.url || '', { full: 1, attrs: 'placeholder="https://yourwebsite.com/next-step"' })}${fbIn('Show this message first (optional)', `rules.${i}.msg`, r.msg || '', { full: 1, attrs: 'maxlength="600" placeholder="Thanks for applying. Taking you to the next step."', help: 'It shows for 4 seconds, then they are sent to the page.' })}</div>
        <div class="row" style="margin-top:10px">${n > 0 ? `<button type="button" class="btn sm ghost" data-act="fb.goUp" data-i="${i}">Move up</button>` : ''}<button type="button" class="btn sm ghost" data-act="fb.goCopy" data-i="${i}">Make a copy</button><button type="button" class="btn sm ghost" data-act="fb.goDel" data-i="${i}">Remove</button></div></div>` : ''}</div>`; };
  return `<p class="small" style="margin-bottom:10px">Send people to a different page based on what they answered. For example, send people who are not a fit to your free videos, and everyone else to your calendar. Their answers are saved either way.</p>
    ${mine.map(card).join('')}
    <div class="row" style="margin-top:10px"><button type="button" class="btn sm" data-act="fb.goAdd" id="fb-go-add">${mine.length ? 'Add another' : 'Send some people somewhere else'}</button></div>
    ${mine.length ? `<p class="small muted" style="margin-top:10px">${mine.length > 1 ? 'Checked from the top. The first one that matches is used. ' : ''}Everyone else ${/^https?:\/\//i.test(FB.redirect || '') ? 'goes to ' + esc(fbShort(FB.redirect)) : 'sees your thank-you message'}.</p>` : ''}`;
}
ACT['fb.goAdd'] = () => { FB.rules = FB.rules || []; if (FB.rules.length >= 20) return toast('A form can have up to 20 of these.', 'bad'); const r = { id: uid('rl'), then: 'url', url: '', msg: '', any: '1', when: [{ f: '', op: 'is', v: '' }] }; FB.rules.push(r); FBX.goOpen = r.id; fbTouch(); render(); };
ACT['fb.goOpen'] = d => { FBX.goOpen = FBX.goOpen === d.id ? '' : d.id; render(); };
ACT['fb.goDel'] = d => { const r = (FB.rules || [])[Number(d.i)]; if (!r) return; FB.rules.splice(Number(d.i), 1); FBX.goOpen = ''; fbTouch(); render(); };
ACT['fb.goCopy'] = d => { const r = (FB.rules || [])[Number(d.i)]; if (!r) return; if (FB.rules.length >= 20) return toast('A form can have up to 20 of these.', 'bad'); const c = JSON.parse(JSON.stringify(r)); c.id = uid('rl'); FB.rules.splice(Number(d.i) + 1, 0, c); FBX.goOpen = c.id; fbTouch(); render(); };
// Move it above the one before it in this list (other kinds of rule may sit between them).
ACT['fb.goUp'] = d => { const rl = FB.rules || [], i = Number(d.i); let j = i - 1; while (j >= 0 && fbThen(rl[j]) !== 'url') j--; if (j < 0 || !rl[i]) return; const r = rl.splice(i, 1)[0]; rl.splice(j, 0, r); fbTouch(); render(); };
// Where the website code goes, builder by builder. The names are the ones each builder uses for its "paste code here" block.
const FB_SITES = [
  ['showit', 'Showit', ['In the Showit design app, select the canvas where the form should go.', 'Click the Element icon in the bottom toolbar and choose Embed Code.', 'Click the new box and paste the code under Embed Info on the right.', 'Size the box on desktop and on mobile, then publish.']],
  ['squarespace', 'Squarespace', ['Edit the page and press + where the form should go.', 'Choose the Code block and paste the code.', 'Save. Squarespace only runs code like this on the Core plan or higher (Business or Commerce on older plans).']],
  ['wordpress', 'WordPress', ['Edit the page and press + where the form should go.', 'Choose the Custom HTML block.', 'Paste the code, then update the page.']],
  ['wix', 'Wix', ['In the Wix editor, click Add Elements, then Embed Code.', 'Under Popular Embeds, choose Embed HTML.', 'Click the box on your page, press Enter Code, paste the code and press Update.', 'Drag the box to the size you want.']],
  ['other', 'Something else', ['Find the block your builder calls Code, HTML or Embed.', 'Paste the code where the form should appear.', 'If your builder refuses scripts, use the plain frame under More ways to add it.']]
];
ACT['fb.site'] = d => { FBX.site = d.v; const s = document.getElementById('fb-share'); if (s) s.innerHTML = fbShareBody(); };
function fbShareBody() {
  const f = S.forms.find(x => x.id === FB.id) || FB;
  if (FB.kind !== 'lead') return `<p>A questionnaire is sent to one client at a time.</p><ol class="howto"><li>Open the client's project.</li><li>Choose Documents and payments.</li><li>Press Send questionnaire and pick this one.</li></ol><p class="small muted">They fill it in from their own page, and the answers show on the project.</p>`;
  if (!HOSTED) return '<p class="small">This preview runs inside Claude, so the form has no public link here. In the Cloudflare version this section shows the share link and the code to paste into your website.</p>';
  if (!f.token) return '<p class="small muted">Save the form first to get its link.</p>';
  const url = PORTAL_BASE + '/f/' + f.token, code = `<script src="${PORTAL_BASE}/embed.js" data-form="${f.token}"><` + `/script>`, track = `<script src="${PORTAL_BASE}/embed.js"><` + `/script>`, frame = `<iframe src="${url}?embed=1" style="width:100%;height:900px;border:0" title="${String(f.name).replace(/"/g, '')}"></iframe>`;
  const box = (id, val) => `<textarea readonly id="${id}" class="fb-code" style="min-height:${val.length > 90 ? 62 : 44}px">${esc(val)}</textarea>`, site = FB_SITES.find(x => x[0] === FBX.site);
  return `<div class="stack">
    <div class="fb-share-step"><b>On your website</b><p class="small muted">What is your website built on?</p><div class="fb-pal">${FB_SITES.map(x => `<button type="button" class="btn sm${site === x ? ' primary' : ''}" data-act="fb.site" data-v="${x[0]}" aria-pressed="${site === x}">${x[1]}</button>`).join('')}</div>
      ${site ? `<ol class="howto" style="margin-top:12px"><li>Press Copy the code, under these steps.</li>${site[2].map(t => `<li>${t}</li>`).join('')}</ol>${box('fs-code-' + f.id, code)}<div class="row"><button type="button" class="btn sm primary" data-act="copy" data-from="fs-code-${f.id}">Copy the code</button></div><p class="small muted">The form fits its own height. Menu names in your builder may differ a little.</p>` : ''}</div>
    <div class="fb-share-step"><b>As a link</b><p class="small muted">For your Instagram bio, an email or a text.</p>${box('fs-link-' + f.id, url)}<div class="row"><button type="button" class="btn sm" data-act="copy" data-from="fs-link-${f.id}">Copy link</button><a class="btn sm ghost" href="${esc(url)}" target="_blank" rel="noopener">Open the live form</a></div></div>
    ${fbSec('More ways to add it', `<div class="stack tight"><label class="field"><span>Plain frame, for site builders that do not allow scripts</span>${box('fs-frame-' + f.id, frame)}<small>Set the height yourself.</small></label><div class="row"><button type="button" class="btn sm" data-act="copy" data-from="fs-frame-${f.id}">Copy frame code</button></div>
      <label class="field"><span>Ad tracking code, for every other page of your website</span>${box('fs-track-' + f.id, track)}<small>Only if you run ads. It remembers which ad a visitor came from, so the form still knows a few pages later.</small></label><div class="row"><button type="button" class="btn sm" data-act="copy" data-from="fs-track-${f.id}">Copy tracking code</button></div></div>`, false, { key: 'More ways to add it' })}</div>`;
}
/* The builder fills the screen. Left: every question in order, and what happens after the last one. Middle: the form itself, drawn by the same
   code clients get, ready to type on. Right: the settings of whatever is picked. Along the top: Create, Flow, Share and Results. */
const FB_KIND = { text: ['T', 'blue'], textarea: ['¶', 'blue'], number: ['#', 'green'], date: ['▦', 'green'], email: ['@', 'rose'], phone: ['✆', 'rose'], select: ['▾', 'violet'], radio: ['◉', 'violet'], checks: ['☑', 'violet'], checkbox: ['✓', 'violet'], heading: ['H', 'gray'], paragraph: ['≡', 'gray'], statement: ['❝', 'gray'], image: ['▣', 'gray'], button: ['▭', 'gray'], file: ['⇪', 'blue'], divider: ['—', 'gray'], pagebreak: ['⤓', 'gray'], hidden: ['◌', 'gray'], calc: ['=', 'green'], logic: ['◇', 'violet'], end: ['⚑', 'rose'] };
const fbIco = (t, n) => { const k = FB_KIND[t] || ['?', 'gray']; return `<span class="fbt-ico c-${k[1]}" aria-hidden="true"><i>${k[0]}</i>${n ? `<b>${n}</b>` : ''}</span>`; };
function fbLeftHTML() {
  const lead = FB.kind === 'lead'; let n = 0, page = 1; const after = FBX.tab === 'after', bk = FB.booking && FB.booking.when, go = (FB.rules || []).filter(r => fbThen(r) === 'url').length, hid = FB.fields.filter(f => f.type === 'hidden').length;
  const rows = FB.fields.map((fl, i) => { if (fl.type === 'hidden' || fl.type === 'calc') return ''; const q = !CF_LAYOUT.includes(fl.type), on = FBX.tab === 'fields' && FBX.sel === fl.id; if (q) n++; if (fl.type === 'pagebreak') page++;
    return `<div class="fb-row${on ? ' on' : ''}${fl.type === 'pagebreak' ? ' brk' : ''}" draggable="true" data-i="${i}" data-id="${fl.id}"><button type="button" class="fb-row-head" data-act="fb.sel" data-id="${fl.id}">${fbIco(fl.type, q ? n : 0)}<span class="fb-row-label">${esc(fl.type === 'divider' ? 'Line' : fl.type === 'pagebreak' ? 'Page ' + page + ' starts here' : cfSaid(fl.label, FB) || fbTypeName(fl.type))}</span>${fl.required ? '<em title="Required">*</em>' : ''}${fl === cfPoint(FB) ? '<span class="tag fb-pt" title="Everything answered so far goes to your pipeline when they move on from here">Partial submit</span>' : ''}</button><button type="button" class="fbt-dots" data-act="fb.rowMenu" data-i="${i}" aria-label="More for this question">⋯</button></div>`; }).join('');
  const end = (v, ico, name, note) => `<button type="button" class="fbt-end${after && (FBX.want2 || 'thanks') === v ? ' on' : ''}" data-act="fb.end" data-v="${v}"><span class="fbt-ico c-gray" aria-hidden="true"><i>${ico}</i></span><span class="grow"><b>${name}</b>${note ? `<small>${note}</small>` : ''}</span></button>`;
  return `<div class="fbt-lh"><b>Questions</b><button type="button" class="btn sm primary" data-act="fb.addHere" id="fb-add">+ Add</button></div><div class="fb-list" id="fb-list">${rows || '<p class="small muted" style="padding:6px 4px">Nothing here yet. Press Add to put in your first question.</p>'}</div>
    ${ftLeft()}<div class="fbt-lh" style="margin-top:14px"><b>After the last question</b></div>${lead ? end('call', '◷', 'Book a call', bk ? 'On' : 'Off') : ''}${end('thanks', '✓', 'Thank-you page', FB.redirect ? 'Goes to your page' : '')}${lead ? end('go', '⤷', 'Send some people elsewhere', go ? go + (go === 1 ? ' group' : ' groups') : '') : ''}${lead ? end('list', '✉', 'Email list', (FB.list || {}).mode ? 'On' : '') : ''}${ftLeftEnds()}${hid ? `<p class="small muted" style="padding:10px 4px 0">${hid} hidden field${hid === 1 ? '' : 's'}. <button type="button" class="linkbtn" data-act="fb.tab" data-v="adv">See</button></p>` : ''}`;
}
const FB_ENDS = { call: 'Calendar', thanks: 'After someone submits', go: 'Other pages', list: 'Email list' };
ACT['fb.end'] = d => { FBX.sel = null; FBX.tab = 'after'; FBX.want2 = d.v; FBX.open = FBX.open || {}; Object.values(FB_ENDS).forEach(k => { FBX.open[k] = k === FB_ENDS[d.v]; }); FBX.view = 'build'; render(); fbToSide(); };
ACT['fb.rowMenu'] = (d, el) => { const was = document.querySelector('.fbt-menu'); if (was) { const same = was.dataset.i === d.i; was.remove(); if (same) return; } const i = Number(d.i), m = document.createElement('div'); m.className = 'fbt-menu'; m.dataset.i = d.i; m.innerHTML = `<button type="button" data-act="fb.dup" data-i="${i}">Duplicate</button><button type="button" data-act="fb.move" data-i="${i}" data-dir="-1" ${i ? '' : 'disabled'}>Move up</button><button type="button" data-act="fb.move" data-i="${i}" data-dir="1" ${i < FB.fields.length - 1 ? '' : 'disabled'}>Move down</button><button type="button" class="bad" data-act="fb.rm" data-i="${i}">Delete</button>`; el.parentNode.appendChild(m); };
if (typeof document !== 'undefined') document.addEventListener('click', e => { const m = document.querySelector('.fbt-menu'); if (m && !(e.target.closest && e.target.closest('.fbt-dots'))) setTimeout(() => m.remove(), 0); });
/* Everything that can be added, by what it is for. */
const FB_ADDS = [['Contact details', [['set', 'Name, email and phone', 'All three at once'], ['email', 'Email'], ['phone', 'Phone']]], ['Choices', [['radio', 'Pick one'], ['checks', 'Pick any'], ['select', 'Dropdown list'], ['yesno', 'Yes or no'], ['checkbox', 'Tick box']]], ['Words, dates and numbers', [['text', 'Short answer'], ['textarea', 'Long answer'], ['date', 'Date'], ['number', 'Number'], ['file', 'File upload', 'Any kind, any size']]], ['Not a question', [['statement', 'Message', 'A screen with something to say'], ['heading', 'Heading'], ['paragraph', 'Text'], ['button', 'Button', 'Opens a web page'], ['image', 'Image'], ['divider', 'Line'], ['pagebreak', 'New page', 'Splits a long form']]]];
ACT['fb.addHere'] = () => { const at = FBX.sel && FB.fields.find(f => f.id === FBX.sel);
  openModal('Add to your form', `<div class="fbt-add" id="fb-adds">${FB_ADDS.map(([h, l]) => `<div><h3>${h}</h3>${l.map(([t, name, note]) => `<button type="button" data-act="fb.add" data-type="${t}">${fbIco(t === 'set' ? 'email' : t === 'yesno' ? 'radio' : t)}<span><b>${name}</b>${note ? `<small>${note}</small>` : ''}</span></button>`).join('')}</div>`).join('')}</div>${at ? `<p class="small muted" style="margin-top:14px">It goes after “${esc(at.label || fbTypeName(at.type))}”.</p>` : ''}`, { wide: true, noFocus: true }); };
// The settings of what is picked.
const fbPanelTabs = () => [['fields', 'Question'], ['design', 'Design'], ['after', 'After'], ['adv', 'More']];
function fbSideHTML() {
  const lead = FB.kind === 'lead', hidden = FB.fields.map((f, i) => [f, i]).filter(x => x[0].type === 'hidden'), L = lead ? fbLeadSecs() : { rules: '', meta: '', spam: '' };
  if (FBX.tab === 'share') FBX.tab = 'fields';
  const groups = {
    fields: () => { let i = FBX.sel ? FB.fields.findIndex(f => f.id === FBX.sel) : -1; if (i < 0) { i = FB.fields.findIndex(f => f.type !== 'hidden'); if (i >= 0) { FBX.sel = FB.fields[i].id; } } const fl = FB.fields[i]; return fl ? `<div class="fb-one">${fbFieldSettings(fl, i)}</div>` : '<p class="small muted">Add a question and its settings show here.</p>'; },
    design: () => (FB.flow === 'steps' ? `<div class="fb-orow"><span class="small">Layout</span><div class="seg fb-oseg"><button type="button" class="${FB.style.open ? 'on' : ''}" data-act="fb.open" data-v="1">Full page</button><button type="button" class="${FB.style.open ? '' : 'on'}" data-act="fb.open" data-v="">In a card</button></div></div><div style="margin:2px 0 12px">${fbChk('Number the questions', 'style.qNums', FB.style.qNums === true)}${fbChk('Show the progress bar', 'style.prog', FB.style.prog !== false)}</div>` : '') + fbSec('Title and intro', `<div class="stack tight">${fbChk('Show the form name as a heading', 'style.titleOn', cfStyle(FB, cfLook()).titleOn === true)}${fbChk('Show the intro text', 'style.showIntro', cfStyle(FB, cfLook()).showIntro !== false)}</div><div class="fgrid" style="margin-top:10px">${fbArea('Intro text at the top of the form', 'intro', FB.intro, { h: 60 })}</div>`, false, { key: 'Title' }) + `<div class="fb-sec" data-sec="Match my website"><div class="fb-sec-body" style="margin-top:0">${fbDesignSecs()}</div></div>`,
    after: () => (lead ? fbSec('Book a call', fbCalendar(), false, { key: 'Calendar' }) : '') + fbSec('Thank-you page', fbAfterBody(), true, { key: 'After someone submits' }) + (lead ? fbSec('Send some people somewhere else', fbGoBody(), (FB.rules || []).some(r => fbThen(r) === 'url'), { key: 'Other pages' }) + fbSec('Email list', fbListBody(), !!(FB.list || {}).mode, { key: 'Email list' }) : ''),
    adv: () => `${lead ? fbSec('Where the leads go', fbGeneral(), true, { key: 'General' }) : ''}`
      + fbSec('Hidden fields and ad tracking', `<p class="small" style="margin-bottom:10px">A hidden field saves something the visitor never sees, such as which ad they came from. Send ad traffic to a link such as <code>?utm_source=facebook&amp;utm_campaign=spring</code> and those values are stored with the lead.</p>${hidden.length ? `<div class="list" style="margin-bottom:10px">${hidden.map(([f]) => `<div class="item"><div class="grow"><b>${esc(f.label || f.param || 'Hidden field')}</b><div class="small muted">${f.param ? 'Reads ' + esc(f.param) : 'No value set yet'}</div></div><button type="button" class="btn sm" data-act="fb.sel" data-id="${f.id}">Edit</button></div>`).join('')}</div>` : ''}<div class="row">${lead ? '<button type="button" class="btn sm" data-act="fb.utm">Add the ad tracking set</button>' : ''}<button type="button" class="btn sm" data-act="fb.add" data-type="hidden" data-end="1">Add one hidden field</button></div>`, false, { key: 'Ad tracking' })
      + L.rules + L.meta + L.spam
      + fbSec('Custom code', `${fbArea('HTML or JavaScript', 'code', FB.code, { h: 150, mono: 1, attrs: 'spellcheck="false"' })}<p class="small muted" style="margin-top:8px">Runs on the live form only, never in this preview. Your code can listen for the form being sent: <code>document.addEventListener('crm:form-submitted', e => { /* e.detail.answers */ })</code>. The live form runs in a locked box that cannot use cookies, so tracking pixels that need cookies belong on your own website or thank-you page.</p>`)
      + fbSec('Custom CSS', `${fbArea('CSS', 'css', FB.css, { h: 150, mono: 1, attrs: 'spellcheck="false" placeholder=".cf-btn { text-transform: uppercase; }"' })}<p class="small muted" style="margin-top:8px">Changes anything the settings above do not. Useful names: .cf (page), .cf-box (form), .cf-title, .cf-intro, .cf-field, .cf-label, .cf-input, .cf-help, .cf-opt, .cf-btn, .cf-done (thank-you).</p>`)
      + `<div class="fb-end"><button type="button" class="btn sm danger" data-act="form.del" data-id="${FB.id}">Delete this form</button></div>`
  };
  // Something else asked for one section (the flow map, a new field): open the panel that holds it.
  if (FBX.want) { const g = Object.keys(groups).find(k => k !== 'fields' && groups[k]().includes(`data-sec="${FBX.want}"`)); if (g) FBX.tab = g; FBX.want = ''; }
  groups.logic = () => `<div class="fbt-kind">${fbIco('logic')}<b>Logic</b></div><div id="ft-logic-all">${ftLogicBody()}</div>`;
  groups.ending = () => { const k = (FB.ends || []).findIndex(e => e.id === FBX.endId); if (k < 0) { FBX.tab = 'after'; return groups.after(); } return ftEndPanel(FB.ends[k], k); };
  const cur = groups[FBX.tab] ? FBX.tab : (FBX.tab = 'fields');
  return `<div class="fbt-tabs" role="tablist" aria-label="Settings">${fbPanelTabs().map(g => `<button type="button" role="tab" aria-selected="${g[0] === cur}" class="${g[0] === cur ? 'on' : ''}" data-act="fb.tab" data-v="${g[0]}">${g[1]}</button>`).join('')}</div><div class="fbx-card">${groups[cur]()}</div>`;
}
const fbLeftSync = () => { const l = document.querySelector('.fbt-left'); if (l) { const y = l.scrollTop; l.innerHTML = fbLeftHTML(); l.scrollTop = y; } };
ACT['fb.tab'] = d => { if (d.v === 'share') return ACT['fb.view']({ v: 'share' }); FBX.tab = d.v; if (d.v !== 'fields') FBX.adding = false; if (d.v !== 'after') FBX.want2 = '';
  const side = document.querySelector('.fbx .fb-side'); if (side) { side.innerHTML = fbSideHTML(); side.scrollTop = 0; fbLeftSync(); } else render(); };
ACT['fb.open'] = d => { if (d.v) FB.style.open = true; else delete FB.style.open; fbTouch(); render(); };
ACT['fb.flow'] = d => { FB.flow = d.v === 'steps' ? 'steps' : ''; FBX.step = 0; FBX.selShown = null; fbTouch(); render(); if (FB.flow !== 'steps' && ((FB.branches || []).length || (FB.ends || []).length)) toast('Your logic and endings are kept, but they only work while the form is conversational.'); };
const fbStepCount = () => cfSteps(FB).reduce((n, g) => n + g.length, 0);
// The path view is worth offering only once the form has more than one page, or an answer that skips or ends it.
const fbHasPath = () => cfPages(FB).length > 1 || (FB.rules || []).length > 0 || FB.fields.some(f => (f.logic || []).length);
VIEWS['form-edit'] = () => {
  if (!FB) { setTimeout(() => go('forms'), 0); return ''; }
  const lead = FB.kind === 'lead', view = ['map', 'stats', 'share'].includes(FBX.view) && (lead || FBX.view === 'share') ? FBX.view : 'build', steps = FB.flow === 'steps', trying = view === 'build' && FBX.mode === 'try', paths = cfTalk(FB) || ftCalcs().length > 0 || FB.fields.some(f => f.num);
  const seg = (act, list, cur, label) => `<div class="seg" role="group"${label ? ` aria-label="${label}"` : ''}>${list.map(([v, l]) => `<button type="button" class="${cur === v ? 'on' : ''}" data-act="${act}" data-v="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
  const top = [['build', 'Create'], lead && ['map', 'Flow'], ['share', lead ? 'Share' : 'Send it'], lead && HOSTED && ['stats', 'Results']].filter(Boolean);
  const canvas = `<div class="fb-main"><div class="fb-pv-head">${trying ? `<span class="small muted">Preview. Nothing is sent or saved here.</span><div class="row fbx-tools">${seg('fb.size', [['', 'Computer'], ['1', 'Phone']], FBX.phone ? '1' : '', 'Screen size')}<button type="button" class="btn sm ghost" data-act="fb.mode" data-v="try">Start over</button><button type="button" class="btn sm primary" data-act="fb.mode" data-v="edit">Back to editing</button></div>`
    : `${seg('fb.flow', [['steps', 'Conversational'], ['', 'All on one page']], steps ? 'steps' : '', 'How questions are shown')}<div class="row fbx-tools">${steps ? `<div class="fbx-stepnav"><button type="button" class="btn sm ghost" data-act="fb.step" data-dir="-1" aria-label="Previous question">‹</button><span class="small" id="fb-step-n"></span><button type="button" class="btn sm ghost" data-act="fb.step" data-dir="1" aria-label="Next question">›</button></div>` : fbColsRow()}</div>`}</div>
    <div class="${trying && paths ? 'ft-try' : 'ft-plain'}"><div class="fb-pv fbx-canvas${trying && FBX.phone ? ' phone' : ''}${steps ? ' one' : ''}"><div id="fb-preview"></div></div>${trying && paths ? '<aside id="ft-path" class="ft-path" aria-live="polite" aria-label="What this test did"></aside>' : ''}</div></div>`;
  const body = view === 'share' ? `<div class="fbt-page"><div class="fbt-sheet"><h2>${lead ? 'Put your form to work' : 'Send it to a client'}</h2>${FBX.dirty ? '<p class="note small" style="margin:12px 0">You have changes that are not saved. People see the form as it was last saved.</p>' : ''}<div id="fb-share" data-sec="Share">${fbShareBody()}</div></div></div>`
    : view === 'stats' ? `<div class="fbt-page"><div class="fbt-sheet"><div class="row between" style="margin-bottom:14px"><h2>How far people get</h2>${fbStatsPick()}</div><div class="fbs-wrap">${fbStatsHTML()}</div></div></div>`
    : view === 'map' ? `<div class="fbt-page"><div class="fbt-sheet wide"><h2>Where each answer leads</h2><p class="small muted" style="margin:4px 0 14px">${FB.flow === 'steps' ? 'Every rule, in the place where it is decided. To walk a path yourself, press Create, then Preview.' : 'Add a branch to skip people ahead, end the form early, or send them to another page.'}</p><div class="fbx-canvas fbm-wrap">${fbMapHTML()}</div></div></div>`
    : trying ? canvas : `<aside class="fbt-left" aria-label="Questions">${fbLeftHTML()}</aside>${canvas}<aside class="fb-side fbt-right" aria-label="Settings">${fbSideHTML()}</aside>`;
  return `<div class="fbt" id="fbt"><header class="fbt-top"><div class="fbt-name"><a href="#forms" data-act="fb.back" class="back">‹ Forms</a><input data-fb="name" id="fb-name" aria-label="Form name" title="Form name" value="${esc(FB.name)}"></div>
    <nav class="fbt-nav" aria-label="Form">${top.map(x => `<button type="button" class="${view === x[0] ? 'on' : ''}" data-act="fb.view" data-v="${x[0]}" id="fb-v-${x[0]}" aria-current="${view === x[0] ? 'page' : 'false'}">${x[1]}</button>`).join('')}</nav>
    <div class="fbt-do"><span class="small muted" id="fb-dirty">${FBX.dirty ? 'Unsaved changes' : 'Saved'}</span>${view === 'build' && !trying ? '<button type="button" class="btn" data-act="fb.mode" data-v="try">Preview</button>' : ''}<button class="btn primary" data-act="fb.save">Save form</button></div></header>
    <div class="fbx fbt-body v-${view}${trying ? ' trying' : ''}">${body}</div></div>`;
};
/* ---------- Results: how far people get ----------
   The public form counts, per day, how often it was opened, started and sent, and how many people answered each question
   (form_stats in src/worker.js; counts only). This page turns that into one bar per question and names the biggest drop. */
let FBS = { key: '', data: null, err: '', busy: false };
/* The time frame: a ready-made one, or any two days (both included). The ready-made one is remembered on this device; picked dates are not, they go stale. */
const FBS_PERIODS = [['today', 'Today'], ['yesterday', 'Yesterday'], ['two', 'Today and yesterday'], ['d7', 'Last 7 days'], ['d30', 'Last 30 days'], ['d90', 'Last 90 days'], ['month', 'This month'], ['lastmonth', 'Last month'], ['year', 'This year'], ['all', 'All time'], ['pick', 'Pick dates…']];
let FBSP = null;
const fbsPer = () => { if (!FBSP) { let k = ''; try { k = localStorage.getItem('crm-form-per') || ''; } catch (e) { /* not remembered */ } FBSP = { k: k !== 'pick' && FBS_PERIODS.some(x => x[0] === k) ? k : 'd30', from: '', to: '' }; } return FBSP; };
// Today where the studio is: the server counts by that day, also when the owner is looking from somewhere else.
const fbsToday = () => { const z = (S.settings.studio || {}).tz; try { return new Intl.DateTimeFormat('en-CA', { timeZone: z || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); } catch (e) { return today(); } };
function fbsRange(p) {
  const t = fbsToday(), m = t.slice(0, 7) + '-01', back = n => [addDays(t, -n), t];
  if (p.k === 'pick') return p.from <= p.to ? [p.from, p.to] : [p.to, p.from];
  if (p.k === 'yesterday') return [addDays(t, -1), addDays(t, -1)];
  if (p.k === 'month') return [m, t]; if (p.k === 'year') return [t.slice(0, 4) + '-01-01', t]; if (p.k === 'all') return ['0000-01-01', t];
  if (p.k === 'lastmonth') { const e = addDays(m, -1); return [e.slice(0, 7) + '-01', e]; }
  return back({ today: 0, two: 1, d7: 6, d90: 89 }[p.k] ?? 29);
}
const fbsWhen = () => { const p = fbsPer(), [a, b] = fbsRange(p); return p.k === 'all' ? 'Everything counted so far' : a === b ? fmtD(a) : `${fmtD(a)} to ${fmtD(b)}`; };
function fbStatsPick() {
  const p = fbsPer(), day = (k, l, v) => `<label class="fbs-day"><span>${l}</span><input class="inp" type="date" id="fbs-${k}" data-chg="fb.statsDay" data-k="${k}" value="${v}" max="${fbsToday()}"></label>`;
  return `<div class="fbs-pick"><div class="row"><select class="inp" data-chg="fb.statsPer" id="fbs-per" aria-label="Time frame">${opts(FBS_PERIODS, p.k)}</select><button type="button" class="btn sm ghost" data-act="fb.statsNew" id="fbs-new">Refresh</button></div>
    ${p.k === 'pick' ? `<div class="row">${day('from', 'From', p.from)}${day('to', 'To', p.to)}</div>` : ''}<span class="small muted" id="fbs-when">${esc(fbsWhen())}</span></div>`;
}
CHG['fb.statsPer'] = v => { const p = fbsPer(); if (v === 'pick') { const [a, b] = p.k === 'all' ? [addDays(fbsToday(), -29), fbsToday()] : fbsRange(p); p.from = a; p.to = b; } p.k = v; if (v !== 'pick') try { localStorage.setItem('crm-form-per', v); } catch (e) { /* not remembered */ } fbStatsLoad(); render(); };
let fbsWait = 0;
CHG['fb.statsDay'] = (v, d) => { if (!/^\d{4}-\d\d-\d\d$/.test(v || '') || v < '2000') return; fbsPer()[d.k === 'to' ? 'to' : 'from'] = v; clearTimeout(fbsWait); fbsWait = setTimeout(() => { fbStatsLoad(); fbStatsDraw(); }, 350); };
ACT['fb.statsNew'] = () => { fbStatsLoad(true); fbStatsDraw(); };
function fbStatsLoad(force) {
  if (!FB || !FB.token || !HOSTED) return; const [from, to] = fbsRange(fbsPer()), key = [FB.token, from, to].join('|'); if (FBS.key === key && (FBS.busy || (!force && (FBS.data || FBS.err)))) return;
  const mine = FBS = { key, data: null, err: '', busy: true };   // an answer that comes in after another time frame was picked goes to its own box, not on screen
  api('GET', `/api/formstats?token=${encodeURIComponent(FB.token)}&from=${from}&to=${to}`).then(j => { mine.data = j; }).catch(e => { mine.err = e.message || 'The results could not be loaded.'; }).then(() => { mine.busy = false; if (mine === FBS && FB && FBX.view === 'stats') fbStatsDraw(); });
}
// Only the numbers are drawn again, so a date can be typed without the box being swapped out under the cursor.
function fbStatsDraw() { const w = document.querySelector('.fbs-wrap'); if (!w) return render(); w.innerHTML = fbStatsHTML(); const l = document.getElementById('fbs-when'); if (l) l.textContent = fbsWhen(); }
// One row per question someone can answer, in the order people meet them. "left" is how many of the people who started did not answer it.
function fbStatsRows(d) {
  const qs = FB.fields.filter(f => !CF_LAYOUT.includes(f.type) && f.type !== 'hidden'), start = Math.max(d.start, ...qs.map(f => d.q[f.id] || 0), d.done), rows = []; let prev = start;
  qs.forEach((f, i) => { const n = d.q[f.id] || 0, drop = Math.max(0, prev - n); rows.push({ id: f.id, n: i + 1, label: f.label || 'Question ' + (i + 1), got: n, pct: start ? Math.round(n / start * 100) : 0, drop, dropPct: prev ? Math.round(drop / prev * 100) : 0, optional: !f.required }); if (n < prev) prev = n; });
  const worst = rows.filter(r => r.drop > 0).sort((a, b) => b.drop - a.drop || a.n - b.n)[0] || null;
  return { rows, start, worst, sendDrop: Math.max(0, prev - d.done), sendPct: prev ? Math.round(Math.max(0, prev - d.done) / prev * 100) : 0 };
}
function fbStatsHTML() {
  const d = FBS.data, pc = (a, b) => (b ? Math.round(a / b * 100) + '%' : '—'), tile = (id, l, v, n) => `<div class="fbs-tile" id="${id}"><span>${l}</span><b>${v}</b><em>${n || ''}</em></div>`;
  if (FBS.err) return `<div class="fbs"><p class="note">${esc(FBS.err)}</p></div>`;
  if (!d) return '<div class="fbs"><p class="small muted">Loading the results…</p></div>';
  const r = fbStatsRows(d), any = d.view || r.start || d.done;
  if (!any) return `<div class="fbs">${empty('No visits counted yet', d.first ? 'Nobody opened this form in this time frame. Try a different one.' : 'Counting starts the first time someone opens the live form. Share its link or put it on your site, then check back.')}</div>`;
  const top = r.worst && r.worst.drop >= r.sendDrop ? `<p class="fbs-call" id="fbs-worst"><b>Biggest drop: question ${r.worst.n}.</b> ${r.worst.drop} of the ${r.worst.drop + r.worst.got} people who reached “${esc(r.worst.label)}” stopped there (${r.worst.dropPct}%).${r.worst.optional ? ' It is not required, so some of them may have skipped it and kept going.' : ''}</p>` : r.sendDrop ? `<p class="fbs-call" id="fbs-worst"><b>Biggest drop: the Send button.</b> ${r.sendDrop} people answered the last question and did not send the form (${r.sendPct}%).</p>` : '';
  return `<div class="fbs"><div class="fbs-tiles">${tile('fbs-view', 'Opened', d.view, '')}${tile('fbs-start', 'Started', r.start, d.view ? pc(r.start, d.view) + ' of those who opened it' : '')}${tile('fbs-done', 'Sent', d.done, r.start ? pc(d.done, r.start) + ' of those who started' : '')}</div>
    ${top}
    <div class="fbs-list" id="fbs-list">${r.rows.map(x => `<div class="fbs-row${r.worst && r.worst.id === x.id && r.worst.drop >= r.sendDrop ? ' worst' : ''}" data-q="${esc(x.id)}"><div class="fbs-q"><span class="fbs-n">${x.n}</span><span class="fbs-l">${esc(x.label)}</span></div><div class="fbs-bar"><i style="width:${x.pct}%"></i></div><div class="fbs-nums"><b>${x.pct}%</b><span>${x.got} answered</span>${x.drop ? `<em>${x.drop} left here</em>` : '<em class="ok">No one left</em>'}</div></div>`).join('')}
      <div class="fbs-row send${top && !(r.worst && r.worst.drop >= r.sendDrop) ? ' worst' : ''}"><div class="fbs-q"><span class="fbs-n">✓</span><span class="fbs-l">Sent the form</span></div><div class="fbs-bar"><i style="width:${r.start ? Math.round(d.done / r.start * 100) : 0}%"></i></div><div class="fbs-nums"><b>${pc(d.done, r.start)}</b><span>${d.done} sent</span>${r.sendDrop ? `<em>${r.sendDrop} left here</em>` : '<em class="ok">No one left</em>'}</div></div></div>
    <p class="small muted" style="margin-top:14px">Each bar is the share of people who started the form and answered that question. ${d.first ? 'Counting began on ' + esc(fmtD(d.first)) + '.' : ''} Only counts are kept, never who it was. A question a rule skips, or one that is not required, shows fewer answers without anyone leaving.</p></div>`;
}
/* ---------- the live preview: click text to edit it, drag fields to move them ---------- */
const FBX_CSS = `.cf-pick{position:relative}
.fb-tok{display:inline-block;padding:0 .4em;margin:0 .05em;border-radius:.4em;background:color-mix(in srgb,var(--cf-accent) 20%,transparent);color:inherit;font-weight:600;cursor:pointer;user-select:none;line-height:1.35}.fb-tok i{font-style:normal;opacity:.65;font-weight:400}.fb-tok.gone{background:#d43c3c33}
[data-ed]{cursor:text}[data-ed],[data-ed]:focus,[data-ed]:focus-visible{outline:0!important;box-shadow:none!important}span[data-ed]{display:inline-block;min-width:1.5em;text-decoration:inherit}
.cf-pick:hover,.cf-on,.cf-on:hover{outline:0}
[data-ed]:empty::before{content:attr(data-ph);opacity:.5}
.fbx-grip{position:absolute;left:-24px;top:0;width:24px;height:26px;display:none;place-items:center;cursor:grab;color:var(--cf-muted);font-size:16px;line-height:1;user-select:none}
.cf-pick:hover>.fbx-grip,.cf-on>.fbx-grip{display:grid}
.fbx-bar{position:absolute;right:0;top:-17px;display:flex;gap:1px;background:#16181f;border-radius:8px;padding:2px;z-index:3;box-shadow:0 2px 8px rgba(0,0,0,.25)}.cf-steps .fbx-bar,.cf-steps .fbx-grip{display:none!important}
.fbx-bar button{white-space:nowrap;font:600 12px/1 system-ui,sans-serif;border:0;background:none;color:#fff;padding:6px 8px;border-radius:6px;cursor:pointer}.fbx-bar button:hover{background:rgba(255,255,255,.18)}.fbx-bar button[disabled]{opacity:.35;cursor:default}
.fbx-before{box-shadow:0 -4px 0 var(--cf-accent)}.fbx-after{box-shadow:0 4px 0 var(--cf-accent)}.fbx-left{box-shadow:-4px 0 0 var(--cf-accent)}.fbx-right{box-shadow:4px 0 0 var(--cf-accent)}
.cf-btn [data-ed]{min-width:2em}`;
const fbRoot = () => { const h = document.getElementById('fb-preview'); return h && h.shadowRoot; };
function fbPut(path, v) { const parts = path.split('.'), key = parts.pop(); let o = FB; for (const k of parts) { if (o[k] == null) return; o = o[k]; } o[key] = v; fbTouch(); }
// Keep the left side in step with text typed on the form, without redrawing either side.
function fbSync(path, v) {
  const m = path.match(/^fields\.(\d+)\.options\.\d+$/), inp = document.querySelector(`[data-fb="${m ? `fields.${m[1]}.options` : path}"]`);
  if (inp) inp.value = m ? FB.fields[m[1]].options.join('\n') : v; { const box = !m && document.querySelector(`[data-ft="${path}"]`); if (box) box.innerHTML = ftHTML(v); }
  const l = path.match(/^fields\.(\d+)\.label$/); if (l) { const r = document.querySelector(`.fb-row[data-i="${l[1]}"] .fb-row-label`); if (r) r.textContent = cfSaid(v, FB) || fbTypeName(FB.fields[l[1]].type); }
}
function fbFocusEd(path) { const root = fbRoot(), el = root && root.querySelector(`[data-ed="${path}"]`); if (!el) return; el.focus(); try { const r = document.createRange(); r.selectNodeContents(el); const s = (root.getSelection ? root.getSelection() : window.getSelection()); s.removeAllRanges(); s.addRange(r); } catch (x) { /* the caret stays where the browser put it */ } }
function fbBar(el) {
  const i = FB.fields.findIndex(f => f.id === el.dataset.fid), bar = document.createElement('div'); bar.className = 'fbx-bar'; bar.setAttribute('contenteditable', 'false');
  bar.innerHTML = `<button type="button" data-x="up" aria-label="Move up"${i <= 0 ? ' disabled' : ''}>↑</button><button type="button" data-x="down" aria-label="Move down"${i >= FB.fields.length - 1 ? ' disabled' : ''}>↓</button><button type="button" data-x="add">+ Add below</button><button type="button" data-x="dup">Duplicate</button><button type="button" data-x="rm">Delete</button>`; el.appendChild(bar);
  const box = el.closest('.cf-box'); if (box && bar.getBoundingClientRect().left < box.getBoundingClientRect().left) { bar.style.right = 'auto'; bar.style.left = '0'; }   // a question in the first of several columns
}
// Called every time the preview is drawn: marks what can be typed into and adds the handles.
function fbDecorate(root) {
  const css = document.createElement('style'); css.textContent = FBX_CSS; root.appendChild(css);
  const ed = (el, path, ph, multi) => { if (!el) return; el.setAttribute('contenteditable', 'plaintext-only'); if (el.contentEditable !== 'plaintext-only') el.setAttribute('contenteditable', 'true'); el.dataset.ed = path; el.dataset.ph = ph || 'Type here'; { const v = ftGet(path); if (cfHasTok(v)) el.innerHTML = ftHTML(v); } if (multi) el.dataset.multi = '1'; el.spellcheck = false; };
  // A label holds the text and sometimes a star: the text gets its own span so only it is typed into.
  const split = (box, path, text, ph) => { if (!box) return; const star = box.querySelector('.cf-req'), sp = document.createElement('span'); sp.textContent = text || ''; box.textContent = ''; box.appendChild(sp); if (star) { box.appendChild(document.createTextNode(' ')); box.appendChild(star); } ed(sp, path, ph); };
  ed(root.querySelector('.cf-title'), 'name', 'Form name'); ed(root.querySelector('.cf-intro'), 'intro', 'Intro text', true);
  root.querySelectorAll('.cf-pick').forEach(el => {
    const i = FB.fields.findIndex(f => f.id === el.dataset.fid), fl = FB.fields[i]; if (!fl) return; const p = `fields.${i}.`, lab = el.querySelector('.cf-label');
    if (lab) { lab.removeAttribute('for'); split(lab, p + 'label', fl.label, 'Question'); }
    if (fl.type === 'checkbox') split(el.querySelector('.cf-opt > span'), p + 'label', fl.label, 'Label');
    if (fl.type === 'radio' || fl.type === 'checks') el.querySelectorAll('.cf-opt > span').forEach((sp, k) => ed(sp, p + 'options.' + k, 'Choice'));
    if (fl.type === 'button') ed(el.querySelector('.cf-lbtn'), p + 'label', 'Words on the button');
    if (fl.type === 'heading') ed(el.querySelector('.cf-h'), p + 'label', 'Heading');
    if (fl.type === 'paragraph') ed(el.querySelector('.cf-p'), p + 'text', 'Text', true);
    if (fl.type === 'statement') { ed(el.querySelector('.cf-h'), p + 'label', 'Headline'); ed(el.querySelector('.cf-p'), p + 'text', 'Message', true); }
    if (fl.help && !CF_LAYOUT.includes(fl.type) && fl.type !== 'hidden') ed(el.querySelector('.cf-help'), p + 'help', 'Help text');
    const g = document.createElement('span'); g.className = 'fbx-grip'; g.draggable = true; g.textContent = '⠿'; g.title = 'Drag to move'; g.setAttribute('contenteditable', 'false'); el.appendChild(g);
    if (FBX.sel === fl.id) fbBar(el);
  });
}
// Selecting a field on the form redraws only the left side, so the place you clicked keeps its caret.
function fbPick(id) {
  if (FBX.sel === id && !FBX.adding && FBX.tab === 'fields') return; FBX.sel = id; FBX.selShown = id; FBX.adding = false; FBX.tab = 'fields';
  const side = document.querySelector('.fbx .fb-side'); if (side) { side.innerHTML = fbSideHTML(); side.scrollTop = 0; } fbLeftSync();
  const root = fbRoot(); if (root) { root.querySelectorAll('.cf-on').forEach(x => x.classList.remove('cf-on')); root.querySelectorAll('.fbx-bar').forEach(x => x.remove()); const el = root.querySelector(`.cf-pick[data-fid="${id}"]`); if (el) { el.classList.add('cf-on'); fbBar(el); } }
  fbToSide();
}
// On a narrow screen the settings sit under the form, so picking a question brings them into view.
function fbToSide() { if (typeof window === 'undefined' || window.innerWidth > 980) return; const side = document.querySelector('.fbx .fb-side'); if (side) side.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
// One question at a time: the preview shows the same single question a visitor would see.
function fbStepShow(root) {
  const sts = Array.from(root.querySelectorAll('.cf-st')), n = sts.length; if (!n) return;
  if (FBX.sel && FBX.selShown !== FBX.sel) { const k = sts.findIndex(el => el.querySelector(`[data-fid="${FBX.sel}"]`)); if (k >= 0) FBX.step = k; FBX.selShown = FBX.sel; }
  FBX.step = Math.max(0, Math.min(FBX.step || 0, n - 1));
  root.querySelectorAll('.cf-pg').forEach(el => { el.hidden = false; }); sts.forEach((el, k) => { el.hidden = k !== FBX.step; el.classList.remove('cf-in', 'cf-in-b'); });
  const box = root.querySelector('.cf-box'), bar = root.querySelector('.cf-prog i'), back = root.querySelector('.cf-back'), lbl = document.getElementById('fb-step-n');
  if (bar) bar.style.width = Math.round(100 * FBX.step / Math.max(1, n)) + '%'; if (box) box.classList.toggle('cf-started', FBX.step > 0); if (back) back.hidden = FBX.step === 0;
  if (lbl) lbl.textContent = `Question ${FBX.step + 1} of ${n}`;
  return FBX.step >= n - 1;
}
function fbDropAt(root, e) {
  const els = Array.from(root.querySelectorAll('.cf-pick')).filter(el => el.getClientRects().length), idx = el => FB.fields.findIndex(f => f.id === el.dataset.fid);
  // Questions that sit side by side make one row: there, left or right of a question decides.
  const rows = []; els.forEach(el => { const r = el.getBoundingClientRect(), row = rows[rows.length - 1], last = row && row.its[row.its.length - 1]; if (row && r.top < row.bottom - 4 && r.left >= last.r.right - 2) { row.its.push({ el, r }); row.bottom = Math.max(row.bottom, r.bottom); } else rows.push({ its: [{ el, r }], bottom: r.bottom }); });
  for (const row of rows) {
    if (row.its.length === 1) { const { el, r } = row.its[0]; if (e.clientY < r.top + r.height / 2) return { el, cls: 'fbx-before', index: idx(el) }; continue; }
    if (e.clientY > row.bottom) continue; const hit = row.its.find(x => e.clientX < x.r.left + x.r.width / 2); if (hit) return { el: hit.el, cls: 'fbx-left', index: idx(hit.el) }; const end = row.its[row.its.length - 1].el; return { el: end, cls: 'fbx-right', index: idx(end) + 1 };
  }
  const last = els[els.length - 1]; return last ? { el: last, cls: 'fbx-after', index: idx(last) + 1 } : { el: null, cls: '', index: FB.fields.length };
}
const fbUnmark = root => root.querySelectorAll('.fbx-before,.fbx-after,.fbx-left,.fbx-right').forEach(x => x.classList.remove('fbx-before', 'fbx-after', 'fbx-left', 'fbx-right'));
function fbWire(root) {
  if (root.__fb) return; root.__fb = true;
  const edOf = e => e.target && e.target.closest && e.target.closest('[data-ed]');
  root.addEventListener('input', e => { const el = edOf(e); if (!el || !FB) return; const raw = el.querySelector('.fb-tok') ? ftRead(el) : String(el.innerText || '').replace(/\u00a0/g, ' '), v = el.dataset.multi ? raw.replace(/\n$/, '') : raw.replace(/\s*\n\s*/g, ' '); fbPut(el.dataset.ed, v); fbSync(el.dataset.ed, v); });
  root.addEventListener('keydown', e => {
    const el = edOf(e); if (!el) return; if (e.key === 'Escape') return el.blur(); if (e.key !== 'Enter' || (el.dataset.multi && !e.metaKey && !e.ctrlKey)) return; e.preventDefault();
    const m = el.dataset.ed.match(/^fields\.(\d+)\.options\.(\d+)$/); if (!m) return el.blur();
    const fl = FB.fields[m[1]], at = Number(m[2]) + 1, was = (fl.options || []).slice(); fl.options = (fl.options || []).filter((x, k) => x || k < at); fl.options.splice(at, 0, 'New choice'); ftOpts(fl, was, fl.options); fbTouch(); render(); fbFocusEd(`fields.${m[1]}.options.${at}`);   // Enter on a choice adds the next one
  });
  root.addEventListener('focusout', e => { const el = edOf(e); if (!el || !FB) return; const m = el.dataset.ed.match(/^fields\.(\d+)\.options\.\d+$/); if (m && FB.fields[m[1]] && (FB.fields[m[1]].options || []).some(x => !String(x).trim())) { const fl = FB.fields[m[1]], was = fl.options; fl.options = was.filter(x => String(x).trim()); ftOpts(fl, was, fl.options); render(); } });
  root.addEventListener('click', e => {
    const x = e.target.closest && e.target.closest('[data-x]');
    if (x) { e.preventDefault(); e.stopPropagation(); const i = FB.fields.findIndex(f => f.id === x.closest('.cf-pick').dataset.fid); if (i < 0) return; if (x.dataset.x === 'add') { FBX.sel = FB.fields[i].id; return ACT['fb.addHere'](); } return ACT[{ up: 'fb.move', down: 'fb.move', dup: 'fb.dup', rm: 'fb.rm' }[x.dataset.x]]({ i: i, dir: x.dataset.x === 'up' ? -1 : 1 }); }
    { const c = e.target.closest && e.target.closest('.fb-tok'), box = c && c.closest('[data-ed]'); if (box) { e.preventDefault(); e.stopPropagation(); return ftEdit(box.dataset.ed, [...box.querySelectorAll('.fb-tok')].indexOf(c), c); } }
    if (edOf(e)) e.preventDefault();   // typing into a label must not tick its box
  }, true);
  ['keyup', 'mouseup'].forEach(k => root.addEventListener(k, e => { const el = edOf(e); if (el) ftMark(el); }));
  root.addEventListener('dragstart', e => { const g = e.target.closest && e.target.closest('.fbx-grip'); if (!g) return; const el = g.closest('.cf-pick'); fbDrag = { from: FB.fields.findIndex(f => f.id === el.dataset.fid) }; try { e.dataTransfer.setData('text/plain', 'field'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setDragImage(el, 12, 12); } catch (x) { /* the browser draws its own */ } });
  root.addEventListener('dragover', e => { if (!fbDrag) return; e.preventDefault(); fbUnmark(root); const t = fbDropAt(root, e); if (t.el) t.el.classList.add(t.cls); });
  root.addEventListener('dragleave', e => { if (!e.relatedTarget) fbUnmark(root); });
  root.addEventListener('drop', e => {
    if (!fbDrag) return; e.preventDefault(); e.stopPropagation(); const at = fbDropAt(root, e).index, d = fbDrag; fbDrag = null; fbUnmark(root);
    if (d.type) return fbInsert(fbNewField(d.type), at);
    if (d.from < 0 || at === d.from || at === d.from + 1) return; let id = ''; fbStruct(() => { const m = FB.fields.splice(d.from, 1)[0]; FB.fields.splice(at > d.from ? at - 1 : at, 0, m); id = m.id; }); FBX.sel = id; FBX.selShown = id; fbTouch(); render();
  });
}
// The preview is as tall as the space left on the screen, so its own scrollbar reaches the end of the form.
function fbFit() { if (document.getElementById('fbt')) return;   // the full-screen builder sizes itself
  const box = document.querySelector('.fbx-canvas'), side = document.querySelector('.fbx .fb-side'); if (!box) return; if (window.innerWidth <= 980) { box.style.maxHeight = box.style.height = ''; if (side) side.style.maxHeight = ''; return; } const room = el => Math.max(420, window.innerHeight - Math.max(0, el.getBoundingClientRect().top) - 12) + 'px'; box.style.maxHeight = 'none'; box.style.height = room(box); if (side) side.style.maxHeight = room(side); }
// Side by side questions need more room than the space beside the settings, so the form is drawn a little smaller there and still shows every column.
function fbZoom(h) { h.style.zoom = ''; const n = cfCols(FB), need = n === 3 ? 780 : 600, have = h.clientWidth || 0; if (n > 1 && have >= 480 && have < need && !(FBX.mode === 'try' && FBX.phone)) h.style.zoom = Math.round(have / need * 100) / 100; }
function fbPreview() {
  if (!FB) return; const box = document.querySelector('.fbx-canvas'), key = FBX.view === 'map' ? 'map' : 'pv'; fbFit();
  if (FBX.view === 'map' && document.getElementById('fb-map')) { if (box && FBX.top) box.scrollTop = FBX.top[key] || 0; return fbMapLines(); }
  const h = document.getElementById('fb-preview'); if (!h) return; fbZoom(h);
  if (FBX.mode === 'try') {
    // Trying the form: nothing is sent and no call is booked. A stand-in shows where the calendar comes, so the whole flow can be walked.
    const calStand = (a, opt) => new Promise(done => { const old = h.parentNode.querySelector('.fb-calstand'); if (old) old.remove(); const box = document.createElement('div'); box.className = 'fb-calstand'; box.innerHTML = `<div class="fb-calstand-in"><b>Your calendar shows here</b><p class="small muted">${(opt && opt.end ? (((FB.ends || []).find(e => e.id === opt.end) || {}).cal || {}).with !== 'calendly' : FB.booking && FB.booking.with === 'elevate') ? 'Your Elevate scheduler' : 'Your Calendly page'} opens in this spot, with their name and email filled in. Nothing is booked in a test.</p><div class="row" style="justify-content:center;margin-top:12px">${opt && opt.back ? '<button type="button" class="btn sm" data-k="0">Back to the questions</button>' : ''}<button type="button" class="btn sm primary" data-k="1">Pretend they booked</button></div></div>`; h.style.display = 'none'; h.parentNode.insertBefore(box, h.nextSibling); box.addEventListener('click', e => { const k = e.target.closest('[data-k]'); if (!k) return; box.remove(); h.style.display = ''; done(k.dataset.k === '1'); }); });
    const bk = FB.kind === 'lead' && ((FB.booking && ['after', 'gate', 'middle'].includes(FB.booking.when)) || (cfTalk(FB) && (FB.ends || []).some(e => e.go === 'cal'))), pathOf = a => cfTalk(FB) ? cfWalk(FB, a) : (G => ({ G, seen: G.map((x, n) => n), a: cfCalcs(FB, a), end: null, gone: false, hits: [] }))(cfGroups(FB)), tell = (a, done) => { if (document.getElementById('ft-path')) ftPath(pathOf(a), done); };
    const root = cfMount(h, FB, { shadow: true, look: cfLook(), paged: true, onSubmit: async a => { tell(a, true); return {}; }, onEnd: a => tell(a, true), onFile: async x => ({ name: x.name }), onCalendar: bk ? calStand : null }); tell({}, false);
    if (!root.__tell) { root.__tell = true; ['change', 'input'].forEach(k => root.addEventListener(k, () => { const f = root.querySelector('form.cf-form'); if (f && FB && FBX.mode === 'try') tell(cfRead(f, FB), false); })); } return; }
  // An ending is open on the right: it is shown as people will see it.
  const e0 = FBX.tab === 'ending' && (FB.ends || []).find(e => e.id === FBX.endId); if (e0) { const r0 = cfMount(h, Object.assign({}, FB, { fields: [] }), { shadow: true, look: cfLook(), pick: true }), css = [...r0.querySelectorAll('style')].map(x => x.outerHTML).join(''), t = { ...e0, title: '', body: '' }; r0.innerHTML = css + `<style>${FBX_CSS}</style>` + (e0.go === 'cal' ? '<div style="text-align:center;padding:22px 16px 0;font:500 14px/1.5 system-ui,sans-serif;color:#8a90a2">The calendar shows first. This is what they see once they have booked.</div>' : '') + cfFinishHTML(FB, { look: cfLook(), paged: true }, t, {}); const ti = r0.querySelector('.cf-title'); ti.innerHTML = ftHTML(e0.title || FB.thanks || 'Thank you!'); if (e0.body) { const b = document.createElement('p'); b.innerHTML = ftHTML(e0.body).replace(/\n/g, '<br>'); ti.after(b); } r0.__fb = false; const nav = document.querySelector('.fbx-stepnav'); if (nav) nav.style.visibility = 'hidden'; return; }
  { const nav = document.querySelector('.fbx-stepnav'); if (nav) nav.style.visibility = ''; }
  const steps = FB.flow === 'steps', o = { shadow: true, look: cfLook(), pick: true, sel: FBX.sel, onPick: fbPick, onDraw: fbDecorate, onNext: () => { if (steps) { FBX.step = (FBX.step || 0) + 1; fbPreview(); } }, onBack: () => { FBX.step = Math.max(0, (FBX.step || 0) - 1); fbPreview(); } };
  if (steps) o.paged = true;
  const root = cfMount(h, FB, o); fbWire(root);
  const last = steps ? fbStepShow(root) : true, btn = root.querySelector('.cf-btn');
  // The button is typed into as well: the send button's text, or a Message's own button when that is the screen showing.
  const msg = steps && last === false ? cfStepMsg(cfSteps(FB).reduce((all, g) => all.concat(g), [])[FBX.step]) : null;
  if (btn && (last !== false || msg)) { const sp = document.createElement('span'); sp.innerHTML = ftHTML(msg ? msg.btn || 'Okay' : btn.dataset.send || ''); btn.textContent = ''; btn.appendChild(sp); sp.setAttribute('contenteditable', 'plaintext-only'); if (sp.contentEditable !== 'plaintext-only') sp.setAttribute('contenteditable', 'true'); sp.dataset.ed = msg ? `fields.${FB.fields.indexOf(msg)}.btn` : 'style.btnLabel'; sp.dataset.ph = 'Button text'; sp.spellcheck = false; } else if (btn) btn.textContent = 'Next';
  const on = root.querySelector('.cf-on'); if (box && FBX.top && FBX.top[key] != null && !steps) box.scrollTop = FBX.top[key];
  if (on && box && FBX.selShown !== FBX.sel) { FBX.selShown = FBX.sel; const a = on.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.top < b.top || a.bottom > b.bottom) box.scrollTop += a.top - b.top - 40; }
}
// A redraw must not send the preview or the map back to the top.
document.addEventListener('scroll', e => { const t = e.target; if (FB && t && t.classList && t.classList.contains('fbx-canvas')) (FBX.top = FBX.top || {})[FBX.view === 'map' ? 'map' : 'pv'] = t.scrollTop; }, true);
if (typeof window !== 'undefined') { window.addEventListener('resize', () => { if (!FB) return; fbFit(); if (FBX.view === 'map') fbMapLines(); }); window.addEventListener('scroll', () => { if (FB) fbFit(); }, { passive: true }); }

/* ---------- flow map: the pages of the form, and where each answer leads ---------- */
const fbHome = r => Math.max(0, cfHome(r, FB));
const fbShort = u => String(u || '').replace(/^https?:\/\//i, '').replace(/\/$/, '').slice(0, 42);
// A rule goes by the name its owner gave it. One without a name is "Rule 1", "Rule 2" by where it sits.
const fbRuleName = (r, n) => String((r && r.name) || '').trim().slice(0, 60) || 'Rule ' + (n + 1);
function fbCondText(r) {
  const parts = (r.when || []).filter(c => c && c.f).map(c => { const fl = FB.fields.find(x => x.id === c.f), op = opWords(c.op); return `<b>${esc(fl ? cfSaid(fl.label, FB) || fl.param || 'a question' : 'a removed question')}</b> ${op}${c.op === 'filled' || c.op === 'empty' ? '' : ` <b>${esc(c.v || '…')}</b>`}`; });
  return parts.length ? parts.join(r.any ? ' <i>or</i> ' : ' <i>and</i> ') : 'a question you choose';
}
// What a branch does, in words. "from" is the page it leaves.
function fbPill(then, o, from) {
  const pages = cfPages(FB).length;
  if (then === 'end' || then === 'endurl') return `<span class="fbm-to bad">Ends here. Nothing is sent${o.url ? '. Then ' + esc(fbShort(o.url)) : ''}</span>`;
  if (then === 'url') return `<span class="fbm-to">After sending, goes to ${esc(fbShort(o.url) || 'a page you choose')}</span>`;
  if (then === 'meta') return `<span class="fbm-to">Sends “${esc(o.event || 'an event')}” to Meta</span>`;
  const to = Number(then === 'page' ? o.to : then);
  if (!(to >= 1 && to <= pages)) return '<span class="fbm-to warn">Choose a page to skip to</span>';
  if (to - 1 <= from) return `<span class="fbm-to warn">Page ${to} is not after this page, so this does nothing</span>`;
  return `<span class="fbm-to go">Skips to page ${to}</span>`;
}
function fbMapRule(r, i) {
  const P = `rules.${i}.`, kind = fbThen(r), sel = (label, path, list, val) => `<label class="field"><span>${label}</span><select data-fb="${path}">${opts(list, val)}</select></label>`, inp = (label, path, val, ph) => `<label class="field"><span>${label}</span><input data-fb="${path}" value="${esc(val || '')}" placeholder="${esc(ph)}"></label>`;
  return `<div class="fbm-edit">${(r.when || []).map((c, j) => fbCondRow('rules', i, c, j)).join('')}
    <div class="row" style="margin-top:8px"><button type="button" class="btn sm" data-act="fb.rlCond" data-i="${i}">Add a condition</button></div>
    <div class="fgrid" style="margin-top:10px">${(r.when || []).length > 1 ? sel('When', P + 'any', [['', 'Every line above is true'], ['1', 'Any line above is true']], r.any ? '1' : '') : ''}${sel('Then', P + 'then', FB_THENS, kind)}
      ${kind === 'page' ? sel('Page to skip to', P + 'to', fbPageList(), String(r.to || '')) : inp(kind === 'end' ? 'Send them to this page (optional)' : 'Page to send them to', P + 'url', r.url, 'https://yourwebsite.com/next-step')}${kind === 'end' ? inp('Or show this message', P + 'msg', r.msg, 'Thanks for your interest.') : kind === 'url' ? inp('Show this message first (optional)', P + 'msg', r.msg, 'Thanks for applying. Taking you to the next step.') : ''}</div></div>`;
}
function fbMapHTML() {
  const spots = cfGroups(FB), spot = cfWhere(FB, spots), pages = cfPages(FB), rules = FB.rules || [], lines = [], bk = FB.booking && FB.booking.when; let bn = 0, ends = false;
  const branch = (text, pill, target, kind, tools, extra) => { const id = 'fbm-b' + (bn++); if (target) lines.push({ from: id, to: target, kind }); if (target === 'fbm-end') ends = true; return `<div class="fbm-b" id="${id}"><div class="fbm-b-row"><div class="grow"><span class="fbm-if">If ${text}</span>${pill}</div><div class="row nowrap">${tools}</div></div>${extra || ''}</div>`; };
  const node = (pg, p) => {
    const shown = pg.filter(fl => fl.type !== 'hidden');
    const qs = shown.map((fl, k) => `${k ? `<button type="button" class="fbm-split" data-act="fbm.split" data-id="${fl.id}"><span>Start a new page here</span></button>` : ''}<button type="button" class="fbm-q${FBX.sel === fl.id ? ' on' : ''}" data-act="fbm.q" data-id="${fl.id}"><span class="grow">${esc(fl.type === 'divider' ? 'Divider' : cfSaid(fl.label, FB) || fbTypeName(fl.type))}</span><span class="tag">${esc(fbTypeName(fl.type))}</span></button>`).join('') || '<p class="small muted">Nothing on this page yet.</p>';
    const own = pg.flatMap(fl => (fl.logic || []).map((r, j) => ({ fl, r, j }))).filter(x => x.r).map(({ fl, r, j }) => { const jump = /^\d+$/.test(String(r.then)), to = Number(r.then), end = r.then === 'end' || r.then === 'endurl';
      return branch(`<b>${esc(fl.label || 'this question')}</b> is <b>${esc(r.is || '…')}</b>`, fbPill(r.then || 'end', r, p), jump && to - 1 > p && to <= pages.length ? 'fbm-p' + (to - 1) : end ? 'fbm-end' : '', jump ? 'go' : 'end', `<button type="button" class="btn sm ghost" data-act="fbm.q" data-id="${fl.id}">Edit</button><button type="button" class="btn sm ghost" data-act="fb.ruleRm" data-i="${FB.fields.indexOf(fl)}" data-j="${j}" aria-label="Remove this branch">✕</button>`); }).join('');
    const combo = rules.map((r, i) => ({ r, i })).filter(x => x.r && fbHome(x.r) === p).map(({ r, i }) => { const open = FBX.mapRule === r.id, kind = fbThen(r), to = Number(r.to);
      return branch(String(r.name || '').trim() ? '<b>' + esc(String(r.name).trim().slice(0, 60)) + '</b>' : fbCondText(r), fbPill(kind, r, p), kind === 'page' && to - 1 > p && to <= pages.length ? 'fbm-p' + (to - 1) : kind === 'end' ? 'fbm-end' : '', kind === 'page' ? 'go' : 'end', `<button type="button" class="btn sm ghost" data-act="fbm.edit" data-id="${r.id}">${open ? 'Done' : 'Edit'}</button><button type="button" class="btn sm ghost" data-act="fb.rlDel" data-i="${i}" aria-label="Remove this branch">✕</button>`, open ? fbMapRule(r, i) : ''); }).join('');
    // Conversational rules sit on the page where they are decided: a jump or an ending after its last question, a show or skip with the question it is about.
    const talk = !cfTalk(FB) ? '' : (FB.branches || []).map((r, i) => ({ r, i })).filter(({ r }) => { const g = spots[['end', 'jump'].includes(r.then) ? cfAfter(r, spot) : spot(r.q)]; return (g ? g.pg : 0) === p; }).map(({ r, i }) => { const bad = ftWrong(r), g = r.then === 'jump' && spots[spot(r.q)], open = FBX.brOpen === r.id;
      return branch(fbCondText(r), bad ? `<span class="fbm-to warn">It ${esc(bad)}</span>` : `<span class="fbm-to go">${{ show: 'Shows', skip: 'Skips', jump: 'Jumps to', end: 'Goes to' }[r.then]} ${esc(r.then === 'end' ? ftEndName(r.end) : ftName(r.q))}</span>`, bad ? '' : r.then === 'end' ? 'fbm-e-' + r.end : g && g.pg > p ? 'fbm-p' + g.pg : '', r.then === 'end' ? 'end' : 'go', open ? '' : `<button type="button" class="btn sm ghost" data-act="ft.brOpen" data-id="${r.id}">Edit</button>`, open ? `<div class="fbm-edit">${ftRule(r, i)}</div>` : ''); }).join('');
    return `<div class="fbm-node" id="fbm-p${p}"><div class="fbm-head"><b>Page ${p + 1}</b><span class="small muted grow">${shown.length} field${shown.length === 1 ? '' : 's'}</span>${p ? `<button type="button" class="btn sm ghost" data-act="fbm.merge" data-p="${p}">Join with page ${p}</button>` : ''}</div>
      <div class="fbm-qs">${qs}</div><div class="fbm-brs">${own}${combo}${talk}${FB.flow === 'steps' ? '<button type="button" class="btn sm" data-act="ft.brAdd" data-map="1">Add a rule</button>' : `<button type="button" class="btn sm" data-act="fbm.add" data-p="${p}">Add a branch</button>`}</div></div>
      <div class="fbm-link"><span>${own || combo || talk ? 'Everyone else' : ''}</span></div>${bk === 'middle' && p === 0 && pages.length > 1 ? '<div class="fbm-cap"><b>Calendar</b><small>They pick a time, then the questions go on</small></div><div class="fbm-link"></div>' : ''}`;
  };
  const body = pages.map(node).join('');
  FBX.lines = lines;
  return `<div class="fbm" id="fb-map"><svg class="fbm-lines" aria-hidden="true"></svg><div class="fbm-col">
    <div class="fbm-cap"><b>Someone opens the form</b><small>${FB.flow === 'steps' ? 'They see one question at a time' : 'They see one page at a time'}</small></div><div class="fbm-link"></div>${body}
    ${bk === 'gate' || (bk === 'middle' && pages.length < 2) ? '<div class="fbm-cap"><b>Calendar</b><small>A time must be booked before the form is sent</small></div><div class="fbm-link"></div>' : ''}
    <div class="fbm-ends"><div class="fbm-cap good" id="fbm-sent"><b>The form is sent</b><small>${FB.redirect ? 'Then they go to ' + esc(fbShort(FB.redirect)) : 'They see “' + esc(FB.thanks || 'Thank you!') + '”'}${bk === 'after' ? '. Then the calendar shows' : ''}</small><button type="button" class="btn sm ghost" data-act="fb.group" data-v="sent">Change</button></div>
      ${ends ? `<div class="fbm-cap bad" id="fbm-end"><b>Ends early</b><small>Nothing is sent. They see “${esc(FB.endTitle || 'Thank you')}”</small><button type="button" class="btn sm ghost" data-act="fb.group" data-v="sent">Change</button></div>` : ''}
      ${cfTalk(FB) ? (FB.ends || []).map(e => `<div class="fbm-cap good" id="fbm-e-${e.id}"><b>${esc(e.name || 'Ending')}</b><small>The form is sent. ${FT_GO[e.go || 'msg']}${e.tag ? '. Tagged “' + esc(e.tag) + '”' : ''}</small><button type="button" class="btn sm ghost" data-act="ft.endOpen" data-id="${e.id}">Change</button></div>`).join('') : ''}</div></div></div>`;
}
// The curved lines from a branch to the page it skips to, drawn in the space to the right of the pages.
function fbMapLines() {
  const box = document.getElementById('fb-map'); if (!box) return; const svg = box.querySelector('svg'), col = box.querySelector('.fbm-col'), b = box.getBoundingClientRect(), right = col.getBoundingClientRect().right - b.left; let k = 0;
  svg.setAttribute('width', box.scrollWidth); svg.setAttribute('height', box.scrollHeight);
  const head = id => `<marker id="${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 10 5 0 10z"/></marker>`;
  svg.innerHTML = `<defs>${head('fbm-a-go').replace('<marker', '<marker class="go"')}${head('fbm-a-end').replace('<marker', '<marker class="end"')}</defs>` + (FBX.lines || []).map(l => {
    const a = document.getElementById(l.from), t = document.getElementById(l.to), n = a && a.closest('.fbm-node'); if (!a || !t || !n) return '';
    const ra = a.getBoundingClientRect(), rt = t.getBoundingClientRect(), x1 = n.getBoundingClientRect().right - b.left, y1 = ra.top - b.top + Math.min(18, ra.height / 2), x2 = rt.right - b.left + 8, y2 = rt.top - b.top + Math.min(22, rt.height / 2), gx = right + 18 + (k++ % 5) * 13, r = 9;
    if (y2 < y1 + 2 * r) return '';
    return `<path class="${l.kind}" d="M${x1} ${y1} H${gx - r} Q${gx} ${y1} ${gx} ${y1 + r} V${y2 - r} Q${gx} ${y2} ${gx - r} ${y2} H${x2}" marker-end="url(#fbm-a-${l.kind})"/>`; }).join('');
}
ACT['fb.view'] = d => { FBX.view = ['map', 'stats', 'share'].includes(d.v) ? d.v : 'build'; FBX.mode = 'edit'; if (d.v === 'share' && !S.settings.meta.formShared) { S.settings.meta.formShared = true; save(); } if (FBX.view === 'stats') fbStatsLoad(); render(); };
ACT['fb.mode'] = d => { FBX.mode = d.v === 'try' ? 'try' : 'edit'; render(); };
ACT['fb.step'] = d => { FBX.step = Math.max(0, Math.min((FBX.step || 0) + Number(d.dir), fbStepCount() - 1)); fbPreview(); };
// Open a set of sections on the left and bring the first into view.
function fbGroup(k) { const list = k === 'sent' ? ['After someone submits'] : FB_GROUPS[k] || []; FBX.sel = null; FBX.adding = false; FBX.open = FBX.open || {}; list.forEach(t => { FBX.open[t] = true; }); FBX.want = list[0] || ''; FBX.view = 'build'; render(); const el = list[0] && document.querySelector(`.fb-sec[data-sec="${list[0]}"]`); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' }); }
ACT['fb.group'] = d => fbGroup(d.v);
ACT['fbm.q'] = d => { FBX.sel = d.id; FBX.selShown = null; FBX.adding = false; FBX.tab = 'fields'; FBX.view = 'build'; render(); const r = document.querySelector('.fb-row.on'); if (r) r.scrollIntoView({ block: 'nearest' }); };
ACT['fbm.edit'] = d => { FBX.mapRule = FBX.mapRule === d.id ? null : d.id; render(); };
ACT['fbm.split'] = d => { const i = FB.fields.findIndex(f => f.id === d.id); if (i < 1) return; fbStruct(() => FB.fields.splice(i, 0, fbNewField('pagebreak'))); fbTouch(); render(); };
ACT['fbm.merge'] = d => { let n = 0; const i = FB.fields.findIndex(f => f.type === 'pagebreak' && ++n === Number(d.p)); if (i < 0) return; const lost = fbStruct(() => FB.fields.splice(i, 1)); fbTouch(); if (lost) toast('A branch that skipped to that page was removed.'); render(); };
ACT['fbm.add'] = d => {
  const p = Number(d.p), pages = cfPages(FB), can = (pages[p] || []).filter(f => !CF_LAYOUT.includes(f.type) && f.type !== 'hidden' && f.label), q = can.find(f => CF_CHOICE.includes(f.type)) || can[0];   // start on a choice question when the page has one if (!q) return toast('Add a question to this page first.', 'bad');
  FB.rules = FB.rules || []; if (FB.rules.length >= 20) return toast('A form can have up to 20 of these rules.', 'bad');
  const r = { id: uid('rl'), then: p + 2 < pages.length ? 'page' : 'end', to: p + 2 < pages.length ? String(p + 3) : '', url: '', msg: '', any: '', when: [{ f: q.id, op: 'is', v: '' }] }; FB.rules.push(r); FBX.mapRule = r.id; fbTouch(); render();
};
function fbTouch() { FBX.dirty = true; const d = document.getElementById('fb-dirty'); if (d) d.textContent = 'Unsaved changes'; }
function fbSet(path, el) {
  const parts = path.split('.'), key = parts.pop(); let o = FB; parts.forEach(k => { o = o[k]; });
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (key === 'options') { v = String(v).split('\n').map(s => s.trim()).filter(Boolean); ftOpts(o, o.options, v); }
  else if (el.type === 'number') v = v === '' ? '' : Number(v);
  else if (key === 'param') v = String(v).trim().replace(/[^\w.-]/g, '');
  o[key] = v; fbTouch();
  if (key === 'num' && v) ftNumsOn(o);
  if (path === 'list.mode') fbListBox();
  if (key === 'type' && CF_CHOICE.includes(v) && !(o.options || []).length) o.options = ['First choice', 'Second choice'];
}
document.addEventListener('input', e => {
  const el = e.target.closest && e.target.closest('[data-fb]'); if (!el || !FB || el.tagName === 'SELECT' || el.type === 'checkbox') return;
  fbSet(el.dataset.fb, el); fbPreview();
  const nm = el.dataset.fb.match(/^rules\.(\d+)\.name$/); if (nm) { const card = el.closest('.fb-go'), t = card && card.querySelector('.fb-go-name'), n = card ? [...card.parentNode.querySelectorAll('.fb-go')].indexOf(card) : 0; if (t) t.textContent = fbRuleName(FB.rules[nm[1]], n); }
  const m = el.dataset.fb.match(/^fields\.(\d+)\.label$/); if (m) { const r = document.querySelector(`.fb-row[data-i="${m[1]}"] .fb-row-label`); if (r) r.textContent = el.value || fbTypeName(FB.fields[m[1]].type); }
});
// Dropdowns and checkboxes can change which settings are shown, so those redraw the panel.
document.addEventListener('change', e => { const el = e.target.closest && e.target.closest('[data-fb]'); if (!el || !FB || (el.tagName !== 'SELECT' && el.type !== 'checkbox')) return; fbSet(el.dataset.fb, el); render(); });
// Remember which design sections are open, so changing a setting does not fold them shut.
document.addEventListener('toggle', e => { const d = e.target; if (d && d.dataset && d.dataset.sec && FBX) (FBX.open = FBX.open || {})[d.dataset.sec] = d.open; }, true);
ACT['fb.size'] = d => { FBX.phone = !!d.v; render(); };
ACT['fb.sel'] = d => { FBX.sel = d.id; FBX.selShown = null; FBX.adding = false; FBX.tab = 'fields'; render(); };
/* Page numbers in "skip to page N" rules follow their page when fields are added, moved or removed.
   Returns how many of those rules lost their page, because it no longer exists. */
function fbStruct(fn) {
  const starts = () => { const m = []; let p = 0; FB.fields.forEach(f => { if (f.type === 'pagebreak') m.push([f.id, ++p]); }); return m; };
  const before = starts(); fn(); const after = new Map(starts()), map = {}; let lost = 0;
  before.forEach(([id, p]) => { map[p + 1] = after.has(id) ? after.get(id) + 1 : 0; });
  const fix = n => { const k = Number(n); return k >= 2 && map[k] != null ? map[k] : k; };
  FB.fields.forEach(f => { if (f.logic) f.logic = f.logic.filter(x => { if (!x || !/^\d+$/.test(String(x.then))) return true; const t = fix(x.then); if (!t) { lost++; return false; } x.then = String(t); return true; }); });
  (FB.rules || []).forEach(x => { if (x && x.then === 'page' && x.to) { const t = fix(x.to); if (!t) lost++; x.to = t ? String(t) : ''; } });
  return lost;
}
function fbNewField(type) {
  const base = { id: uid('fl'), type, label: { heading: 'Section heading', paragraph: 'Text', statement: 'Before we start', image: 'Image', button: 'Leave a review', file: 'Upload your file', divider: '', hidden: 'Hidden field', checkbox: 'I agree', select: 'Choose one', radio: 'Pick one', checks: 'Pick any that apply' }[type] ?? 'New question', map: '', required: false, options: CF_CHOICE.includes(type) ? ['First choice', 'Second choice'] : [] };
  const auto = { email: ['contact.email', 'Email'], phone: ['contact.phone', 'Phone'], date: ['project.eventDate', 'Event date'] }[type];
  if (auto && FB && FB.kind === 'lead' && !FB.fields.some(f => f.map === auto[0])) { base.map = auto[0]; base.label = auto[1]; }
  if (type === 'checkbox') base.label = 'I agree';
  if (type === 'paragraph') base.text = 'Write your text here.';
  if (type === 'statement') { base.text = 'Write your message here.'; base.btn = ''; }
  return base;
}
function fbInsert(fl, at) { fbStruct(() => FB.fields.splice(at == null ? FB.fields.length : at, 0, fl)); FBX.sel = fl.id; FBX.selShown = null; FBX.adding = false; FBX.tab = 'fields'; FBX.view = 'build'; fbTouch(); if (document.querySelector('#modal-root.open')) closeModal(); render(); const r = document.querySelector('.fb-row.on'); if (r) r.scrollIntoView({ block: 'nearest' }); if (!CF_LAYOUT.includes(fl.type) && fl.type !== 'hidden' && typeof matchMedia === 'function' && matchMedia('(hover:hover)').matches) fbFocusEd(`fields.${FB.fields.indexOf(fl)}.label`); }   // ready to type the question
ACT['fb.add'] = d => {
  if (d.type === 'set') { const at = FBX.sel ? FB.fields.findIndex(f => f.id === FBX.sel) + 1 : FB.fields.length, nm = Object.assign(fbNewField('text'), { label: 'Your name', required: true, map: FB.kind === 'lead' && !FB.fields.some(f => f.map === 'contact.name') ? 'contact.name' : '' }), em = Object.assign(fbNewField('email'), { required: true }), l = [nm, em, fbNewField('phone')]; fbStruct(() => FB.fields.splice(at, 0, l[0], l[1])); return fbInsert(l[2], at + 2); }
  if (d.type === 'yesno') return (i => fbInsert(Object.assign(fbNewField('radio'), { label: 'Yes or no?', options: ['Yes', 'No'] }), i))(FBX.sel ? FB.fields.findIndex(f => f.id === FBX.sel) + 1 : null);
  const i = FBX.sel && !d.end ? FB.fields.findIndex(f => f.id === FBX.sel) : -1; fbInsert(fbNewField(d.type), i >= 0 ? i + 1 : null); };   // after the field you are on, else at the end
ACT['fb.utm'] = () => { const have = new Set(FB.fields.filter(f => f.type === 'hidden').map(f => f.param)); let n = 0; CF_TRACKING.forEach(k => { if (have.has(k)) return; FB.fields.push({ id: uid('fl'), type: 'hidden', label: k, param: k, value: '', map: '', required: false, options: [] }); n++; }); fbTouch(); toast(n ? `${n} hidden fields added` : 'The tracking fields are already on this form'); render(); };
ACT['fb.rm'] = d => { const gone = (FB.fields[Number(d.i)] || {}).id; if ((FB.branches || []).some(r => r.then !== 'end' && r.q === gone)) { FB.branches = FB.branches.filter(r => r.then === 'end' || r.q !== gone); toast('The logic rules that pointed at it were removed too.'); } const lost = fbStruct(() => FB.fields.splice(Number(d.i), 1)); FBX.sel = null; FBX.adding = false; fbTouch(); if (lost) toast('A branch that skipped to that page was removed.'); render(); };
ACT['fb.dup'] = d => { const c = clone(FB.fields[Number(d.i)]); c.id = uid('fl'); delete c.listAgree; fbInsert(c, Number(d.i) + 1); };
ACT['fb.move'] = d => { const i = Number(d.i), j = i + Number(d.dir); if (j < 0 || j >= FB.fields.length) return; fbStruct(() => FB.fields.splice(j, 0, FB.fields.splice(i, 1)[0])); fbTouch(); render(); };
ACT['fb.unset'] = d => { delete FB.style[d.k]; fbTouch(); render(); };
ACT['fb.resetStyle'] = () => { FB.style = Object.assign({}, cfCols(FB) > 1 ? { qCols: cfCols(FB) } : {}, FB.style.open ? { open: true } : {}); FB.css = ''; fbTouch(); render(); };
function fbProblems() {
  const out = [];
  if (!String(FB.name || '').trim()) out.push('Give the form a name.');
  if (FB.redirect && !cfUrl(FB.redirect)) out.push('The page to send people to must start with https://');
  const pgs = cfPages(FB).length;
  let goN = 0, ruleN = 0; (FB.rules || []).forEach((r, i) => { const k = fbThen(r), n = k === 'url' ? '"' + fbRuleName(r, goN++) + '" under "Send some people somewhere else"' : 'Rule ' + (++ruleN) + ' in "Skip ahead or end the form early"', to = Number(r.to);
    if (!(r.when || []).some(c => c.f)) out.push(n + ' needs at least one question.');
    if (k === 'url' && !/^https:\/\//i.test(r.url || '')) out.push(n + ' needs a page that starts with https://');
    if (k === 'end' && r.url && !/^https:\/\//i.test(r.url)) out.push('The page in rule ' + ruleN + ' must start with https://');
    if (k === 'page' && !(to >= 2 && to <= pgs)) out.push(n + ' needs a page to skip to.'); else if (k === 'page' && to - 1 <= cfHome(r, FB)) out.push(n + ' can only skip to a page that comes after its questions.'); });
  FB.fields.forEach(fl => (fl.logic || []).forEach(r => { if ((r.then === 'url' || r.then === 'endurl') && !/^https:\/\//i.test(r.url || '')) out.push('The rule on "' + (fl.label || 'a question') + '" needs a page that starts with https://'); if (r.then === 'meta' && !metaName(r.event)) out.push('The rule on "' + (fl.label || 'a question') + '" needs an event name.'); }));
  if (formListOnly(FB)) { (FB.fits || []).forEach(r => { if (!(S.settings.pipelines || []).some(x => x.id === r.pipe)) out.push('Choose a pipeline under "Put the best ones in a pipeline".'); if ((r.when || []).some(c => c.f && !['filled', 'empty'].includes(c.op) && String(c.v || '') === '')) out.push('A condition under "Put the best ones in a pipeline" needs an answer.'); }); if (!FB.fields.some(x => x.type === 'email')) out.push('A form for your email list needs an email question.'); if ((FB.booking || {}).when || (FB.ends || []).some(e => e.go === 'cal')) out.push('A form that only adds people to your email list cannot book calls. Turn off the calendar, or send people to a pipeline.'); if (FB.fields.some(x => x.type === 'file')) out.push('A form that only adds people to your email list cannot take files. Remove that question, or send people to a pipeline.'); }
  const bk = FB.kind === 'lead' && FB.booking && FB.booking.when ? FB.booking : null;
  if (bk && bk.with === 'elevate' && !(S.settings.sessionTypes || []).some(t => t.id === bk.typeId && !t.off)) out.push('Choose the event type for the calendar.');
  if (bk && bk.with !== 'elevate' && !(bk.url ? calLinkOk(String(bk.url).trim()) : calBooking())) out.push('The Calendly link must look like https://calendly.com/you/call');
  if (bk && bk.when === 'middle' && !FB.fields.some((f, i) => f.type === 'pagebreak' && i > 0 && i < FB.fields.length - 1)) out.push('Add a "New page" field where the calendar should come.');
  if (FB.kind === 'lead' && !FB.fields.some(f => f.map === 'contact.email' || f.type === 'email')) out.push('A form that adds leads needs an Email question so you can reply.');
  FB.fields.forEach(f => { if (CF_CHOICE.includes(f.type) && !(f.options || []).length) out.push(`"${f.label}" needs at least one choice.`); if (f.type === 'hidden' && !f.param && !f.value) out.push(`Hidden field "${f.label}" needs a name to read from the page address.`); });
  return out.concat(ftProblems());
}
ACT['fb.save'] = () => {
  const bad = fbProblems(); if (bad.length) return toast(bad[0], 'bad');
  // Every question on an inquiry form is kept on the lead. A question that is not copied anywhere yet gets a field of its own
  // (Customize, Your own fields), so its answer shows on the lead and can be put on pipeline cards.
  if (FB.kind === 'lead' && !formListOnly(FB) && typeof czEdit === 'function') { const ANS = ['text', 'textarea', 'select', 'radio', 'checks', 'url', 'number', 'date', 'tel', 'phone', 'calc']; FB.fields.forEach(fl => { const label = String(fl.label || '').replace(CF_TOK, '').replace(/ +([,.!?])/g, '$1').replace(/ {2,}/g, ' ').trim(); if (fl.map || !ANS.includes(fl.type) || !label) return; const c = czEdit(); c.fields = c.fields || []; let cf = c.fields.find(x => String(x.label).toLowerCase() === label.toLowerCase()); if (!cf) { if (c.fields.length >= 30) return; cf = { id: 'cf_' + uid('').replace(/\W/g, ''), label: label.slice(0, 60), type: fl.type === 'date' ? 'date' : 'text', on: 'project', options: [] }; c.fields.push(cf); } fl.map = cf.on + '.' + cf.id; }); }
  const i = S.forms.findIndex(x => x.id === FB.id), keep = i >= 0 ? S.forms[i] : {}, f = clone(FB);
  f.token = keep.token || f.token; f.redirect = cfUrl(f.redirect); f.name = String(f.name).trim();
  if (f.kind !== 'lead' || !(f.booking && f.booking.when)) delete f.booking; else { f.booking.with = f.booking.with === 'elevate' ? 'elevate' : 'calendly'; f.booking.url = String(f.booking.url || '').trim(); }
  if (f.kind !== 'lead' || !(f.list && f.list.mode) || (f.list.mode === 'agree' && !f.fields.some(x => x.listAgree))) delete f.list; else f.list = { mode: f.list.mode, tag: String(f.list.tag || '').trim().slice(0, 40) };
  if (formListOnly(f)) { ['pipe', 'partAt', 'known'].forEach(k => { delete f[k]; }); f.fits = (f.fits || []).map(r => Object.assign({}, r, { stage: fitStages(r.pipe).some(s => s.id === r.stage) ? r.stage : '', when: (r.when || []).filter(c => c && c.f) })); if (!f.fits.length) delete f.fits; f.list = { mode: (f.list || {}).mode || 'all', tag: (f.list || {}).tag || '' }; } else { delete f.only; delete f.fits; }
  if (f.flow !== 'steps') delete f.flow; ftClean(f);
  if (i >= 0) S.forms[i] = f; else S.forms.push(f);
  FBX.dirty = false; toast('Form saved'); commit();
};
ACT['fb.back'] = () => { if (FBX.dirty) return confirmModal('Leave without saving?', 'Your changes to this form have not been saved.', 'fb.leave', {}, 'Leave'); FB = null; goBackOr('forms'); };
ACT['fb.leave'] = () => { closeModal(); FB = null; goBackOr('forms'); };
ACT['form.del'] = d => confirmModal('Delete this form', 'The form and its link stop working. Answers already received stay on their projects.', 'form.del2', { id: d.id }, 'Delete');
ACT['form.del2'] = d => { S.forms = S.forms.filter(f => f.id !== d.id); closeModal(); FB = null; toast('Form deleted'); go('forms'); commit(); };

/* Drag a row to reorder, or drag a button from "Add a field" to drop a new field where you want it. */
let fbDrag = null;
document.addEventListener('dragstart', e => { const row = e.target.closest?.('.fb-row'), pal = e.target.closest?.('.fb-pal [data-type]'); if (!row && !pal) return; fbDrag = row ? { from: Number(row.dataset.i) } : { type: pal.dataset.type }; try { e.dataTransfer.setData('text/plain', 'field'); e.dataTransfer.effectAllowed = 'move'; } catch (x) { } });
document.addEventListener('dragover', e => { if (!fbDrag) return; const row = e.target.closest?.('.fb-row'), list = e.target.closest?.('#fb-list'); if (!row && !list) return; e.preventDefault(); document.querySelectorAll('.fb-row.over').forEach(x => x.classList.remove('over')); if (row) row.classList.add('over'); });
document.addEventListener('drop', e => {
  if (!fbDrag) return; const row = e.target.closest?.('.fb-row'), list = e.target.closest?.('#fb-list'); if (!row && !list) return; e.preventDefault();
  const to = row ? Number(row.dataset.i) : FB.fields.length, d = fbDrag; fbDrag = null;
  if (d.type) return fbInsert(fbNewField(d.type), to);
  if (d.from === to) return; fbStruct(() => { const [m] = FB.fields.splice(d.from, 1); FB.fields.splice(to, 0, m); }); fbTouch(); render();
});
document.addEventListener('dragend', () => { fbDrag = null; document.querySelectorAll('.fb-row.over').forEach(x => x.classList.remove('over')); });

/* ---------- test a form inside the CRM ---------- */
ACT['form.public'] = d => {
  const f = FB && FB.id === d.id ? FB : S.forms.find(x => x.id === d.id);
  openModal('Test: ' + f.name, `<p class="small muted" style="margin-bottom:10px">Sending this creates a real lead in your pipeline, so you can see the whole flow.${f.booking && f.booking.when ? ' The calendar step is left out of this test. Open the form by its link to see it.' : ''}</p><div id="cf-test"></div>`, { wide: true, noFocus: true });
  cfMount(document.getElementById('cf-test'), f, { shadow: true, look: cfLook(), formAttr: 'form.publicSubmit', params: cfParams(location.search, { page: location.href }), onSubmit: a => {
    const saved = S.forms.find(x => x.id === f.id) || f, p = submitLeadForm(saved, a); leadFormDone(p, saved);
    openModal(S.settings.studio.name, `<div class="stack"><h2>${esc(f.thanks || 'Thank you!')}</h2>${f.redirect ? `<p class="small muted">On the live form, people are sent to ${esc(f.redirect)} instead of seeing this message.</p>` : ''}<div class="note">This added the contact and project, and sent your automatic reply.</div><div class="modal-foot"><button class="btn primary" data-act="form.seelead" data-to="project-${p.id}">Open the new lead</button></div></div>`, { noFocus: true });
    commit(); return { keep: true };
  } });
};
ACT['form.seelead'] = d => { closeModal(); FB = null; go(d.to); };

/* ---------- questionnaires inside the client portal ---------- */
function formFields(f, answers = {}) { return `<div class="cf cf-inline"><div class="cf-grid${cfCols(f) > 1 ? ' cf-q' + cfCols(f) : ''}">${cfFieldsHTML(f, answers)}</div></div>`; }
const readAnswers = (f, v, el) => el ? cfRead(el, f) : (() => { const a = {}; f.fields.forEach(fl => { const x = v['a_' + fl.id]; if (x) a[fl.id] = Array.isArray(x) ? x.join(', ') : x; }); return a; })();
