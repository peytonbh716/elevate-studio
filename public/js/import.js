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
/* What another CRM's status word means here: one of the stage roles (STAGE_ROLES), or '' when the word says nothing to go by. */
function impRole(s) {
  const k = impKey(s), wed = ((S.settings || {}).studio || {}).kind !== 'other'; if (!k) return '';
  if (/lost|declin|dead|not a fit|bad fit|no response|ghost|unqualified|disqualif|not interested|unsubscrib|do not contact|abandon|junk|spam/.test(k) && !/\bwon\b/.test(k)) return 'lost';
  if (/not contacted|uncontacted|to contact|never contacted/.test(k)) return 'lead';
  if (/no show|noshow|missed/.test(k)) return 'noshow';
  if (/cancel/.test(k)) return wed ? 'lost' : 'cancelled';
  if (/resched/.test(k)) return 'resched';
  if (/taken|showed|attended|\bheld\b|call complete|call done|had a call|had call/.test(k)) return 'taken';
  if (/call|meeting|consult|demo|appointment|schedul|discovery/.test(k)) return 'call';
  if (/follow|nurtur|respond|replied|contacted|in contact|engaged|reached|attempt/.test(k)) return 'followup';
  if (/signed up|sign up|enrol/.test(k)) return 'won';
  if (/sign|accepted|contract|agreement/.test(k)) return 'signed';
  if (/proposal|offer|quote|brochure|invoice sent|pricing|estimate/.test(k)) return 'proposal';
  if (/deliver|complet|finished|archiv|fulfil|\bpast\b|\bdone\b|alumni|graduat/.test(k)) return 'done';
  if (k === 'closed') return wed ? 'done' : 'won';
  if (/edit|post production|post wedding/.test(k)) return 'active';
  if (/in progress|production|onboard|in session|current/.test(k)) return wed ? 'won' : 'active';
  if (/\bwon\b|closed|client|customer|book|paid|retainer|purchas|bought|member|planning|upcoming|confirmed|active|deposit|\bjob/.test(k)) return 'won';
  if (/inquir|enquir|lead|\bnew\b|prospect|appl|\bopen\b|fresh|incoming|subscriber|opt in/.test(k)) return 'lead';
  return '';
}
/* The same word as one of the standard stages. */
const IMP_STD = { lead: 'inquiry', followup: 'responded', call: 'consult', resched: 'consult', noshow: 'noshow', cancelled: 'noshow', taken: 'showed', proposal: 'proposal', signed: 'signed', won: 'booked', active: 'editing', done: 'delivered' };
function impStage(s) { const r = impRole(s); return !r ? null : r === 'lost' ? { lost: true, stage: 'inquiry' } : { stage: IMP_STD[r] }; }
/* Where a status belongs among a set of stages: the stage with the same name, else the stage that means the same thing.
   Returns a stage id, '@lost', or '' when nothing fits. */
const impStageRole = st => st.role || STD_ROLE[st.id] || roleGuess(st.name, st.kind);
function impStatusTo(name, stages) {
  const k = impKey(name); if (!k) return '';
  const same = stages.find(x => impKey(x.name) === k); if (same) return same.id;
  const r = impRole(name), by = x => (stages.find(y => impStageRole(y) === x) || {}).id || ''; if (!r) return '';
  if (r === 'lost') return by('lost') || '@lost';
  const alt = { cancelled: ['noshow'], noshow: ['cancelled'], resched: ['call'], taken: ['call'], signed: ['won'], active: ['won'], done: ['active', 'won'] }[r] || [];
  for (const x of [r].concat(alt)) { const hit = by(x); if (hit) return hit; }
  return '';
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
  ['stage', 'Status or stage', ['stage', 'status', 'project status', 'pipeline stage', 'lead status', 'project stage', 'job status', 'deal stage', 'lead stage', 'status label']],
  ['source', 'Lead source', ['source', 'lead source', 'referral source', 'how did you hear', 'referred by', 'referral', 'traffic source', 'channel']],
  // who the lead belongs to: matched to a person here by name or email, or added to the team list so the name is kept
  ['owner', 'Owner', ['owner', 'lead owner', 'deal owner', 'account owner', 'contact owner', 'record owner', 'assigned to', 'assigned', 'assignee', 'sales rep', 'rep', 'closer', 'salesperson', 'account manager', 'assigned user', 'user']],
  ['total', 'Total price', ['total', 'project value', 'amount', 'invoice total', 'price', 'total amount', 'booked value', 'project total', 'invoice amount', 'total invoiced', 'contract value', 'package price']],
  // what a deal is worth: kept on the lead as its value, never billed
  ['value', 'Deal value', ['value', 'deal value', 'opportunity value', 'estimated value', 'est value', 'expected value', 'potential value', 'deal size', 'deal amount', 'lead value', 'opportunity amount', 'worth']],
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
function impRecords(headers, rows, map, mode, as, o = {}) {
  const get = (r, f) => map[f] != null && map[f] !== '' ? String(r[map[f]] == null ? '' : r[map[f]]).trim() : '', keep = o.keep || [];   // keep: columns with no place here, kept as fields of the owner's own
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
    const raw = get(r, 'stage'), st = impStage(raw), total = impMoney(get(r, 'total')), paid = impMoney(get(r, 'paid')), bal = impMoney(get(r, 'balance')), value = impMoney(get(r, 'value'));
    // A row with nothing but a person is a contact in a wedding CRM's export and a lead in anyone else's list.
    const bare = !(st || raw || get(r, 'eventDate') || get(r, 'projectName') || total || paid || value), hasProject = as !== 'contact' && (as !== 'auto' || !bare || o.bare === 'lead');
    const stage = as === 'lead' ? { stage: 'inquiry' } : as === 'booked' ? { stage: 'booked' } : as === 'past' ? { stage: 'delivered' } : (st || { stage: paid > 0 || (!raw && total > 0) ? 'booked' : 'inquiry' });
    const fields = {}; keep.forEach(k => { const v = String(r[k.i] == null ? '' : r[k.i]).trim().slice(0, 500); if (v) fields[k.label] = v; });
    out.push({ client, project: hasProject ? { name: get(r, 'projectName'), type: get(r, 'type'), eventDate: impDate(get(r, 'eventDate')), venue: get(r, 'venue'), stage: stage.stage, stageName: as === 'auto' ? raw : '', lost: !!stage.lost, source: get(r, 'source'), owner: get(r, 'owner'), notes: get(r, 'notes'), created: impDate(get(r, 'created')), total: total || (paid + bal), value, fields, sheet: true, extra: Object.fromEntries((typeof czFields === 'function' ? czFields('project') : []).map(f => [f.id, get(r, f.id)]).filter(x => x[1] !== '')) } : null,
      payments: paid > 0 ? [{ amount: paid, date: '', method: '', label: 'Paid before import' }] : [], upcoming: [] });
  });
  return out;
}
/* The same records from a migration file (see MIGRATE.md). Also returns the templates and packages it carries. */
function impFromJSON(j) {
  if (!j || j.format !== 'wedding-crm-import') throw new Error('That file is not a migration file for this CRM.');
  const s = v => String(v == null ? '' : v).trim().slice(0, 5000), cl = c => ({ name: s(c && c.name), partnerName: s(c && c.partnerName), email: s(c && c.email).toLowerCase(), phone: s(c && c.phone), address: s(c && c.address), tags: Array.isArray(c && c.tags) ? c.tags.map(s).filter(Boolean).slice(0, 20) : [] });
  const recs = [], labels = [];
  const when = v => { const d = s(v); return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(d) ? d.slice(0, 25) : impDate(d) ? impDate(d) + 'T12:00:00' : ''; }, hist = a => (Array.isArray(a) ? a : []).slice(0, 200).map(h => ({ ts: when(h && h.date), type: s(h && h.kind).toLowerCase().replace(/[^a-z ]/g, '').slice(0, 16) || 'note', text: s(h && h.text).slice(0, 600) })).filter(h => h.ts && h.text);
  // A file can bring its own pipeline: a name and its stages in order. Projects whose stage is one of those names land in it.
  const pipe = j.pipeline && s(j.pipeline.name) && Array.isArray(j.pipeline.stages) ? { name: s(j.pipeline.name).slice(0, 30), stages: j.pipeline.stages.slice(0, 20).map(x => ({ name: s(x && x.name != null ? x.name : x).slice(0, 40), kind: x && (x.kind === 'booked' || x.kind === 'done') ? 'booked' : 'lead', role: x && x.kind === 'lost' ? 'lost' : '' })).filter(x => x.name).map(x => Object.assign(x, { role: x.role || (typeof roleGuess === 'function' ? roleGuess(x.name, x.kind) : '') })) } : null;
  (Array.isArray(j.projects) ? j.projects : []).slice(0, 5000).forEach(p => {
    const client = cl(p.client || p), own = pipe && pipe.stages.find(x => impKey(x.name) === impKey(p.stage)), st = own ? { stage: 'inquiry' } : impStage(p.stage) || { stage: 'inquiry' }; if (!client.name && !client.email) return;
    const fields = {}; if (p.fields && typeof p.fields === 'object') Object.keys(p.fields).slice(0, 30).forEach(k => { const v = s(p.fields[k]).slice(0, 500), l = s(k).slice(0, 40); if (l && v) { fields[l] = v; if (!labels.includes(l) && labels.length < 30) labels.push(l); } });
    recs.push({ client, project: { name: s(p.projectName), type: s(p.type), eventDate: impDate(p.eventDate), venue: s(p.venue), stage: st.stage, stageName: own ? own.name : '', lost: !!st.lost || p.lost === true, source: s(p.source), owner: s(p.owner).slice(0, 80), notes: s(p.notes), created: impDate(p.created), booked: impDate(p.booked), total: impMoney(p.total), value: impMoney(p.value), fields, ref: s(p.ref).slice(0, 80), history: hist(p.history), tasks: (Array.isArray(p.tasks) ? p.tasks : []).slice(0, 30).map(x => ({ title: s(x && x.title).slice(0, 200), due: impDate(x && x.due), who: s(x && x.who).slice(0, 80), notes: s(x && x.notes).slice(0, 500) })).filter(x => x.title), services: /both|\+/.test(s(p.services)) ? 'both' : /video|film/i.test(s(p.services)) ? 'video' : 'photo' },
      payments: (Array.isArray(p.payments) ? p.payments : []).slice(0, 60).map(x => ({ amount: impMoney(x.amount), date: impDate(x.date), method: s(x.method).slice(0, 60), label: s(x.label).slice(0, 80) || 'Payment' })).filter(x => x.amount > 0),
      upcoming: (Array.isArray(p.upcoming) ? p.upcoming : []).slice(0, 60).map(x => ({ amount: impMoney(x.amount), due: impDate(x.due), label: s(x.label).slice(0, 80) || 'Payment' })).filter(x => x.amount > 0) });
  });
  (Array.isArray(j.contacts) ? j.contacts : []).slice(0, 5000).forEach(c => { const client = cl(c); if (client.name || client.email) recs.push({ client, project: null, payments: [], upcoming: [] }); });
  const arr = (k, f) => (Array.isArray(j[k]) ? j[k] : []).slice(0, 200).map(f).filter(Boolean);
  // Forms and call types can come across too, so an inquiry form and a booking page do not have to be rebuilt by hand.
  const QT = { text: 'text', short: 'text', long: 'textarea', textarea: 'textarea', email: 'email', phone: 'phone', choice: 'radio', radio: 'radio', dropdown: 'select', select: 'select', multiple: 'checks', checks: 'checks', date: 'date', number: 'number', url: 'text' };
  const forms = arr('forms', f => { const qs = (Array.isArray(f && f.questions) ? f.questions : []).slice(0, 60).map(q => ({ label: s(q && q.label).slice(0, 300), type: QT[s(q && q.type).toLowerCase()] || 'text', required: !!(q && q.required), options: Array.isArray(q && q.options) ? q.options.map(s).filter(Boolean).slice(0, 40) : [], help: s(q && q.help).slice(0, 300), saveTo: s(q && q.saveTo).slice(0, 40) })).filter(q => q.label); return s(f && f.name) && qs.length ? { name: s(f.name).slice(0, 60), intro: s(f.intro).slice(0, 1000), thanks: s(f.thanks).slice(0, 300) || 'Thank you!', toPipeline: f.toPipeline !== false, questions: qs } : null; });
  forms.forEach(f => f.questions.forEach(q => { if (q.saveTo && !/^(name|email|phone|notes|source|partner)$/i.test(q.saveTo) && !labels.includes(q.saveTo) && labels.length < 30) labels.push(q.saveTo); }));
  const calls = arr('callTypes', t => (s(t && t.name) ? { name: s(t.name).slice(0, 60), duration: Math.max(5, Math.min(480, Math.round(Number(t.minutes) || 30))), buffer: Math.max(0, Math.min(120, Math.round(Number(t.buffer) || 0))), location: s(t.location).slice(0, 80) || 'Video call', desc: s(t.desc).slice(0, 300) } : null));
  return { records: recs, source: s(j.source).slice(0, 40) || 'a file', pipeline: pipe && pipe.stages.length ? pipe : null, fieldLabels: labels,
    extras: { emailTpls: arr('emailTemplates', t => s(t.name) && s(t.body) ? { name: s(t.name), subject: s(t.subject) || s(t.name), body: s(t.body) } : null), contractTpls: arr('contractTemplates', t => s(t.name) && t.body ? { name: s(t.name), body: String(t.body).slice(0, 60000) } : null), packages: arr('packages', t => s(t.name) ? { name: s(t.name), price: impMoney(t.price), desc: s(t.desc) } : null), forms, calls } };
}

/* A leads export from Close (Leads, Export, Type: Leads, Format: JSON). Each lead becomes one project: its first contact is the
   client, its lead status is the stage, and its custom fields become your own fields. `order` lists the statuses in pipeline order
   when known; otherwise they are ordered by what their names mean. Returns a migration file, so the two paths share one import. */
const impIsClose = j => Array.isArray(j) && j.length > 0 && j.slice(0, 5).every(x => x && typeof x === 'object' && (Array.isArray(x.contacts) || 'status_label' in x || 'display_name' in x));
function impFromClose(leads, opt = {}) {
  const t = v => String(v == null ? '' : v).trim(), day = v => t(v).slice(0, 10), skip = /^(ip address|user agent|meta click id|lead owner)$/i, who = v => (opt.users || {})[t(v)] || (/^user_/.test(t(v)) ? '' : t(v));
  const rank = n => { const k = impKey(n); return /won|closed|client|customer|paid|signed up/.test(k) && !/lost/.test(k) ? 6 : /lost|dead|not a fit|unqualified|bad fit/.test(k) ? 9 : /follow/.test(k) ? 5 : /cancel|no show|resched/.test(k) ? 4 : /qualif|showed|proposal|offer|demo/.test(k) ? 3 : /confirm/.test(k) ? 2.5 : /call|meeting|booked|schedul/.test(k) ? 2 : /contact|engaged|replied/.test(k) ? 1 : 0; };
  const seen = []; leads.forEach(l => { const n = t(l.status_label); if (n && !seen.includes(n)) seen.push(n); });
  const order = (opt.order || []).concat(seen.filter(n => !(opt.order || []).includes(n)).sort((a, b) => rank(a) - rank(b)));
  const lostName = order.filter(n => rank(n) === 9), wonKind = n => rank(n) === 6;
  const projects = leads.slice(0, 5000).map(l => {
    const cs = Array.isArray(l.contacts) ? l.contacts : [], c = cs[0] || {}, em = x => t(((x.emails || [])[0] || {}).email).toLowerCase(), ph = x => t(((x.phones || [])[0] || {}).phone_formatted || ((x.phones || [])[0] || {}).phone);
    const ops = (Array.isArray(l.opportunities) ? l.opportunities : []).slice().sort((a, b) => t(b.date_created).localeCompare(t(a.date_created))), won = ops.find(o => o.status_type === 'won' && o.value > 0) || ops.find(o => o.status_type === 'won' && order.includes(t(o.status_label))), op = won || ops.find(o => o.status_type === 'active' && o.value > 0) || ops.find(o => o.value > 0) || ops[0];
    const fields = {}, custom = l.custom && typeof l.custom === 'object' ? l.custom : {}; Object.keys(l).forEach(k => { if (k.indexOf('custom.') === 0 && !/^custom\.(cf|lcf)_/.test(k)) custom[k.slice(7)] = l[k]; });
    let owner = ''; Object.keys(custom).forEach(k => { if (/^lead owner$/i.test(k) && who(custom[k])) owner = who(custom[k]); });
    Object.keys(custom).forEach(k => { const x = custom[k], v = Array.isArray(x) ? x.map(t).join(', ') : x && typeof x === 'object' ? '' : t(x); if (v && !skip.test(k)) fields[k] = v; });
    const acts = Array.isArray(l.activities) ? l.activities : [], rung = acts.find(a => t(a.remote_phone) && (cs.length < 2 || a.contact_id === c.id)), ad = (Array.isArray(l.addresses) ? l.addresses : [])[0];
    const more = (c.emails || []).slice(1, 5).map(x => t(x.email)).concat((c.phones || []).slice(1, 4).map(x => t(x.phone_formatted || x.phone))).filter(Boolean);
    const history = acts.map(a => impCloseAct(a, opt)).filter(Boolean).sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 80), tasks = (Array.isArray(l.tasks) ? l.tasks : []).filter(x => !x.is_complete && t(x.text)).slice(0, 30).map(x => ({ title: t(x.text), due: day(x.date || x.due_date), who: t(x.assigned_to_name), notes: t(x.assigned_to_name) ? 'Assigned to ' + t(x.assigned_to_name) + ' in Close' : '' }));
    const notes = [t(l.description), more.length ? 'Also reach them at: ' + more.join(', ') : '', cs.length > 1 ? 'Other contacts: ' + cs.slice(1, 6).map(x => [t(x.name), em(x), ph(x)].filter(Boolean).join(', ')).join('; ') : '', t(c.title) ? 'Title: ' + t(c.title) : '', t(l.url) ? 'Website: ' + t(l.url) : '', ops.length > 1 ? 'Other deals in Close: ' + ops.filter(o => o !== op).slice(0, 6).map(o => [t(o.status_label), o.value ? '$' + Math.round(o.value / 100) : '', day(o.date_created)].filter(Boolean).join(' ')).join('; ') : '', op && t(op.note) ? 'Deal note: ' + t(op.note) : '', won && !wonKind(t(l.status_label)) ? 'Won in Close: ' + [t(won.status_label), won.value ? '$' + Math.round(won.value / 100) : '', day(won.date_won || won.date_created)].filter(Boolean).join(', ') : ''].filter(Boolean).join('\n');
    const name = t(c.name) || t(l.display_name) || t(l.name), st = t(l.status_label), biz = t(l.display_name) || t(l.name);
    return { ref: t(l.id), owner, history, tasks, client: { name, email: em(c), phone: ph(c) || (rung ? t(rung.remote_phone_formatted || rung.remote_phone) : ''), address: ad ? [ad.address_1, ad.address_2, ad.city, ad.state, ad.zipcode, ad.country].map(t).filter(Boolean).join(', ') : '' }, projectName: biz || name, type: opt.type || 'Other', stage: st, lost: lostName.includes(st), source: t(custom['Traffic Source'] || custom['Lead Source'] || custom['Source']) || '', created: day(l.date_created), booked: won ? day(won.date_won || won.date_created) : '', value: op && op.value ? Math.round(op.value) / 100 : 0, notes, fields };
  }).filter(x => x.client.name || x.client.email);
  return { format: 'wedding-crm-import', version: 2, source: 'Close', pipeline: { name: opt.pipeline || 'Sales', stages: order.filter(n => !lostName.includes(n)).map(n => ({ name: n, kind: wonKind(n) ? 'booked' : 'lead' })).concat(lostName.slice(0, 1).map(n => ({ name: n, kind: 'lost' }))) }, projects };
}

/* One line of a lead's history in Close (a note, call, meeting, email or custom activity) as one line of history here.
   Calendar notices that arrive as emails are left out: the meeting itself is already in the list. */
function impCloseAct(a, opt = {}) {
  const t = v => String(v == null ? '' : v).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), by = t(a.user_name) ? ' (' + t(a.user_name) + ')' : '';
  const ty = a._type || (a.custom_activity_type_id ? 'CustomActivity' : 'starts_at' in a ? 'Meeting' : 'subject' in a ? 'Email' : 'duration' in a || 'disposition' in a ? 'Call' : 'note' in a ? 'Note' : ''), date = t(a.starts_at || a.activity_at || a.date_created);
  if (ty === 'Note') return t(a.note) ? { date, kind: 'note', text: t(a.note).slice(0, 560) + by } : null;
  if (ty === 'Call') { const d = Number(a.duration) || 0, how = { answered: 'answered', 'vm-left': 'left a voicemail', 'vm-answer': 'voicemail', 'no-answer': 'no answer', busy: 'busy' }[a.disposition] || ''; return { date, kind: 'call', text: [a.direction === 'inbound' ? 'Incoming call' : 'Outgoing call', how, d ? Math.max(1, Math.round(d / 60)) + ' min' : '', t(a.note).slice(0, 400)].filter(Boolean).join(', ') + by }; }
  if (ty === 'Meeting') return t(a.title) ? { date, kind: 'meeting', text: t(a.title).slice(0, 300) + ({ canceled: ' (canceled)', 'declined-by-lead': ' (declined)', 'declined-by-org': ' (declined)', upcoming: ' (upcoming)' }[a.status] || '') + by } : null;
  if (ty === 'Email') { const sub = t(a.subject); return !sub || /^(new event|accepted|declined|tentative|canceled|cancelled|updated|invitation|reminder|automatic reply|delivery status|invitation from an unknown sender)\b/i.test(sub) || /\bis attending\b/i.test(sub) ? null : { date, kind: 'email', text: (a.direction === 'incoming' ? 'Received: ' : 'Sent: ') + sub.slice(0, 300) }; }
  if (ty === 'CustomActivity') { const def = (opt.activityTypes || {})[a.custom_activity_type_id] || {}, parts = Object.keys(a).filter(k => k.indexOf('custom.') === 0 && t(Array.isArray(a[k]) ? a[k].join(', ') : a[k])).map(k => { const l = (def.fields || {})[k.slice(7)] || (/^cf_/.test(k.slice(7)) ? '' : k.slice(7)); return (l ? l + ': ' : '') + t(Array.isArray(a[k]) ? a[k].join(', ') : a[k]); }); return parts.length ? { date, kind: t(def.name || 'activity').toLowerCase().slice(0, 16), text: parts.join(' · ').slice(0, 580) + by } : null; }
  return null;
}

/* ---------- doing the import ---------- */
const impStageOk = id => { const on = x => { const st = S.settings.stages.find(y => y.id === x); return st && !st.off; }; return on(id) ? id : id === 'delivered' || id === 'editing' ? 'booked' : (id === 'showed' || id === 'noshow') && on('consult') ? 'consult' : 'inquiry'; };
/* What an import would do, without doing it: used for the count on the button and by the import itself. */
function impPlan(records) {
  const byEmail = new Map(), byName = new Map(), byId = new Map(), byRef = new Map(), byC = new Map(), used = new Set(), put = (m, k, v) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };
  S.contacts.forEach(c => { byId.set(c.id, c); if (c.email) byEmail.set(c.email.toLowerCase(), c); put(byName, impKey(c.name), c); });
  S.projects.forEach(p => { if (p.ref) byRef.set(p.ref, p); put(byC, p.contactId, p); });
  // A record finds its project by the id it had in the old CRM when that is known, so a second file about the same people adds to
  // them. Without one it goes by email, or by name when there is no email, and two records never land on the same project.
  return records.map(r => {
    const pr = r.project, known = (pr && pr.ref && byRef.get(pr.ref)) || null;
    const cands = (known ? [byId.get(known.contactId)] : r.client.email ? [byEmail.get(r.client.email)] : (byName.get(impKey(r.client.name)) || []).slice().sort((x, y) => !!x.email - !!y.email)).filter(Boolean);
    const fit = c => (byC.get(c.id) || []).find(p => !used.has(p.id) && (!p.ref || !pr.ref) && ((pr.eventDate && p.eventDate === pr.eventDate) || (pr.name && impKey(p.name) === impKey(pr.name)) || (!pr.eventDate && !pr.name)));
    let c = null, same = known; if (pr && !same) for (const x of cands) { const f = fit(x); if (f) { c = x; same = f; break; } }
    c = c || cands[0] || null; if (same) used.add(same.id);
    return { r, contact: c, project: same || null, isNew: pr ? !same : !c, addsPayments: !!(same && r.payments.length && !S.invoices.some(i => i.projectId === same.id)), fills: same ? impFill(same, c, r, null, '', true) : 0 };
  });
}
/* A record about a project that is already here fills its blanks and adds what is new: history, tasks, lines of notes.
   Nothing the project already holds is changed. With `dry` it only counts what it would add. */
// The owner a file names: someone already here, by name or email, else a new entry on the team list so the name is not lost.
function impPerson(text, impId, dry) { const t = String(text || '').trim(), k = t.toLowerCase(); if (!t || typeof peopleAll !== 'function') return ''; const a = peopleAll(), same = x => x.name.toLowerCase() === k || (x.email && x.email === k), hit = a.logins.find(same) || a.crew.find(same); if (hit) return hit.is || hit.id; if (dry) return 'new';
  const mail = /^\S+@\S+\.\S+$/.test(t), m = { id: uid('tm'), name: (mail ? t.split('@')[0] : t).slice(0, 80), role: 'Sales', email: mail ? k : '', imp: impId }; (S.settings.team = S.settings.team || []).push(m); return m.id; }
function impFill(p, c, r, own, id, dry) {
  const pr = r.project || {}, cl = r.client || {}; let n = 0; const set = (o, k, v) => { if (v && !o[k]) { n++; if (!dry) o[k] = v; } };
  if (pr.owner && !p.ownerId) { const who = impPerson(pr.owner, id, dry); if (who) { n++; if (!dry) p.ownerId = who; } }
  if (c) { set(c, 'phone', cl.phone); set(c, 'address', cl.address); }
  if (pr.ref && !p.ref && !dry) p.ref = pr.ref;
  if (pr.value > 0) set(p, 'estValue', pr.value);
  const fl = own ? [] : (typeof czFields === 'function' ? czFields('project') : []);
  Object.keys(pr.fields || {}).forEach(l => { const fid = own ? own.ids[l] : (fl.find(f => impKey(f.label) === impKey(l)) || {}).id; if (fid) set(p, fid, pr.fields[l]); else if (dry) n++; });
  const lines = String(pr.notes || '').split('\n').map(x => x.trim()).filter(x => x && !String(p.notes || '').includes(x));
  if (lines.length) { n++; if (!dry) p.notes = (p.notes ? p.notes + '\n' : '') + lines.join('\n'); }
  const key = a => String(a.ts).slice(0, 16) + '|' + a.text, have = new Set((p.activity || []).map(key)), add = (pr.history || []).filter(h => !have.has(key(h)));
  if (add.length) { n += add.length; if (!dry) p.activity = (p.activity || []).concat(add.map(h => ({ ts: h.ts, type: h.type, text: h.text, imp: id }))).sort((a, b) => new Date(b.ts) - new Date(a.ts)).slice(0, 80); }
  (pr.tasks || []).forEach(t => { if (S.tasks.some(x => x.projectId === p.id && x.title === t.title && (x.due || '') === (t.due || ''))) return; n++; if (!dry) addTask(Object.assign({ title: t.title, projectId: p.id, due: t.due, notes: t.notes }, t.who ? { who: impPerson(t.who, id) } : {})).imp = id; });
  return n;
}
/* The file's own pipeline, made once: its stages show only in that pipeline, in the file's order. Returns stage ids by name. */
function impPipeline(pipe, id) {
  S.settings.pipelines = S.settings.pipelines || []; const st = S.settings.stages;
  let pl = S.settings.pipelines.find(x => impKey(x.name) === impKey(pipe.name)), made = false;
  if (!pl) { pl = { id: uid('pl'), name: pipe.name, own: true, stages: ['none'], names: {}, types: [], team: '', imp: id }; S.settings.pipelines.push(pl); made = true; }
  const ids = {}; st.filter(x => x.only === pl.id).forEach(x => { ids[impKey(x.name)] = x.id; });
  pipe.stages.forEach(x => { if (ids[impKey(x.name)] || st.length >= 40) return; if (x.role) x.kind = roleKind(x.role); const bk = st.findIndex(y => y.id === 'booked'), mine = st.map((y, i) => (y.only === pl.id && y.kind === x.kind ? i : -1)).filter(i => i >= 0).pop();
    const last = st.map((y, i) => (y.only === pl.id ? i : -1)).filter(i => i >= 0).pop(), at = last != null && pipe.ordered ? last + 1 : x.role === 'lost' && last != null ? last + 1 : mine != null ? mine + 1 : x.kind === 'booked' ? (bk < 0 ? st.length : bk + 1) : (bk < 0 ? st.length : bk), n = { id: uid('st'), name: x.name, kind: x.kind, custom: true, only: pl.id, imp: id, role: x.role || roleGuess(x.name, x.kind) }; st.splice(at, 0, n); ids[impKey(x.name)] = n.id; });
  return { pl, ids, made };
}
/* A status that becomes a stage of its own: added to the pipeline the import goes into (or to the standard stages), right after
   the last stage that comes before it in meaning. Returns its id, or the id of a stage there with the same name. */
function impNewStage(pl, name, role, id) {
  const st = S.settings.stages, order = STAGE_ROLES.map(x => x[0]), rk = r => order.indexOf(r), mine = x => (pl ? x.only === pl.id : !x.only);
  const dup = st.find(x => mine(x) && impKey(x.name) === impKey(name)); if (dup) return dup.id; if (st.length >= 40) return '';
  let at = -1; st.forEach((x, i) => { if (mine(x) && rk(impStageRole(x)) <= rk(role)) at = i; });
  if (at < 0) { const first = st.findIndex(mine); at = first < 0 ? st.length - 1 : first - 1; }
  const n = { id: uid('st'), name: String(name).slice(0, 40), kind: roleKind(role), custom: true, role, imp: id }; if (pl) n.only = pl.id;
  st.splice(at + 1, 0, n); return n.id;
}
/* Your own fields the file names, made if they are missing. Returns field ids by label. */
function impOwnFields(labels, id) {
  const c = S.settings.custom = S.settings.custom || {}; c.fields = c.fields || []; const out = {}; let made = 0;
  labels.forEach(l => { let f = c.fields.find(x => x.on === 'project' && impKey(x.label) === impKey(l)); if (!f && c.fields.length < 30) { f = { id: 'cf_' + uid('').replace(/\W/g, ''), label: l, type: 'text', on: 'project', options: [], imp: id }; c.fields.push(f); made++; } if (f) out[l] = f.id; });
  return { ids: out, made };
}
function runImport(records, opt = {}) {
  const id = uid('imp'), src = opt.source || 'a file', td = today(), sum = { id, source: src, at: nowISO(), contacts: 0, projects: 0, payments: 0, paid: 0, skipped: 0, updated: 0, tasks: 0, templates: 0, fields: 0, pipeline: '' }, t0 = S.tasks.length;
  const exf = opt.extras || {}, wantsPipe = opt.pipeline && (records.some(r => r.project && r.project.stageName) || (exf.forms || []).some(f => f.toPipeline));
  let pipe = wantsPipe ? impPipeline(opt.pipeline, id) : null; const own = impOwnFields(opt.fieldLabels || [], id); sum.fields = own.made;
  // A spreadsheet says where it goes: one pipeline, and a stage for each of its statuses (opt.plan, see impCsvPipe).
  const P = opt.plan || null, goes = {}, st0 = S.settings.stages.length, hid = !P && typeof pipesNow === 'function' && !pipesNow().some(x => x.fixed) ? homePipe() : null; let tpl = null;
  if (P && P.into === '@new') { pipe = impPipeline({ name: P.name, ordered: true, stages: P.rows.map(x => ({ name: x.name, role: x.role, kind: roleKind(x.role) })) }, id); tpl = pipe.pl; }
  else if (P) { tpl = (S.settings.pipelines || []).find(x => x.id === P.into) || null; P.rows.forEach(x => { goes[x.key] = x.to === '@lost' || (x.to === '@new' && x.role === 'lost' && !tpl) ? '@lost' : x.to === '@new' ? impNewStage(tpl, x.name, x.role, id) : S.settings.stages.some(y => y.id === x.to) ? x.to : ''; }); }
  if (tpl || pipe) sum.pipeline = (tpl || pipe.pl).name;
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
    if (!isNew) { if (addsPayments) { bill(project, Object.assign({}, r, { project: r.project }), project.bookedAt || project.created); if (!project.bookedAt && stage(project.stage).kind === 'lead') { project.stage = impStageOk('booked'); project.bookedAt = project.created; } }
      const n = project ? impFill(project, contact, r, own, id) : 0; if (n) sum.updated++; else if (!addsPayments) sum.skipped++; return; }
    if (!r.project) { const c = upsertContact(r.client); c.imp = id; if (r.client.address) c.address = r.client.address; if (r.client.tags.length) c.tags = r.client.tags; sum.contacts++; return; }
    const before = S.contacts.length, pr = r.project, ts = (pr.created || (pr.eventDate && pr.eventDate < td ? addDays(pr.eventDate, -180) : td)) + 'T12:00:00';
    const p = createLead({ name: r.client.name, partnerName: r.client.partnerName, email: r.client.email, phone: r.client.phone, projectName: pr.name, type: pr.type || 'Wedding', eventDate: pr.eventDate, venue: pr.venue, source: pr.source || `Imported from ${src}`, services: pr.services || 'photo', notes: pr.notes }, { silent: true, via: 'import from ' + src, ts });
    const c = contactOf(p); if (S.contacts.length > before) { c.imp = id; c.created = ts; sum.contacts++; } if (r.client.address && !c.address) c.address = r.client.address; if (r.client.tags.length && !(c.tags || []).length) c.tags = r.client.tags;
    // Imported projects stay quiet: no automatic reply, no workflows, no payment reminders, until the studio turns them on.
    p.imp = id; p.noAuto = true; p.firstResponseAt = ts; Object.assign(p, pr.extra || {}); { const who = pr.owner ? impPerson(pr.owner, id) : ''; if (who) p.ownerId = who; }
    let st = impStageOk(pr.stage || 'inquiry');
    // Its own pipeline first: the stage named in the file, else that pipeline's stage of the same meaning. Nobody lands in a pipeline that is out of sight.
    const key = pr.stageName ? impKey(pr.stageName) : '', mine = pipe && key && pipe.ids[key], home = tpl || (pipe && pr.lost ? pipe.pl : null) || hid;
    if (home && !mine) { p.pipe = home.id; const f1 = S.settings.stages.find(x => x.only === home.id && !x.off && x.kind === 'lead' && x.role !== 'lost') || S.settings.stages.find(x => x.only === home.id && !x.off); if (f1) p.stage = f1.id; }
    if (mine) { st = mine; p.pipe = pipe.pl.id; }
    else if (key && goes[key] === '@lost') { pr.lost = true; const ls = home && S.settings.stages.find(x => x.only === home.id && !x.off && x.role === 'lost'); st = ls ? ls.id : home ? p.stage : impStageOk('inquiry'); }
    else if (key && goes[key]) st = goes[key];
    else if (home) st = pr.lost ? p.stage : pipeStageFor(p, st);
    if (!p.pipe && st === 'booked' && pr.eventDate && pr.eventDate < td) st = impStageOk('delivered');
    if (pr.value > 0) p.estValue = pr.value; Object.keys(pr.fields || {}).forEach(l => { if (own.ids[l]) p[own.ids[l]] = pr.fields[l]; });
    p.stage = st; if (stage(st).kind !== 'lead') p.bookedAt = (pr.booked || ts.slice(0, 10)) + 'T12:00:00'; if (pr.lost || stage(st).role === 'lost') { p.status = 'lost'; p.lostReason = 'Marked lost in ' + src; }
    if (p.status !== 'lost') reachNote(p, st, ts);
    if (pr.sheet && key && impKey(stage(st).name) !== key && p.status !== 'lost') log(p, 'stage', `Was "${pr.stageName}" in ${src === 'another CRM' || src === 'a file' ? 'the file' : src}`, ts);
    // In a spreadsheet, a price on someone who has not bought is what the deal is worth, not a bill.
    if (pr.sheet && !r.payments.length && !r.upcoming.length && (stage(st).kind === 'lead' || p.status === 'lost')) { if (pr.total > 0 && !p.estValue) p.estValue = pr.total; } else bill(p, r, ts);
    impFill(p, c, r, own, id); sum.projects++;
  });
  const ex = opt.extras || {};
  (ex.emailTpls || []).forEach(t => { if (!S.emailTpls.some(x => x.name === t.name)) { S.emailTpls.push({ id: uid('e'), name: t.name, subject: t.subject, body: t.body, imp: id }); sum.templates++; } });
  (ex.contractTpls || []).forEach(t => { if (!S.contractTpls.some(x => x.name === t.name)) { S.contractTpls.push({ id: uid('ct'), name: t.name, body: t.body, imp: id }); sum.templates++; } });
  (ex.packages || []).forEach(t => { if (!S.packages.some(x => x.name === t.name)) { S.packages.push({ id: uid('pk'), name: t.name, price: t.price, desc: t.desc, imp: id }); sum.templates++; } });
  const SAVE = { name: 'contact.name', email: 'contact.email', phone: 'contact.phone', notes: 'project.notes', source: 'project.source', partner: 'contact.partnerName' };
  (ex.forms || []).forEach(f => { if (S.forms.some(x => impKey(x.name) === impKey(f.name))) return;
    S.forms.push({ id: uid('fm'), kind: 'lead', name: f.name, intro: f.intro, thanks: f.thanks, thanksBody: '', redirect: '', css: '', code: '', style: {}, imp: id, pipe: f.toPipeline && pipe ? pipe.pl.id : undefined,
      fields: f.questions.map(q => ({ id: uid('fl'), label: q.label, type: q.type, required: q.required, options: q.options, help: q.help, map: SAVE[q.saveTo.toLowerCase()] || (own.ids[q.saveTo] ? 'project.' + own.ids[q.saveTo] : '') })) }); sum.forms = (sum.forms || 0) + 1; });
  (ex.calls || []).forEach(t => { const list = S.settings.sessionTypes = S.settings.sessionTypes || []; if (list.some(x => impKey(x.name) === impKey(t.name))) return; const slug = impKey(t.name).replace(/ /g, '-') || 'call';
    list.push({ id: uid('st'), slug: list.some(x => x.slug === slug) ? slug + '-' + (list.length + 1) : slug, kind: 'one', name: t.name, duration: t.duration, buffer: t.buffer, location: t.location, desc: t.desc, imp: id }); sum.calls = (sum.calls || 0) + 1; });
  sum.people = (S.settings.team || []).filter(t => t.imp === id).length; sum.tasks = S.tasks.length - t0; sum.stages = pipe && pipe.made ? 0 : Math.max(0, S.settings.stages.length - st0); const m = S.settings.meta; m.imports = [sum].concat(impList().filter(x => x.id !== id)).slice(0, 12); m.lastImport = sum;
  // A field this import made that only ever holds a handful of answers (a status, a tier) becomes a dropdown, so it can be filtered by.
  (S.settings.custom && S.settings.custom.fields || []).filter(f => f.imp === id && f.type === 'text').forEach(f => { const seen = {}; let n = 0, long = false; S.projects.forEach(p => { const v = p.imp === id ? String(p[f.id] == null ? '' : p[f.id]).trim() : ''; if (!v) return; n++; seen[v] = (seen[v] || 0) + 1; if (v.length > 40) long = true; }); const vals = Object.keys(seen); if (!long && vals.length >= 2 && vals.length <= 12 && n >= vals.length * 3) { f.type = 'select'; f.options = vals.sort((a, b) => seen[b] - seen[a]); } });
  return sum;
}
/* Every import still in this CRM, newest first. One made before this list was kept is found by what it left behind. */
function impList() {
  const m = S.settings.meta, list = (m.imports || (m.lastImport ? [m.lastImport] : [])).slice(), seen = new Set(list.map(x => x.id)), old = {};
  S.projects.forEach(p => { if (p.imp && !seen.has(p.imp)) { const o = old[p.imp] || (old[p.imp] = { id: p.imp, source: /^Imported from /.test(p.source || '') ? p.source.slice(14) : 'An earlier import', at: p.created, projects: 0 }); o.projects++; if (p.created < o.at) o.at = p.created; } });
  return list.concat(Object.values(old));
}
function undoImport(id) {
  const gone = new Set(S.projects.filter(p => p.imp === id).map(p => p.id));
  S.projects = S.projects.filter(p => !gone.has(p.id)); S.invoices = S.invoices.filter(i => i.imp !== id && !gone.has(i.projectId));
  ['contracts', 'proposals', 'formSends', 'messages', 'tasks', 'runs', 'appts', 'time'].forEach(k => { S[k] = S[k].filter(x => !gone.has(x.projectId)); });
  const used = new Set(S.projects.map(p => p.contactId)); S.contacts = S.contacts.filter(c => c.imp !== id || used.has(c.id));
  ['emailTpls', 'contractTpls', 'packages'].forEach(k => { S[k] = S[k].filter(x => x.imp !== id); });
  // People the import added to the team list go too, unless a lead or a task that stays is theirs.
  if (S.settings.team) { const kept = new Set(S.projects.map(p => p.ownerId).concat(S.tasks.map(t => t.who), S.projects.flatMap(p => p.team || [])).filter(Boolean)); S.settings.team.filter(t => t.imp === id && !kept.has(t.id)).forEach(t => personGone(t.id)); S.settings.team = S.settings.team.filter(t => t.imp !== id || kept.has(t.id)); }
  S.forms = S.forms.filter(f => f.imp !== id); if (S.settings.sessionTypes) S.settings.sessionTypes = S.settings.sessionTypes.filter(t => t.imp !== id || S.appts.some(a => a.typeId === t.id));
  // The pipeline, stages and fields that import made go too, unless something else has come to use them.
  (S.settings.pipelines || []).filter(pl => pl.imp === id && !S.projects.some(p => p.pipe === pl.id)).forEach(pl => { S.settings.stages = S.settings.stages.filter(x => x.only !== pl.id); S.forms.forEach(f => { if (f.pipe === pl.id) delete f.pipe; }); S.settings.pipelines = S.settings.pipelines.filter(x => x !== pl); if (S.settings.meta.pipe === pl.id) S.settings.meta.pipe = 'main'; });
  { const wf = JSON.stringify(S.workflows || []); S.settings.stages = S.settings.stages.filter(x => !(x.imp === id && !S.projects.some(p => p.stage === x.id) && !wf.includes('"' + x.id + '"'))); }
  const cz = S.settings.custom || {}; if (cz.fields) { const dead = cz.fields.filter(f => f.imp === id && !S.projects.some(p => p[f.id] != null && p[f.id] !== '')).map(f => f.id); cz.fields = cz.fields.filter(f => !dead.includes(f.id)); if (cz.card && cz.card.fields) cz.card.fields = cz.card.fields.filter(k => !dead.includes(k)); if (cz.leadCols) cz.leadCols = cz.leadCols.filter(k => !dead.includes(k)); }
  // What it added to projects that were already here goes too. Blanks it filled in stay.
  S.tasks = S.tasks.filter(t => t.imp !== id); S.projects.forEach(p => { if ((p.activity || []).some(a => a.imp === id)) p.activity = p.activity.filter(a => a.imp !== id); });
  if (S.settings.meta.imports) S.settings.meta.imports = S.settings.meta.imports.filter(x => x.id !== id);
  if ((S.settings.meta.lastImport || {}).id === id) delete S.settings.meta.lastImport;
  return gone.size;
}

/* ---------- screens ---------- */
const IMP_SOURCES = {
  honeybook: ['HoneyBook', 'In HoneyBook, open Clients, then Contacts. Press the three dots and choose Download spreadsheet. If you also have a spreadsheet of payments, import that second.'],
  dubsado: ['Dubsado', 'In Dubsado, open Projects, pick a status, and press Export current view (tick the client and invoice details). Repeat for each status you want. For people without a project, export your contacts too.'],
  other: ['Another CRM or a spreadsheet', 'A spreadsheet from any CRM works, as an Excel or CSV file. One row per lead, client or payment. Your statuses, deal values and extra columns come across too, and you check where everything goes before anything is added.'],
  close: ['Close CRM', 'In Close, open Leads with no filters, press the three dots at the top right of the list and choose Export. Pick Type: Leads, Format: JSON and All fields. Close emails you a link to the file. Your lead statuses become a pipeline of their own here, and your custom fields come across too.'],
  claude: ['A file your Claude made', 'For any other CRM: ask your Claude to follow MIGRATE.md in your Elevate folder. It writes one file with your leads, clients, payments and templates, and you import it here.']
};
let IMP = null;
const impKv = (k, v) => `<div class="kv"><span>${esc(k)}</span><b>${v}</b></div>`;
ACT['imp.open'] = d => { IMP = { src: (d && d.src) || '', step: 1 }; impDraw(); };
ACT['imp.src'] = d => { IMP = { src: d.src, step: 1 }; impDraw(); };
function impDraw() {
  const src = IMP.src && IMP_SOURCES[IMP.src];
  if (IMP.step === 1) return openModal('Import from another CRM', `<p class="small muted" style="margin-bottom:12px">${(S.settings.studio || {}).kind === 'other' ? 'Bring in your leads, your clients and the payments they have made.' : 'Bring in your clients, projects and the payments they have made.'} Nothing is emailed to anyone you import.</p>
    <div class="stack tight">${Object.entries(IMP_SOURCES).sort((a, b) => { const o = (S.settings.studio || {}).kind === 'other' ? ['other', 'close', 'claude', 'honeybook', 'dubsado'] : ['honeybook', 'dubsado', 'other', 'close', 'claude']; return o.indexOf(a[0]) - o.indexOf(b[0]); }).map(([k, v]) => `<button type="button" class="btn block ${IMP.src === k ? 'primary' : ''}" style="text-align:left" data-act="imp.src" data-src="${k}">${esc(v[0])}</button>`).join('')}</div>
    ${src ? `<div class="note" style="margin-top:14px">${esc(src[1])}</div><label class="field" style="margin-top:14px"><span>Choose the file</span><input type="file" id="imp-file" data-chg="imp.file" accept=".csv,.tsv,.txt,.json,.xlsx"></label>` : ''}`, { noFocus: true });
  if (IMP.step === 2) {
    const coach = (S.settings.studio || {}).kind === 'other', one = coach ? 'lead' : 'project', many = coach ? 'leads' : 'projects';
    const plan = impPlan(IMP.records), fresh = plan.filter(x => x.isNew).length, pays = plan.filter(x => x.addsPayments).length, upd = plan.filter(x => !x.isNew && !x.addsPayments && x.fills).length, paid = IMP.records.reduce((s, r) => s + r.payments.reduce((a, x) => a + x.amount, 0), 0), ex = IMP.extras || {}, nEx = (ex.emailTpls || []).length + (ex.contractTpls || []).length + (ex.packages || []).length + (ex.forms || []).filter(f => !S.forms.some(x => impKey(x.name) === impKey(f.name))).length + (ex.calls || []).filter(t => !(S.settings.sessionTypes || []).some(x => impKey(x.name) === impKey(t.name))).length;
    const cols = [['', 'Not in this file']].concat((IMP.headers || []).map((h, i) => [String(i), h || `Column ${i + 1}`])), sample = f => IMP.map && IMP.map[f] != null && IMP.map[f] !== '' && IMP.rows[0] ? IMP.rows[0][IMP.map[f]] || '' : '', has = f => !!IMP.map && IMP.map[f] != null && IMP.map[f] !== '';
    const fields = impFields().filter(([f]) => IMP.mode === 'payment' ? ['name', 'firstName', 'lastName', 'email', 'projectName', 'eventDate'].concat(IMP_PAY).includes(f) : !IMP_PAY.includes(f)).filter(([f]) => !(coach && f === 'partnerName' && !has(f)));
    const word = l => (coach ? { 'Client name': 'Name', 'Project name': 'Deal name', 'Project type': 'Type', 'Date they inquired': 'Date they came in' }[l] || l : l);
    const asOpts = (IMP.thin ? [] : [['auto', has('stage') ? 'Whatever the status column says' : 'Leads, or clients if they have paid']]).concat([['lead', 'Leads'], ['booked', coach ? 'Clients' : 'Booked clients'], ['past', 'Past clients'], ['contact', 'Contacts only, not in the pipeline']]);
    const extra = !IMP.json && IMP.mode === 'row' && IMP.as !== 'contact' ? impUnused() : [];
    // What happens to the money in the file, said before anything is made.
    const news = plan.filter(x => x.isNew && x.r.project).map(x => x.r), soft = r => r.project.sheet && !r.payments.length && !r.upcoming.length && impLands(r) === 'lead';
    const vals = news.filter(r => r.project.value > 0 || (r.project.total > 0 && soft(r))).length, bills = news.filter(r => (r.project.total > 0 || r.payments.length || r.upcoming.length) && !soft(r)).length;
    return openModal('Check the import', `<form data-form="imp.run">${IMP.json ? '' : `<div class="fgrid" style="margin-bottom:12px">${sel('Each row in this file is', 'mode', [['row', coach ? 'A lead or a client' : 'A client or a project'], ['payment', 'A payment']], IMP.mode, { attrs: 'data-chg="imp.set" data-k="mode"' })}${IMP.mode === 'row' ? sel('Add them as', 'as', asOpts, IMP.as, { attrs: 'data-chg="imp.set" data-k="as"' }) : ''}</div>
      <details class="small" ${IMP.records.length ? '' : 'open'}><summary>How the columns were matched (${fields.filter(([f]) => has(f)).length} of ${IMP.headers.length} used)</summary><div class="imp-map">${fields.map(([f, l]) => `<label class="imp-row"><span>${esc(word(l))}</span><select class="inp" data-chg="imp.map" data-f="${f}" id="imp-m-${f}">${opts(cols, IMP.map[f] == null ? '' : String(IMP.map[f]))}</select><em class="small muted">${esc(String(sample(f)).slice(0, 40))}</em></label>`).join('')}</div></details>
      ${extra.length ? `<div class="imp-stages" id="imp-extra"><h4>Columns with no place of their own</h4><p class="small muted">Ticked ones are kept on each ${one} as fields of your own. Untick any you do not need.</p><div class="imp-keep">${extra.map(x => `<label class="check"><input type="checkbox" data-chg="imp.keep" data-i="${x.i}" ${x.keep ? 'checked' : ''}><span><b>${esc(x.label)}</b> <em class="small muted">${esc(x.first.slice(0, 40))}</em></span></label>`).join('')}</div></div>` : ''}`}
      <div class="kvs" style="margin-top:14px">${impKv('In the file', IMP.records.length + (IMP.json ? ' records' : IMP.mode === 'payment' ? (coach ? ' clients with payments' : ' projects with payments') : ' rows with a name or email'))}${impKv('New to your CRM', '<b id="imp-new">' + fresh + '</b>')}${pays ? impKv(`Payments added to ${coach ? 'clients' : 'projects'} you already have`, String(pays)) : ''}${upd ? impKv('Already here, gets what is new (history, tasks, blanks)', String(upd)) : ''}${impKv('Already here, nothing new', String(plan.length - fresh - pays - upd))}${vals ? impKv('Leads that get a value, with no invoice', '<b id="imp-vals">' + vals + '</b>') : ''}${bills ? impKv('Clients that get an invoice for their total', '<b id="imp-bills">' + bills + '</b>') : ''}${paid ? impKv('Payments made', money(paid)) : ''}${nEx ? impKv((ex.forms || []).length || (ex.calls || []).length ? 'Forms, call types, templates and packages' : 'Templates and packages', String(nEx)) : ''}${IMP.pipeline ? impKv('Goes into its own pipeline', esc(IMP.pipeline.name) + ' (' + IMP.pipeline.stages.length + ' stages' + (IMP.records.filter(r => r.project && r.project.lost).length ? ', plus ' + IMP.records.filter(r => r.project && r.project.lost).length + ' marked lost' : '') + ')') : ''}${IMP.json && (IMP.fieldLabels || []).length ? impKv('Your own fields it fills in', esc(IMP.fieldLabels.slice(0, 8).join(', ')) + (IMP.fieldLabels.length > 8 ? ' and ' + (IMP.fieldLabels.length - 8) + ' more' : '')) : ''}</div>
      ${IMP.pipeline ? `<div class="imp-stages"><h4>The stages it brings</h4><p class="small muted">Check what each one means. You can rename, reorder or remove them afterwards in Edit pipeline.</p><div class="imp-map">${IMP.pipeline.stages.map((x, i) => `<label class="imp-row"><span>${esc(x.name)}</span><select class="inp" data-chg="imp.role" data-i="${i}" aria-label="What ${esc(x.name)} means">${opts(STAGE_ROLES, x.role || 'lead')}</select><em class="small muted">${IMP.records.filter(r => r.project && impKey(r.project.stageName) === impKey(x.name)).length || ''}</em></label>`).join('')}</div></div>` : ''}
      ${impWhere()}
      <p class="small muted" style="margin-top:12px">Nobody you import gets an automatic email, and no workflow starts for them. You can switch those on afterwards, for one ${one} or for many at once from the list. Anyone already here is never changed, only added to. You can undo any import from Settings, Data.</p>
      <div class="modal-foot"><button type="button" class="btn" data-act="imp.open" data-src="${IMP.src}">Back</button><button class="btn primary" ${fresh + pays + nEx + upd ? '' : 'disabled'}>${fresh + pays ? 'Import ' + (fresh + pays) : upd ? 'Update ' + upd : 'Import'}</button></div></form>`, { wide: true, noFocus: true });
  }
  const s = IMP.done;
  const coach2 = (S.settings.studio || {}).kind === 'other';
  openModal('Import finished', `<div class="kvs">${impKv(coach2 ? 'Leads and clients added' : 'Projects added', String(s.projects))}${s.updated ? impKv(coach2 ? 'Leads and clients updated' : 'Projects updated', String(s.updated)) : ''}${impKv('Contacts added', String(s.contacts))}${s.stages ? impKv('Stages added', String(s.stages)) : ''}${s.tasks ? impKv('Tasks added', String(s.tasks)) : ''}${s.payments ? impKv('Payments recorded', `${s.payments} (${money(s.paid)})`) : ''}${s.templates ? impKv('Templates and packages added', String(s.templates)) : ''}${s.forms ? impKv('Forms added', String(s.forms)) : ''}${s.calls ? impKv('Call types added', String(s.calls)) : ''}${s.pipeline ? impKv('Pipeline', esc(s.pipeline)) : ''}${s.fields ? impKv('Your own fields added', String(s.fields)) : ''}${s.people ? impKv('People added to your team list', `${s.people} (the owners named in the file)`) : ''}${impKv('Already here, nothing new', String(s.skipped))}</div>
    <p class="small muted" style="margin-top:12px">${s.source === 'Close' ? 'Not brought across: the text of emails, call recordings, files, and automations. They stay in Close. History shows the last 80 things on each lead.' : `Contracts and files do not come across in a spreadsheet. Download them from ${esc(s.source === 'another CRM' ? 'your old CRM' : s.source)} and add them to each ${coach2 ? 'client' : 'project'} under Documents and payments.`}</p>
    <div class="modal-foot"><button type="button" class="btn danger" data-act="imp.undo" data-id="${s.id}">Undo this import</button><button type="button" class="btn" data-act="imp.open" data-src="${IMP.src}">Import another file</button><button type="button" class="btn primary" data-act="imp.see">See them</button></div>`, { noFocus: true });
}
/* Redraws the check screen where it stands: same scroll position, same open fold. */
function impRedraw() {
  const r = document.querySelector('#modal-root'), m = r && r.querySelector('.modal'), a = r ? r.scrollTop : 0, b = m ? m.scrollTop : 0, det = r && r.querySelector('details'), open = det && det.open;
  impDraw(); const r2 = document.querySelector('#modal-root'), m2 = r2 && r2.querySelector('.modal'), d2 = r2 && r2.querySelector('details'); if (r2) r2.scrollTop = a; if (m2) m2.scrollTop = b; if (d2 && open) d2.open = true;
}
/* Columns of the file that no field uses and that hold something. The useful ones are kept as fields of the owner's own unless
   they untick them: at most eight to start with, and never an id, a link or a "last updated" stamp. */
function impUnused() {
  const used = new Set(Object.values(IMP.map).filter(v => v != null && v !== '').map(Number)), n = IMP.rows.length || 1, out = [];
  (IMP.headers || []).forEach((h, i) => { h = String(h || '').trim(); if (!h || used.has(i)) return; let filled = 0, first = ''; for (const r of IMP.rows) { const v = r[i]; if (v != null && String(v).trim() !== '') { filled++; if (!first) first = String(v).trim(); } } if (!filled) return;
    out.push({ i, label: h.slice(0, 40), filled, first, auto: filled * 10 >= n && !/(^|\s)(id|uuid|url|link)(\s|$)|updated|modified|created by|timestamp/.test(impKey(h)) }); });
  let room = Math.max(0, 30 - ((S.settings.custom || {}).fields || []).length), on = 0;
  out.forEach(x => { const want = IMP.keep && IMP.keep[x.i] != null ? IMP.keep[x.i] : x.auto && on < 8; x.keep = !!want && room > 0; if (x.keep) { room--; on++; } });
  return out;
}
function impBuild() {
  if (!IMP.json) {
    const has = f => IMP.map[f] != null && IMP.map[f] !== ''; IMP.thin = !['stage', 'eventDate', 'projectName', 'total', 'paid', 'value'].some(has);   // nothing but people in this file
    if (!IMP.asSet || (IMP.thin && IMP.as === 'auto')) IMP.as = IMP.thin ? (IMP.bare === 'contact' ? 'contact' : 'lead') : IMP.asSet ? IMP.as : 'auto';
    const keep = IMP.mode === 'row' && IMP.as !== 'contact' ? impUnused().filter(x => x.keep) : []; IMP.fieldLabels = keep.map(x => x.label);
    IMP.records = impRecords(IMP.headers, IMP.rows, IMP.map, IMP.mode, IMP.as, { keep, bare: IMP.bare });
  }
  impCsvPipe();
}
/* Where a spreadsheet's rows go (IMP.plan): which pipeline, and for each status in the file, which stage. It goes into the
   pipeline the business runs on. Each status lands in the stage of the same name, else the stage that means the same thing,
   else it becomes a stage of its own. When most of the statuses mean nothing in the standard stages, the file brings its own
   pipeline instead. The owner can change every line before anything is made. */
function impCsvPipe() {
  if (IMP.json) return; IMP.pipeline = null; IMP.plan = null; if (IMP.mode === 'row' && IMP.as === 'contact') return;
  const pls = pipesNow(), own = pls.filter(x => !x.fixed && x.own), std = pls.some(x => x.fixed), hp = homePipe(), stdStages = stagesOn().filter(x => !x.only), names = [];
  if (IMP.mode === 'row' && IMP.as === 'auto' && IMP.map.stage != null && IMP.map.stage !== '') IMP.records.forEach(r => { const n = r.project && r.project.stageName, k = n ? impKey(n) : ''; if (!k) return; const row = names.find(x => x.key === k); if (row) row.n++; else names.push({ key: k, name: n.slice(0, 40), n: 1 }); });
  const canNew = names.length >= 2 && names.length <= 20, ok = v => (v === '@new' ? canNew : v === 'main' ? std || !own.length : own.some(x => x.id === v));
  let into = IMP.into; if (!into || !ok(into)) into = hp && ok(hp.id) ? hp.id : own.length && !std ? own[0].id : canNew && names.filter(x => !impStatusTo(x.name, stdStages)).length * 2 > names.length ? '@new' : 'main';
  const pl = own.find(x => x.id === into) || null, stages = into === '@new' ? [] : pl ? stagesIn(pl) : stdStages, sm = IMP.sm || {}, kept = IMP.roles || {}, order = STAGE_ROLES.map(x => x[0]);
  const rows = names.map(x => { const role = kept[x.key] || impRole(x.name) || 'lead'; let to = sm[into + '|' + x.key]; if (!(to === '@new' || to === '@lost' || stages.some(y => y.id === to))) to = impStatusTo(x.name, stages) || '@new'; return Object.assign(x, { role, to }); });
  // listed the way the pipeline reads, first stage to last, so a wrong line stands out
  const at = x => { const i = stages.findIndex(y => y.id === x.to); if (i >= 0) return i; if (x.to === '@lost') return 999; let j = -1; stages.forEach((y, n) => { if (order.indexOf(impStageRole(y)) <= order.indexOf(x.role)) j = n; }); return j + 0.5; };
  if (into === '@new') rows.sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role)); else rows.sort((a, b) => at(a) - at(b));
  IMP.plan = { into, name: into === '@new' ? String(IMP.pipeName || 'Pipeline').trim().slice(0, 30) || 'Pipeline' : pl ? pl.name : 'Main', rows, stages,
    choices: own.map(x => [x.id, x.name]).concat(std || !own.length ? [['main', 'Main']] : [], canNew ? [['@new', 'A new pipeline made from these statuses']] : []) };
}
/* The kind of stage a new record lands in under the plan: 'lead', 'booked' or 'done'. Someone marked lost counts as a lead. */
function impLands(r) {
  const pr = r.project, P = IMP.plan; if (!pr) return ''; const row = P && pr.stageName ? P.rows.find(x => x.key === impKey(pr.stageName)) : null;
  if (row) { if (P.into === '@new' || row.to === '@new') return row.role === 'lost' ? 'lead' : roleKind(row.role); if (row.to === '@lost') return 'lead'; const st = S.settings.stages.find(x => x.id === row.to); if (st) return st.role === 'lost' ? 'lead' : st.kind; }
  if (pr.lost) return 'lead'; const id = impStageOk(pr.stage || 'inquiry'), pl = P && P.into !== '@new' && P.into !== 'main' ? P.stages : null;
  if (pl && !pl.some(x => x.id === id)) { const want = STD_ROLE[id], hit = pl.find(x => impStageRole(x) === want); return hit ? hit.kind : (stage(id).kind !== 'lead' && pl.some(x => x.kind !== 'lead') ? 'booked' : 'lead'); }
  return stage(id).kind;
}
/* The part of the check screen that says where everyone goes. */
function impWhere() {
  const P = IMP.plan; if (!P) return ''; const lostHere = P.stages.some(x => impStageRole(x) === 'lost'), named = P.rows.length > 0;
  const pick = P.choices.length > 1 ? `<div class="fgrid" style="margin-top:8px">${sel('Put them in', 'into', P.choices, P.into, { attrs: 'data-chg="imp.into"' })}${P.into === '@new' ? `<label class="field"><span>Name of the pipeline</span><input class="inp" maxlength="30" value="${esc(P.name)}" data-chg="imp.pname" id="imp-pname"></label>` : ''}</div>` : '';
  const std = id => { const want = STD_ROLE[id], hit = P.stages.find(x => x.id === id) || P.stages.find(x => impStageRole(x) === want) || (id !== 'inquiry' ? P.stages.find(x => x.kind !== 'lead') : null) || P.stages.find(x => x.kind === 'lead' && impStageRole(x) !== 'lost') || P.stages[0]; return hit ? esc(hit.name) : ''; };
  const body = named && P.into === '@new' ? `<p class="small muted" style="margin-top:8px">Each status becomes a stage. Check what each one means, so your numbers and the automatic moves are right. You can rename, reorder or remove stages afterwards.</p><div class="imp-map">${P.rows.map(x => `<label class="imp-row"><span>${esc(x.name)}</span><select class="inp" data-chg="imp.role" data-k="${esc(x.key)}" aria-label="What ${esc(x.name)} means">${opts(STAGE_ROLES, x.role)}</select><em class="small muted">${x.n}</em></label>`).join('')}</div>`
    : named ? `<p class="small muted" style="margin-top:8px">Each status in your file, and the stage it lands in here. Change any that look wrong.</p><div class="imp-map">${P.rows.map(x => `<label class="imp-row"><span>${esc(x.name)}</span><select class="inp" data-chg="imp.to" data-k="${esc(x.key)}" aria-label="Where ${esc(x.name)} goes">${opts(P.stages.map(y => [y.id, y.name]).concat([['@new', 'A new stage: ' + x.name]], lostHere ? [] : [['@lost', 'Lost']]), x.to)}</select><em class="small muted">${x.n}</em></label>`).join('')}</div>`
    : P.stages.length ? `<p class="small muted" style="margin-top:8px">${IMP.mode === 'payment' ? `They all go to <b>${std('booked')}</b>, because they have paid.` : IMP.as === 'lead' ? `They all start in <b>${std('inquiry')}</b>.` : IMP.as === 'booked' ? `They all go to <b>${std('booked')}</b>.` : IMP.as === 'past' ? `They all go to <b>${std('delivered')}</b>.` : `Leads start in <b>${std('inquiry')}</b>. Anyone who has paid goes to <b>${std('booked')}</b>.`}</p>` : '';
  return pick || body ? `<div class="imp-stages" id="imp-where"><h4>${named ? 'Where each status goes' : 'Where they go'}</h4>${pick}${body}</div>` : '';
}
CHG['imp.role'] = (v, d) => {
  if (!IMP.json) { (IMP.roles = IMP.roles || {})[d.k] = v; impCsvPipe(); return impRedraw(); }
  const x = IMP.pipeline && IMP.pipeline.stages[Number(d.i)]; if (!x) return; x.role = v; x.kind = roleKind(v); (IMP.roles = IMP.roles || {})[impKey(x.name)] = v;
};
CHG['imp.into'] = v => { IMP.into = v; impCsvPipe(); impRedraw(); };
CHG['imp.to'] = (v, d) => { if (!IMP.plan) return; (IMP.sm = IMP.sm || {})[IMP.plan.into + '|' + d.k] = v; impCsvPipe(); impRedraw(); };
CHG['imp.pname'] = v => { IMP.pipeName = String(v || '').trim().slice(0, 30); impCsvPipe(); };
CHG['imp.keep'] = (v, d) => { (IMP.keep = IMP.keep || {})[d.i] = !!v; impBuild(); impRedraw(); };
CHG['imp.file'] = async (v, d, el) => {
  const file = el.files && el.files[0]; if (!file) return; if (file.size > (/\.json$/i.test(file.name) ? 150e6 : 12e6)) return toast('That file is too large. Split it into smaller files.', 'bad');
  try {
    const excel = /\.xlsx$/i.test(file.name), text = excel ? '' : await file.text(), name = IMP_SOURCES[IMP.src][0];
    if (!excel && /^\s*[\[{]/.test(text)) { let raw = JSON.parse(text); if (raw && Array.isArray(raw.data) && impIsClose(raw.data)) raw = raw.data; if (impIsClose(raw)) raw = impFromClose(raw, { type: S.settings.studio.kind === 'other' ? 'Other' : 'Wedding' });
      const j = impFromJSON(raw); Object.assign(IMP, { json: true, records: j.records, extras: j.extras, source: j.source, pipeline: j.pipeline, fieldLabels: j.fieldLabels, step: 2 }); return impDraw(); }
    const rows = excel ? await xlsxRows(await file.arrayBuffer()) : csvParse(text); if (rows.length < 2) return toast('That file has no rows to import.', 'bad');
    const g = impGuess(rows[0]); Object.assign(IMP, { json: false, headers: rows[0], rows: rows.slice(1), map: g.map, mode: g.mode, as: 'auto', asSet: false, bare: IMP.src === 'honeybook' || IMP.src === 'dubsado' ? 'contact' : 'lead', keep: {}, sm: {}, roles: {}, into: '', pipeName: String(file.name || '').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 30), source: IMP.src === 'other' || IMP.src === 'claude' ? 'another CRM' : name, step: 2 }); impBuild(); impDraw();
  } catch (e) { toast(e.message && /migration file/.test(e.message) ? e.message : 'That file could not be read. Export it again as a CSV file.', 'bad'); }
};
CHG['imp.set'] = (v, d) => { IMP[d.k] = v; if (d.k === 'as') IMP.asSet = true; impBuild(); impRedraw(); };
CHG['imp.map'] = (v, d) => { if (v === '') delete IMP.map[d.f]; else IMP.map[d.f] = Number(v); impBuild(); impRedraw(); const det = document.querySelector('#modal-root details'); if (det) det.open = true; };
FORM['imp.run'] = () => { const pn = document.querySelector('#imp-pname'); if (pn && !IMP.json) { IMP.pipeName = String(pn.value || '').trim().slice(0, 30); impCsvPipe(); }
  IMP.done = runImport(IMP.records, { source: IMP.source, extras: IMP.extras, pipeline: IMP.pipeline, plan: IMP.json ? null : IMP.plan, fieldLabels: IMP.fieldLabels }); IMP.step = 3; if (IMP.done.pipeline) { const pl = (S.settings.pipelines || []).find(x => x.name === IMP.done.pipeline); if (pl) S.settings.meta.pipe = pl.id; } commit(); impDraw(); };
ACT['imp.undo'] = d => confirmModal('Undo this import', 'This removes every project, contact, payment, form and template that import added, and the history and tasks it added to projects you already had. Anything you changed on them since is removed too.', 'imp.undo2', { id: d.id }, 'Undo import');
ACT['imp.undo2'] = d => { const n = undoImport(d.id); closeModal(); toast(`Import undone. ${n} project${n === 1 ? '' : 's'} removed.`); commit(); };
ACT['imp.see'] = () => { closeModal(); if ((S.settings.meta.lastImport || {}).pipeline) return go('pipeline'); V.lf = Object.assign(V.lf, { show: 'all', q: '', stage: '', src: '', sort: 'created', dir: -1 }); go('leads'); };
ACT['proj.autoOn'] = d => { const p = proj(d.id); if (p) { delete p.noAuto; closeModal(); toast('Automatic emails and workflows are on for this one'); commit(); } };
ACT['proj.autoOff'] = d => { const p = proj(d.id); if (p) { p.noAuto = true; S.runs.forEach(r => { if (r.projectId === p.id && r.status === 'active') r.status = 'stopped'; }); closeModal(); toast('Automatic emails and workflows are off for this one'); commit(); } };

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
