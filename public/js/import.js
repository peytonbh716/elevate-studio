'use strict';
/* Import from another CRM. A studio drops in a spreadsheet exported from HoneyBook, Dubsado or anything else (or a
   migration file their Claude wrote, see MIGRATE.md), checks how the columns were matched, and presses Import.
   Imported projects never trigger automatic emails or workflows until the studio turns them on for that project. */

/* ---------- reading files ---------- */
function csvParse(text) {
  text = String(text || '').replace(/^﻿/, '');
  const head = text.slice(0, 4000).split(/\r?\n/)[0] || '', delim = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"' && cell === '') q = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some(x => x.trim() !== '')) rows.push(row); row = []; }
    else cell += ch;
  }
  row.push(cell); if (row.some(x => x.trim() !== '')) rows.push(row);
  return rows.map(r => r.map(x => x.trim()));
}
const impKey = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const impMoney = s => { const n = Number(String(s == null ? '' : s).replace(/[^0-9.-]/g, '')); return isFinite(n) ? Math.round(n * 100) / 100 : 0; };
const IMP_MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/* Dates arrive in many shapes. Month comes first in "3/4/2027" unless the first number cannot be a month. */
function impDate(s) {
  s = String(s || '').trim(); if (!s) return '';
  const ok = (y, m, d) => { y = Number(y); m = Number(m); d = Number(d); if (y < 100) y += 2000; return y > 1990 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${pad(m)}-${pad(d)}` : ''; };
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return ok(m[1], m[2], m[3]);
  m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/); if (m) return Number(m[1]) > 12 ? ok(m[3], m[2], m[1]) : ok(m[3], m[1], m[2]);
  m = s.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/); if (m && IMP_MONTHS[m[1].toLowerCase()]) return ok(m[3], IMP_MONTHS[m[1].toLowerCase()], m[2]);
  m = s.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})/); if (m && IMP_MONTHS[m[2].toLowerCase()]) return ok(m[3], IMP_MONTHS[m[2].toLowerCase()], m[1]);
  return '';
}
/* Another CRM's status words, matched to this CRM's stages. */
function impStage(s) {
  const t = impKey(s); if (!t) return null;
  if (/lost|declin|dead|cancel|not a fit|no response|ghost|unqualified/.test(t)) return { lost: true, stage: 'inquiry' };
  if (/complet|closed|archiv|deliver|done|fulfil|past|finished/.test(t)) return { stage: 'delivered' };
  if (/edit|post production|post wedding/.test(t)) return { stage: 'editing' };
  if (/retainer|paid|book|planning|active|job|in progress|confirmed|client|upcoming|won/.test(t)) return { stage: 'booked' };
  if (/sign|contract/.test(t)) return { stage: 'signed' };
  if (/proposal|quote|brochure|invoice sent/.test(t)) return { stage: 'proposal' };
  if (/meeting|consult|call|schedul/.test(t)) return { stage: 'consult' };
  if (/follow|respond|replied|contacted|in contact/.test(t)) return { stage: 'responded' };
  if (/inquir|enquir|lead|new|prospect/.test(t)) return { stage: 'inquiry' };
  return null;
}

/* ---------- matching columns ---------- */
const IMP_FIELDS = [
  ['name', 'Client name', ['name', 'full name', 'client name', 'contact name', 'client', 'contact', 'primary contact', 'client full name', 'customer', 'customer name']],
  ['firstName', 'First name', ['first name', 'first', 'client first name', 'firstname', 'given name']],
  ['lastName', 'Last name', ['last name', 'last', 'client last name', 'lastname', 'surname', 'family name']],
  ['partnerName', "Partner's name", ['partner', 'partner name', 'partners name', 'partner s name', 'spouse', 'fiance', 'second contact', 'alt contact name', 'alternate contact', 'partner first name']],
  ['email', 'Email', ['email', 'email address', 'client email', 'e mail', 'contact email', 'primary email']],
  ['phone', 'Phone', ['phone', 'phone number', 'mobile', 'cell', 'client phone', 'contact phone', 'telephone']],
  ['address', 'Mailing address', ['address', 'mailing address', 'street address', 'client address']],
  ['projectName', 'Project name', ['project', 'project name', 'job', 'job name', 'title', 'project title', 'event name']],
  ['type', 'Project type', ['project type', 'type', 'event type', 'job type', 'category']],
  ['eventDate', 'Event date', ['event date', 'wedding date', 'project date', 'date', 'start date', 'session date', 'job date', 'shoot date', 'project start date']],
  ['venue', 'Venue', ['venue', 'location', 'event location', 'project location', 'venue name']],
  ['stage', 'Status or stage', ['stage', 'status', 'project status', 'pipeline stage', 'lead status', 'project stage', 'job status']],
  ['source', 'Lead source', ['source', 'lead source', 'referral source', 'how did you hear', 'referred by', 'referral']],
  ['total', 'Total price', ['total', 'project value', 'amount', 'value', 'invoice total', 'price', 'total amount', 'booked value', 'project total', 'invoice amount', 'total invoiced']],
  ['paid', 'Amount paid', ['paid', 'amount paid', 'total paid', 'paid to date', 'payments', 'paid amount', 'total payments']],
  ['balance', 'Balance still owed', ['balance', 'amount due', 'outstanding', 'balance due', 'remaining', 'amount owed', 'remaining balance']],
  ['created', 'Date they inquired', ['created', 'created at', 'date created', 'inquiry date', 'date added', 'created date', 'created on', 'lead date']],
  ['notes', 'Notes', ['notes', 'note', 'description', 'comments', 'private notes', 'details']],
  ['tags', 'Tags', ['tags', 'tag', 'labels']],
  // a file where each row is one payment
  ['payAmount', 'Payment amount', ['payment amount', 'amount received', 'payment', 'gross', 'gross amount', 'net amount']],
  ['payDate', 'Payment date', ['payment date', 'date paid', 'paid on', 'paid date', 'received', 'date received', 'transaction date']],
  ['payMethod', 'Payment method', ['payment method', 'method', 'paid with', 'paid via']]
];
const IMP_PAY = ['payAmount', 'payDate', 'payMethod'];
// The studio's own project fields can be matched to columns too.
const impFields = () => IMP_FIELDS.concat(typeof czFields === 'function' ? czFields('project').map(f => [f.id, f.label, [impKey(f.label)]]) : []);
function impGuess(headers) {
  const keys = headers.map(impKey), map = {}, used = new Set();
  const take = (f, test) => { if (map[f] != null) return; const i = keys.findIndex((k, n) => !used.has(n) && k && test(k)); if (i >= 0) { map[f] = i; used.add(i); } };
  impFields().forEach(([f, , syn]) => take(f, k => syn.includes(k)));                                  // exact names first
  impFields().forEach(([f, , syn]) => take(f, k => syn.some(s => s.length > 4 && (k.includes(s) || (k.length > 4 && s.includes(k))))));   // then near matches
  // "Amount" plus "Date" on a file about payments means one row per payment.
  const pay = keys.some(k => /payment|paid on|date paid|transaction/.test(k)) && map.payDate != null;
  if (pay && map.payAmount == null && map.total != null) { map.payAmount = map.total; delete map.total; }
  return { map, mode: pay && map.payAmount != null ? 'payment' : 'row' };
}

/* ---------- turning a file into records ---------- */
/* A record is one client with, optionally, one project and its payments:
   { client: { name, partnerName, email, phone, address, tags }, project: { name, type, eventDate, venue, stage, lost, source, notes, created, total } | null,
     payments: [{ amount, date, method, label }], upcoming: [{ amount, due, label }] } */
function impRecords(headers, rows, map, mode, as) {
  const get = (r, f) => map[f] != null && map[f] !== '' ? String(r[map[f]] == null ? '' : r[map[f]]).trim() : '';
  const out = [], byKey = new Map();
  rows.forEach(r => {
    const name = get(r, 'name') || [get(r, 'firstName'), get(r, 'lastName')].filter(Boolean).join(' '), email = get(r, 'email').toLowerCase();
    if (!name && !email) return;
    const client = { name: name || email.split('@')[0], partnerName: get(r, 'partnerName'), email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : '', phone: get(r, 'phone'), address: get(r, 'address'), tags: get(r, 'tags').split(/[,;]/).map(s => s.trim()).filter(Boolean) };
    if (mode === 'payment') {
      const amount = impMoney(get(r, 'payAmount')); if (!(amount > 0)) return;
      const key = (client.email || impKey(client.name)) + '|' + impKey(get(r, 'projectName')); let rec = byKey.get(key);
      if (!rec) { rec = { client, project: { name: get(r, 'projectName'), type: get(r, 'type'), eventDate: impDate(get(r, 'eventDate')), venue: get(r, 'venue'), stage: 'booked', source: get(r, 'source'), notes: '', created: '', total: 0 }, payments: [], upcoming: [] }; byKey.set(key, rec); out.push(rec); }
      rec.payments.push({ amount, date: impDate(get(r, 'payDate')), method: get(r, 'payMethod'), label: 'Payment' }); return;
    }
    const st = impStage(get(r, 'stage')), total = impMoney(get(r, 'total')), paid = impMoney(get(r, 'paid')), bal = impMoney(get(r, 'balance'));
    const hasProject = as !== 'contact' && (as !== 'auto' || st || get(r, 'eventDate') || get(r, 'projectName') || total || paid);
    const stage = as === 'lead' ? { stage: 'inquiry' } : as === 'booked' ? { stage: 'booked' } : as === 'past' ? { stage: 'delivered' } : (st || { stage: total || paid ? 'booked' : 'inquiry' });
    out.push({ client, project: hasProject ? { name: get(r, 'projectName'), type: get(r, 'type'), eventDate: impDate(get(r, 'eventDate')), venue: get(r, 'venue'), stage: stage.stage, lost: !!stage.lost, source: get(r, 'source'), notes: get(r, 'notes'), created: impDate(get(r, 'created')), total: total || (paid + bal), extra: Object.fromEntries((typeof czFields === 'function' ? czFields('project') : []).map(f => [f.id, get(r, f.id)]).filter(x => x[1] !== '')) } : null,
      payments: paid > 0 ? [{ amount: paid, date: '', method: '', label: 'Paid before import' }] : [], upcoming: [] });
  });
  return out;
}
/* The same records from a migration file (see MIGRATE.md). Also returns the templates and packages it carries. */
function impFromJSON(j) {
  if (!j || j.format !== 'wedding-crm-import') throw new Error('That file is not a migration file for this CRM.');
  const s = v => String(v == null ? '' : v).trim().slice(0, 5000), cl = c => ({ name: s(c && c.name), partnerName: s(c && c.partnerName), email: s(c && c.email).toLowerCase(), phone: s(c && c.phone), address: s(c && c.address), tags: Array.isArray(c && c.tags) ? c.tags.map(s).filter(Boolean).slice(0, 20) : [] });
  const recs = [];
  (Array.isArray(j.projects) ? j.projects : []).slice(0, 5000).forEach(p => {
    const client = cl(p.client || p), st = impStage(p.stage) || { stage: 'inquiry' }; if (!client.name && !client.email) return;
    recs.push({ client, project: { name: s(p.projectName), type: s(p.type), eventDate: impDate(p.eventDate), venue: s(p.venue), stage: st.stage, lost: !!st.lost, source: s(p.source), notes: s(p.notes), created: impDate(p.created), total: impMoney(p.total), services: /both|\+/.test(s(p.services)) ? 'both' : /video|film/i.test(s(p.services)) ? 'video' : 'photo' },
      payments: (Array.isArray(p.payments) ? p.payments : []).slice(0, 60).map(x => ({ amount: impMoney(x.amount), date: impDate(x.date), method: s(x.method).slice(0, 60), label: s(x.label).slice(0, 80) || 'Payment' })).filter(x => x.amount > 0),
      upcoming: (Array.isArray(p.upcoming) ? p.upcoming : []).slice(0, 60).map(x => ({ amount: impMoney(x.amount), due: impDate(x.due), label: s(x.label).slice(0, 80) || 'Payment' })).filter(x => x.amount > 0) });
  });
  (Array.isArray(j.contacts) ? j.contacts : []).slice(0, 5000).forEach(c => { const client = cl(c); if (client.name || client.email) recs.push({ client, project: null, payments: [], upcoming: [] }); });
  const arr = (k, f) => (Array.isArray(j[k]) ? j[k] : []).slice(0, 200).map(f).filter(Boolean);
  return { records: recs, source: s(j.source).slice(0, 40) || 'another CRM',
    extras: { emailTpls: arr('emailTemplates', t => s(t.name) && s(t.body) ? { name: s(t.name), subject: s(t.subject) || s(t.name), body: s(t.body) } : null), contractTpls: arr('contractTemplates', t => s(t.name) && t.body ? { name: s(t.name), body: String(t.body).slice(0, 60000) } : null), packages: arr('packages', t => s(t.name) ? { name: s(t.name), price: impMoney(t.price), desc: s(t.desc) } : null) } };
}

/* ---------- doing the import ---------- */
const impStageOk = id => { const st = S.settings.stages.find(x => x.id === id); return st && !st.off ? id : (id === 'delivered' || id === 'editing' ? 'booked' : 'inquiry'); };
/* What an import would do, without doing it: used for the count on the button and by the import itself. */
function impPlan(records) {
  const byEmail = new Map(), byName = new Map(); S.contacts.forEach(c => { if (c.email) byEmail.set(c.email.toLowerCase(), c); byName.set(impKey(c.name), c); });
  return records.map(r => {
    const c = (r.client.email && byEmail.get(r.client.email)) || (!r.client.email && byName.get(impKey(r.client.name))) || null;
    const mine = c ? S.projects.filter(p => p.contactId === c.id) : [], same = r.project && mine.find(p => (r.project.eventDate && p.eventDate === r.project.eventDate) || (r.project.name && impKey(p.name) === impKey(r.project.name)) || (!r.project.eventDate && !r.project.name));
    return { r, contact: c, project: same || null, isNew: r.project ? !same : !c, addsPayments: !!(same && r.payments.length && !S.invoices.some(i => i.projectId === same.id)) };
  });
}
function runImport(records, opt = {}) {
  const id = uid('imp'), src = opt.source || 'another CRM', td = today(), sum = { id, source: src, at: nowISO(), contacts: 0, projects: 0, payments: 0, paid: 0, skipped: 0, templates: 0 };
  const bill = (p, r, ts) => {
    const paid = r.payments.reduce((s, x) => s + x.amount, 0), due = r.upcoming.reduce((s, x) => s + x.amount, 0), total = Math.max(r.project.total || 0, paid + due); if (!(total > 0)) return;
    const inv = newInvoice(p, { title: `Imported from ${src}`, items: [{ id: uid('it'), name: 'Total from ' + src, qty: 1, price: total }], taxRate: 0, ts });
    inv.imp = id; inv.status = 'sent'; inv.sentAt = ts; inv.taxRate = 0;
    inv.schedule = r.payments.map(x => ({ id: uid('pp'), label: x.label || 'Payment', amount: x.amount, due: x.date || ts.slice(0, 10), paidAt: (x.date || ts.slice(0, 10)) + 'T12:00:00', method: x.method || 'Imported' }))
      .concat(r.upcoming.map(x => ({ id: uid('pp'), label: x.label || 'Payment', amount: x.amount, due: x.due || '', paidAt: null, method: '' })));
    const rest = Math.round((total - paid - due) * 100) / 100; if (rest > 0) inv.schedule.push({ id: uid('pp'), label: 'Balance', amount: rest, due: '', paidAt: null, method: '' });
    sum.payments += r.payments.length; sum.paid += paid;
  };
  impPlan(records).forEach(({ r, contact, project, isNew, addsPayments }) => {
    if (!isNew) { if (addsPayments) { bill(project, Object.assign({}, r, { project: r.project }), project.bookedAt || project.created); if (!project.bookedAt && stage(project.stage).kind === 'lead') { project.stage = impStageOk('booked'); project.bookedAt = project.created; } } else sum.skipped++; return; }
    if (!r.project) { const c = upsertContact(r.client); c.imp = id; if (r.client.address) c.address = r.client.address; if (r.client.tags.length) c.tags = r.client.tags; sum.contacts++; return; }
    const before = S.contacts.length, pr = r.project, ts = (pr.created || (pr.eventDate && pr.eventDate < td ? addDays(pr.eventDate, -180) : td)) + 'T12:00:00';
    const p = createLead({ name: r.client.name, partnerName: r.client.partnerName, email: r.client.email, phone: r.client.phone, projectName: pr.name, type: pr.type || 'Wedding', eventDate: pr.eventDate, venue: pr.venue, source: pr.source || `Imported from ${src}`, services: pr.services || 'photo', notes: pr.notes }, { silent: true, via: 'import from ' + src, ts });
    const c = contactOf(p); if (S.contacts.length > before) { c.imp = id; c.created = ts; sum.contacts++; } if (r.client.address && !c.address) c.address = r.client.address; if (r.client.tags.length && !(c.tags || []).length) c.tags = r.client.tags;
    // Imported projects stay quiet: no automatic reply, no workflows, no payment reminders, until the studio turns them on.
    p.imp = id; p.noAuto = true; p.firstResponseAt = ts; Object.assign(p, pr.extra || {});
    let st = impStageOk(pr.stage || 'inquiry'); if (st === 'booked' && pr.eventDate && pr.eventDate < td) st = impStageOk('delivered');
    p.stage = st; if (stage(st).kind !== 'lead') p.bookedAt = ts; if (pr.lost) { p.status = 'lost'; p.lostReason = 'Marked lost in ' + src; }
    bill(p, r, ts); sum.projects++;
  });
  const ex = opt.extras || {};
  (ex.emailTpls || []).forEach(t => { if (!S.emailTpls.some(x => x.name === t.name)) { S.emailTpls.push({ id: uid('e'), name: t.name, subject: t.subject, body: t.body, imp: id }); sum.templates++; } });
  (ex.contractTpls || []).forEach(t => { if (!S.contractTpls.some(x => x.name === t.name)) { S.contractTpls.push({ id: uid('ct'), name: t.name, body: t.body, imp: id }); sum.templates++; } });
  (ex.packages || []).forEach(t => { if (!S.packages.some(x => x.name === t.name)) { S.packages.push({ id: uid('pk'), name: t.name, price: t.price, desc: t.desc, imp: id }); sum.templates++; } });
  S.settings.meta.lastImport = sum;
  return sum;
}
function undoImport(id) {
  const gone = new Set(S.projects.filter(p => p.imp === id).map(p => p.id));
  S.projects = S.projects.filter(p => !gone.has(p.id)); S.invoices = S.invoices.filter(i => i.imp !== id && !gone.has(i.projectId));
  ['contracts', 'proposals', 'formSends', 'messages', 'tasks', 'runs', 'appts', 'time'].forEach(k => { S[k] = S[k].filter(x => !gone.has(x.projectId)); });
  const used = new Set(S.projects.map(p => p.contactId)); S.contacts = S.contacts.filter(c => c.imp !== id || used.has(c.id));
  ['emailTpls', 'contractTpls', 'packages'].forEach(k => { S[k] = S[k].filter(x => x.imp !== id); });
  if ((S.settings.meta.lastImport || {}).id === id) delete S.settings.meta.lastImport;
  return gone.size;
}

/* ---------- screens ---------- */
const IMP_SOURCES = {
  honeybook: ['HoneyBook', 'In HoneyBook, open Clients, then Contacts. Press the three dots and choose Download spreadsheet. If you also have a spreadsheet of payments, import that second.'],
  dubsado: ['Dubsado', 'In Dubsado, open Projects, pick a status, and press Export current view (tick the client and invoice details). Repeat for each status you want. For people without a project, export your contacts too.'],
  other: ['Another CRM or a spreadsheet', 'Any spreadsheet works. Save or export it as a CSV file first. One row per client, project or payment.'],
  claude: ['A migration file from Claude', 'Ask your Claude to follow MIGRATE.md in your CRM folder. It writes one file with your projects, payments and templates, and you import it here.']
};
let IMP = null;
const impKv = (k, v) => `<div class="kv"><span>${esc(k)}</span><b>${v}</b></div>`;
ACT['imp.open'] = d => { IMP = { src: (d && d.src) || '', step: 1 }; impDraw(); };
ACT['imp.src'] = d => { IMP = { src: d.src, step: 1 }; impDraw(); };
function impDraw() {
  const src = IMP.src && IMP_SOURCES[IMP.src];
  if (IMP.step === 1) return openModal('Import from another CRM', `<p class="small muted" style="margin-bottom:12px">Bring in your clients, projects and the payments they have made. Nothing is emailed to anyone you import.</p>
    <div class="stack tight">${Object.entries(IMP_SOURCES).map(([k, v]) => `<button type="button" class="btn block ${IMP.src === k ? 'primary' : ''}" style="text-align:left" data-act="imp.src" data-src="${k}">${esc(v[0])}</button>`).join('')}</div>
    ${src ? `<div class="note" style="margin-top:14px">${esc(src[1])}</div><label class="field" style="margin-top:14px"><span>Choose the file</span><input type="file" id="imp-file" data-chg="imp.file" accept=".csv,.tsv,.txt,.json,.xlsx"></label>` : ''}`, { noFocus: true });
  if (IMP.step === 2) {
    const plan = impPlan(IMP.records), fresh = plan.filter(x => x.isNew).length, pays = plan.filter(x => x.addsPayments).length, paid = IMP.records.reduce((s, r) => s + r.payments.reduce((a, x) => a + x.amount, 0), 0), ex = IMP.extras || {}, nEx = (ex.emailTpls || []).length + (ex.contractTpls || []).length + (ex.packages || []).length;
    const cols = [['', 'Not in this file']].concat((IMP.headers || []).map((h, i) => [String(i), h || `Column ${i + 1}`])), sample = f => IMP.map[f] != null && IMP.map[f] !== '' && IMP.rows[0] ? IMP.rows[0][IMP.map[f]] || '' : '';
    const fields = impFields().filter(([f]) => IMP.mode === 'payment' ? ['name', 'firstName', 'lastName', 'email', 'projectName', 'eventDate'].concat(IMP_PAY).includes(f) : !IMP_PAY.includes(f));
    return openModal('Check the import', `<form data-form="imp.run">${IMP.json ? '' : `<div class="fgrid" style="margin-bottom:12px">${sel('Each row in this file is', 'mode', [['row', 'A client or a project'], ['payment', 'A payment']], IMP.mode, { attrs: 'data-chg="imp.set" data-k="mode"' })}${IMP.mode === 'row' ? sel('Add them as', 'as', [['auto', IMP.map.stage != null && IMP.map.stage !== '' ? 'Whatever the status column says' : 'Leads, or clients if they have paid'], ['lead', 'Leads'], ['booked', 'Booked clients'], ['past', 'Past clients'], ['contact', 'Contacts only, no project']], IMP.as, { attrs: 'data-chg="imp.set" data-k="as"' }) : ''}</div>
      <details class="small" ${IMP.records.length ? '' : 'open'}><summary>How the columns were matched (${fields.filter(([f]) => IMP.map[f] != null && IMP.map[f] !== '').length} of ${IMP.headers.length} used)</summary><div class="imp-map">${fields.map(([f, l]) => `<label class="imp-row"><span>${esc(l)}</span><select class="inp" data-chg="imp.map" data-f="${f}" id="imp-m-${f}">${opts(cols, IMP.map[f] == null ? '' : String(IMP.map[f]))}</select><em class="small muted">${esc(String(sample(f)).slice(0, 40))}</em></label>`).join('')}</div></details>`}
      <div class="kvs" style="margin-top:14px">${impKv('In the file', IMP.records.length + (IMP.json ? ' records' : IMP.mode === 'payment' ? ' projects with payments' : ' rows with a name or email'))}${impKv('New to your CRM', '<b id="imp-new">' + fresh + '</b>')}${pays ? impKv('Payments added to projects you already have', String(pays)) : ''}${impKv('Already here, skipped', String(plan.length - fresh - pays))}${paid ? impKv('Payments made', money(paid)) : ''}${nEx ? impKv('Templates and packages', String(nEx)) : ''}</div>
      <p class="small muted" style="margin-top:12px">Imported projects do not send automatic emails or start workflows. You can turn those on per project afterwards. You can undo the whole import from Settings, Data.</p>
      <div class="modal-foot"><button type="button" class="btn" data-act="imp.open" data-src="${IMP.src}">Back</button><button class="btn primary" ${fresh + pays + nEx ? '' : 'disabled'}>Import ${fresh + pays || ''}</button></div></form>`, { wide: true, noFocus: true });
  }
  const s = IMP.done;
  openModal('Import finished', `<div class="kvs">${impKv('Projects added', String(s.projects))}${impKv('Contacts added', String(s.contacts))}${s.payments ? impKv('Payments recorded', `${s.payments} (${money(s.paid)})`) : ''}${s.templates ? impKv('Templates and packages added', String(s.templates)) : ''}${impKv('Already here, skipped', String(s.skipped))}</div>
    <p class="small muted" style="margin-top:12px">Contracts and files do not come across in a spreadsheet. Download them from ${esc(s.source)} and add them to each project under Documents and payments.</p>
    <div class="modal-foot"><button type="button" class="btn danger" data-act="imp.undo" data-id="${s.id}">Undo this import</button><button type="button" class="btn" data-act="imp.open" data-src="${IMP.src}">Import another file</button><button type="button" class="btn primary" data-act="imp.see">See them</button></div>`, { noFocus: true });
}
function impBuild() { IMP.records = IMP.json ? IMP.records : impRecords(IMP.headers, IMP.rows, IMP.map, IMP.mode, IMP.as); }
CHG['imp.file'] = async (v, d, el) => {
  const file = el.files && el.files[0]; if (!file) return; if (file.size > 12e6) return toast('That file is too large. Split it into smaller files.', 'bad');
  try {
    const excel = /\.xlsx$/i.test(file.name), text = excel ? '' : await file.text(), name = IMP_SOURCES[IMP.src][0];
    if (!excel && /^\s*\{/.test(text)) { const j = impFromJSON(JSON.parse(text)); Object.assign(IMP, { json: true, records: j.records, extras: j.extras, source: j.source, step: 2 }); return impDraw(); }
    const rows = excel ? await xlsxRows(await file.arrayBuffer()) : csvParse(text); if (rows.length < 2) return toast('That file has no rows to import.', 'bad');
    const g = impGuess(rows[0]); Object.assign(IMP, { json: false, headers: rows[0], rows: rows.slice(1), map: g.map, mode: g.mode, as: 'auto', source: IMP.src === 'other' || IMP.src === 'claude' ? 'another CRM' : name, step: 2 }); impBuild(); impDraw();
  } catch (e) { toast(e.message && /migration file/.test(e.message) ? e.message : 'That file could not be read. Export it again as a CSV file.', 'bad'); }
};
CHG['imp.set'] = (v, d) => { IMP[d.k] = v; impBuild(); impDraw(); };
CHG['imp.map'] = (v, d) => { if (v === '') delete IMP.map[d.f]; else IMP.map[d.f] = Number(v); impBuild(); impDraw(); const det = document.querySelector('#modal-root details'); if (det) det.open = true; };
FORM['imp.run'] = () => { IMP.done = runImport(IMP.records, { source: IMP.source, extras: IMP.extras }); IMP.step = 3; commit(); impDraw(); };
ACT['imp.undo'] = d => confirmModal('Undo this import', 'This removes every project, contact, payment and template that import added. Anything you changed on them since is removed too.', 'imp.undo2', { id: d.id }, 'Undo import');
ACT['imp.undo2'] = d => { const n = undoImport(d.id); closeModal(); toast(`Import undone. ${n} project${n === 1 ? '' : 's'} removed.`); commit(); };
ACT['imp.see'] = () => { closeModal(); V.lf = Object.assign(V.lf, { show: 'all', q: '', stage: '', src: '', sort: 'created', dir: -1 }); go('leads'); };
ACT['proj.autoOn'] = d => { const p = proj(d.id); if (p) { delete p.noAuto; toast('Automatic emails and workflows are on for this project'); commit(); } };

/* ---------- Microsoft Office files, read and written right here in the browser ----------
   An .xlsx or .docx file is a zip of XML files. Nothing is sent anywhere: the file is opened on this computer. */
const ZIP_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const zipCrc = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = ZIP_CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
// Opens a zip. Returns a function that gives one file's text by name ('' when it is not there).
function zipOpen(buf) {
  const u = new Uint8Array(buf), dv = new DataView(u.buffer, u.byteOffset, u.byteLength), files = {}; let e = u.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('That file could not be opened. Save it again from Word or Excel and try once more.');
  let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true), td = new TextDecoder();
  for (let i = 0; i < n && p + 46 <= u.length && dv.getUint32(p, true) === 0x02014b50; i++) { const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true); files[td.decode(u.subarray(p + 46, p + 46 + nl))] = { method: dv.getUint16(p + 10, true), size: dv.getUint32(p + 20, true), at: dv.getUint32(p + 42, true) }; p += 46 + nl + xl + cl; }
  return async name => { const f = files[name]; if (!f) return ''; const s = f.at + 30 + dv.getUint16(f.at + 26, true) + dv.getUint16(f.at + 28, true), raw = u.subarray(s, s + f.size);
    if (f.method === 0) return td.decode(raw); if (f.method !== 8 || typeof DecompressionStream === 'undefined') throw new Error('This browser cannot open that file. Try Chrome, Edge or Safari.');
    return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); };
}
// A zip with nothing squeezed (Office reads it the same).
function zipStore(list) {
  const te = new TextEncoder(), parts = [], dir = []; let at = 0;
  list.forEach(f => { const name = te.encode(f.name), data = typeof f.data === 'string' ? te.encode(f.data) : f.data, crc = zipCrc(data), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, at, true);
    parts.push(h.buffer, name, data); dir.push(c.buffer, name); at += 30 + name.length + data.length; });
  const dl = dir.reduce((n, x) => n + (x.byteLength || x.length), 0), end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, list.length, true); end.setUint16(10, list.length, true); end.setUint32(12, dl, true); end.setUint32(16, at, true);
  return parts.concat(dir, [end.buffer]);
}
const xmlEsc = v => String(v == null ? '' : v).replace(/[^\x09\x0A\x0D\x20-\uD7FF\uE000-\uFFFD]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const xlsxCol = n => { let s = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
// Rows (lists of text and numbers) as an Excel file. The first row is the heading row.
function xlsxBlob(rows) {
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, j) => { const ref = xlsxCol(j) + (i + 1); return typeof v === 'number' && isFinite(v) ? `<c r="${ref}"><v>${v}</v></c>` : v == null || v === '' ? '' : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`; }).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return new Blob(zipStore([
    { name: '[Content_Types].xml', data: `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>` },
    { name: '_rels/.rels', data: `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `${X}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>` },
    { name: 'xl/worksheets/sheet1.xml', data: sheet }]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
// The first sheet of an Excel file as rows of text. Dates come out as 2027-09-18.
async function xlsxRows(buf) {
  const get = zipOpen(buf), xml = async n => { const t = await get(n); return t ? new DOMParser().parseFromString(t, 'application/xml') : null; }, tx = el => Array.from(el.getElementsByTagName('t')).map(t => t.textContent).join('');
  const sd = await xml('xl/sharedStrings.xml'), shared = sd ? Array.from(sd.getElementsByTagName('si')).map(tx) : [], st = await xml('xl/styles.xml'), dateXf = [];
  if (st) { const fm = {}; Array.from(st.getElementsByTagName('numFmt')).forEach(f => { fm[f.getAttribute('numFmtId')] = f.getAttribute('formatCode') || ''; }); const xfs = st.getElementsByTagName('cellXfs')[0]; Array.from(xfs ? xfs.getElementsByTagName('xf') : []).forEach((x, i) => { const id = Number(x.getAttribute('numFmtId')), code = (fm[id] || '').replace(/\[[^\]]*\]|"[^"]*"/g, ''); dateXf[i] = (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[dy]/i.test(code); }); }
  let doc = await xml('xl/worksheets/sheet1.xml'); if (!doc) { const wb = await get('xl/_rels/workbook.xml.rels'), m = /Target="\/?(?:xl\/)?(worksheets\/[^"]+)"/.exec(wb || ''); doc = m ? await xml('xl/' + m[1]) : null; } if (!doc) throw new Error('That Excel file has no sheet we can read.');
  const colOf = r => { let n = 0; for (const ch of String(r || '').replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; }, pad2 = n => String(n).padStart(2, '0');
  const rows = Array.from(doc.getElementsByTagName('row')).map(row => { const out = []; Array.from(row.getElementsByTagName('c')).forEach((c, i) => { const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0], raw = v ? v.textContent : ''; let val = t === 's' ? shared[Number(raw)] || '' : t === 'inlineStr' ? tx(c) : raw;
      if ((!t || t === 'n') && raw && dateXf[Number(c.getAttribute('s'))] && isFinite(Number(raw))) { const d = new Date(Math.round((Number(raw) - 25569) * 864e5)); if (!isNaN(d)) val = `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`; }
      const at = c.getAttribute('r') ? colOf(c.getAttribute('r')) : i; out[at] = String(val == null ? '' : val).trim(); }); return Array.from(out, x => x || ''); });
  const w = rows.reduce((n, r) => Math.max(n, r.length), 0); return rows.filter(r => r.some(Boolean)).map(r => r.concat(Array(w - r.length).fill('')));
}
// The words of a Word file, in the form the contract editor uses: "#+ " a title, "# " and "## " headings, "- " a bullet.
async function docxText(buf) {
  const t = await zipOpen(buf)('word/document.xml'); if (!t) throw new Error('That is not a Word file we can read. Save it as .docx and try again.'); const doc = new DOMParser().parseFromString(t, 'application/xml'), W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', out = [];
  Array.from(doc.getElementsByTagNameNS(W, 'p')).forEach(p => { let s = ''; const walk = n => { for (const c of Array.from(n.childNodes)) { if (c.nodeType !== 1) continue; const k = c.localName; if (k === 't') s += c.textContent; else if (k === 'tab') s += ' '; else if (k === 'br' || k === 'cr') s += '\n'; else if (k !== 'pPr' && k !== 'rPr' && k !== 'del') walk(c); } }; walk(p);
    const ps = p.getElementsByTagNameNS(W, 'pStyle')[0], style = ps ? String(ps.getAttributeNS(W, 'val') || ps.getAttribute('w:val') || '') : '', list = p.getElementsByTagNameNS(W, 'numPr').length > 0 || /^list\s*(bullet|number)/i.test(style); s = s.replace(/[ \t]+/g, ' ').trim(); if (!s) return;
    out.push({ list: list && !/^heading/i.test(style), text: (/^title$/i.test(style) ? '#+ ' : /^heading\s*1$/i.test(style) ? '# ' : /^heading/i.test(style) ? '## ' : list ? '- ' : '') + s }); });
  return out.map((x, i) => x.text + (x.list && out[i + 1] && out[i + 1].list ? '\n' : '\n\n')).join('').trim();
}
// Exports follow the studio's choice in Settings: a CSV file, or a real Excel file.
function saveSheet(name, rows) { const xl = ((S.settings.meta || {}).sheet === 'xlsx') && !CAP.downloads && typeof Blob !== 'undefined'; return xl ? saveFile(name + '.xlsx', xlsxBlob(rows)) : saveFile(name + '.csv', toCSV(rows)); }
CHG['set.sheet'] = v => { S.settings.meta.sheet = v === 'xlsx' ? 'xlsx' : 'csv'; toast(v === 'xlsx' ? 'Exports now save as Excel files' : 'Exports now save as CSV files'); commit(); };
