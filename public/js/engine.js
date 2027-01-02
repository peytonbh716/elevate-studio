'use strict';
/* Domain logic: every function here changes state and records history. Views call these, then commit(). */

/* Things that happened, for integrations (webhooks). PENDING holds async work a server must wait for before saving. */
const EVENTS = [], PENDING = [];
function emit(type, p, data, ctx) { EVENTS.push({ type, projectId: p ? p.id : '', at: nowISO(), data: data || {} }); if (EVENTS.length > 300) EVENTS.splice(0, 100); if (p && EV_TRIGGER[type]) trigger(EV_TRIGGER[type], p, ctx); }
// Things that happen in the CRM that can also start a workflow.
const EV_TRIGGER = { 'invoice.sent': 'invoice_sent', 'proposal.accepted': 'proposal_accepted', 'message.received': 'message_received', 'payment.failed': 'payment_failed', 'appointment.cancelled': 'appointment_cancelled', 'appointment.rescheduled': 'appointment_rescheduled' };
const actConnect = a => (a.type === 'email' && /^Not sent, your email/.test(a.text) && S.settings.email.mode === 'log' ? ' <button type="button" class="btn sm act-fix" data-act="set.open" data-s="email">Connect your email</button>' : '');
function log(p, type, text, ts) { p.activity = p.activity || []; p.activity.unshift({ ts: ts || nowISO(), type, text }); if (p.activity.length > 80) p.activity.length = 80; }

/* ---------- smart fields ---------- */
/* A studio that books through Calendly: its Calendly link stands in for the Scheduler link everywhere. Only a calendly.com address is ever used. */
const calLinkOk = u => /^https:\/\/calendly\.com\/[\w\-.\/?=&%]{1,200}$/.test(u || '');
const calBooking = () => { const k = (S.settings || {}).calendly || {}; return k.on && calLinkOk(k.url) ? k.url : ''; };
const SMART_FIELDS = ['client.firstName', 'client.lastName', 'client.name', 'partner.firstName', 'partner.lastName', 'partner.name', 'partner.email', 'client.names', 'client.fullNames', 'client.address', 'client.email', 'client.phone', 'event.date', 'event.venue', 'lead.referrer', 'date.check', 'delivery.date', 'appt.name', 'appt.when', 'appt.where', 'appt.calendar', 'appt.change', 'studio.name', 'studio.owner', 'studio.email', 'studio.phone', 'package.name', 'package.price', 'package.details', 'package.addons', 'invoice.items', 'invoice.total', 'invoice.balance', 'invoice.nextDue', 'invoice.nextAmount', 'payment.schedule', 'portal.link', 'form.link', 'scheduler.link', 'sample.work', 'today'];
// The studio's own fields (Customize, Your fields) can be written into emails, texts and contracts too, as {{field.ID}}. A date field can also set when a workflow step runs.
const ownFields = () => ((S && S.settings && S.settings.custom) || {}).fields || [];
/* Smart fields that are worked out, not listed one by one:
     payment.1.amount  payment.2.due  payment.final.percent   any payment on the invoice (retainer.* is the first one)
     event.before.15.days  event.after.16.weeks               a date counted from the event */
const PAY_RX = /^(?:payment\.(\d{1,2}|final)|(retainer))\.(amount|due|percent|name)$/, DAY_RX = /^event\.(before|after)\.(\d{1,4})\.(days|weeks|months)$/;
const plainDate = s => pd(s).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
function dynField(k, p, invs) {
  const d = DAY_RX.exec(k); if (d) { if (!p.eventDate) return 'a date to be set'; const n = Number(d[2]) * (d[1] === 'before' ? -1 : 1); return plainDate(d[3] === 'months' ? addMonths(p.eventDate, n) : addDays(p.eventDate, n * (d[3] === 'weeks' ? 7 : 1))); }
  const m = PAY_RX.exec(k); if (!m) return null; const l = (invs || []).flatMap(i => i.schedule || []), tot = (invs || []).reduce((n, i) => n + invTotals(i).total, 0), x = m[2] ? l[0] : m[1] === 'final' ? l[l.length - 1] : l[Number(m[1]) - 1]; if (!x) return l.length ? '' : 'to be set';
  return m[3] === 'amount' ? money(x.amount) : m[3] === 'due' ? (x.due ? plainDate(x.due) : 'to be set') : m[3] === 'name' ? x.label : (tot ? Math.round(x.amount / tot * 1000) / 10 : 0) + '%';
}
/* The invoices whose figures a contract writes out. A contract that belongs to a proposal uses that proposal's invoice and no other, so two proposals can be
   open side by side. Otherwise: the ones already sent, or else a draft, or else the newest one waiting on a proposal. */
const contractPr = c => { if (!c) return null; const main = c.parentId ? S.contracts.find(x => x.id === c.parentId) : null; return S.proposals.find(x => x.contractId === c.id || (main && x.contractId === main.id) || (c.withProposal && x.id === c.withProposal)) || null; };
const docInvs = (p, c) => { const pr = contractPr(c), own = pr && S.invoices.find(i => i.id === pr.invoiceId); if (own) return [own]; const l = S.invoices.filter(i => i.projectId === p.id), on = l.filter(i => i.status !== 'draft'), free = l.filter(i => !i.held), held = l.filter(i => i.held); return on.length ? on : free.length ? free : held.slice(-1); };
const smartFields = () => SMART_FIELDS.concat(ownFields().map(f => 'field.' + f.id));
const lastName = n => { const w = String(n || '').trim().split(/\s+/); return w.length > 1 ? w[w.length - 1] : ''; };
const ownVal = (p, f) => { const v = ((f.on === 'contact' ? contactOf(p) : p) || {})[f.id]; return v == null || v === '' ? '' : f.type === 'date' && /^\d{4}-\d{2}-\d{2}/.test(v) ? fmtLong(String(v).slice(0, 10)) : String(v); };
const nextDelivery = p => (p.deliverables || []).filter(d => !d.done && d.due).map(d => d.due).sort()[0] || '';
// The dates a workflow can count from, besides the event: the next delivery that is due, or a date field of the studio's own.
const wfDates = () => [['delivery', 'The next delivery date']].concat(ownFields().filter(f => f.type === 'date').map(f => ['field.' + f.id, f.label]));
function wfDate(p, k) { if (!k) return p.eventDate || ''; if (k === 'delivery') return nextDelivery(p); const f = ownFields().find(x => 'field.' + x.id === k); if (!f) return ''; const v = String(((f.on === 'contact' ? contactOf(p) : p) || {})[f.id] || ''); return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : ''; }
const wfDateName = k => (k ? (wfDates().find(d => d[0] === k) || [0, 'a date that was removed'])[1] : 'the event');
// The booking an email talks about: the next one coming up, or else the last one.
function apptFor(p) { const l = (S.appts || []).filter(a => a.projectId === p.id && a.status !== 'cancelled').sort((a, b) => a.start.localeCompare(b.start)), now = remindLimit(0); return l.find(a => a.start >= now) || l[l.length - 1] || null; }
const apptMap = a => (a ? { 'appt.name': a.title, 'appt.when': apptSay(a), 'appt.where': a.location || 'Details to follow', 'appt.calendar': apptCalLink(a), 'appt.change': apptChangeLink(a) || 'Reply to this email' } : { 'appt.name': 'your booking', 'appt.when': 'a time to be set', 'appt.where': 'Details to follow', 'appt.calendar': '', 'appt.change': 'Reply to this email' });
/* The same fields in an email, where a long address reads badly: a video link becomes a "Join the call" button and a street address stays an address.
   Only a field standing by itself is changed. One already inside a button or a link of the studio's own keeps its words, except when there is nothing
   to open (a button round a street address), which then shows the address. Texts keep the plain link. */
const onlyLink = v => /^https?:\/\/[^\s()]+$/i.test(String(v || '').trim());
const joinWords = u => (/(\/|\.)maps?\.|\/maps?[\/?]|goo\.gl\/maps/i.test(u) ? 'Open the map' : 'Join the call');
function apptMail(text, m) {
  text = String(text == null ? '' : text); if (!/\{\{\s*appt\.(where|calendar|change)/.test(text)) return text; const w = m['appt.where'], cal = m['appt.calendar'], ch = m['appt.change'];
  const swap = (t, k, v, own) => { const f = '\\{\\{\\s*' + k.replace('.', '\\.') + '\\s*\\}\\}'; if (!onlyLink(v)) return t.replace(new RegExp('\\[(?:button:)?[^\\]\\n]*\\]\\(' + f + '\\)', 'g'), v ? '{{' + k + '}}' : ''); return t.replace(new RegExp('(\\]\\()?' + f, 'g'), (x, inside) => (inside ? x : own)); };
  text = swap(text, 'appt.where', w, `[button:${joinWords(w)}|m]({{appt.where}})`); text = swap(text, 'appt.calendar', cal, '[button:Add it to your calendar|s]({{appt.calendar}})'); return swap(text, 'appt.change', ch, '[Change or cancel it]({{appt.change}})');
}
const mailFill = (text, p, x) => fill(apptMail(text, Object.assign(apptMap(apptFor(p)), x || {})), p, x);
// The questionnaire a client still has to fill in: the newest one waiting. Its link opens it at once; with none waiting it opens their page.
const formDue = p => S.formSends.filter(x => x.projectId === p.id && x.status === 'sent').pop() || null;
const formLink = (p, fs) => { const u = portalUrl(p); fs = fs || formDue(p); return !u ? '' : fs && fs.status === 'sent' ? `${u}#form-${fs.id}` : u; };
// Everything on the invoice besides the package itself: add-ons, travel, extra hours.
const addedWords = invs => invs.filter(i => (i.items || []).some(x => x.pkgId)).flatMap(i => i.items).filter(x => !x.pkgId && !x.planAdj && x.desc).map(x => x.desc + (x.qty > 1 ? ` × ${x.qty}` : '')).join(', ');
function fieldMap(p, extra) {
  const c = contactOf(p), st = S.settings.studio, pk = pkg(p.packageId);
  const invs = (extra && extra.__invs) || S.invoices.filter(i => i.projectId === p.id && i.status !== 'draft');
  const tot = invs.reduce((a, i) => { const t = invTotals(i); a.total += t.total; a.balance += t.balance; return a; }, { total: 0, balance: 0 });
  const next = invs.flatMap(i => i.schedule).filter(x => !x.paidAt).sort((a, b) => (a.due || '').localeCompare(b.due || ''))[0];
  return Object.assign(apptMap(apptFor(p)), Object.fromEntries(ownFields().map(f => ['field.' + f.id, ownVal(p, f)])), {
    'client.lastName': lastName(c.name), 'partner.lastName': lastName(c.partnerName), 'client.address': c.address || '', 'client.email': c.email || '', 'client.phone': c.phone || '', 'delivery.date': nextDelivery(p) ? fmtLong(nextDelivery(p)) : 'to be confirmed',
    'client.firstName': first(c.name), 'client.name': c.name, 'partner.firstName': first(c.partnerName), 'partner.name': c.partnerName || '', 'partner.email': c.partnerEmail || (c.partnerName && (c.also || [])[0]) || '', 'client.names': coupleName(c), 'client.fullNames': fullNames(c), 'couple': coupleName(c),
    'event.date': evLong(p), 'event.venue': p.venue || 'your venue', 'lead.referrer': p.referrer || '', 'date.check': dateCheck(p),
    'studio.name': st.name, 'studio.owner': st.owner, 'studio.email': st.email, 'studio.phone': st.phone,
    'package.name': pk ? pk.name : 'your package', 'package.price': pk ? pkgMoney(pk) : '', 'package.details': (pk ? pkgWords(pk) : '') + (extra && extra.__invs && addedWords(invs) ? (pk && pk.desc ? (/\n- /.test(pkgWords(pk)) ? '\n- Also included: ' : '. Also included: ') : '') + addedWords(invs) : ''), 'package.addons': addedWords(invs) || 'none', 'invoice.items': invs.flatMap(i => i.items || []).filter(x => x.desc && !x.planAdj).map(x => `${x.desc}${x.qty !== 1 ? ' × ' + x.qty : ''}`).join('\n- '),
    'invoice.total': money(tot.total), 'invoice.balance': money(tot.balance), 'invoice.nextDue': next ? fmtD(next.due) : 'no payments due', 'invoice.nextAmount': next ? money(next.amount) : money(0),
    'payment.schedule': invs.flatMap(i => i.schedule).map(x => `${x.label}: ${money(x.amount)} due ${fmtD(x.due)}`).concat(invs.filter(i => i.monthly).map(i => `After that: ${money(i.monthly)} every month, month to month`)).join('\n') || 'See invoice',
    'portal.link': portalUrl(p) || '[your client portal link]', 'portal.password': p.portalPw || '', 'form.link': formLink(p) || '[link to their questionnaire]', 'scheduler.link': calBooking() || (typeof PORTAL_BASE === 'string' && typeof STUDIO_SLUG === 'string' ? PORTAL_BASE + '/book/' + STUDIO_SLUG : '[booking link]'), 'sample.work': sampleWork(), 'today': fmtD(today()), 'file.words': 'Open your page', 'file.link': typeof PORTAL_BASE === 'string' && p.portalToken ? PORTAL_BASE + '/p/' + p.portalToken : ''
  }, extra || {});
}
// One sentence for a first reply: whether the date they asked about is free. It checks the events already booked.
// Empty when they gave no date, or the date has passed, so the sentence simply drops out of the email.
const DATE_OPEN = 'Good news: {{event.date}} is open on my calendar right now.', DATE_TAKEN = 'I already have an event on {{event.date}}, so let me look at what I can do and get back to you.';   // the owner can write their own under First replies
function dateCheck(p) {
  if (!p.eventDate || lastDay(p) < today()) return '';
  const r = S.settings.replies || {}; return (conflictsFor(p).length ? r.taken || DATE_TAKEN : r.open || DATE_OPEN).split('{{event.date}}').join(evLong(p)) + ' ';
}
// A value with several lines (the payment schedule) takes the alignment and the letters of the line it sits in on every line, not only the first.
function fillLines(v, at, s) { if (typeof v !== 'string' || !v.includes('\n')) return v; const ls = s.lastIndexOf('\n', at - 1) + 1, before = s.slice(ls, at); if (/\n- /.test(v)) return (before.replace(/^\{al:\w+\}/, '').trim() ? '\n' : '') + v; const al = /^\{al:\w+\}/.exec(before), open = (before.match(/\{(?:[fsc]:[^{}]*)\}|\{\/\}/g) || []).pop(), mk = open && open !== '{/}' ? open : ''; return al || mk ? v.replace(/\n/g, (mk ? '{/}' : '') + '\n' + (al ? al[0] : '') + mk) : v; }
// A name that ends in a period (Co., Inc.) at the end of a sentence does not get a second one.
const noDot = (v, i, s) => (typeof v === 'string' && /\.$/.test(v) && s[i] === '.' && s[i + 1] !== '.' ? v.slice(0, -1) : v);
function fill(text, p, extra) { const m = fieldMap(p, extra); return String(text || '').replace(/\{\{\s*([\w.]+)\s*\}\}/g, (x, k, at, all) => { if (k in m) return fillLines(noDot(m[k], at + x.length, all), at, all); const v = /^(payment|retainer|event)\./.test(k) ? dynField(k, p, m.__invs || S.invoices.filter(i => i.projectId === p.id && i.status !== 'draft')) : null; return v == null ? x : v; }); }

/* ---------- a client's portal link ----------
   portalToken is the key and always works. slugs holds the readable endings on top of it, newest first: { s: 'ava-and-ryan-k7x2m9', c: 1 }. c says it carries
   a code nobody can guess. An ending without a code is only allowed while the page has a password, because names are easy to guess and the page holds
   contracts, addresses and payments. Older endings keep opening the page, so a link already sent never breaks. The server looks them up (portalBySlug in worker.js). */
const portalEnd = p => (p && ((p.slugs || [])[0] || {}).s) || (p && p.portalToken) || '';
const portalUrl = p => (typeof PORTAL_BASE === 'string' && p && p.portalToken ? PORTAL_BASE + '/p/' + portalEnd(p) : '');
const slugName = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '');
const slugFor = p => { const c = contactOf(p) || {}; return slugName(c.partnerName ? first(c.name) + ' and ' + first(c.partnerName) : c.name || p.name) || 'client'; };
const slugCode = () => { const n = crypto.getRandomValues(new Uint32Array(6)); return Array.from(n, v => 'abcdefghjkmnpqrstuvwxyz23456789'[v % 31]).join(''); };
function setPortalName(p, name, coded) { const n = slugName(name); if (!n) { p.slugs = []; return ''; } const bare = !!p.portalPw && !coded, s = bare ? n : n + '-' + slugCode(); p.slugs = [bare ? { s } : { s, c: 1 }].concat((p.slugs || []).filter(y => y.s !== s)).slice(0, 6); return s; }

/* ---------- leads + stages ---------- */
function upsertContact(d) {
  let c = d.email && contactByEmail(d.email);
  if (!c) { c = { id: uid('c'), name: d.name || 'New contact', partnerName: d.partnerName || '', email: d.email || '', phone: d.phone || '', tags: [], notes: '', created: nowISO() }; S.contacts.push(c); }
  else { if (d.phone && !c.phone) c.phone = d.phone; if (d.partnerName && !c.partnerName) c.partnerName = d.partnerName; }
  return c;
}
/* What a stage means, whatever it is called. Reports, automatic moves and the Lost column go by this, not by the name. */
const STAGE_ROLES = [['lead', 'Lead'], ['call', 'Call booked'], ['taken', 'Call taken'], ['noshow', 'No-show'], ['cancelled', 'Cancelled'], ['resched', 'Rescheduled'], ['followup', 'Follow up'], ['proposal', 'Proposal or offer sent'], ['signed', 'Agreement signed'], ['won', 'Closed or booked'], ['active', 'In progress'], ['done', 'Completed'], ['lost', 'Lost'], ['none', 'Not reported']];
// A stage that is not reported is out of the lead numbers and never counts as a new booking: it only shows where someone is.
const roleKind = r => (r === 'won' || r === 'active' || r === 'none' ? 'booked' : r === 'done' ? 'done' : 'lead');
// What each of the standard stages means, so a workflow or an automatic move written for one finds its match in any pipeline.
const STD_ROLE = { inquiry: 'lead', responded: 'followup', consult: 'call', noshow: 'noshow', showed: 'taken', proposal: 'proposal', signed: 'signed', booked: 'won', editing: 'active', delivered: 'done' };
// Each lead remembers the kinds of stage it has been through (p.reached), so a report can say "had a call" after the lead has moved on.
function reachNote(p, id, ts) { const r = (S.settings.stages.find(s => s.id === id) || {}).role; if (r && r !== 'lead' && r !== 'lost' && r !== 'none' && !(p.reached || []).includes(r)) { p.reached = (p.reached || []).concat(r); (p.reachAt = p.reachAt || {})[r] = ts || nowISO(); } }   // reachAt: when it first got there
/* What one lead's stages and history say about its sales call: was one booked, did it happen, was it missed, did they buy.
   For history from before leads kept track, it reads what is there: the stage they sit in now, and calls or meetings on their record. */
function leadCall(p, met) {
  const st = S.settings.stages.find(s => s.id === p.stage) || {}, has = r => (p.reached || []).includes(r) || (p.status !== 'lost' && st.role === r), acts = p.activity || [];
  // Moved back to a lead stage: the sale is off, unless they closed on another board and only started something new here.
  const off = st.kind === 'lead' && st.role !== 'none' && !keptAll(p).length;
  const won = p.status !== 'lost' && !off && ((p.reached || []).some(r => r === 'won' || r === 'active' || r === 'done') || (st.role ? ['won', 'active', 'done'].includes(st.role) : st.kind !== 'lead'));
  const call = !!p.callOn || ['call', 'taken', 'noshow', 'cancelled', 'resched'].some(has) || (met ? met.has(p.id) : false) || acts.some(a => a.type === 'meeting' || a.type === 'call notes');
  const took = !!p.callOn || has('taken') || (call && (won || has('followup'))) || acts.some(a => a.type === 'call notes'), miss = !took && (has('noshow') || has('cancelled'));
  return { call, took, miss, won };
}
/* The numbers for one set of leads, by what their stages mean. */
function pipeNumbers(list) {
  const met = new Set(S.appts.filter(a => a.projectId && a.status !== 'cancelled' && salesAppt(a)).map(a => a.projectId)), out = { leads: list.length, booked: 0, taken: 0, missed: 0, won: 0, wonCall: 0, lost: 0, value: 0 };
  list.forEach(p => { const c = leadCall(p, met); if (c.call) out.booked++; if (c.took) out.taken++; if (c.miss) out.missed++; if (c.won && c.took) out.wonCall++; if (c.won) { out.won++; out.value += projMoney(p).count || p.estValue || 0; } if (p.status === 'lost') out.lost++; });
  return out;
}
/* Calls that never went through the scheduler here: booked in another tool before an import, or a card moved by hand to "Call booked".
   Each lead with such a call counts as one, dated when it first reached that stage (an imported lead: the day it came in), so Home and
   Reports count the same calls the Pipeline page does. Leads with a booking on the calendar are left to the calendar. */
function stageCalls() {
  if (!S.settings.stages.some(s => s.role && !s.off) && !S.projects.some(p => p.callOn)) return []; const cal = new Set(S.appts.filter(a => a.projectId).map(a => a.projectId)), out = [];
  S.projects.forEach(p => { if (cal.has(p.id)) return; const c = leadCall(p, null); if (!c.call) return; const at = p.reachAt || {};
    out.push({ projectId: p.id, start: p.callOn || at.call || at.taken || at.noshow || at.cancelled || at.resched || (p.imp ? p.created : p.stageAt || p.created), outcome: c.took ? 'showed' : c.miss ? 'noshow' : '', won: c.won }); });
  return out;
}
/* The day their sales call happened: the day typed on the lead (p.callOn), else the first sales call marked as showed up, else the day the
   lead first reached a "Call taken" stage. An import's stages carry the day of the import, so those are not used. */
function callTaken(p) {
  if (p.callOn) return p.callOn; const a = S.appts.filter(x => x.projectId === p.id && x.outcome === 'showed' && salesAppt(x)).map(x => x.start.slice(0, 10)).sort()[0]; if (a) return a;
  const at = !p.imp && (p.reachAt || {}).taken; return at ? dayOf(at) : '';
}
/* From the call to the booking, for everyone who booked in `yr`. The booking is the day they signed the main contract; with no contract signed
   here it is the day they were marked booked (not for somebody imported, whose booked day may not be real). */
function callToBook(yr) {
  const out = []; let no = 0;
  S.projects.forEach(p => { if (p.status === 'lost') return; const sig = S.contracts.filter(c => c.projectId === p.id && !c.kind && c.clientSig && c.clientSig.ts).map(c => dayOf(c.clientSig.ts)).sort()[0], end = sig || (p.bookedAt && !p.imp ? dayOf(p.bookedAt) : ''); if (!end || !end.startsWith(yr)) return;
    const call = callTaken(p); if (!call || call > end) { no++; return; } out.push({ id: p.id, call, end, signed: !!sig, days: dayDiff(end, call) }); });
  out.sort((a, b) => b.end.localeCompare(a.end)); const d = out.map(x => x.days).sort((a, b) => a - b), n = d.length, h = n >> 1;
  return { list: out, no, avg: n ? Math.round(d.reduce((a, b) => a + b, 0) / n * 10) / 10 : null, mid: n ? (n % 2 ? d[h] : (d[h - 1] + d[h]) / 2) : null, min: n ? d[0] : null, max: n ? d[n - 1] : null };
}
// A first guess at what a stage means from its name, for stages made before types existed and for imports. The owner can change it.
function roleGuess(name, kind) { const k = String(name || '').toLowerCase(); return kind === 'done' ? 'done' : kind && kind !== 'lead' ? (/edit|progress|production|onboard|fulfil/.test(k) ? 'active' : 'won') : /lost|dead|not a fit|unqualified/.test(k) ? 'lost' : /no.?show/.test(k) ? 'noshow' : /cancel/.test(k) ? 'cancelled' : /resched/.test(k) ? 'resched' : /follow/.test(k) ? 'followup' : /taken|showed|attended|held|completed call/.test(k) ? 'taken' : /call|meeting|consult|demo|appointment/.test(k) ? 'call' : /proposal|offer|quote/.test(k) ? 'proposal' : /sign|contract|agreement/.test(k) ? 'signed' : /deliver|complete|finished|archiv/.test(k) ? 'done' : /edit|in progress|production|onboard/.test(k) ? 'active' : /won|closed|client|customer|booked|paid|retainer|enrol|purchas|bought|member/.test(k) ? 'won' : 'lead'; }
/* Where a new lead starts. A business that runs on one pipeline of its own, with nobody left in the standard one, starts leads there,
   and the standard pipelines drop out of sight. The owner can also say so outright (meta.homePipe). */
function homePipe() {
  const ps = S.settings.pipelines || [], m = S.settings.meta || {}; if (m.homePipe === 'main' && !m.unlocked) return null; const set = ps.find(x => x.id === m.homePipe); if (set) return set;
  // Not said: the first pipeline of your own, as long as nobody is left in the standard one.
  const own = ps.filter(x => x.own); return own.length && (m.unlocked || !S.projects.some(p => !p.pipe || !ps.some(x => x.id === p.pipe))) ? own[0] : null;
}
// A lead still sitting where leads start: the standard first stage, or the first lead stage of a pipeline of the owner's own.
function isNewStage(p) {
  if (p.stage === 'inquiry') return true; const st = S.settings.stages.find(x => x.id === p.stage); if (!st || !st.only) return false;
  const f1 = S.settings.stages.find(x => x.only === st.only && !x.off && x.kind === 'lead' && x.role !== 'lost'); return !!f1 && f1.id === st.id;
}
/* The standard stages turned into a pipeline of the owner's own, so every stage can be renamed, moved or removed. Everyone keeps the
   stage they are in. Automatic moves and workflows go by what a stage means, so they carry on as before. Returns the new pipeline. */
function stdUnlock(name) {
  ensureStages0();
  const st = S.settings.stages, std = st.filter(x => !x.only), pls = (S.settings.pipelines = S.settings.pipelines || []), id = uid('pl'), map = {};
  const pl = { id, name: String(name || 'Pipeline').slice(0, 30), own: true, stages: ['none'], names: {}, types: [], team: '' }; pls.push(pl);
  std.filter(x => !x.off).forEach(x => { const n = { id: uid('st'), name: x.name, kind: x.kind, custom: true, only: id, role: x.role || STD_ROLE[x.id] || roleGuess(x.name, x.kind) }; if (x.side) n.side = true; n.kind = roleKind(n.role); map[x.id] = n.id; st.push(n); });
  const near = sid => { let i = std.findIndex(x => x.id === sid); while (i > 0 && !map[std[i].id]) i--; return map[(std[i] || std[0]).id] || Object.values(map)[0]; };
  S.projects.forEach(p => { if (p.pipe && pls.some(x => x.id === p.pipe && x.own && x !== pl)) return; const was = p.stage; p.pipe = id; p.stage = map[was] || near(was); reachNote(p, p.stage, p.stageAt); });
  S.runs.forEach(r => { const p = S.projects.find(x => x.id === r.projectId); if (r.stageId && map[r.stageId] && p && p.pipe === id) r.stageId = map[r.stageId]; });
  const m = S.settings.meta; m.homePipe = id; m.pipe = id; m.unlocked = true; return pl;
}
/* Once a studio's stages are its own (meta.unlocked), nobody is left without a pipeline: a lead that arrives with none, from an import or another tool,
   goes to the pipeline new leads start in, on the stage that means the same. Nothing is sent and no workflow starts. Without this, one such
   lead would bring the standard Main and Booked tabs back. */
function pipeAdopt() {
  const ps = S.settings.pipelines || []; if (!(S.settings.meta || {}).unlocked || !ps.some(x => x.own)) return false; const ids = new Set(ps.map(x => x.id)), hp = homePipe(); if (!hp) return false; let n = 0;
  S.projects.forEach(p => { if (p.pipe && ids.has(p.pipe)) return; reachNote(p, p.stage, p.stageAt); p.pipe = hp.id; const mine = S.settings.stages.filter(x => !x.off && x.only === hp.id); if (!mine.length) return; const to = pipeStageFor(p, p.stage); p.stage = mine.some(x => x.id === to) ? to : (mine.find(x => x.kind === 'lead' && x.role !== 'lost') || mine[0]).id; n++; });
  return n > 0;
}
// Puts a new lead at the start of one of the studio's own pipelines: the pipeline, and its first stage when the lead's stage is not in it.
function pipeStart(p, id) {
  const pl = (S.settings.pipelines || []).find(x => x.id === id); if (!pl) return false; p.pipe = pl.id;
  const mine = stagesOn().filter(s => (s.only ? s.only === pl.id : !(pl.stages || []).length || pl.stages.includes(s.id))); if (!mine.some(s => s.id === p.stage)) { const st = mine.find(s => s.kind === 'lead' && s.role !== 'lost') || mine[0]; if (st) p.stage = st.id; }
  return true;
}
// What a new lead starts as when nobody said (Settings, Lists): the studio's own choice, else the first type on its list and what its packages are.
function dflt() { const x = S.settings.leadDefault || {}, svc = [...new Set((S.packages || []).filter(k => !k.example).map(k => k.svc).filter(v => ['photo', 'video', 'both'].includes(v)))]; return { type: x.type || ((S.settings.studio || {}).kind !== 'other' && Array.isArray(S.settings.projectTypes) && S.settings.projectTypes[0]) || 'Event', services: x.services || (svc.length === 1 ? svc[0] : 'photo'), source: x.source || '' }; }
function createLead(d, opt = {}) {
  const c = upsertContact(d), df = dflt();
  const p = {
    id: uid('p'), contactId: c.id, name: d.projectName || `${coupleName(c)}${d.type && d.type !== 'Event' ? ' ' + d.type : ''}`, type: d.type || df.type,
    stage: 'inquiry', status: 'active', eventDate: d.eventDate || '', ...(d.eventEnd && d.eventDate && lastDay(d) === d.eventEnd ? { eventEnd: d.eventEnd } : {}), venue: d.venue || '', city: d.city || '', source: d.source || df.source || 'Other', ...(d.referrer ? { referrer: String(d.referrer).trim().slice(0, 80) } : {}), services: d.services || df.services,
    budget: d.budget || '', packageId: d.packageId || '', estValue: Number(d.estValue) || 0, notes: d.notes || '', team: [], created: opt.ts || nowISO(), stageAt: opt.ts || nowISO(),
    firstResponseAt: null, bookedAt: null, timeline: [], shots: [], vendors: [], deliverables: [], activity: [], portalToken: typeof mkToken === 'function' ? mkToken() : '', ...(d.tracking && Object.keys(d.tracking).length ? { tracking: d.tracking } : {})
  };
  if (p.portalToken) setPortalName(p, slugFor(p));
  if (!opt.silent || opt.home) { const hp = homePipe(), f1 = hp && S.settings.stages.find(s => !s.off && s.only === hp.id && s.kind === 'lead' && s.role !== 'lost'); if (f1) { p.pipe = hp.id; p.stage = f1.id; } }
  if (opt.pipe) pipeStart(p, opt.pipe); if (opt.stage && stagesOn().some(s => s.id === opt.stage)) { p.stage = opt.stage; if (opt.pipe === '') delete p.pipe; }   // sent to one pipeline by name (a form's own choice): that wins over where new leads usually start
  // Who it belongs to: the person named, or whoever new leads go to (Team, then People). An import names its own owners.
  const own = opt.ownerId !== undefined ? opt.ownerId : !opt.silent ? leadOwnerNext() : ''; if (own) p.ownerId = own;
  S.projects.push(p);
  log(p, 'lead', `New lead via ${opt.via || p.source}`, opt.ts);
  if (!opt.silent && replyCfg().on) p.replyDue = nowISO();   // a first reply is drafted once the rest of what they sent is saved
  if (!opt.silent) { emit('lead.created', p, { via: opt.via || p.source, ...(opt.form ? { form: opt.form } : {}), ...(opt.fid ? { fid: opt.fid } : {}) }); trigger('lead_created', p); }
  return p;
}
// A lead in a pipeline of its own stays on that pipeline's stages. An automatic move to a stage the pipeline does not use
// (a signed contract, a first payment) lands on the pipeline's own stage of the same kind, or stays put.
function pipeStageFor(p, id) {
  const pl = (S.settings.pipelines || []).find(x => x.id === p.pipe); if (!pl) return id;
  const mine = stagesOn().filter(s => (s.only ? s.only === pl.id : !(pl.stages || []).length || pl.stages.includes(s.id))); if (!mine.length || mine.some(s => s.id === id)) return id;
  // The standard moves find the pipeline's own stage by what its name says: a booked call, a missed one, a proposal, a signature.
  const ROLE = { consult: ['call'], noshow: ['noshow', 'cancelled'], showed: ['taken'], responded: ['followup'], proposal: ['proposal'], signed: ['signed'], booked: ['won'], editing: ['active'], delivered: ['done'] }[id], typed = mine.some(s => s.role);
  if (typed && ROLE) { for (const r of ROLE) { const hit = mine.find(s => s.role === r); if (hit) return hit.id; } if (!['booked', 'editing', 'delivered'].includes(id)) return p.stage; }   // the owner said what each stage means: go by that
  const NAME = typed ? {} : { consult: /call|meeting|consult|demo|appointment/, noshow: /no.?show|cancel/, responded: /contact|replied|respond|engaged|follow/, proposal: /proposal|offer|quote/, signed: /sign|contract|agreement/ }, re = NAME[id];
  if (re) { const hit = mine.find(s => s.kind === 'lead' && re.test(String(s.name).toLowerCase()) && !(id === 'consult' && NAME.noshow.test(String(s.name).toLowerCase()))); return hit ? hit.id : p.stage; }
  const want = (S.settings.stages.find(s => s.id === id) || {}).kind; if (want && want !== 'lead' && (S.settings.stages.find(s => s.id === p.stage) || {}).kind === want) return p.stage;   // already there in this pipeline's terms
  const alt = want && want !== 'lead' ? mine.find(s => s.kind === want) || mine.find(s => s.kind !== 'lead') : null;
  return alt ? alt.id : p.stage;
}
/* A sale stays on the board it was made on. When somebody closes in one pipeline and is handed to the next, `p.kept[pipeline]` holds the stage they
   closed in, so that board goes on showing them there while p.pipe and p.stage follow where they are now. It is one record: money counts once. */
const isSale = st => (st.role ? st.role === 'won' : st.kind === 'booked' && st.id !== 'editing');
function keptStage(p, plId) {
  if (!p || !plId || p.pipe === plId || p.status !== 'active' || !(p.pipes || []).includes(plId)) return '';
  const pl = (S.settings.pipelines || []).find(x => x.id === plId); if (!pl) return '';
  const own = stagesOn().filter(s => (s.only ? s.only === pl.id : !(pl.stages || []).length || pl.stages.includes(s.id)) && s.kind !== 'lead' && s.role !== 'none'); if (!own.length) return '';
  let id = (p.kept || {})[plId];
  if (id === undefined) {   // closed before this was written down (3.32.0): the history says which stage it was
    const a = p.activity || [];
    for (let i = 0; i < a.length - 1 && !id; i++) if (a[i].type === 'stage' && /^Moved to the .+ pipeline$/.test(a[i].text)) { const m = /^Moved to (.+?)( automatically)?$/.exec(a[i + 1].text || ''), hit = m && own.find(s => s.name === m[1]), nx = (S.settings.pipelines || []).find(x => x.id === pl.wonTo); if (hit) id = hit.id; else if (m && nx && a[i].text === `Moved to the ${nx.name} pipeline` && i && / automatically$/.test(a[i - 1].text || '')) id = '-'; }   // handed over from a stage since renamed or removed
  }
  if (!id) return ''; if (own.some(s => s.id === id)) return id;
  return (own.find(isSale) || own[0]).id;   // that stage was removed: the first closed stage there is
}
const keptAll = p => (p.pipes || []).map(id => ({ pipe: (S.settings.pipelines || []).find(x => x.id === id), stage: keptStage(p, id) })).filter(x => x.pipe && x.stage);
/* Put somebody in any stage of any pipeline. A closed stage of a board they already closed on only corrects which sale it was: they stay where they are now.
   An earlier stage of that board brings them back to it. */
function moveTo(p, id, opt = {}) {
  const st = stage(id), pls = S.settings.pipelines || [], to = st.only || (opt.pipe !== undefined ? opt.pipe : p.pipe) || '', cur = pls.some(x => x.id === p.pipe) ? p.pipe : '';
  if (to !== cur) {
    if (to && keptStage(p, to) && st.kind !== 'lead' && st.role !== 'none') { if (keptStage(p, to) === id) return 'same'; p.kept = Object.assign({}, p.kept, { [to]: id }); log(p, 'stage', `Sale changed to ${st.name}`, opt.ts); return 'kept'; }
    pipeTo(p, to);
  }
  setStage(p, id, opt); return '';
}
// Change which pipeline somebody is in, remembering the one they leave.
function pipeTo(p, to) {
  reachNote(p, p.stage, p.stageAt);
  if (p.pipe && p.pipe !== to) { if (!(p.pipes || []).includes(p.pipe)) p.pipes = (p.pipes || []).concat(p.pipe); p.kept = Object.assign({}, p.kept, { [p.pipe]: p.status === 'active' && isSale(stage(p.stage)) ? p.stage : '' }); }
  if (to) { p.pipe = to; if (p.kept && to in p.kept) { p.kept = Object.assign({}, p.kept); delete p.kept[to]; } } else delete p.pipe;
}
function setStage(p, id, opt = {}) {
  if (opt.auto && !opt.step && (S.settings.pipelines || []).some(x => x.id === p.pipe && x.auto === false)) return;   // this pipeline is moved by hand only
  id = pipeStageFor(p, id);
  if (stageIdx(id) >= 0 && stage(id).role === 'lost') { if (p.status !== 'lost') markLost(p, ''); reachNote(p, p.stage, p.stageAt); p.stage = id; p.stageAt = opt.ts || nowISO(); return; }   // the Lost column: marked lost, nothing else fires
  if (p.stage === id || stageIdx(id) < 0 || stage(id).off) return;   // a step the studio switched off is skipped
  const from = p.stage; reachNote(p, from, p.stageAt); p.stage = id; p.stageAt = opt.ts || nowISO(); stageCallOutcome(p, from, id); reachNote(p, id, opt.ts);
  const st = stage(id); if (opt.auto && !opt.silent && !opt.step) autoLog(p, 'Moved to ' + st.name, opt.why || 'The stage before it was finished', 'move');
  log(p, 'stage', `Moved to ${st.name}${opt.auto ? ' automatically' : ''}`, opt.ts);
  if (st.kind !== 'lead' && st.role !== 'none' && !p.bookedAt) { p.bookedAt = p.unbooked && dayOf(p.unbooked.on) === today() ? p.unbooked.at : opt.ts || nowISO(); delete p.unbooked; ensureDeliverables(p); }
  // Taken back to a lead stage: no longer a booking, so no number counts it. Closed again the same day, it keeps its first date.
  else if (st.kind === 'lead' && st.role !== 'none' && p.bookedAt && (S.settings.stages.find(s => s.id === from) || {}).kind !== 'lead' && !keptAll(p).length) { p.unbooked = { at: p.bookedAt, on: nowISO() }; p.bookedAt = null; }
  if (!opt.silent) { emit('stage.changed', p, { stage: id, stage_name: st.name }); trigger('stage_entered', p, { stageId: id, from }); }
  // A pipeline can hand its new clients to another pipeline (a sales pipeline to a delivery one): they land in its first stage.
  const plw = !opt.noHop && st.kind !== 'lead' && st.role !== 'none' ? (S.settings.pipelines || []).find(x => x.id === p.pipe && x.wonTo && x.wonTo !== x.id) : null, to = plw ? (S.settings.pipelines || []).find(x => x.id === plw.wonTo) : null;
  if (to) { const own2 = stagesOn().filter(s2 => s2.only === to.id), first = (own2.length ? own2 : stagesOn().filter(s2 => !s2.only && (!to.stages || !to.stages.length || to.stages.includes(s2.id))))[0]; if (first) { if (!(p.pipes || []).includes(p.pipe)) p.pipes = (p.pipes || []).concat(p.pipe); p.kept = Object.assign({}, p.kept, { [p.pipe]: st.id }); delete p.kept[to.id]; p.pipe = to.id; log(p, 'stage', `Moved to the ${to.name} pipeline`, opt.ts); setStage(p, first.id, { auto: true, step: true, noHop: true, ts: opt.ts, silent: opt.silent }); } }
}
/* The pipeline tells us how a call went: moving someone to "No-show or canceled" marks their call as missed, and
   moving them on from "Call booked" to a later stage means the call happened. */
const apptAhead = a => String(a.start || '').slice(0, 16) > studioNow().slice(0, 16);
function stageCallOutcome(p, from, to) {
  const td = today(), l = S.appts.filter(x => x.projectId === p.id && x.status !== 'cancelled' && !x.outcome && x.start.slice(0, 10) <= td).sort((x, y) => y.start.localeCompare(x.start)); if (!l.length) return;
  const rf = (S.settings.stages.find(s => s.id === from) || {}).role, rt = (S.settings.stages.find(s => s.id === to) || {}).role;
  if (to === 'noshow' || rt === 'noshow' || rt === 'cancelled') l[0].outcome = 'noshow';
  else if (rt ? ['taken', 'followup', 'won'].includes(rt) && (!rf || ['call', 'noshow', 'resched', 'cancelled', 'lead'].includes(rf)) : (from === 'consult' || from === 'noshow') && stageIdx(to) > stageIdx('consult')) { const a = l.find(x => !apptAhead(x)); if (a) a.outcome = 'showed'; }   // a call later today has not happened yet
}
/* Studios set up before this stage existed get it added once, right after "Call booked". */
/* Contracts name people in full. The starter contracts used to say "Mark & Emily", so one that is still word for word the starter is
   brought up to date once. Anything the owner wrote is left alone: Templates offers the change instead (fullNamesAsk). */
function ensureFullNames() {
  const st = S.settings; if (!st || !st.meta || st.meta.fullNames || !(S.contractTpls || []).length || typeof baseState !== 'function') return false;
  const old = {}; [baseState(), (() => { const o = baseState(); try { otherSetup(o); } catch (e) { /* the wedding ones are enough */ } return o; })()].forEach(b => (b.contractTpls || []).forEach(t => { old[t.body.replace(/\{\{client\.fullNames\}\}/g, '{{client.names}}')] = t.body; }));
  S.contractTpls.forEach(t => { if (old[t.body] && old[t.body] !== t.body) t.body = old[t.body]; }); st.meta.fullNames = 1; return true;
}
const fullNamesLeft = () => (S.settings.meta.fullNames === 2 ? [] : (S.contractTpls || []).filter(t => /\{\{client\.names\}\}/.test(JSON.stringify(t))));
function ensureStages() { const a = ensureStages0(), b = pipeAdopt(); return a || b; }
function ensureStages0() {
  const m = S.settings && S.settings.meta, sts = S.settings && S.settings.stages; if (!m || !sts || m.noshowStage) return false;
  m.noshowStage = true; if (sts.some(s => s.id === 'noshow')) return true;
  const i = sts.findIndex(s => s.id === 'consult'); sts.splice(i >= 0 ? i + 1 : 1, 0, { id: 'noshow', name: 'No-show or canceled', kind: 'lead', side: true }); return true;
}
const apptCtx = a => ({ apptId: a.id, typeId: a.typeId || '', title: a.title || '', plain: !!a.plain });
function cancelAppt(a, opt = {}) {
  a.status = 'cancelled'; const p = a.projectId && proj(a.projectId); if (!p) return;
  log(p, 'appt', `${a.title} cancelled${opt.by === 'client' ? ' by the client' : ''}`); emit('appointment.cancelled', p, { session: a.title, start: a.start, by: opt.by || 'studio', host: a.hostId || '' }, apptCtx(a));
}
// You wrote to them. Only a brand-new lead moves, and only to a stage that means "replied". A Follow up stage is for after a call or an offer, so an
// email never puts anybody there, and somebody with a call still ahead stays where they are.
const REPLIED = /\b(replied|responded|contacted|engaged|in touch|in contact|conversation)\b/i;
function wroteTo(p) {
  if (!isNewStage(p) || S.appts.some(a => a.projectId === p.id && a.status !== 'cancelled' && !a.outcome && apptAhead(a))) return;
  const to = pipeStageFor(p, 'responded'), st = S.settings.stages.find(x => x.id === to) || {}; if (to !== 'responded' && !REPLIED.test(st.name || '')) {
    const pl = p.pipe, hit = stagesOn().find(s => pl && s.only === pl && s.kind === 'lead' && !s.side && REPLIED.test(s.name || '')); if (hit && stageIdx(hit.id) > stageIdx(p.stage)) setStage(p, hit.id, { auto: true, why: MOVE_WHY.responded }); return;
  }
  advance(p, 'responded');
}
function advance(p, id, opt) { const to = pipeStageFor(p, id); if (stageIdx(to) > stageIdx(p.stage)) setStage(p, to, Object.assign({ auto: true, why: MOVE_WHY[id] }, opt)); }
function markLost(p, reason) { const was = p.status; p.status = 'lost'; p.lostReason = reason || ''; log(p, 'stage', 'Marked lost' + (reason ? ': ' + reason : '')); if (was !== 'lost') trigger('marked_lost', p); }
function ensureDeliverables(p) {
  if (p.deliverables && p.deliverables.length) return;
  p.deliverables = S.settings.deliverables.filter(r => r.svc === 'any' || p.services === 'both' || r.svc === p.services)
    .map(r => ({ id: uid('d'), name: r.name, days: r.days, due: p.eventDate || (S.settings.studio || {}).kind === 'other' ? addDays(lastDay(p) || today(), r.days) : '', done: false, link: '' }));
}
function okItems() {
  const out = [], who = pid => coupleName(contactOf(proj(pid)));
  S.runs.filter(r => r.status === 'active' && proj(r.projectId)).forEach(r => { const st = r.steps.find(x => x.status === 'approval'); if (st && st.type === 'quote') { const pr = quoteOf(st); if (!pr || pr.status === 'draft') out.push({ k: 'quote', id: r.id, pr: pr ? pr.id : '', pid: r.projectId, who: who(r.projectId), what: 'Proposal: ' + (pr ? pr.packageIds.map(i => (pkg(i) || {}).name).filter(Boolean).join(', ') : 'ready to make') }); } else if (st) out.push({ k: 'run', id: r.id, pid: r.projectId, who: who(r.projectId), what: stepText(st).replace(/^Send email( · asks you first)?: /, 'Email: ').replace(/^Send text message: /, 'Text: '), mail: st.type === 'email' || st.type === 'text' || st.type === 'send' }); });
  S.messages.filter(m => m.status === 'queued' && !m.autoGo && proj(m.projectId)).forEach(m => out.push({ k: 'msg', id: m.id, pid: m.projectId, who: who(m.projectId), what: (m.draft ? 'Email to finish: ' : m.reply ? 'Reply to a new lead: ' : 'Email: ') + (m.subject || 'No subject'), mail: !m.draft, draft: !!m.draft }));
  S.projects.filter(p => p.tlDraft && p.status === 'active').forEach(p => out.push({ k: 'tl', id: p.id, pid: p.id, who: coupleName(contactOf(p)), what: 'Timeline drafted from their answers' }));
  S.contracts.filter(c => c.status === 'signed' && proj(c.projectId) && proj(c.projectId).status === 'active').forEach(c => out.push({ k: 'sign', id: c.id, pid: c.projectId, who: who(c.projectId), what: 'Signed the contract. It needs your signature' }));
  return out;
}
/* The morning briefing: one short note a day. What is new, who is waiting, what is due, and what Elevate handled overnight.
   Returns nothing on a day with nothing to say, so a quiet studio is not sent an empty note. */
function briefing() {
  const td = today(), since = Date.now() - 864e5, act = activeProjects(), n = (k, one, many) => k + ' ' + (k === 1 ? one : many);
  const fresh = act.filter(p => new Date(p.created).getTime() > since).length;
  const wait = act.filter(p => isNewStage(p) && !p.firstResponseAt).length + S.messages.filter(m => m.dir === 'in' && !m.read).length;
  const ok = okItems().length, calls = S.appts.filter(a => a.status === 'confirmed' && a.start.slice(0, 10) === td).sort((a, b) => a.start.localeCompare(b.start));
  const events = act.filter(p => p.bookedAt && evOn(p, td)), tasks = S.tasks.filter(t => !t.done && !t.hidden && t.due && t.due <= td).length;
  const parts = S.invoices.filter(i => i.status !== 'draft' && proj(i.projectId) && proj(i.projectId).status === 'active').flatMap(i => i.schedule.filter(x => !x.paidAt && x.due && x.due <= td)), owed = parts.reduce((t, x) => t + (Number(x.amount) || 0), 0);
  const handled = S.messages.filter(m => m.dir === 'out' && m.auto && new Date(m.ts).getTime() > since && ['sent', 'logged', 'sending'].includes(m.status)).length;
  const head = [fresh && n(fresh, 'new lead', 'new leads'), wait && n(wait, 'person waiting on a reply', 'people waiting on a reply'), ok && n(ok, 'thing ready for your OK', 'things ready for your OK')].filter(Boolean);
  const lines = [];
  events.forEach(p => lines.push('Event today: ' + coupleName(contactOf(p)) + (p.venue ? ' at ' + p.venue : '')));
  calls.forEach(a => lines.push(hm12(hm(a.start.slice(11))) + ': ' + a.title + ' with ' + a.name));
  if (fresh) lines.push(n(fresh, 'new lead', 'new leads') + ' since yesterday morning');
  if (wait) lines.push(n(wait, 'person is', 'people are') + ' waiting on a reply from you');
  if (ok) lines.push(n(ok, 'thing is', 'things are') + ' ready for your OK');
  if (tasks) lines.push(n(tasks, 'task is', 'tasks are') + ' due');
  if (parts.length) lines.push(n(parts.length, 'payment is', 'payments are') + ' due or late, ' + money(owed) + ' in all');
  if (handled) lines.push('Elevate sent ' + n(handled, 'email', 'emails') + ' for you since yesterday morning');
  if (!lines.length) return null;
  const top = events.length ? 'Event day' : head.length ? head.slice(0, 2).join(', ') : calls.length ? n(calls.length, 'call', 'calls') + ' today' : tasks ? n(tasks, 'task', 'tasks') + ' due' : 'Your morning briefing';
  return { subject: 'This morning: ' + top, lines };
}
/* Change the day or days of an event. With no `end` given, an event of several days keeps its length. Delivery dates follow the last day. */
function setEvent(p, date, end) {
  const was = evDays(p).length; p.eventDate = date || ''; const z = end === undefined && date && was > 1 ? addDays(date, was - 1) : end; if (date && z > date) p.eventEnd = z; else delete p.eventEnd; if (lastDay(p) === p.eventDate) delete p.eventEnd;
  (p.deliverables || []).forEach(x => { if (!x.done && x.days != null && date) x.due = addDays(lastDay(p), x.days); });
}
const evSay = p => (p.eventDate ? ' changed to ' + evShort(p) : ' cleared');
// What is wrong with a last day typed beside a first day, in words, or nothing.
const evBad = (date, end) => (!end || end === date ? '' : !date ? 'Add the first day too.' : end < date ? 'The last day is before the first day.' : dayDiff(end, date) >= EV_MAX ? 'An event can run for up to 31 days.' : '');
function conflictsFor(p) {
  if (!p.eventDate) return [];
  const many = clashCfg().many, l = S.projects.filter(o => o.id !== p.id && evMeet(o, p) && o.status === 'active' && o.bookedAt && !dateLetGo(o)); return evDays(p).some(d => l.filter(o => evOn(o, d)).length >= many) ? l : [];
}
/* Two open leads who want the same day. settings.clash: leads (false turns this off) and many (how many events the studio can do in one day,
   which also decides when a booked day counts as taken). First replies and the workflow test go by booked days only, never by this. */
const clashCfg = () => { const x = S.settings.clash || {}; return { leads: x.leads !== false, many: Math.min(20, Math.max(1, Math.round(Number(x.many)) || 1)) }; };
const leadWaits = p => p.status === 'active' && !p.bookedAt && !p.notLead && stage(p.stage).kind === 'lead' && stage(p.stage).role !== 'lost';
function leadClash(p) {
  if (!p.eventDate || lastDay(p) < today() || !clashCfg().leads || !leadWaits(p)) return [];
  const l = S.projects.filter(o => o.id !== p.id && evMeet(o, p) && o.contactId !== p.contactId && leadWaits(o)), many = clashCfg().many, booked = many > 1 ? S.projects.filter(o => evMeet(o, p) && o.status === 'active' && o.bookedAt && !dateLetGo(o)) : [], on = (k, d) => k.filter(o => evOn(o, d)).length;
  return evDays(p).some(d => on(l, d) && on(l, d) + 1 + on(booked, d) > many) ? l : [];
}
// The tag on a card: who has the day, or who else wants it. Somebody booked comes first.
function clashTag(p) {
  if (stage(p.stage).kind !== 'lead') return null; const nm = l => (l.length > 1 ? l.length : projLabel(l[0]).length > 26 ? projLabel(l[0]).slice(0, 25).trim() + '…' : projLabel(l[0])), all = l => l.map(projLabel).join(', '), b = conflictsFor(p); if (b.length) return { text: b.length > 1 ? `Date taken by ${b.length} bookings` : `Date taken by ${nm(b)}`, tone: 'bad', all: all(b) };
  const l = leadClash(p); return l.length ? { text: l.length > 1 ? `Clashes with ${l.length} leads` : `Clashes with ${nm(l)}`, tone: 'warn', all: all(l) } : null;
}
function projMoney(p) {
  const invs = S.invoices.filter(i => i.projectId === p.id && i.status !== 'draft');
  if (invs.length) return invs.reduce((a, i) => { const t = invTotals(i); a.total += t.total; a.paid += t.paid; a.balance += t.balance; a.count += t.total - invCut(i); return a; }, { total: 0, paid: 0, balance: 0, count: 0, est: false });
  const pk = pkg(p.packageId); const v = p.estValue || (pk ? pk.price : 0);
  return { total: v, paid: 0, balance: v, count: v, est: true };
}

/* ---------- invoices ---------- */
function invTotals(inv) {
  const sub = inv.items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
  const disc = inv.discount ? (inv.discount.type === 'pct' ? sub * inv.discount.value / 100 : Number(inv.discount.value) || 0) : 0;
  const taxable = Math.max(0, sub - disc), tax = r2(taxable * (Number(inv.taxRate) || 0) / 100), fees = lateFeesOn(inv), total = r2(taxable + tax + fees);
  // Money given back comes off what was paid. It does not make the client owe it again: what is still to pay stays as it was.
  const got = r2(inv.schedule.filter(x => x.paidAt).reduce((s, x) => s + x.amount, 0)), refunded = r2(inv.schedule.reduce((s, x) => s + refunds(x), 0));
  return { sub: r2(sub), disc: r2(disc), tax, fees, total, paid: r2(got - refunded), refunded, balance: r2(total - got) };
}
/* ---------- lines that are not income ----------
   A line with noCount (a card fee passed on to the client, say) is billed and paid like any other, and left out of the studio's own numbers.
   The client never sees the mark (noMark in ctx-extra.js). What a client owes and has paid always stays the full amount: total, paid, balance.
   Reports, goals and booked value read projMoney().count and payments()[].count instead. The left-out part is spread over the payments by size,
   after any discount and with its tax, and rounded so that the parts add up to the whole. Late fees have no line, so they always count. */
function cutShare(inv) {
  const l = inv.items || [], v = i => (Number(i.qty) || 0) * (Number(i.price) || 0); if (!l.some(i => i.noCount)) return 0;
  const sub = l.reduce((s, i) => s + v(i), 0), cut = l.reduce((s, i) => s + (i.noCount ? v(i) : 0), 0); return sub > 0 ? Math.min(1, Math.max(0, cut / sub)) : 0;
}
const invCut = inv => { const s = cutShare(inv); if (!s) return 0; const t = invTotals(inv); return r2((t.total - t.fees) * s); };
// The part of one payment (or of money given back from it) that is left out.
function partCut(inv, part, back) {
  const s = cutShare(inv); if (!s) return 0; const own = x => (Number(x.amount) || 0) - ((x.lateFee && Number(x.lateFee.amount)) || 0); let run = 0, was = 0, cut = 0;
  for (const x of inv.schedule) { was = run; run += own(x); if (x === part || x.id === part.id) { cut = r2(r2(run * s) - r2(was * s)); break; } }
  return back == null ? cut : part.amount > 0 ? r2(back * cut / part.amount) : 0;
}
/* ---------- late fees ----------
   settings.payments.lateFee = { on, type: 'flat' | 'pct', value, days, from }. The fee is added to the late payment itself (part.lateFee = { amount, at, how }),
   so the client pays one amount once, and it shows as its own line on the invoice with no tax or discount on it. Once for each payment.
   Nothing is ever added to: a payment due before the setting was switched on (from), a client with noLateFee, a payment whose fee was taken off
   (feeOff holds that due date), a client whose card is charged automatically, a payment they said is on its way (a week), or a closed proposal. */
/* ---------- clients who are finishing in the old CRM ----------
   p.away = { in, at, unsure }: their payments are still taken there. Until the owner moves them (public/js/switch.js), Elevate never charges them, never lets
   them pay here, never adds a fee, and never chases them: they may already have paid somewhere Elevate cannot see. Only the invoices the import made are held this way (awayInv): a new invoice made here works like any other. unsure: the file did not say what is owed.
   p.signedIn = { in, at }: they signed their contract there. Nobody has to sign it again. quietImp: brought over and not switched on yet. */
const quietImp = p => !!(p && p.imp && p.noAuto), awayInv = (p, inv) => !!(p && p.away && inv && inv.imp), awayIn = p => (p && p.away ? String(p.away.in || 'your old CRM') : '');
const lateFeesOn = inv => r2((inv.schedule || []).reduce((s, x) => s + ((x.lateFee && Number(x.lateFee.amount)) || 0), 0));
function lateFeeCfg() {
  const x = (S.settings.payments || {}).lateFee || {}, type = x.type === 'pct' ? 'pct' : 'flat', value = Math.min(type === 'pct' ? 50 : 10000 * curSize(), Math.max(0, Number(x.value) || 0));
  return { on: !!x.on && value > 0, type, value, days: Math.min(365, Math.max(1, Math.round(Number(x.days)) || 5)), from: x.from || '' };
}
const lateFeeFor = part => { const c = lateFeeCfg(), base = r2(part.amount - ((part.lateFee || {}).amount || 0)); return r2(c.type === 'pct' ? base * c.value / 100 : c.value); };
const feeSay = part => (part && part.lateFee ? ` (includes a ${money(part.lateFee.amount)} late fee)` : '');
// The day a fee would be added to this payment if it is still open then. Empty when none is coming.
function lateFeeDay(inv, part) {
  const c = lateFeeCfg(), p = proj(inv.projectId); if (!c.on || !p || p.status !== 'active' || p.noLateFee || inv.status === 'draft' || part.paidAt || part.lateFee || !part.due || !(part.amount > 0) || part.due < c.from || part.feeOff === part.due || awayInv(p, inv) || (quietImp(p) && inv.imp)) return '';
  return (p.autopay && p.autopay.on) || invShut(inv) ? '' : addDays(part.due, c.days);
}
function lateFeeAdd(inv, partId, how) {
  const part = inv.schedule.find(x => x.id === partId), p = proj(inv.projectId), n = part ? lateFeeFor(part) : 0; if (!part || part.paidAt || part.lateFee || !(n > 0)) return 0;
  part.amount = r2(part.amount + n); part.lateFee = { amount: n, at: nowISO(), how: how || 'you' }; delete part.feeOff; delete part.feeWas;
  log(p, 'payment', `Late fee of ${money(n)} added to ${part.label}${how === 'auto' ? ', which was due ' + fmtD(part.due) : ''}`); emit('payment.late_fee', p, { invoice: inv.number, payment: part.label, fee: n, amount: part.amount }); return n;
}
function lateFeeOff(inv, partId, why) {
  const part = inv.schedule.find(x => x.id === partId), n = part && part.lateFee && !part.paidAt ? r2(part.lateFee.amount) : 0; if (!n) return 0;
  part.amount = Math.max(0, r2(part.amount - n)); delete part.lateFee; part.feeOff = part.due; part.feeWas = n; log(proj(inv.projectId), 'payment', `Late fee of ${money(n)} taken off ${part.label}${why ? ': ' + why : ''}`); return n;
}
function lateFees(td) {
  let changed = false; if (!lateFeeCfg().on) return changed;
  for (const inv of S.invoices) { if (inv.status === 'draft') continue; for (const part of inv.schedule) {
    if (part.paidAt || !part.due || part.due >= td) continue; const day = lateFeeDay(inv, part); if (!day || day > td) continue;
    if ((part.said && dayDiff(td, ymd(new Date(part.said.at))) < 7) || (part.apWait && Date.now() - new Date(part.apWait).getTime() < 2 * 864e5)) continue;   // the money may already be on its way
    const n = lateFeeAdd(inv, part.id, 'auto'); if (n) { changed = true; autoLog(proj(inv.projectId), `Added a ${money(n)} late fee`, `${part.label} was due ${fmtD(part.due)} and is not paid`, 'money'); } } }
  return changed;
}
// Part of a payment came in: what is left keeps as much of the fee as it can hold, so the invoice still adds up and the fee can still be taken off.
function lateFeeSplit(part, rest) { if (part.feeOff) rest.feeOff = part.feeOff; const f = part.lateFee; if (!f) return; const on = Math.min(f.amount, rest.amount), left = r2(f.amount - on); rest.lateFee = Object.assign({}, f, { amount: on }); if (left > 0) part.lateFee = Object.assign({}, f, { amount: left }); else delete part.lateFee; }
/* ---------- refunds ----------
   Kept on the payment itself: part.refunds = [{ id, amount, at, how, ref, note }]. The payment stays paid, with what was given back beside it. */
const refunds = part => (part && part.paidAt ? r2((part.refunds || []).reduce((s, r) => s + (Number(r.amount) || 0), 0)) : 0);
const refundLeft = part => (part && part.paidAt ? r2(part.amount - refunds(part)) : 0);
function refundPart(invId, partId, amount, o = {}) {
  const inv = S.invoices.find(x => x.id === invId), part = inv && inv.schedule.find(x => x.id === partId), n = r2(Number(amount) || 0); if (!part || !part.paidAt) return 'That payment is not on this invoice.';
  if (o.ref && (part.refunds || []).some(r => r.ref === o.ref)) return '';   // the same refund told to us twice counts once
  if (!(n > 0)) return 'Type how much to give back.'; if (n > refundLeft(part) + 0.004) return `Only ${money(refundLeft(part))} of this payment is left to give back.`;
  const p = proj(inv.projectId); (part.refunds = part.refunds || []).push({ id: uid('rf'), amount: n, at: o.ts || nowISO(), how: String(o.how || '').slice(0, 60), ref: String(o.ref || '').slice(0, 80), note: String(o.note || '').slice(0, 200) });
  if (p) { log(p, 'payment', `Refunded ${money(n)}${refundLeft(part) > 0.004 ? ` of ${money(part.amount)}` : ''} for ${part.label}${o.how ? ' (' + o.how + ')' : ''}${o.note ? ': ' + o.note : ''}`); emit('payment.refunded', p, { invoice: inv.number, payment: part.label, amount: n, reference: o.ref || '' }); } return '';
}
function invStatus(inv) {
  if (inv.status === 'draft') return 'draft';
  const t = invTotals(inv);
  if (t.refunded > 0.004 && t.paid <= 0.004 && (!inv.schedule.some(x => !x.paidAt) || (proj(inv.projectId) || {}).status === 'lost')) return 'refunded';
  if (t.total > 0 && t.balance <= 0.004) return 'paid';
  if (!awayInv(proj(inv.projectId), inv) && inv.schedule.some(x => !x.paidAt && x.due && x.due < today())) return 'overdue';
  if (t.paid > 0) return 'partial';
  return inv.viewedAt ? 'viewed' : 'sent';
}
function dueFor(rule, p, base) { const d = dueRaw(rule, p, base); return d < base ? base : d; }
/* A long plan booked late: once any payment after the first has a date that has already gone by, every payment is spread evenly between the booking
   and the last due date, so none of them bunch up. When even the last date is past (the event is that close), they are all due now. */
function spreadDue(dates, base) {
  const o = dates.slice(), n = o.length; if (!n) return o; if (o[0] < base) o[0] = base; if (!o.slice(1).some(d => d < base)) return o;
  const span = o[n - 1] > o[0] ? dayDiff(o[n - 1], o[0]) : 0; return o.map((d, i) => (i ? addDays(o[0], Math.round(span * i / (n - 1))) : o[0]));
}
function dueRaw(rule, p, base) {
  if (rule.type === 'after_booking') return addDays(base, rule.days || 0);
  if (rule.type === 'months_after') return addMonths(base, rule.months || 0);   // the same day each month, for a plan that runs 6 or 12 months
  if (rule.type === 'before_event') { const d = p.eventDate ? addDays(p.eventDate, -(rule.days || 0)) : addDays(base, 30); return d; }
  if (rule.type === 'months_before') { const d = p.eventDate ? addMonths(p.eventDate, -(rule.months || 0)) : addDays(base, 30); return d; }
  if (rule.type === 'halfway') return p.eventDate && p.eventDate > base ? addDays(base, Math.round(dayDiff(p.eventDate, base) / 2)) : addDays(base, 30);   // the middle of the time between booking and the event
  if (rule.type === 'on_event') return p.eventDate || addDays(base, 30);
  return base;
}
function buildSchedule(total, plan, p, base = today()) {
  let left = total; const days = spreadDue(plan.parts.map((pt, i) => { const d = dueRaw(pt.rule, p, base); return i && d === base && pt.rule.type !== 'after_booking' ? addDays(base, -1) : d; }), base);
  return plan.parts.map((pt, i) => {
    const amt = i === plan.parts.length - 1 ? r2(left) : r2(total * pt.pct / 100); left = r2(left - amt);
    return { id: uid('pp'), label: pt.label, amount: amt, due: days[i], paidAt: null, method: '' };
  });
}
// A plan in one line. Up to four payments are listed; a longer one says how many and how much, so nothing looks cut off.
function planWords(t) { const l = (t.parts || []).map(y => [y.label, Math.round(y.pct * 10) / 10]); if (l.length <= 4) return l.map(y => `${y[0]} ${y[1]}%`).join(', '); const out = []; l.forEach((y, i) => { const o = out[out.length - 1]; if (o && Math.abs(o.p - y[1]) < 0.6 && i) o.n++; else out.push({ n: 1, p: y[1], l: y[0] }); }); return `${l.length} payments: ` + out.map(o => (o.n > 1 ? `${o.n} of ${o.p}%` : `${o.l} ${o.p}%`)).join(', then '); }
function nextInvNumber() { const n = (S.settings.invoiceSeq || 1000) + 1; S.settings.invoiceSeq = n; return 'INV-' + n; }
/* Money and leads from an old CRM do not always say when. Those are kept, and left out of every "this month" and "this year" number:
   guessing a date (above all today's) makes six years of income look like one good month. All time still counts them. */
const payDated = (inv, x) => !x.undated && !(inv.imp && x.label === 'Paid before import' && !x.dated);
// Every payment as one line: its day, amount and where it stands. Money received is what counts (see noCount above); money still owed is the full amount.
// The money chart and the yearly goal read this, here and on the server.
function moneyLines(bare) {
  const td = today(), now = nowISO(), out = []; S.invoices.forEach(inv => { if (inv.status === 'draft') return; const p = proj(inv.projectId);
    inv.schedule.forEach(x => { let a = Number(x.amount) || 0, c = 0; if (!a) return; let d, k; if (x.paidAt) { if (!payDated(inv, x)) return; d = dayOf(x.paidAt); k = 'paid'; c = partCut(inv, x); a = r2(a - c); (x.refunds || []).forEach(r => { const y = { d: dayOf(r.at), a: -r2(r.amount - partCut(inv, x, r.amount)), k: 'paid' }; out.push(bare ? y : Object.assign(y, { who: p ? p.name : '', t: 'Refund: ' + (x.label || ''), inv: inv.id })); }); } else { if (!p || p.status === 'lost' || !x.due) return; d = x.due; k = x.apWait && x.apWait > now ? 'wait' : d < td ? 'late' : 'next'; }
      if (!a) return; out.push(bare ? { d, a, k } : { d, a, k, c, who: p ? p.name : '', t: x.label || '', inv: inv.id }); }); }); return out; }
let IMPDAY = null;   // the day each import ran, for leads that came in before this was kept track of
function leadDated(p) {
  if (p.notLead) return false;
  if (p.books || p.undated) return false; if (!p.imp || p.dated) return true;
  const m = S.settings.meta, l = m.imports || (m.lastImport ? [m.lastImport] : []); if (!IMPDAY || IMPDAY.l !== l || IMPDAY.n !== l.length) { IMPDAY = { l, n: l.length, by: {} }; l.forEach(x => { IMPDAY.by[x.id] = x.at ? dayOf(x.at) : ''; }); }
  return !IMPDAY.by[p.imp] || dayOf(p.created) !== IMPDAY.by[p.imp];
}
// Someone by any email they use: their own, or one kept with them (a partner's, a second address).
const contactByEmail = e => { e = String(e || '').trim().toLowerCase(); return e ? S.contacts.find(x => x.email && x.email.toLowerCase() === e) || S.contacts.find(x => (x.also || []).includes(e)) : undefined; };
/* Who a booking or an application belongs to. One person can have more than one contact and more than one lead, so every contact with that
   email is looked at. openLead: their lead that is still open (not booked, not lost), the one with a call coming up first, then the newest.
   With a pipeline named, a lead that sits in another pipeline of its own is a different offer and is left alone, unless its call is why they are here. */
const contactsByEmail = e => { e = String(e || '').trim().toLowerCase(); return e ? S.contacts.filter(c => (c.email && c.email.toLowerCase() === e) || (c.also || []).includes(e)) : []; };
const leadOpen = p => p.status === 'active' && !p.bookedAt && stage(p.stage).kind === 'lead' && stage(p.stage).role !== 'lost';
const callAhead = p => S.appts.some(a => a.projectId === p.id && a.status !== 'cancelled' && !a.plain && a.start >= remindLimit(0));
const newestFirst = (x, y) => String(y.created || '').localeCompare(String(x.created || ''));
function openLead(email, o = {}) {
  const ids = new Set(contactsByEmail(email).map(c => c.id)); if (!ids.size) return null; const sent = p => S.formSends.some(s => s.projectId === p.id);
  return S.projects.filter(p => ids.has(p.contactId) && leadOpen(p) && (!o.pipe || !p.pipe || p.pipe === o.pipe || (callAhead(p) && !sent(p)))).sort((x, y) => callAhead(y) - callAhead(x) || newestFirst(x, y))[0] || null;
}
// For a booking: a sales call goes to the open lead, a call for clients to the client. Someone with neither gets null.
function leadForBooking(email, plain) {
  const ids = new Set(contactsByEmail(email).map(c => c.id)); if (!ids.size) return null; const mine = S.projects.filter(p => ids.has(p.contactId)).sort(newestFirst), live = mine.filter(p => p.status === 'active');
  return plain ? live.find(p => !leadOpen(p)) || live[0] || mine[0] || null : openLead(email) || live[0] || null;
}
/* An imported lead stays quiet (noAuto) so a move from another CRM never emails old leads. When that person applies or books by themselves they are a
   live lead again, so automation comes on from now. autoFrom: nothing that was already waiting before that moment starts anything. A lead the owner
   switched off by hand (autoOff) stays off. */
function wakeLead(p, why) { if (!p || !p.noAuto || !p.imp || p.autoOff) return false; delete p.noAuto; p.autoFrom = nowISO(); log(p, 'workflow', 'Automatic emails and workflows are on again: ' + why); return true; }
/* What Meta needs to recognise this visitor, kept with the lead so an event sent days later still carries it: address, browser, Meta's own two cookies,
   the page, and when they came from the ad. Only kept while Meta is connected, never sent to anybody else, and not kept for a browser that asks not to be followed. */
function webKeep(p, w) {
  if (!p || !w) return; const o = p.web || {}, s = (v, n) => String(v || '').slice(0, n), fbp = /^fb\.\d\.\d{10,14}\.\d{1,20}$/.test(w.fbp || '') ? w.fbp : o.fbp || '', now = Date.now(), at = Number(w.clk) > 16e11 && Number(w.clk) <= now + 6e4 ? Math.round(Number(w.clk)) : 0;
  const click = s(w.click || (p.tracking || {}).fbclid, 500).replace(/[^\w.-]/g, ''), fbc = /^fb\.\d\.\d{10,14}\.[\w.-]{8,500}$/.test(w.fbc || '') ? w.fbc : click ? `fb.1.${at || (o.click === click && o.clk) || now}.${click}` : o.fbc || '';
  p.web = { ip: s(w.ip, 64) || o.ip || '', ua: s(w.ua, 400) || o.ua || '', fbp, fbc, click: click || o.click || '', clk: at || (fbc ? Number(fbc.split('.')[2]) : 0) || 0, url: /^https?:\/\//i.test(w.url || '') ? s(w.url, 500) : o.url || '', at: nowISO() };
}
// Event types a booking can be, whichever scheduler it came from. A Calendly booking has only a name, so it is matched by the type's name or its name in Calendly.
const nameKey = v => String(v || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const typeNamed = (t, title) => { const k = nameKey(title); return !!k && [t.name].concat(String(t.calName || '').split(',')).some(n => nameKey(n) === k); };
const apptIs = (a, id) => (a.typeId ? a.typeId === id : (t => !!t && typeNamed(t, a.title))(((S.settings || {}).sessionTypes || []).find(t => t.id === id)));
// A plan can cost more or less than the listed price (adj: 5 is 5% more, -3 is 3% less). It is its own line on the invoice, so the client sees why.
function planLine(inv, plan) { const off = inv.items.some(i => i.planAdj && i.noCount); inv.items = inv.items.filter(i => !i.planAdj); const n = Number(plan && plan.adj) || 0; if (!n || inv.custom) return; const sub = inv.items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0), amt = r2(sub * n / 100); if (amt) inv.items.push({ desc: `${plan.name} (${n > 0 ? '+' : ''}${n}%)`, qty: 1, price: amt, planAdj: true, ...(off ? { noCount: true } : {}) }); }
// What each copy of a repeating invoice comes to.
const recurTotal = inv => (inv.recur && inv.recur.items ? r2(inv.recur.items.reduce((n, x) => n + x.qty * x.price, 0) * (1 + (Number(inv.taxRate) || 0) / 100)) : invBase(inv));
// What the items come to, without any late fee.
const invBase = inv => { const t = invTotals(inv); return r2(t.total - t.fees); };
function newInvoice(p, d = {}) {
  const plan = S.planTpls.find(x => x.id === d.planTplId) || S.planTpls[0];
  const inv = { id: uid('i'), number: nextInvNumber(), projectId: p.id, title: d.title || 'Invoice', items: d.items || [], discount: d.discount || null, taxRate: d.taxRate != null ? d.taxRate : S.settings.taxRate, planTplId: plan.id, schedule: [], status: 'draft', autopay: false, notes: d.notes || '', created: d.ts || nowISO(), sentAt: null, viewedAt: null, payLink: '' };
  planLine(inv, plan); inv.schedule = buildSchedule(invTotals(inv).total, plan, p, dayOf(d.ts || nowISO()));
  S.invoices.push(inv); return inv;
}
function rebuildSchedule(inv) {
  if (inv.custom) return false;   // the owner typed these amounts and dates; they are never rebuilt from a template
  if (inv.schedule.some(x => x.paidAt)) return false; if (inv.dates) { const was = inv.schedule, pl = S.planTpls.find(x => x.id === inv.planTplId) || S.planTpls[0]; if (pl.parts.length === was.length) { planLine(inv, pl); inv.schedule = buildSchedule(invBase(inv), pl, proj(inv.projectId), today()).map((x, i) => Object.assign(x, { due: was[i].due })); return true; } delete inv.dates; }   // dates changed by hand stay
  const plan = S.planTpls.find(x => x.id === inv.planTplId) || S.planTpls[0];
  planLine(inv, plan); inv.schedule = buildSchedule(invBase(inv), plan, proj(inv.projectId), today()); return true;
}
// A custom payment plan: how far the payments are from the invoice total, and putting that difference on the last open payment.
const planGap = inv => r2(invTotals(inv).total - inv.schedule.reduce((n, x) => n + x.amount, 0));
function planFit(inv) { let gap = planGap(inv); const open = inv.schedule.filter(x => !x.paidAt); if (!gap) return; if (!open.length) { if (gap > 0) inv.schedule.push({ id: uid('pp'), label: 'Balance', amount: gap, due: today(), paidAt: null, method: '' }); return; } for (let i = open.length - 1; i >= 0 && gap; i--) { const x = open[i], to = Math.max(0, r2(x.amount + gap)); gap = r2(gap - (to - x.amount)); x.amount = to; } }
function sendInvoice(inv, opt = {}) {
  const p = proj(inv.projectId); inv.status = 'sent'; inv.sentAt = opt.ts || nowISO(); delete inv.quiet; inv.schedule.forEach(x => { delete x.hush; });
  log(p, 'invoice', `Invoice ${inv.number} ${opt.word || 'sent'} (${money(invTotals(inv).total)})`, opt.ts);
}
/* ---------- tips ----------
   settings.payments.tips switches them on; settings.payments.tip holds how: when (any of TIP_WHEN), days, mode ("card" through Stripe,
   or "words": one sentence, such as a Venmo name), words, picks (the amounts offered). A project can differ: tipAsk "on" or "off".
   A tip is always a choice made at that moment. It is never part of automatic payments. */
const TIP_WHEN = [['booking', 'At booking, with the first payment'], ['every', 'With every payment'], ['last', 'With the last payment'], ['before', 'Before the event'], ['day', 'On the day of the event'], ['after', 'After the event']];
const tipMin = () => curSize(), tipMax = () => 5000 * curSize(), tipFits = n => n >= tipMin() && n <= tipMax(), tipPicks = () => [50, 100, 200].map(n => n * curSize()), tipSay = () => 'Enter a tip between ' + money(tipMin()) + ' and ' + money(tipMax()) + '.';
function tipCfg() {
  const x = (S.settings.payments || {}).tip || {}, when = (Array.isArray(x.when) ? x.when : ['day', 'after']).filter(k => TIP_WHEN.some(w => w[0] === k)), picks = (Array.isArray(x.picks) ? x.picks : []).map(Number).filter(tipFits).slice(0, 4);
  return { on: !!(S.settings.payments || {}).tips, mode: x.mode === 'words' ? 'words' : 'card', when, days: Math.min(365, Math.max(1, Math.round(Number(x.days)) || 7)), words: String(x.words || '').slice(0, 400), title: String(x.title || '').slice(0, 80), picks: picks.length ? picks : tipPicks() };
}
// Is the tip offered on its own right now? (`part`: is it offered beside this payment?)
function tipNow(p, inv, part) {
  const c = tipCfg(); if (!p || !c.on || p.tipAsk === 'off' || p.status === 'lost' || (c.mode === 'words' && !c.words.trim())) return false; if (p.tipAsk === 'on') return true;
  const td = today(), d = p.eventDate || '', left = d ? (evOn(p, td) ? 0 : dayDiff(d, td)) : null, has = k => c.when.includes(k), invs = S.invoices.filter(i => i.projectId === p.id && i.status !== 'draft'), all = invs.flatMap(i => i.schedule || []), due = all.filter(x => !x.paidAt), paid = all.filter(x => x.paidAt);
  if (left != null && ((has('before') && left > 0 && left <= c.days) || (has('day') && left === 0) || (has('after') && left < 0))) return true;
  if (part) return has('every') || (has('booking') && !paid.length) || (has('last') && due.length === 1 && due[0].id === part.id);
  // On its own, a payment's tip stays open for two weeks after that payment, for people who pay automatically or thought of it later.
  const lately = x => !!x && !!x.paidAt && Date.now() - new Date(x.paidAt).getTime() < 14 * 864e5 && !x.undated;
  return (has('every') && paid.some(lately)) || (has('booking') && paid.length === 1 && lately(paid[0])) || (has('last') && !!all.length && !due.length && paid.some(lately));
}
/* ---------- emails Elevate can send a client by itself ----------
   Nobody is emailed unless the studio sends it by hand, a workflow they switched on sends it, or one of these is switched on (Workflows, "Emails Elevate
   can send for you"). settings.mails holds the switches; payment reminders keep theirs in settings.reminders.on. mailStart runs once per studio. */
const AUTO_MAILS = [
  ['receipt', 'Payment receipt', 'When a payment comes in, by card or recorded by you.', 'receipt'],
  ['remind', 'Payment reminders', 'Before a payment is due, and when it is late.', 'reminder'],
  ['failed', 'Automatic payment did not go through', 'When the card a client saved is declined. You get a task either way.', 'autopayfail'],
  ['booking', 'Booking confirmation', 'When someone books or moves a time. It has the call link and a link to change it.', 'appt'],
  ['bookRemind', 'Booking reminder', 'Before a call or session.', 'apptRemind'],
  ['order', 'Gallery order confirmation', 'When someone buys from a gallery. It has the link to their downloads.', ''],
  ['cart', 'Gallery cart reminder', 'One email, a day after someone leaves things in their cart.', '']
];
// Booking is open once the owner has saved their hours. Whoever books then needs the confirmation: it has the link to the call.
const bookOpen = () => (S.settings.availability || {}).hoursSet !== false;
function mailStart() {
  const st = S.settings, r = st.reminders || (st.reminders = { on: false, before: 3, after: 1 }), booked = bookOpen();
  // An account from before this: what a client needs to reach their call or their downloads stays on where it is in use. Emails about money start off,
  // except reminders whose days the owner chose themselves (reminders.from).
  if (!r.from) r.on = false;
  return { receipt: false, failed: false, booking: booked, bookRemind: booked, order: !!(st.store || {}).on, cart: false, v: 2, was: S.projects.length ? 1 : 0 };
}
function mailCfg() {
  const c = S.settings.mails || (S.settings.mails = mailStart());
  if (!c.v) { c.v = 2; if (bookOpen()) c.booking = c.bookRemind = true; }   // the first hour of 3.14.0 left these off for an open booking page nobody had used yet
  return c;
}
const mailHrs = () => { const h = (S.settings.availability || {}).remindHrs; return Number(h == null ? 24 : h) || 0; };
function mailOn(k) { const c = mailCfg(); return k === 'remind' ? !!(S.settings.reminders || {}).on : k === 'bookRemind' ? !!c.bookRemind && mailHrs() > 0 : k === 'cart' ? !!c.cart && (S.settings.store || {}).nudge !== false : !!c[k]; }
function mailSet(k, on) {
  const c = mailCfg(); if (k === 'remind') { const r = S.settings.reminders; r.on = !!on; if (on) { r.from = today(); if (!Array.isArray(r.late)) r.late = [r.after || 1]; } return; }   // switched on today: nothing from before today goes out in a burst
  c[k] = !!on; if (k === 'bookRemind' && on && !mailHrs()) S.settings.availability.remindHrs = 24; if (k === 'cart' && on && S.settings.store) S.settings.store.nudge = true;
}
// The receipt for one payment, or for one amount that covered several.
function receiptMail(p, amount, label, note) { const tpl = S.emailTpls.find(t => t.key === 'receipt') || { subject: 'Receipt for {{payment.amount}}', body: 'Hi {{client.firstName}},\n\nThank you. I received {{payment.amount}} for {{payment.label}}.\n\nYou can see everything here: {{portal.link}}\n\n{{studio.owner}}' }, x = { 'payment.amount': money(amount) + (note || ''), 'payment.label': label }; return { files: tpl.files, subject: fill(tpl.subject, p, x), body: fill(tpl.body, p, x) }; }
// A payment written down starts workflows once. Marked unpaid and recorded again, it does not start them a second time.
const payFlows = p => S.workflows.filter(w => w.active && (w.trigger.type === 'payment_received' || (w.trigger.type === 'stage_entered' && !p.bookedAt && stageHit(w.trigger.stageId, pipeStageFor(p, 'booked'), p.stage))));
/* opt.receipt: true or false says it for this payment; left out, the switch decides. opt.flows false: starts no workflow and tells no other app.
   opt.hand: written down by the studio. An invoice that was still a draft is then marked quiet: it counts as open, but no reminder goes out
   for it until it is really sent. opt.total and opt.labels: the whole amount when one payment covers several. */
function payPart(inv, partId, opt = {}) {
  const part = inv.schedule.find(x => x.id === partId); if (!part || part.paidAt) return;
  const p = proj(inv.projectId);
  part.paidAt = opt.ts || nowISO(); part.method = opt.method || 'Card (test mode)'; part.ref = opt.ref || '';
  // Someone other than the client can pay (see "other people paying"). Whoever started this payment is kept with it.
  if (opt.paidBy || part.payBy) part.paidBy = String(opt.paidBy || part.payBy).slice(0, 120); delete part.payBy;
  delete part.hush; if (inv.status === 'draft') { inv.status = 'sent'; if (opt.hand) inv.quiet = true; }
  log(p, 'payment', `Payment received: ${money(part.amount)} for ${part.label} (${part.method})${part.paidBy ? ', paid by ' + part.paidBy : ''}`, opt.ts);
  if (!opt.silent) {
    const flows = opt.flows !== false && !part.flowed, sum = opt.total || part.amount, label = opt.labels || part.label, pay = { amount: money(sum) + (opt.total ? '' : feeSay(part)), label };
    if (opt.receipt == null ? mailOn('receipt') && !(opt.hand && quietImp(p)) : opt.receipt) { const m = receiptMail(p, sum, label, opt.total ? '' : feeSay(part)); sendEmail(p, m, { auto: true, why: opt.hand ? 'You asked for a receipt when you recorded a payment' : 'A payment came in, and receipts are switched on' }); }
    if (flows) emit('payment.received', p, { invoice: inv.number, payment: part.label, amount: part.amount, method: part.method, reference: part.ref, balance: invTotals(inv).balance });
    // Booked by a payment that should start nothing: they still move to the booked stage, quietly.
    const was = p.noAuto; if (!flows) p.noAuto = true; try { advance(p, 'booked'); } finally { if (was === undefined) delete p.noAuto; else p.noAuto = was; }
    if (flows) { part.flowed = nowISO(); trigger('payment_received', p, { pay, first: S.invoices.filter(i => i.projectId === p.id).flatMap(i => i.schedule || []).filter(x => x.paidAt).length === 1 }); }
  }
}
function unpayPart(inv, partId) { const part = inv.schedule.find(x => x.id === partId); if (!part) return; log(proj(inv.projectId), 'payment', `Payment of ${money(part.amount)} marked unpaid`); delete part.refunds; part.paidAt = null; part.method = ''; if (part.due && part.due <= today()) part.hush = true; }   // hush: put back by hand on an old date, so no late email goes out until it gets a new date or the invoice is sent again

/* ---------- designed documents (public/js/docdesign.js) ----------
   What a design is drawn from: the words that fill themselves in, the packages on offer, and where its buttons lead. `doc` is a proposal or a
   contract; without one (a guide, a brochure, or a design being made) the client's words are samples and only the builder may show them. */
const docDesignOf = doc => (doc && doc.dz ? (S.settings.docDesigns || []).find(x => x.id === doc.dz) || null : null);
// The design a client's page wears: one made for them, else the studio's own for everyone. '-' is the simple page on purpose.
const portalDesign = p => { const id = (p && p.portalDz) || (S.settings.docDefault || {}).portal || ''; return !id || id === '-' ? null : (S.settings.docDesigns || []).find(x => x.id === id && x.kind === 'portal') || null; };
const daysSay = p => { const n = p && p.eventDate ? (evOn(p, today()) ? 0 : dayDiff(p.eventDate, today())) : null; return n == null || n < 0 ? '' : n === 0 ? 'Today!' : n + (n === 1 ? ' day to go' : ' days to go'); };
const moneySign = () => money(0).replace(/[\d.,]+/g, '') || '$';
function docCtx(kind, doc) {
  const st = S.settings.studio, p = doc ? proj(doc.projectId) : null, c = p ? contactOf(p) : null, wed = st.kind !== 'other', loose = kind === 'guide' || kind === 'brochure';
  const ids = doc && doc.packageIds, list = kind === 'contract' || (doc && doc.final) ? [] : (ids ? ids.map(id => pkg(id)).filter(Boolean) : S.packages.slice(0, loose ? 12 : 3)), adds = kind === 'contract' || (doc && doc.final) ? [] : (doc && doc.addonIds ? doc.addonIds.map(id => S.addons.find(a => a.id === id)).filter(Boolean) : S.addons.filter(a => a.name).slice(0, 20));
  const low = S.packages.map(k => Number(k.price)).filter(n => n > 0).sort((a, b) => a - b)[0], W = c ? { first: first(c.name), second: first(c.partnerName), name: coupleName(c) || p.name, date: p.eventDate ? evLong(p) : '', venue: p.venue || '', countdown: daysSay(p) } : loose ? {} : wed ? { first: 'Ava', second: 'Ryan', name: 'Ava & Ryan', date: 'October 9, 2027', venue: 'Ridgeline Farm', countdown: '142 days to go' } : { first: 'Jordan', second: '', name: 'Jordan Lee', date: fmtLong(today()), venue: '' };
  const site = String(st.website || '').replace(/^https?:\/\//i, '').replace(/\/+$/, ''), f = S.forms.find(x => x.token && x.kind !== 'questionnaire'), base = typeof PORTAL_BASE === 'string' ? PORTAL_BASE : '', mail = /^[^\s@"'<>]+@[^\s@"'<>]+$/.test(st.email || '') ? 'mailto:' + st.email : '', hash = { '#dd-email': mail || 'none', '#dd-form': f ? base + '/f/' + f.token : mail || 'none', '#dd-book': typeof STUDIO_SLUG === 'string' && STUDIO_SLUG ? base + '/book/' + STUDIO_SLUG : mail || 'none' };
  return { kind, hash, words: Object.assign({ first: '', second: '', name: '', date: '', venue: '', countdown: '', studio: st.name || '', owner: st.owner || '', email: st.email || '', phone: st.phone || '', website: site, year: today().slice(0, 4), from: low ? money(low) : '' }, W, { initials: [W.first, W.second].filter(Boolean).map(x => x[0].toUpperCase()).join(' & ') || String(st.name || '').trim().charAt(0).toUpperCase() }),
    packs: list.map(k => ({ id: k.id, name: k.name, desc: pkgLines(k).join('\n'), own: !!(k.own || /\n/.test(k.desc || '')), price: Number(k.price) ? pkgMoney(k) : '', n: Number(k.price) || 0 })), adds: adds.map(a => ({ id: a.id, name: a.name, price: money(a.price), n: Number(a.price) || 0 })), plans: loose ? S.planTpls.map(t => ({ id: t.id, name: t.name, adj: Number(t.adj) || 0, parts: (t.parts || []).length > 4 ? planWords(t) : (t.parts || []).map(x => `${Math.round(x.pct * 10) / 10}% ${String(x.label || '').toLowerCase()}`).join(', ') })) : [], cur: moneySign(), tax: Number(S.settings.taxRate) || 0 };
}
// The design's colors and fonts, for the steps around it (extras, signature, payment).
const docStyle = x => { const s = (x && (x.live || x.site)) || {}, l = s.pal || {}, hex = v => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : ''); return { bg: hex(l.bg), card: hex(l.bg) && hex(l.panel) ? (l.panel) : '', ink: hex(l.ink), accent: hex(l.accent), headFont: (s.fonts || {}).head || '', bodyFont: (s.fonts || {}).body || '', width: 'medium', radius: 10, slugs: (Array.isArray(s.pages) ? s.pages : []).slice(0, 30).map((p, i) => [i ? String(p.slug || 'page-' + i) : '', String(p.title || '').slice(0, 60)]) }; };

/* ---------- contracts ---------- */
// Both people sign unless the template, the proposal or the contract says only the main client does.
function contractSigners(p, who) { const c = contactOf(p), g = /^g:/.test(who || '') ? fullGuests(p).find(x => x.id === who.slice(2)) : null; if (g) return [{ id: uid('sg'), name: g.name, sig: null, role: 'other' }]; const l = [{ id: uid('sg'), name: c.name || 'Client', sig: null, role: 'client' }]; if (who !== 'one' && c.partnerName) l.push({ id: uid('sg'), name: c.partnerName, sig: null, role: 'partner' }); return l; }
/* Blanks: a studio's own fields in one contract, written {{my.ID}}. Each says who fills it in (who: studio, client, or other: one more person who signs),
   whether it must be filled (req), whether the client can change what is already there (ro), and a hint (ph). Typed once, it shows in every spot.
   auto: what it starts with. 'package', 'price' and 'plan', or 'f:' and the name of any detail Elevate fills in ('f:partner.email'). */
const usedBlanks = c => (c.blanks || []).filter(b => String(c.bodyFinal || c.body || '').includes('{{my.' + b.id + '}}'));
const blankOpen = b => b.who === 'client' || b.who === 'other' || !b.ro;   // someone who signs may type in this one
const blankVal = v => String(v == null ? '' : v).replace(/[\x00-\x1f{}]+/g, ' ').trim().slice(0, 500);
const blankFill = (text, c, only) => String(text || '').replace(/\{\{my\.(\w+)\}\}/g, (m, id) => { const b = (c.blanks || []).find(x => x.id === id); return b && only(b) ? blankVal((c.vals || {})[id]) || (b.req ? m : '') : m; });
// Which signer fills a blank in. "The other person" needs one: on a contract without anyone else it is the client's.
const isOther = g => !!g && (g.role === 'other' || !!g.py);
const blankSide = (b, c) => (b.who === 'other' && (signersOf(c) || []).some(isOther) ? 'other' : 'client');
/* The blanks this signer fills in, right before signing. The first of the clients to sign fills in the clients' ones; the other person fills in their own,
   on their own turn. Once that side has signed, its words are fixed. */
const blanksFor = (c, g) => { const side = isOther(g) && usedBlanks(c).some(b => b.who === 'other') ? 'other' : 'client'; return usedBlanks(c).filter(b => blankOpen(b) && blankSide(b, c) === side); };
// The studio's own blanks that are still empty on a document that already went out. Nobody can sign until they are filled.
const blankHoles = c => usedBlanks(c).filter(b => b.req && !blankOpen(b) && !blankVal((c.vals || {})[b.id])).map(b => b.name);
/* The other person signs words that are finished. While the clients can still type in the document, the other person waits, and their link is
   emailed to them the moment the clients' part is fixed (signContract). Nobody ever signs a text that changes afterwards. */
const otherWaits = c => !!c && !c.clientSig && usedBlanks(c).some(b => blankOpen(b) && blankSide(b, c) === 'client') && (signersOf(c) || []).some(isOther) && (signersOf(c) || []).some(g => !isOther(g) && !g.sig);
// The person on a document who is not one of the clients: its extra signer, or the one a third-party document is for.
function otherOf(c, p) { const g = c && (signersOf(c) || []).find(isOther), py = c && payerOf(p, g ? g.py : c.payerId); return g || py ? { name: (g || py).name, email: (py || {}).email || '', relation: (py || {}).relation || '' } : null; }
// A blank about that person ("Payor's full name", "Relationship to clients"), told from its name.
const aboutOther = b => /\b(pay[eo]r|third.?party|guarantor)\b/i.test(b.name || '');
const otherWhat = b => { const n = String(b.name || '').toLowerCase(); return /^(their |payor'?s? |payer'?s? )?relation(ship)?\b/.test(n) ? 'relation' : b.who !== 'other' && !aboutOther(b) ? '' : /e-?mail/.test(n) ? 'email' : /\bname\b/.test(n) && !/business|company|venue|event/.test(n) ? 'name' : ''; };
// What still stops a contract from being sent: the studio's own required blanks, and payment details with no invoice behind them.
const BLANK_AUTO = [['', 'I type it each time'], ['package', 'The offer they chose'], ['price', 'Its price'], ['plan', 'How they pay']];
// A detail as it is right now, or nothing when Elevate does not know it (never a stand-in such as "your venue").
const FIELD_GAPS = ['your venue', 'your package', 'your booking', 'to be confirmed', 'to be set', 'a time to be set', 'a date to be set', 'no payments due', 'See invoice', 'Details to follow', 'none'];
const fieldNow = (k, p, invs) => { const v = String(fill('{{' + k + '}}', p, { __invs: invs || docInvs(p) }) || '').trim(); return FIELD_GAPS.includes(v) || /^\{\{|^\[your |^\[booking/.test(v) ? '' : v; };
// What a client's blank is asking for, from what it starts with or else its name, so it can start filled in and be kept on the client afterwards.
function blankKey(b) {
  if (/^f:/.test(b.auto || '')) return b.auto.slice(2); if (b.auto || (b.who !== 'client' && b.who !== 'other')) return ''; const n = String(b.name || '').toLowerCase(), who = /partner|spouse|second client|client 2|fianc/.test(n) ? 'partner' : 'client';
  if (/e-?mail/.test(n)) return who + '.email'; if (/venue|ceremony|reception|event|website/.test(n)) return ''; if (who === 'client' && /phone|cell|mobile/.test(n)) return 'client.phone'; if (who === 'client' && /\baddress\b/.test(n)) return 'client.address'; if (/^(their |full |legal |partner'?s? |client'?s? |second )*name$/.test(n)) return who + '.name'; return '';
}
function blankAuto(b, p, inv, c) { const invs = inv ? [inv] : c ? docInvs(p, c) : null; inv = inv || (c && contractPr(c) ? invs[0] : S.invoices.filter(i => i.projectId === p.id && !i.recurFrom).pop()); const k = pkg(p.packageId), m = inv ? Number(inv.monthly) || 0 : pkgMonthly(k);
  { const o = otherOf(c, p), w = /^f:/.test(b.auto || '') && b.who !== 'other' ? '' : otherWhat(b); if (o && w) return o[w]; if ((o && b.who === 'other') || (!b.auto && aboutOther(b))) return ''; }   // never the clients' own details for somebody else
  { const f = blankKey(b); if (f) return blankVal(fieldNow(f, p, invs)); }
  if (b.auto === 'package') return k ? k.name : ''; if (b.auto === 'price') return inv ? money(invTotals(inv).total) + (m ? `, then ${money(m)} a month` : '') : k ? pkgMoney(k) : '';
  if (b.auto === 'plan') { const t = inv && S.planTpls.find(x => x.id === inv.planTplId); return m ? 'First payment, then monthly' : t ? t.name : S.planTpls.length === 1 ? S.planTpls[0].name : ''; } return ''; }
// A blank as it stands: what was typed, or what it starts with.
const blankNow = (b, c, p) => blankVal((c.vals || {})[b.id]) || blankVal(blankAuto(b, p, null, c));
/* What the client typed is kept on their record when it was empty there (a partner's email, a mailing address), so it is never asked for twice. */
function blankKeep(b, v, p) { const c = contactOf(p), k = blankKey(b), at = { 'partner.email': 'partnerEmail', 'client.address': 'address', 'client.phone': 'phone', 'partner.name': 'partnerName' }[k]; if (!v || !at || !c.id || c[at] || b.who !== 'client' || aboutOther(b)) return; if (k === 'partner.email' && (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) || (c.also || []).length)) return; c[at] = v.slice(0, 200); }
// What still stops a contract from being sent: the studio's own required blanks, here and in every document that goes out with it, and payment details with no invoice behind them.
function contractMissing(c) {
  const t = c.body || '', p = proj(c.projectId), l = usedBlanks(Object.assign({}, c, { bodyFinal: '' })).filter(b => b.req && (b.who !== 'client' && b.who !== 'other') && !blankNow(b, c, p)).map(b => b.name);
  if (/\{\{\s*(payment\.(\d|final)|retainer\.)/.test(t) && !docInvs(p, c).length) l.push('an invoice for this client, so the payment amounts and dates can fill in');
  if (!c.kind) extrasOf(c).concat(thirdOf(c)).filter(x => x.status === 'draft').forEach(x => contractMissing(x).forEach(n => l.push(`${n} (in "${x.title}")`))); return l;
}
/* An offer can have its own contract (contractTplId on the package). A proposal set to '__offer' uses the one that goes with what the client picks. */
const offerTpl = id => { const k = pkg(id), t = k && k.contractTplId && S.contractTpls.find(x => x.id === k.contractTplId); return t || null; }, offerTpls = () => S.packages.some(k => offerTpl(k.id));
// The contract a new proposal starts with: the one the studio chose under Templates, else the first.
const defaultTpl = () => S.contractTpls.find(t => t.id === (S.settings.docDefault || {}).contractTpl) || S.contractTpls[0] || null;
const tplChoices = () => (offerTpls() ? [['__offer', 'The one that goes with the offer they pick']] : []).concat(S.contractTpls.map(t => [t.id, t.name]));
function newContract(p, tplId, opt = {}) {
  if (tplId === '__offer') tplId = (offerTpl(p.packageId) || S.contractTpls[0] || {}).id || '__blank';
  const tpl = tplId === '__blank' ? { name: 'Contract', body: '' } : S.contractTpls.find(t => t.id === tplId) || S.contractTpls[0];
  const c = { id: uid('k'), projectId: p.id, title: tpl.name, body: tpl.body, bodyFinal: '', status: 'draft', signers: contractSigners(p, opt.signWho || tpl.signWho), clientSig: null, studioSig: null, hash: '', audit: [{ ts: opt.ts || nowISO(), event: tplId === '__blank' ? 'Created blank' : 'Created from template "' + tpl.name + '"' }], created: opt.ts || nowISO() };
  if ((tpl.blanks || []).length) { c.blanks = clone(tpl.blanks); c.vals = Object.assign({}, opt.vals); c.blanks.forEach(b => { if (b.auto && !/^f:/.test(b.auto) && !blankVal(c.vals[b.id])) { const v = blankVal(blankAuto(b, p, opt.inv)); if (v) c.vals[b.id] = v; } }); }
  const dz = tpl.dz || (S.settings.docDefault || {}).contract; if (dz && (S.settings.docDesigns || []).some(x => x.id === dz)) c.dz = dz;
  S.contracts.push(c); return c;
}
function sendContract(c, opt = {}) {
  const p = proj(c.projectId);
  if (!c.kind) extrasOf(c).forEach(x => { if (x.status === 'draft') { sendContract(x, opt); if (x.who === 'studio') { x.studioSig = { name: S.settings.studio.owner, mode: 'typed', ts: nowISO() }; x.status = 'countersigned'; x.audit.push({ ts: nowISO(), event: 'Signed by ' + S.settings.studio.owner }); } } });
  if (!opt.ts && !c.kind) trigger('contract_sent', p);
  // Details that fill in by themselves are read at this moment, so a date or a price that changed since the draft is the new one.
  if ((c.blanks || []).length) { c.vals = Object.assign({}, c.vals); usedBlanks(Object.assign({}, c, { bodyFinal: '' })).forEach(b => { if (!blankVal(c.vals[b.id])) { const v = blankVal(blankAuto(b, p, null, c)); if (v) c.vals[b.id] = v; } }); }
  c.bodyFinal = blankFill(fill(c.body, p, { __invs: docInvs(p, c) }), c, b => !blankOpen(b)); c.status = 'sent'; c.sentAt = opt.ts || nowISO();
  if (c.otherId && !opt.ts) { delete c.mailId; if (!otherWaits(c)) mailOther(c); }
  const py = c.payerId ? payerOf(p, c.payerId) : null;
  c.audit.push({ ts: c.sentAt, event: (opt.word === 'shared by link' ? 'Link shared with ' : opt.word === 'marked as sent' ? 'Marked as sent to ' : 'Sent to ') + (py ? py.email || py.name : opt.to || contactOf(p).email || 'client') });
  log(p, 'contract', `${DOC_KIND[c.kind] || 'Contract'} ${opt.word || 'sent'}: ${c.title}`, opt.ts);
  PENDING.push(sha256(c.bodyFinal).then(h => { if (h) { c.hash = h; save(); } })); if (PENDING.length > 50) PENDING.splice(0, 25);
}
function signContract(c, sig, opt = {}) {
  const p = proj(c.projectId), ts = opt.ts || nowISO();
  const made = { name: sig.name, mode: sig.mode, strokes: sig.strokes || null, ts, agent: opt.silent ? 'Sample data' : String(opt.agent || (typeof navigator !== 'undefined' ? navigator.userAgent : '') || '').slice(0, 160) };
  // A contract can need several people. Each signs in their own name; it only counts as signed once everyone has.
  const list = signersOf(c);
  const who = list ? list.find(s => s.id === sig.signerId && !s.sig) || list.find(s => !s.sig) : null; if (list && !who) return;
  // What this person typed in the blanks goes into the words before their side's first signature, and is fixed from then on.
  const held = !!c.otherId && otherWaits(c), typed = blanksFor(c, who);
  if (typed.length) { c.vals = Object.assign({}, c.vals); typed.forEach(b => { if (opt.fills && opt.fills[b.id] != null) c.vals[b.id] = blankVal(opt.fills[b.id]); if (!opt.silent) blankKeep(b, blankVal(c.vals[b.id]), p); }); c.bodyFinal = blankFill(c.bodyFinal, c, b => typed.includes(b)); typed.forEach(b => { c.bodyFinal = c.bodyFinal.split('{{my.' + b.id + '}}').join(''); }); c.audit.push({ ts, event: `Filled in by ${sig.name}: ${typed.map(b => b.name).join(', ')}` }); }
  if (who) { who.sig = made; const mine = spotsFor(c, who.id); if (mine.length) made.spots = Object.fromEntries(mine.map(i => [i, ts])); }
  if (held && !opt.silent && !otherWaits(c)) { const y = payerOf(p, c.otherId), m = mailOther(c); if (y) log(p, 'contract', m ? `${c.title}: emailed to ${y.name} to sign` : `${c.title}: ${y.name} can sign now. Copy their link under Someone else paying.`, ts); }
  if (!list || !list.some(s => !s.sig)) c.bodyFinal = String(c.bodyFinal || '').replace(/\{\{my\.\w+\}\}/g, '');
  if (typed.length) PENDING.push(sha256(c.bodyFinal).then(h => { if (h) { c.hash = h; save(); } }));
  c.audit.push({ ts, event: `Signed by ${sig.name} (${sig.mode === 'drawn' ? 'drawn signature' : 'typed signature'})${opt.ip ? ' from IP ' + opt.ip : ''}${opt.link ? ', on ' + opt.link + "'s own link" : ''}` });
  log(p, 'contract', `${DOC_KIND[c.kind] || 'Contract'} signed by ${sig.name}`, ts);
  const settle = () => { const main = c.kind === 'extra' ? S.contracts.find(x => x.id === c.parentId) : c.kind ? null : c, pr = main && S.proposals.find(x => x.contractId === main.id); if (pr && bundleDone(main)) acceptProposal(pr, { ts: opt.silent ? ts : '' }); };   // a proposal is accepted when its agreement is signed, not before
  if (list && list.some(s => !s.sig)) return settle();
  c.clientSig = list ? list[0].sig : made; c.status = 'signed';
  if (S.settings.autoCountersign) countersign(c, { ts });
  settle();
  // A change to a contract, or an agreement with someone else who is paying, is signed the same way but is not a booking:
  // it does not move the project to a new stage or start the "contract signed" workflows again.
  if (!opt.silent && c.kind) emit('contract.signed', p, { contract: c.title, signed_by: sig.name, kind: c.kind });
  else if (!opt.silent) { emit('contract.signed', p, { contract: c.title, signed_by: sig.name }); advance(p, 'signed'); trigger('contract_signed', p); }
}
/* Changes to a signed contract, and agreements with other people who pay.
   Both are contracts with a `kind`, so sending, signing, the audit trail and the fingerprint work exactly as for any contract.
   - amendment / addendum: `parentId` is the signed contract it changes or adds to. The original is never edited.
   - payer: `payerId` is a person in the project's `payers` list. Only that person signs, through their own link, which shows
     them this agreement and the invoices and nothing else about the couple.
   The starting words are plain and editable. They are a starting point, not legal advice. */
const DOC_KIND = { extra: 'Document', amendment: 'Amendment', addendum: 'Addendum', payer: 'Payment agreement' };
/* Email between the studio and somebody else who pays or signs is not the clients' business, and it holds that person's private link: whoever opens it
   can sign as them. It never shows on the clients' own page. (py: written for that person. The rest finds the ones sent before it was marked.) */
function notTheirs(m, p) {
  if (m.py) return true; if (m.by) return false; const l = ((p && p.payers) || []).concat((p && p.guests) || []); if (!l.length) return false; const c = contactOf(p), low = v => String(v || '').trim().toLowerCase(), own = [c.email, c.partnerEmail].concat(c.also || []).map(low), at = low(m.dir === 'in' ? m.from : m.to), text = String(m.body || '') + String(m.html || '');
  return l.some(y => (y.token && text.includes(y.token)) || (y.email && low(y.email) === at && !own.includes(at)));
}
const payerOf = (p, id) => ((p && p.payers) || []).find(x => x.id === id) || null;
/* People with access to a client's page (p.guests): a link of their own that shows only what is ticked (sees: plan, money). They are not payers and not
   signers, so nothing that looks for either ever finds them.
   'all' is full access: a second main client (the person at a company who signs and pays). Their link is their own, and the server treats it as the client's
   (projectByToken in ctx-extra.js): they see it all, sign, pay, write and answer. Taking them off closes their link and leaves the client's alone. */
const GUEST_MAX = 12, GUEST_SEES = [['plan', 'schedule and files'], ['money', 'invoices']];
const guestOf = (p, id) => ((p && p.guests) || []).find(x => x.id === id) || null, guestSees = (g, k) => !!g && Array.isArray(g.sees) && g.sees.includes(k), guestFull = g => guestSees(g, 'all'), fullGuests = p => ((p && p.guests) || []).filter(guestFull), guestSays = g => guestFull(g) ? 'everything the client sees, and can sign' : GUEST_SEES.filter(x => guestSees(g, x[0])).map(x => x[1]).join(', ') || 'nothing';
const guestLink = g => (typeof PORTAL_BASE === 'string' && g && g.token ? PORTAL_BASE + '/p/' + g.token : ''), guestBits = d => ({ name: String(d.name || '').trim().slice(0, 120), email: String(d.email || '').trim().slice(0, 200), relation: String(d.relation || '').trim().slice(0, 60), sees: (d.sees || []).includes('all') ? ['all'].concat(GUEST_SEES.map(x => x[0])) : GUEST_SEES.map(x => x[0]).filter(k => (d.sees || []).includes(k)) });
// Someone with full access by their email: a document sent to that address carries their own link.
const guestByMail = (p, e) => { e = String(e || '').trim().toLowerCase(); return (e && fullGuests(p).find(g => String(g.email || '').toLowerCase() === e)) || null; };
function addGuest(p, d) { const g = Object.assign({ id: uid('gu') }, guestBits(d), { token: typeof mkToken === 'function' ? mkToken() : '', created: nowISO() }); p.guests = (p.guests || []).concat(g); log(p, 'note', `${g.name} was given access: ${guestSays(g)}`); return g; }
function changeGuest(p, g, d) { const was = guestSays(g); Object.assign(g, guestBits(d)); if (guestSays(g) !== was) log(p, 'note', `${g.name} now sees: ${guestSays(g)}`); return g; }
function removeGuest(p, id) { const g = guestOf(p, id); if (!g) return; p.guests = p.guests.filter(x => x.id !== id); log(p, 'note', `${g.name} no longer has access. Their link stopped working.`); }
// Written to that person only (py), so it never shows on the clients' page, and it does not count as answering the client (bulk).
function mailGuest(p, g, v) { if (!g.email || !guestLink(g) || !['live', 'gmail'].includes(S.settings.email.mode)) return null; const m = sendEmail(p, { to: g.email, subject: v.subject, body: `${String(v.body || '').trim()}\n\n[button:Open my page](${guestLink(g)})` }, { bulk: true }); m.py = g.id; return m; }
// Until 3.28.0 an invoice made without a package was called "Photography services", whatever the studio does.
function ensureTitles() { let ch = false; (S.invoices || []).forEach(i => { if (i.title === 'Photography services') { i.title = 'Services'; ch = true; } }); return ch; }
const changesOf = c => S.contracts.filter(x => x.parentId === c.id);
function newAmendment(parent, kind, opt = {}) {
  const p = proj(parent.projectId), add = kind === 'addendum', n = changesOf(parent).filter(x => x.kind === (add ? 'addendum' : 'amendment')).length + 1, when = parent.clientSig ? fmtD(String(parent.clientSig.ts).slice(0, 10)) : 'an earlier date', who = (signersOf(parent) || [{ name: contactOf(p).name || 'Client' }]).map(g => g.name);
  const head = `${add ? 'Addendum' : 'Amendment'} ${n} to ${parent.title}`, names = who.join(' and '), st = S.settings.studio.name;
  const body = add
    ? `# ${head}\nThis addendum adds to the agreement "${parent.title}", signed on ${when}, between ${st} and ${names}.\n\n# What is added\nDescribe what is added here. For example: A second photographer for 6 hours, for an added $600, due with the final payment.\n\n# Everything else stays the same\nAll terms of the original agreement stay in effect. This addendum becomes part of that agreement once everyone below has signed.`
    : `# ${head}\nThis amendment changes the agreement "${parent.title}", signed on ${when}, between ${st} and ${names}.\n\n# What changes\nDescribe each change here. For example: The event date changes from June 14, 2027 to June 21, 2027.\n\n# Everything else stays the same\nAll other terms of the original agreement stay in effect. Where this amendment and the original agreement disagree, this amendment controls. It takes effect once everyone below has signed.`;
  const c = { id: uid('k'), projectId: p.id, kind: add ? 'addendum' : 'amendment', parentId: parent.id, title: head, body, bodyFinal: '', status: 'draft', signers: who.map(nm => ({ id: uid('sg'), name: nm, sig: null })), clientSig: null, studioSig: null, hash: '', audit: [{ ts: opt.ts || nowISO(), event: `Created as ${add ? 'an addendum' : 'an amendment'} to "${parent.title}"` }], created: opt.ts || nowISO() };
  // An addendum can start from a saved template or a file, with its own blanks and design, and one more person can sign it with them.
  const tp = opt.tplId && S.contractTpls.find(x => x.id === opt.tplId); if (tp || opt.body) { c.title = tp ? tp.name : opt.title || c.title; c.body = opt.body || tp.body; if (tp) { docLook(c, tp); blanksIn(c, tp, p, opt.vals); } }
  c.signers.forEach((g, i) => { const r = (signersOf(parent) || [])[i]; g.role = (r && r.role) || (i ? 'partner' : 'client'); }); addOther(p, c, opt);
  S.contracts.push(c); return c;
}
// The design saved on a template goes with every document made from it.
const docLook = (c, t) => { const dz = (t && t.dz) || (S.settings.docDefault || {}).contract; if (dz && (S.settings.docDesigns || []).some(x => x.id === dz)) c.dz = dz; };
const blanksIn = (c, t, p, vals) => { if (!t || !(t.blanks || []).length) return; c.blanks = clone(t.blanks); c.vals = {}; c.blanks.forEach(b => { const v = blankVal((vals || {})[b.id]) || (b.auto && !/^f:/.test(b.auto) ? blankVal(blankAuto(b, p)) : ''); if (v) c.vals[b.id] = v; }); };
/* One more person who signs the same document as the clients (a parent who pays). With an email they get a link of their own: they see that one document,
   fill in their own details and sign it there (otherId, and py on their signer). Without one they sign in the clients' own page. */
function addOther(p, c, d) { const name = String(d.third || '').trim().slice(0, 120); if (!name) return; const g = { id: uid('sg'), name, sig: null, role: 'other' }; if (/^\S+@\S+\.\S+$/.test(d.email || '')) { const py = addPayer(p, { name, email: d.email, relation: d.relation }); if (!d.pays) py.only = true; g.py = py.id; c.otherId = py.id; } c.signers.push(g); }
const otherLeft = c => (signersOf(c) || []).filter(g => g.py && !g.sig);
// Their link goes to them by email with the document. When email is not connected, the studio copies it.
function mailOther(c) { const p = proj(c.projectId), py = payerOf(p, c.otherId); if (!py || !['live', 'gmail'].includes(S.settings.email.mode)) return null; const m = sendEmail(p, { to: py.email, subject: `${c.title}: for you to sign`, body: `Hi ${first(py.name)},\n\nYour part of the agreement for ${p.name} is ready. Fill in your details and sign it here:\n\n[button:Open the document](${payerLink(py)})\n\n${S.settings.studio.owner}` }); if (m) { c.mailId = m.id; m.py = py.id; } return m; }
function addPayer(p, d) { const py = { id: uid('py'), name: String(d.name || '').trim().slice(0, 120), email: String(d.email || '').trim().slice(0, 200), relation: String(d.relation || '').trim().slice(0, 60), token: typeof mkToken === 'function' ? mkToken() : '', created: nowISO() }; p.payers = (p.payers || []).concat(py); log(p, 'payment', `${py.name} added as someone who will pay`); return py; }
function removePayer(p, id) { const py = payerOf(p, id); if (!py) return; p.payers = p.payers.filter(x => x.id !== id); S.contracts = S.contracts.filter(c => !(c.payerId === id && !c.clientSig)); S.contracts.forEach(c => { if (c.otherId !== id) return; delete c.otherId; c.signers = c.signers.filter(g => g.sig || g.py !== id); if (!c.clientSig && c.status === 'sent' && c.signers.length && c.signers.every(g => g.sig)) { c.clientSig = c.signers[0].sig; c.status = 'signed'; } }); log(p, 'payment', `${py.name} removed as a payer. Their link no longer works.`); }
// A third-party addendum: words from a saved template or a file, signed by one other person through their own link. It is sent with the main
// contract (parentId), or with a proposal's contract once the client has chosen (withProposal).
function newThirdParty(p, d) { const py = addPayer(p, d), c = newPayerAgreement(p, py), t = d.tplId && S.contractTpls.find(x => x.id === d.tplId); if (t || d.body) { c.body = d.body || t.body; if (t) { docLook(c, t); blanksIn(c, t, p); } } c.title = `${t ? t.name : d.title || 'Third-party addendum'}: ${py.name}`; c.third = true; if (d.parentId) c.parentId = d.parentId; if (d.withProposal) c.withProposal = d.withProposal; return c; }
const thirdOf = c => S.contracts.filter(x => x.third && x.parentId === c.id);
const payerLink = py => (typeof PORTAL_BASE === 'string' && py && py.token ? PORTAL_BASE + '/p/' + py.token : '');
function sendThird(c) { const p = proj(c.projectId), py = payerOf(p, c.payerId); if (!py || c.status !== 'draft' || contractMissing(c).length) return null; const mail = ['live', 'gmail'].includes(S.settings.email.mode) && /^\S+@\S+\.\S+$/.test(py.email || ''); sendContract(c, { word: mail ? 'sent' : 'marked as sent' }); c.via = mail ? 'email' : 'none';
  const m = mail ? sendEmail(p, { to: py.email, subject: 'An addendum for you to sign: ' + p.name, body: `Hi ${first(py.name)},\n\nYour part of the agreement for ${p.name} is ready to read and sign here: ${payerLink(py)}\n\n${S.settings.studio.owner}` }) : null; if (m) { c.mailId = m.id; m.py = py.id; } return m; }
function newPayerAgreement(p, py, opt = {}) {
  const cn = contactOf(p), clients = [cn.name, cn.partnerName].filter(Boolean).join(' and ') || 'the clients', st = S.settings.studio.name, main = S.contracts.find(x => x.projectId === p.id && !x.kind && x.clientSig);
  const body = `# Payment agreement\n${py.name} agrees to pay ${st} for services for ${p.name}${p.eventDate ? ' on ' + evShort(p) : ''}, as set out below.\n\n# What ${py.name} will pay\nDescribe the amount or the payments here. For example: The final payment of $3,200, due May 1, 2027.\n\n# What this means\n${py.name} is responsible for the payments listed above.\n${clients} remain the clients${main ? ` under the agreement "${main.title}"` : ''} and remain responsible for anything that is not paid.\nPaying does not make ${py.name} a client. Decisions about the services stay with ${clients}.\nThese payments follow the same refund and cancellation terms as the clients' agreement with ${endDot(st)}`;
  const c = { id: uid('k'), projectId: p.id, kind: 'payer', payerId: py.id, title: 'Payment agreement: ' + py.name, body, bodyFinal: '', status: 'draft', signers: [{ id: uid('sg'), name: py.name, sig: null }], clientSig: null, studioSig: null, hash: '', audit: [{ ts: opt.ts || nowISO(), event: 'Created for ' + py.name }], created: opt.ts || nowISO() };
  S.contracts.push(c); return c;
}

function countersign(c, opt = {}) {
  const ts = opt.ts || nowISO();
  c.studioSig = { name: S.settings.studio.owner, mode: 'typed', ts }; c.status = 'countersigned';
  c.audit.push({ ts, event: `Countersigned by ${S.settings.studio.owner}` });
}

/* ---------- proposals (pick a package, sign, pay) ---------- */
function newProposal(p, d = {}) {
  const pr = { id: uid('q'), projectId: p.id, title: d.title || `Proposal for ${coupleName(contactOf(p))}`, message: d.message || '', packageIds: d.packageIds || [], addonIds: d.addonIds || [], contractTplId: d.contractTplId || (offerTpls() ? '__offer' : (defaultTpl() || {}).id) || '', planTplId: d.planTplId || (S.planTpls[0] || {}).id || '', planIds: (d.planIds || []).filter(id => id !== d.planTplId), status: 'draft', until: /^\d{4}-\d\d-\d\d$/.test(d.until || '') ? d.until : '', selected: null, signWho: d.signWho || '', contractId: null, invoiceId: null, created: d.ts || nowISO(), sentAt: null, viewedAt: null, acceptedAt: null, page: d.page || null };
  const dz = d.dz === undefined && !d.page ? (S.settings.docDefault || {}).proposal : d.dz; if (dz && (S.settings.docDesigns || []).some(x => x.id === dz)) pr.dz = dz;
  if (d.autopayMust) pr.autopayMust = true; if ((d.clauses || []).length) pr.clauses = d.clauses; if ((d.extras || []).length) pr.extras = d.extras; if (d.final) pr.final = true;
  if (d.end) propEndSet(pr, d.end);
  S.proposals.push(pr); if (pr.final) finalMake(pr, { ts: d.ts }); return pr;
}
// A proposal writes its contract by itself once the client has chosen, so the studio's own blanks in it are asked for before the proposal goes out.
function proposalBlanks(pr) {
  const p = proj(pr.projectId), ask = (t, doc) => usedBlanks(t).filter(b => b.who !== 'client' && b.who !== 'other' && (!b.auto || (/^f:(client|partner|event|studio|field)\./.test(b.auto) && p && !fieldNow(b.auto.slice(2), p, [])))).map(b => (doc ? Object.assign({}, b, { doc }) : b));
  const l = pr.contractTplId === '__offer' ? [...new Set((pr.packageIds || []).map(id => offerTpl(id) || S.contractTpls[0]).filter(Boolean))] : [S.contractTpls.find(x => x.id === pr.contractTplId) || (pr.contractTplId === '__none' ? null : S.contractTpls[0])].filter(Boolean);
  const own = l.flatMap(t => ask(t)), more = (pr.extras || []).flatMap(x => { const t = S.contractTpls.find(y => y.id === x.tplId); return t ? ask(t, x.title || t.name) : []; }), third = S.contracts.filter(x => x.withProposal === pr.id && x.status === 'draft').flatMap(x => usedBlanks(x).filter(b => b.who !== 'client' && b.who !== 'other' && !blankNow(b, x, p)).map(b => Object.assign({}, b, { doc: x.title, cid: x.id })));
  return own.concat(more).filter((b, i, a) => a.findIndex(y => y.id === b.id) === i).concat(third);
}
const proposalMissing = pr => proposalBlanks(pr).filter(b => b.req && (b.cid || !blankVal((pr.vals || {})[b.id])));
/* When a proposal ends. pr.endsAt is the exact moment; pr.until and pr.untilT say the same on the studio's clock. pr.endRule = { n, from: 'sent' | 'opened' }
   starts the clock by itself when it is sent, or when the client first opens it. After that moment the client can still read what it was and can no longer
   choose, sign or pay, until the studio opens it again. What stops the clock: everything signed, and the first payment made when that payment is due
   by then. "I have sent it" counts, and so does any payment, however it arrives. A proposal from before 3.11.0 has only `until`, a whole day, and there a
   signature alone is enough, as it was. */
const endMs = (day, t) => { const l = `${day}T${/^\d\d:\d\d$/.test(t || '') ? t : '23:59'}`, z = studioTz(); return z ? zMs(l, z) : new Date(l).getTime(); };
const endClock = ms => { const f = o => new Intl.DateTimeFormat('en-US', Object.assign(studioTz() ? { timeZone: studioTz() } : {}, { hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }, o)).formatToParts(ms).reduce((a, x) => Object.assign(a, { [x.type]: x.value }), {}), x = f({}); return [`${x.year}-${x.month}-${x.day}`, `${x.hour}:${x.minute}`]; };
function propEndAt(pr, ms) { ms = Math.floor(ms / 6e4) * 6e4; const [d, t] = endClock(ms); pr.endsAt = new Date(ms).toISOString(); pr.until = d; pr.untilT = t; delete pr.endTold; }
const propEndClear = pr => { pr.until = ''; delete pr.endsAt; delete pr.untilT; delete pr.endTold; };
const endHours = n => Math.min(2160, Math.max(1, Math.round(Number(n) || 0) || 72));
// o: { kind: '' | 'sent' | 'opened' | 'date', n, day, time }
function propEndSet(pr, o) {
  propEndClear(pr); delete pr.endRule; if (o.kind === 'date' && /^\d{4}-\d\d-\d\d$/.test(o.day || '')) return propEndAt(pr, endMs(o.day, o.time));
  if (o.kind === 'sent' || o.kind === 'opened') { pr.endRule = { n: endHours(o.n), from: o.kind }; const at = o.kind === 'sent' ? pr.sentAt : pr.viewedAt; if (at && pr.status !== 'draft') propEndAt(pr, new Date(at).getTime() + pr.endRule.n * 36e5); }
}
// Sent, or opened for the first time. Sending it again after it ended starts the clock again; sending it again while it is open does not move it.
function propClock(pr, what) { const r = pr.endRule; if (r && r.from === what && (!pr.endsAt || (what === 'sent' && propEnded(pr)))) propEndAt(pr, Date.now() + endHours(r.n) * 36e5); }
const propUnclock = pr => { if (pr.endRule) propEndClear(pr); };
const propEndMs = pr => (!pr || !pr.until ? 0 : pr.endsAt ? new Date(pr.endsAt).getTime() : endMs(pr.until, '23:59') + 6e4);
const propInv = pr => S.invoices.find(i => i.id === pr.invoiceId);
const propNeedsPay = pr => { const i = pr.endsAt && propInv(pr), x = i && i.schedule[0]; return !!x && x.amount > 0 && (!x.due || x.due <= pr.until); };
function propDone(pr) {
  const c = S.contracts.find(x => x.id === pr.contractId), i = propInv(pr); if (i && i.schedule.some(x => x.paidAt || x.said)) return true;
  if (!pr.endsAt) return pr.status === 'accepted' || !!(c && (c.clientSig || (signersOf(c) || []).some(s => s.sig)));
  return pr.status === 'accepted' && !propNeedsPay(pr);
}
const propOpenKinds = ['sent', 'viewed', 'accepted'];
const propEnded = pr => !!pr && !!pr.until && propOpenKinds.includes(pr.status) && Date.now() >= propEndMs(pr) && !propDone(pr);
const propLive = pr => !!pr && !!pr.until && propOpenKinds.includes(pr.status) && Date.now() < propEndMs(pr) && !propDone(pr);
// "Thursday, January 7 at 12:00 PM". tz: the reader's own time zone; when it differs from the studio's, it says which one it is.
function endSay(pr, tz) {
  const ms = propEndMs(pr) - (pr.endsAt ? 0 : 6e4), z = zoneOk(tz) ? tz : studioTz(), f = (o, q) => new Intl.DateTimeFormat('en-US', Object.assign(q ? { timeZone: q } : {}, o)).format(ms).replace(/\u202f/g, ' '), y = new Date(ms).getFullYear() !== new Date().getFullYear() && Math.abs(ms - Date.now()) > 90 * 864e5;
  const T = { hour: 'numeric', minute: '2-digit' }, away = studioTz() && z !== studioTz() && f(T, z) !== f(T, studioTz()), zone = away ? ' ' + ((new Intl.DateTimeFormat('en-US', { timeZone: z, timeZoneName: 'short' }).formatToParts(ms).find(x => x.type === 'timeZoneName') || {}).value || '') : '';
  return `${f(Object.assign({ weekday: 'long', month: 'long', day: 'numeric' }, y ? { year: 'numeric' } : {}), z)} at ${f(T, z)}${zone}`;
}
const endShort = pr => { const s = endSay(pr).split(' at '); return `${fmtD(pr.until)}${pr.endsAt ? ', ' + s[1] : ''}`; };
const endHold = pr => (propNeedsPay(pr) ? 'sign and pay' : pr.endsAt && !propInv(pr) ? 'sign and pay the first payment' : 'sign');
const docProp = (kind, id) => S.proposals.find(q => (kind === 'proposal' ? q.id === id : kind === 'invoice' ? q.invoiceId === id : q.contractId && (q.contractId === id || (S.contracts.find(c => c.id === id && c.kind === 'extra') || {}).parentId === q.contractId))) || null;
// An invoice whose proposal has ended: it cannot be paid, and nobody is reminded about it. (`shut` is set by the server for someone who pays on their own link.)
/* A card saved without paying anything (p.cardAsk = { at }: the studio asked for it). It covers what is due after today; what is already due is still paid
   by hand, so "nothing is charged today" is always true (setAutopay in src/ctx-extra.js marks those apSkip). */
// Card payments switched off for one invoice (inv.noCard). It then takes no card, PayPal or Square, and a saved card is never charged for it.
// An agreement that is paid by automatic card payments (autopayMust) wins over it.
const invNoCard = inv => !!inv && !!inv.noCard && !inv.autopayMust;
const cardParts = p => (p ? S.invoices.filter(i => i.projectId === p.id && i.status !== 'draft' && !invShut(i) && !awayInv(p, i) && !invNoCard(i)).flatMap(i => i.schedule.filter(x => !x.paidAt && x.due && x.amount > 0).map(x => ({ inv: i, part: x }))).sort((a, b) => a.part.due.localeCompare(b.part.due)) : []);
const cardLater = p => cardParts(p).filter(x => x.part.due > today());
const cardAgain = p => S.invoices.some(i => i.projectId === p.id && i.status !== 'draft' && ((i.recur && i.recur.next) || i.monthly || i.recurFrom));
const cardLink = p => { const x = cardLater(p)[0]; return x && portalUrl(p) ? portalUrl(p) + '#invoice-' + x.inv.id : ''; };
const invShut = inv => !!inv && (inv.shut === true || propEnded(docProp('invoice', inv.id)));
// Signed but not paid in time: the date counts as open again. Opening the proposal again takes it back.
const dateLetGo = p => !S.invoices.some(i => i.projectId === p.id && i.schedule.some(x => x.paidAt)) && S.proposals.some(q => q.projectId === p.id && q.endsAt && propEnded(q));
// The studio hears once when one ends.
function propsEnded() {
  let changed = false; for (const pr of S.proposals) { if (!pr.endsAt || pr.endTold === pr.endsAt || !propEnded(pr)) continue; const p = proj(pr.projectId); pr.endTold = pr.endsAt; changed = true; if (!p || p.status !== 'active') continue;
    const why = pr.status === 'accepted' ? 'They signed and did not pay in time' : 'They did not sign in time'; log(p, 'proposal', `Proposal ended: ${pr.title}. ${why}.`); autoLog(p, 'Closed their proposal', why, 'do'); emit('proposal.ended', p, { title: pr.title, signed: pr.status === 'accepted', date: p.eventDate || '' }); }
  return changed;
}
function sendProposal(pr, opt = {}) {
  const p = proj(pr.projectId); if (pr.final) finalSend(pr, opt); { const over = propEnded(pr); pr.status = 'sent'; pr.sentAt = opt.ts || nowISO(); if (over && pr.endRule) propEndClear(pr); propClock(pr, 'sent'); }
  log(p, 'proposal', `Proposal ${opt.word || 'sent'}: ${pr.title}`, opt.ts);
  if (!opt.silent) advance(p, 'proposal');
}
// The agreement behind a proposal, with this invoice's figures in it, its own added wording, and every extra document that goes with it.
function proposalContract(pr, p, inv, opt = {}) {
  const c = newContract(p, pr.contractTplId, Object.assign({}, opt, { signWho: pr.signWho, vals: pr.vals, inv })); pr.contractId = c.id; (pr.clauses || []).forEach(t => clauseIn(c, t)); (pr.extras || []).forEach(x => newExtra(p, x, c, pr.signWho, pr.vals)); sendContract(c, opt);
  S.contracts.filter(x => x.withProposal === pr.id).forEach(x => { x.parentId = c.id; if (x.status === 'draft' && !opt.ts) sendThird(x); }); return c;
}
/* Final proposals: the studio has settled everything (package, add-ons, plan), so there is nothing to choose. The invoice is made at once as a draft
   (held = the proposal's id) and can be changed until it goes out. The client gets one page at a time: welcome, invoice, agreement, payment, thank
   you. Nothing is owed until the agreement is signed. Every page reads the same invoice, so the numbers always match. */
const finalInv = pr => (pr && pr.final && S.invoices.find(i => i.id === pr.invoiceId)) || null;
const finalItems = (pk, adds) => [{ desc: pk.name, inc: pkgLines(pk), qty: 1, price: Number(pk.price) || 0, pkgId: pk.id }].concat(adds.map(a => ({ desc: a.name, qty: 1, price: Number(a.price) || 0, addId: a.id, ...(a.noCount ? { noCount: true } : {}) })));
function finalMake(pr, opt = {}) {
  const p = proj(pr.projectId), sel0 = pr.selected || {}, pk = pkg(sel0.packageId || (pr.packageIds || [])[0]); if (!pk) return null; const adds = (sel0.addonIds || pr.addonIds || []).map(id => S.addons.find(a => a.id === id)).filter(Boolean);
  pr.final = true; pr.packageIds = [pk.id]; pr.addonIds = adds.map(a => a.id); pr.planIds = []; pr.selected = { packageId: pk.id, addonIds: pr.addonIds.slice() };
  const inv = newInvoice(p, { title: pk.name, items: finalItems(pk, adds), planTplId: pr.planTplId, ts: opt.ts }); inv.held = pr.id; pr.invoiceId = inv.id; if (pkgMonthly(pk)) inv.monthly = pkgMonthly(pk); if (pr.autopayMust) inv.autopayMust = true; return inv;
}
// What still stops a final proposal from going out.
function finalMissing(pr) { const inv = finalInv(pr); if (!inv) return 'This proposal has no invoice. Make a new one.'; if (!inv.items.some(x => x.desc)) return 'Add at least one line to the invoice.'; if (inv.custom && planGap(inv)) return 'The payments do not add up to the total yet.'; return ''; }
function finalSend(pr, opt = {}) {
  const p = proj(pr.projectId), inv = finalInv(pr) || finalMake(pr, opt); if (!inv) return; p.packageId = pr.selected.packageId; pr.planTplId = inv.planTplId; { const all = S.settings.finalPages || {}, own = pr.pg || {}; pr.pg = {}; ['cover', 'invoice', 'sign', 'pay', 'done'].forEach(k => { const o = Object.assign({}, all[k], own[k]); if (Object.keys(o).length) pr.pg[k] = o; }); } if (pr.autopayMust) inv.autopayMust = true; else delete inv.autopayMust; if (!opt.ts) rebuildSchedule(inv);
  const old = S.contracts.find(c => c.id === pr.contractId); if (old && finalLocked(pr)) return; if (old) S.contracts = S.contracts.filter(c => c !== old && !(c.kind === 'extra' && c.parentId === old.id)); pr.contractId = null;
  if (S.contractTpls.length && pr.contractTplId !== '__none') proposalContract(pr, p, inv, Object.assign({}, opt, { ts: opt.ts }));
}
const finalLocked = pr => { const c = S.contracts.find(x => x.id === pr.contractId), inv = S.invoices.find(i => i.id === pr.invoiceId), any = x => x && (x.clientSig || (signersOf(x) || []).some(s => s.sig)); return pr.status === 'accepted' || any(c) || (c && extrasOf(c).some(any)) || !!(inv && inv.schedule.some(x => x.paidAt)); };
// Taking a final proposal back to change it: the client's link says it is being updated, and the agreement is written again when it goes out.
function finalBack(pr) { if (finalLocked(pr)) return false; const c = S.contracts.find(x => x.id === pr.contractId); if (c) { S.contracts.filter(x => x.withProposal === pr.id && !x.clientSig).forEach(x => { x.status = 'draft'; delete x.parentId; }); S.contracts = S.contracts.filter(x => x !== c && !(x.kind === 'extra' && x.parentId === c.id)); } propUnclock(pr); pr.contractId = null; pr.status = 'draft'; pr.sentAt = null; pr.viewedAt = null; delete pr.mailId; log(proj(pr.projectId), 'proposal', 'Proposal taken back to change it'); return true; }

/* Extra documents that go out with a contract (kind 'extra', parentId the contract): a release, an NDA, a second agreement. who: 'client' (the same
   people who sign the contract), 'all' (them, one more named person, and the studio) or 'studio' (the client only reads it). Everyone signs all of
   theirs in one visit, before the payment. The booking counts once the contract and every one of these is signed. */
const extrasOf = c => S.contracts.filter(x => x.kind === 'extra' && x.parentId === c.id);
// Someone who signs on their own link does not hold the booking up.
const bundleDone = c => !!c.clientSig && extrasOf(c).every(x => x.clientSig || x.who === 'studio' || !(signersOf(x) || [{}]).some(g => !g.sig && !g.py));
function newExtra(p, d, main, signWho, vals) {
  const t = d.tplId && S.contractTpls.find(x => x.id === d.tplId), c = { id: uid('k'), projectId: p.id, kind: 'extra', parentId: main.id, who: ['client', 'all', 'studio'].includes(d.who) ? d.who : 'client', title: String(d.title || (t && t.name) || 'Document').slice(0, 120), body: d.body || (t && t.body) || '', bodyFinal: '', status: 'draft', signers: [], clientSig: null, studioSig: null, hash: '', audit: [{ ts: nowISO(), event: 'Attached to "' + main.title + '"' }], created: nowISO() };
  if (c.who !== 'studio') { c.signers = contractSigners(p, signWho || (t && t.signWho)); if (c.who === 'all') addOther(p, c, d); }
  if (t) { docLook(c, t); blanksIn(c, t, p, vals); } S.contracts.push(c); return c;
}
// Wording added to one contract only. It goes above the Signatures heading (or the signature lines), or at the end when there is neither.
const SIG_HEAD = /^(?:(?:section |article )?[\divxl]{1,4}[.):]?\s*)?(?:signatures?|signature page|sign(?:ing)? here|agreed and signed|acceptance and signatures?|signed by(?: the parties)?|in witness whereof)\b/i;
const sigHead = l => { const s = fmtStrip(l).replace(/^(?:#\+|#{1,2}|~|-)\s*/, '').replace(/^\{al:\w+\}/, '').replace(/[*_]+/g, '').trim(); return !!s && !/\{\{sign/.test(s) && SIG_HEAD.test(s) && (/^in witness/i.test(s) || s.length < 60); };
function clauseIn(c, text) {
  const t = String(text || '').trim(); if (!t) return; const L = c.body.split('\n'), i = L.findIndex(l => /\{\{sign\.(all|client|partner|studio|other)\}\}/.test(l)), end = i < 0 ? L.length : i; let at = end;
  if (i > 0) { let j = i - 1; while (j >= 0 && !L[j].trim()) j--; if (j > 0 && /^#{1,2}\+? /.test(L[j])) at = j; }
  // The last such heading before the lines, when only signing words sit between them (never a heading far up in the terms).
  for (let j = end - 1, n = 0; j > 0 && n < 14; j--) { if (!L[j].trim()) continue; n++; if (sigHead(L[j])) { at = j; break; } if (/^# |^#\+ /.test(L[j])) break; }
  L.splice(at, 0, '', t, ''); c.body = L.join('\n');
}

/* A place to sign inside the text, next to one section: {{sign.here}} for everyone who signs, {{sign.here.client}} or {{sign.here.partner}} for one of
   them. Each person signs only their own, and cannot finish until every one of theirs is signed. */
const SPOT_RX = /\{\{sign\.here(?:\.(client|partner))?\}\}/g;
const signerRole = (g, i) => g.role || (i === 0 ? 'client' : 'other');
const spotsOf = c => [...String(c.bodyFinal || c.body || '').matchAll(SPOT_RX)].map((m, i) => ({ i, who: m[1] || '' }));
const spotsFor = (c, gid) => { const l = signersOf(c) || [], i = Math.max(0, l.findIndex(g => g.id === gid)), r = l.length ? signerRole(l[i], i) : 'client'; return spotsOf(c).filter(s => !s.who || s.who === r).map(s => s.i); };

function selectProposal(pr, packageId, addonIds, opt = {}) {
  const p = proj(pr.projectId), pk = pkg(packageId); if (!pk || pr.final) return;
  const oldC = S.contracts.find(c => c.id === pr.contractId), oldI = S.invoices.find(i => i.id === pr.invoiceId);
  if ((oldC && (oldC.clientSig || (signersOf(oldC) || []).some(s => s.sig))) || (oldI && oldI.schedule.some(x => x.paidAt))) return;
  if (oldC) S.contracts = S.contracts.filter(c => c !== oldC && !(c.kind === 'extra' && c.parentId === oldC.id));
  if (oldI) S.invoices = S.invoices.filter(i => i !== oldI);
  if (opt.planId && (pr.planIds || []).concat(pr.planTplId).includes(opt.planId) && S.planTpls.some(t => t.id === opt.planId)) { if (opt.planId !== pr.planTplId) { pr.planIds = [...new Set((pr.planIds || []).concat(pr.planTplId))]; pr.planTplId = opt.planId; } }
  pr.selected = { packageId, addonIds: addonIds || [] }; p.packageId = packageId;
  const items = [{ desc: pk.name, inc: pkgLines(pk), qty: 1, price: pk.price, pkgId: pk.id }].concat((addonIds || []).map(id => S.addons.find(a => a.id === id)).filter(Boolean).map(a => ({ desc: a.name, qty: 1, price: a.price, addId: a.id, ...(a.noCount ? { noCount: true } : {}) })));
  const inv = newInvoice(p, { title: pk.name, items, planTplId: pr.planTplId, ts: opt.ts }); inv.held = pr.id; pr.invoiceId = inv.id; if (pkgMonthly(pk)) inv.monthly = pkgMonthly(pk);
  // The agreement goes out now, with this invoice's figures in it. The invoice itself waits as a draft: nothing is owed until the agreement is signed.
  if (pr.autopayMust) inv.autopayMust = true;
  if (S.contractTpls.length && pr.contractTplId !== '__none') { proposalContract(pr, p, inv, opt); log(p, 'proposal', `Chose ${pk.name} in the proposal. Waiting for the signature.`, opt.ts); }
  else acceptProposal(pr, opt);
}
/* When one of several open proposals is signed, the others close: their waiting invoice and unsigned agreement go, and the client no longer sees them.
   Nothing that anyone has signed or paid is touched, and one marked "keep" stays open. "Open it again" makes it a draft. */
function closeOthers(p, pr) {
  S.proposals.filter(x => x !== pr && x.projectId === p.id && !x.keep && (x.status === 'sent' || x.status === 'viewed')).forEach(x => { if (finalLocked(x)) return; dropWaiting(x); x.status = 'closed'; x.closedAt = nowISO(); log(p, 'proposal', `Closed "${x.title}", because they signed "${pr.title}"`); });
}
function dropWaiting(x) { const c = S.contracts.find(y => y.id === x.contractId); if (c) S.contracts = S.contracts.filter(y => y !== c && !(y.kind === 'extra' && y.parentId === c.id)); S.contracts.filter(y => y.withProposal === x.id && !y.clientSig).forEach(y => { y.status = 'draft'; delete y.parentId; }); x.contractId = null; if (!x.final) { S.invoices = S.invoices.filter(i => !(i.id === x.invoiceId && i.held)); x.invoiceId = null; x.selected = null; } }
function reopenProposal(x) { if (x.status !== 'closed') return false; x.status = 'draft'; propUnclock(x); x.sentAt = null; x.viewedAt = null; delete x.closedAt; delete x.mailId; log(proj(x.projectId), 'proposal', `Opened "${x.title}" again`); return true; }
// Signed (or there was nothing to sign): the proposal counts as accepted, and its invoice goes out.
function acceptProposal(pr, opt = {}) {
  if (pr.status === 'accepted') return; const p = proj(pr.projectId), inv = S.invoices.find(i => i.id === pr.invoiceId), k = pr.selected && pkg(pr.selected.packageId);
  if (inv && inv.held) { delete inv.held; if (inv.status === 'draft') { if (!inv.custom && !inv.schedule.some(x => x.paidAt)) { if (!opt.ts) { const td = today(), nd = spreadDue(inv.schedule.map(x => x.due || td), td); inv.schedule.forEach((x, i) => { x.due = nd[i]; }); } } sendInvoice(inv, opt); } }
  // The monthly part: its own invoice every month, sent a week ahead so the first one is due a month from today. "Does not repeat" on the invoice stops it.
  if (inv && inv.monthly && !inv.recur && !opt.ts) inv.recur = { months: 1, next: addDays(addMonths(today(), 1), -7), title: `${inv.title.replace(/,? monthly$/i, '')}, monthly payment`, items: [{ desc: `${inv.title.replace(/,? monthly$/i, '')}, monthly payment`, qty: 1, price: inv.monthly }] };
  pr.status = 'accepted'; pr.acceptedAt = opt.ts || nowISO(); if (pr.selected && pr.selected.packageId) p.packageId = pr.selected.packageId; closeOthers(p, pr);
  log(p, 'proposal', `Proposal accepted: ${k ? k.name : pr.title}`, opt.ts);
  if (!opt.ts) emit('proposal.accepted', p, { package: k ? k.name : '', total: inv ? invTotals(inv).total : 0 });
}

/* ---------- forms ---------- */
function sendForm(p, formId, opt = {}) {
  const f = S.forms.find(x => x.id === formId); if (!f) return null;
  const dup = !opt.force && S.formSends.find(x => x.projectId === p.id && x.formId === formId); if (dup) return dup;
  const fs = { id: uid('fs'), formId, projectId: p.id, status: 'sent', sentAt: opt.ts || nowISO(), submittedAt: null, answers: {} };
  S.formSends.push(fs); log(p, 'form', `Questionnaire ${opt.word || 'sent'}: ${f.name}`, opt.ts); return fs;
}
function applyMapped(form, answers, p, c) {
  form.fields.forEach(fl => {
    const v = answers[fl.id]; if (!fl.map || v == null || v === '') return;
    const [obj, key] = fl.map.split('.'), own = ownFields().find(f => f.id === key); const target = (own ? own.on : obj) === 'contact' ? c : p; if (target) target[key] = v;   // one of the studio's own fields goes where it lives now
  });
}
function submitForm(fs, answers, opt = {}) {
  const p = proj(fs.projectId), f = S.forms.find(x => x.id === fs.formId), walk = cfTalk(f) ? cfWalk(f, answers) : null; answers = walk ? walk.a : cfCalcs(f, answers);
  fs.answers = answers; fs.status = 'submitted'; fs.submittedAt = opt.ts || nowISO();
  applyMapped(f, answers, p, contactOf(p));
  log(p, 'form', `Questionnaire completed: ${f.name}`, opt.ts); if (walk && walk.end) formEnded(p, f, walk.end, fs);
  if (!opt.silent) timelineDraft(p);
  if (!opt.silent) { emit('form.submitted', p, { form: f.name }); trigger('form_submitted', p, { formId: f.id }); }
}
// Somebody reached one of the form's own endings: it is written down with their answers, and its tag goes on the person (which can start a workflow).
function formEnded(p, form, e, fs) {
  const x = fs || S.formSends.filter(s => s.formId === form.id && s.projectId === p.id).pop(), name = String(e.name || '').trim().slice(0, 60) || 'An ending', tag = String(e.tag || '').trim().slice(0, 40), c = contactOf(p); if (x) { x.end = e.id; x.endName = name; }
  log(p, 'form', `Ending of "${form.name}": ${name}`); if (!tag || !c) return; c.tags = Array.isArray(c.tags) ? c.tags : []; if (c.tags.some(t => String(t).toLowerCase() === tag.toLowerCase())) return; c.tags.push(tag); trigger('tag_added', p, { tag });
}
// The priced answers of a form, as lines with their prices. The amounts come from the form as the studio saved it, never from the page.
function formQuote(form, a) { const out = []; ((form || {}).fields || []).forEach(fl => { if (!fl.priced) return; const v = String((a || {})[fl.id] || ''); if (!v) return; if (fl.type === 'checkbox') { const n = Number((fl.prices || [])[0]) || 0; if (n) out.push({ desc: fl.label, price: n }); return; } const l = fl.type === 'checks' ? optPicks(v, fl.options) : [v]; (fl.options || []).forEach((o, i) => { const n = Number((fl.prices || [])[i]) || 0; if (n && l.includes(o)) out.push({ desc: `${fl.label}: ${o}`, price: n }); }); }); return out; }
function quoteFromForm(fs) { const p = proj(fs.projectId), f = S.forms.find(y => y.id === fs.formId), l = formQuote(f, fs.answers || {}); if (!p || !l.length) return null; const id = uid('cx'), pr = newProposal(p, { packageIds: [id], message: `Hi ${first(contactOf(p).name)}, here is the price for what you picked.` }); pr.custom = [{ id, name: 'What you picked', desc: l.map(y => `${y.desc} (${money(y.price)})`).join('\n'), own: true, price: r2(l.reduce((n, y) => n + y.price, 0)), svc: p.services || 'photo' }]; pr.fromForm = fs.id; log(p, 'proposal', 'Draft proposal made from the form answers'); return pr; }
function formLeadData(form, answers) {
  const d = {};
  form.fields.forEach(fl => { const v = answers[fl.id]; if (!fl.map || !v) return; const key = fl.map.split('.')[1]; d[key] = v; });
  if (d.services) d.services = /both|\+/i.test(d.services) ? 'both' : /video|film/i.test(d.services) ? 'video' : 'photo';
  return d;
}
// Form answers copied onto a lead that already exists (made a moment ago by a booking, or by the first page of the same form).
function fillLead(p, d) {
  const c = S.contacts.find(x => x.id === p.contactId);
  if (c) { if (d.name && (!c.name || c.name === c.email || c.name === 'New contact')) c.name = d.name; ['partnerName', 'phone', 'address', 'email'].forEach(k => { if (d[k] && !c[k]) c[k] = d[k]; }); }
  if (d.eventDate && d.eventDate !== p.eventDate) setEvent(p, d.eventDate); ['venue', 'budget', 'services'].forEach(k => { if (d[k]) p[k] = d[k]; });
  // What they said about how they found you, or that they came through the form, is worth more than "Booking page" from the calendar in it.
  const loose = !p.source || ['Booking page', 'Website form', 'Other', dflt().source].includes(p.source); if (d.source && loose) p.source = d.source; else if (p.source === 'Booking page' && d.viaForm) p.source = 'Website form';
  if (d.referrer && !p.referrer) p.referrer = String(d.referrer).trim().slice(0, 80);
  if (d.notes && !String(p.notes || '').includes(d.notes)) p.notes = p.notes ? p.notes + '\n\n' + d.notes : d.notes;
}
// What the studio's own emails call the leads from a form ("New Ads Call App lead"): what was typed for it, or else its name without the brackets.
const formLabel = f => String((f && (String(f.alertAs || '').trim() || String(f.name || '').replace(/[()\[\]]/g, ' '))) || '').replace(/\s+/g, ' ').trim().slice(0, 60);
const leadWords = l => (!l ? 'lead' : /\bleads?$/i.test(l) ? l.replace(/s$/i, '') : l + ' lead');
function formExtras(p, form, answers, d) {
  Object.keys(d).forEach(k => { if (!k.startsWith('cf_')) return; const f = ownFields().find(x => x.id === k); ((f && f.on === 'contact' && contactOf(p)) || p)[k] = d[k]; });   // answers copied into the studio's own fields, on the lead or on the person
  // Hidden fields (ad tracking and other values read from the page address) are kept with the lead.
  const track = {}; form.fields.forEach(fl => { if (fl.type === 'hidden' && answers[fl.id]) track[fl.param || fl.label] = String(answers[fl.id]).slice(0, 500); });
  if (Object.keys(track).length) p.tracking = Object.assign({}, p.tracking || {}, track);
}
/* ---------- what a form does with a lead after it is sent: its pipeline, and events for Meta ---------- */
const metaName = v => String(v || '').replace(/[^A-Za-z0-9 _-]/g, '').trim().slice(0, 50);
const FORM_OPS = [['is', 'is'], ['not', 'is not'], ['has', 'contains'], ['filled', 'is answered'], ['empty', 'is empty']];
// For a number: a number question, a choice with a number behind it, or a calculated number.
const FORM_NUMS = [['gt', 'is more than'], ['gte', 'is at least'], ['lt', 'is less than'], ['lte', 'is at most']], formHasNum = fl => !!fl && (['number', 'calc'].includes(fl.type) || (!!fl.num && ['select', 'radio', 'checks', 'checkbox'].includes(fl.type)));
const opWords = op => (FORM_OPS.concat(FORM_NUMS).find(o => o[0] === (op || 'is')) || [0, 'is'])[1];
// One rule: every condition must be true (or any one of them, when the rule says so). A rule with no conditions is always true.
function formRuleHit(rule, form, answers) { return !(rule.when || []).some(c => c && c.f) || cfHit(rule, form, answers); }
function formAfter(p, form, answers, key) {
  if (!p) return;
  if (form.pipe && !p.pipe) pipeStart(p, form.pipe);   // a new lead is already there (createLead); this is for somebody known who was in no pipeline
  // A single question can send an event too ("if the answer is X, send Qualified Lead").
  (form.fields || []).forEach(fl => (fl.logic || []).forEach((r, j) => { const v = String((answers || {})[fl.id] || ''), name = r && r.then === 'meta' ? metaName(r.event) : ''; if (!name || !r.is || !(fl.type === 'checks' ? optPicks(v, fl.options).includes(r.is) : v === r.is)) return; emit('action.meta', p, { name, custom: true, id: 'f.' + key + '.' + fl.id + '.' + j }); log(p, 'form', `Sent "${name}" to Meta`); }));
  (form.metaRules || []).slice(0, 10).forEach(r => { const name = metaName(r.event); if (!name || !formRuleHit(r, form, answers)) return; emit('action.meta', p, { name, custom: true, id: 'f.' + key + '.' + r.id }); log(p, 'form', `Sent "${name}" to Meta`); });
}
/* ---------- the email list ----------
   One way in for everybody: the sign-up form, a form, a workflow step, or added by hand. Someone who unsubscribed stays off
   unless they ask to be on it again themselves (o.agreed: they ticked the box or used the sign-up form). */
/* Segments: a group worked out from rules, always up to date. { id, name, any, rules: [{ k, v }] }, saved in settings.list.segs; a few come ready-made.
   `eng` is what people did with past emails, from the server (engage in src/listmail.js): by[sid] = [sent, opened, clicked, last open, last click] and
   camp[cid][sid] = -1 sent with opens not counted, 0 not opened, 1 opened, 2 clicked. A rule that needs it and does not have it matches nobody, so nothing goes to the wrong people. */
const SEG_READY = [{ id: 'hot', name: 'Most engaged', rules: [{ k: 'open', v: 90 }, { k: 'click', v: 90 }] }, { id: 'open90', name: 'Opened in the last 90 days', rules: [{ k: 'open', v: 90 }] }, { id: 'click90', name: 'Clicked in the last 90 days', rules: [{ k: 'click', v: 90 }] }, { id: 'cold', name: 'No opens in 90 days', rules: [{ k: 'noopen', v: 90 }] }, { id: 'new30', name: 'Joined in the last 30 days', rules: [{ k: 'joined', v: 30 }] }];
const SEG_ENG = ['open', 'noopen', 'click', 'noclick', 'got', 'copen', 'cnoopen', 'cclick', 'cnoclick'], SEG_CAMP = ['got', 'copen', 'cnoopen', 'cclick', 'cnoclick'];
const segAll = () => SEG_READY.concat((S.settings.list || {}).segs || []), segOf = id => segAll().find(g => g.id === id) || null;
const segNeeds = g => (g && (g.rules || []).some(r => SEG_ENG.includes(r.k)) ? g.rules.filter(r => SEG_CAMP.includes(r.k)).map(r => String(r.v)) : null);
function segTester(g, eng) {
  const rules = (g && g.rules) || []; if (!rules.length) return () => false; if (segNeeds(g) && !eng) return () => false; const ago = n => new Date(Date.now() - (Number(n) || 0) * 864e5).toISOString(); let won = null;
  const client = s => { if (!won) { const ids = new Set(S.projects.filter(p => p.bookedAt && p.status !== 'lost').map(p => p.contactId)); won = new Set(S.contacts.filter(c => ids.has(c.id)).map(c => String(c.email || '').toLowerCase())); } return won.has(s.email); };
  const one = rules.map(r => { const v = r.v, t = ago(v), E = s => (eng && eng.by[s.id]) || [0, 0, 0, '', ''], C = s => ((eng && eng.camp[v]) || {})[s.id];
    return { tag: s => (s.tags || []).includes(v), nottag: s => !(s.tags || []).includes(v), joined: s => (s.ts || '') >= t, joinedb: s => !!s.ts && s.ts < t, src: s => (s.source || 'Not known') === v, mail: s => (s.email + ' ' + (s.name || '')).toLowerCase().includes(String(v || '').toLowerCase()), client, notclient: s => !client(s),
      open: s => E(s)[3] >= t && !!E(s)[3], noopen: s => E(s)[0] > 0 && (s.ts || '') < t && !(E(s)[3] && E(s)[3] >= t), click: s => !!E(s)[4] && E(s)[4] >= t, noclick: s => E(s)[0] > 0 && (s.ts || '') < t && !(E(s)[4] && E(s)[4] >= t),
      got: s => C(s) != null, copen: s => C(s) >= 1, cnoopen: s => C(s) === 0, cclick: s => C(s) === 2, cnoclick: s => C(s) != null && C(s) >= 0 && C(s) < 2 }[r.k] || (() => false); });
  return s => (g.any ? one.some(f => f(s)) : one.every(f => f(s)));
}
// A list in random order, so the two halves of a subject line test are alike.
const mixed = l => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Who a campaign goes to: everybody, a tag, a segment, or people picked by hand (c.pick), less anyone with the tag in c.not.
function segTest(c, eng) { const seg = String(c.seg || ''), pick = seg === 'pick' ? new Set(c.pick || []) : null, g = seg.startsWith('seg:') ? segTester(segOf(seg.slice(4)), eng) : null, tag = seg.slice(4); return s => (seg === 'all' || (pick ? pick.has(s.id) : g ? g(s) : (s.tags || []).includes(tag))) && !(c.not && (s.tags || []).includes(c.not)); }
const listSeqs = () => (S.campaigns || []).filter(c => c.kind === 'seq');
function listJoin(o) {
  const email = String(o.email || '').trim().toLowerCase().slice(0, 200), name = String(o.name || '').trim().slice(0, 120); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return null;
  const subs = S.subscribers = S.subscribers || [], tags = (o.tags || []).map(t => String(t || '').trim().slice(0, 40)).filter(Boolean); let s = subs.find(x => x.email === email), joined = false;
  if (!s) { if (subs.length >= 20000) return null; s = { id: uid('sb'), email, name, tags: [], status: 'on', source: String(o.source || '').slice(0, 60), ts: nowISO() }; subs.push(s); joined = true; }
  else { if (name && !s.name) s.name = name; if (s.status !== 'on') { if (!o.agreed) return { sub: s, joined: false }; s.status = 'on'; s.ts = nowISO(); delete s.offAt; delete s.offWhy; joined = true; } }
  if (o.agreed && s.no) { s.no = s.no.filter(t => !tags.includes(t)); if (!s.no.length) delete s.no; }   // they asked for it themselves
  s.tags = s.tags || []; const fresh = tags.filter(t => !s.tags.includes(t) && !(s.no || []).includes(t)); s.tags.push(...fresh); seqStart(s, joined, fresh);
  return { sub: s, joined };
}
// Starts every switched-on sequence that begins with joining, or with a tag the person was just given. Nobody gets the same one twice.
function seqStart(s, joined, tags) {
  if (s.status !== 'on') return;
  listSeqs().forEach(c => { if (c.on && (c.trig === 'join' ? joined : tags.includes(String(c.trig || '').slice(4)))) seqPut(c, s); });
}
function seqPut(c, s) { if ((s.seq || {})[c.id] || !(c.steps || []).length || s.status !== 'on') return false; s.seq = Object.assign({}, s.seq, { [c.id]: { n: 0, due: new Date(Date.now() + (Number(c.steps[0].days) || 0) * 864e5).toISOString() } }); return true; }
const seqFits = (c, s) => s.status === 'on' && !(s.seq || {})[c.id] && (c.trig === 'join' || (s.tags || []).includes(String(c.trig || '').slice(4)));
/* A form set to add people to the list ("After sending, Email list"). mode "all": everyone who sends it. "agree": only people who tick the box. */
function formToList(form, answers) {
  const L = form.list || {}; if (form.kind !== 'lead' || !L.mode) return; const a = answers || {}, box = (form.fields || []).find(x => x.listAgree), yes = !!(box && a[box.id]); if (L.mode === 'agree' && !yes) return;
  const d = formLeadData(form, a), mail = d.email || a[((form.fields || []).find(x => x.type === 'email') || {}).id];
  const r = listJoin({ email: mail, name: d.name, tags: [L.tag || form.name], source: 'Form: ' + form.name, agreed: yes }); autoLog(null, 'Added ' + (d.name || mail || 'someone') + ' to your email list', 'They sent the form "' + form.name + '"'); return r;
}
/* ---------- a form that only adds people to the email list (form.only === 'list') ----------
   No lead, no contact and no pipeline card. Workflows need a lead, so they do not run; a sequence that starts with the tag does the emailing. */
const formListOnly = f => !!f && f.kind === 'lead' && f.only === 'list';
/* What somebody answered, as [question, answer], for the studio's own emails. Left out: what the email already says (name, email, phone), and anything never shown on the form.
   Square brackets and stars are taken out of what a stranger typed, so an answer can never turn into a link or a button in the email. */
const ANSWER_SKIP = ['heading', 'paragraph', 'statement', 'image', 'button', 'divider', 'pagebreak', 'hidden'];
function formAnswerRows(form, answers, all) {
  const a = answers || {}, plain = (v, n) => String(v == null ? '' : v).replace(/\[/g, '(').replace(/\]/g, ')').replace(/\*\*+/g, '').trim().slice(0, n);
  return ((form || {}).fields || []).filter(fl => !ANSWER_SKIP.includes(fl.type) && !fl.listAgree && (all || !['contact.name', 'contact.email', 'contact.phone'].includes(fl.map))).map(fl => [plain(cfSaid(fl.label, form, a), 300).replace(/\s+/g, ' ') || 'Answer', plain(a[fl.id], 2000)]).filter(x => x[1]).slice(0, 60);
}
// Somebody sent a list-only form: onto the list, what else they said kept with them, a note for the studio, and the form's own events for Meta.
const listMail = (form, a) => String(formLeadData(form, a).email || a[((form.fields || []).find(x => x.type === 'email') || {}).id] || '').trim();
const listSaid = (s, said) => { if (s && said.length) s.said = said.slice(0, 20).map(x => [x[0].slice(0, 120), x[1].slice(0, 500)]); };
/* Saved in two goes (form.early): people are added the moment they press Next after their email, so they get their emails even if they stop there. What they
   answer after that is kept with them. s.part = { f: the form, k: the key their page holds, at, made: this form is what added them } until the form is sent.
   No Meta event goes out before the whole form is in: the rules may read answers that come later. */
const listOpen = (form, key) => (key && (S.subscribers || []).find(s => s.part && s.part.f === form.id && s.part.k === key && Date.now() - s.part.at < 864e5)) || null;
// They went back and corrected their email: the address typed by mistake comes off again, if this form is what added it.
function listSwap(form, answers, open) { const mail = listMail(form, answers).toLowerCase(); if (!open || !mail || open.email === mail) return open; if (open.part.made) S.subscribers = S.subscribers.filter(s => s !== open); else delete open.part; return null; }
function listFormPart(form, answers, key) {
  const said = formAnswerRows(form, answers), had = listOpen(form, key); if (key && !had) return ''; let s = listSwap(form, answers, had); if (s) { listSaid(s, said); return s.part.k; }
  const r = formToList(form, answers); s = r && r.sub; if (!s) return '';   // no email yet, or they have to tick a box first
  s.part = { f: form.id, k: mkToken(), at: Date.now(), made: !!r.joined }; if (!had) { form.listN = (Number(form.listN) || 0) + 1; emit('list.joined', null, { fid: form.id, form: form.name, name: formLeadData(form, answers).name || '', email: s.email, again: !r.joined, said }); }
  listSaid(s, said); return s.part.k;
}
function listFormIn(form, answers, web, resume) {
  const had = listOpen(form, resume), open = listSwap(form, answers, had);
  const d = formLeadData(form, answers), email = listMail(form, answers), r = open ? { sub: open, joined: false } : formToList(form, answers), s = r && r.sub, said = formAnswerRows(form, answers);
  if (!had) form.listN = (Number(form.listN) || 0) + 1; listSaid(s, said); if (s) delete s.part;
  if (!had || said.length) emit('list.joined', null, { fid: form.id, form: form.name, name: d.name || '', email, again: !!(r && !r.joined), rest: !!had, said });
  // One event for each person and rule, however often they send it: the id is the person's own.
  const key = 'l.' + form.id + '.' + (s ? s.id : uid('x')), who = { name: d.name || '', email, phone: d.phone || '', web: web || {} };
  (form.metaRules || []).slice(0, 10).forEach(r1 => { const name = metaName(r1.event); if (name && formRuleHit(r1, form, answers)) emit('action.meta', null, { name, custom: true, id: key + '.' + r1.id, who }); });
  listFit(form, answers);
  return s;
}
/* Some of the people on a list-only form can also get a card in a pipeline: form.fits = [{ id, pipe, stage, any, when }], first match wins. Nobody asked to be
   contacted, so nothing that welcomes a new lead starts: no first reply, no alert, no Lead event for Meta, not counted as an inquiry (p.notLead). Workflows set to
   start when somebody enters that stage do run. A client gets no second card, and a card somebody already moved by hand stays where it is. */
const fitPipe = r => r && (S.settings.pipelines || []).find(x => x.id === r.pipe);
const fitRule = (form, answers) => (form.fits || []).slice(0, 5).find(r => fitPipe(r) && formRuleHit(r, form, answers)) || null;
function listFit(form, answers) {
  const r = fitRule(form, answers), d = formLeadData(form, answers), email = listMail(form, answers); if (!r || !email) return null; d.email = email;
  const ids = new Set(contactsByEmail(email).map(c => c.id)), mine = S.projects.filter(x => ids.has(x.contactId)), why = `Fits what you look for: "${form.name}"`;
  let p = mine.filter(x => x.pipe === r.pipe && x.status === 'active').sort(newestFirst)[0]; const client = !p && mine.find(x => x.status === 'active' && x.bookedAt); if (client) { log(client, 'form', `Sent "${form.name}"`); return null; }
  if (p) {
    const old = S.formSends.find(s => s.projectId === p.id && s.formId === form.id && s.list); fillLead(p, d); formExtras(p, form, answers, d); if (old) { old.answers = answers; old.submittedAt = nowISO(); } else log(p, 'form', why);
    const t = {}; pipeStart(t, r.pipe); if (r.stage && p.stage !== r.stage && p.stage === t.stage) setStage(p, r.stage, { auto: true, step: true }); if (old) return p;
  } else {
    p = createLead(Object.assign({ source: form.name }, d), { via: form.name, pipe: r.pipe, stage: r.stage || '', silent: true }); p.notLead = true; p.firstResponseAt = p.created; log(p, 'form', why); formExtras(p, form, answers, d); trigger('stage_entered', p, { stageId: p.stage, from: '' });
  }
  S.formSends.push({ id: uid('fs'), formId: form.id, projectId: p.id, status: 'submitted', sentAt: nowISO(), submittedAt: nowISO(), answers, list: true }); return p;
}
/* People already on the list who fit, from the answers kept with them (s.said), and have no card there yet. Returns [{ s, answers }]. */
function listFitted(form) {
  if (!formListOnly(form) || !(form.fits || []).length) return []; const fl = k => (form.fields.find(x => x.map === k) || {}).id, mail = fl('contact.email') || (form.fields.find(x => x.type === 'email') || {}).id, name = fl('contact.name'), src = 'Form: ' + form.name;
  return (S.subscribers || []).filter(s => s.status !== 'off' && !s.part && (s.said || []).length && s.source === src).map(s => { const answers = {}; form.fields.forEach(x => { const row = s.said.find(y => y[0] === String(x.label || '').slice(0, 120)); if (row) answers[x.id] = row[1]; }); if (mail) answers[mail] = s.email; if (name) answers[name] = s.name || ''; return { s, answers }; })
    .filter(y => { const r = fitRule(form, y.answers); if (!r) return false; const ids = new Set(contactsByEmail(y.s.email).map(c => c.id)); return !S.projects.some(x => ids.has(x.contactId) && x.status === 'active' && (x.bookedAt || (x.pipe === r.pipe && S.formSends.some(f => f.projectId === x.id && f.formId === form.id && f.list)))); });
}
/* ---------- leads that are not real ---------- */
const FAKE_MAIL = ['test.com', 'asdf.com', 'none.com', 'noemail.com', 'fake.com', 'mailinator.com', 'guerrillamail.com', '10minutemail.com', 'tempmail.com', 'temp-mail.org', 'yopmail.com', 'trashmail.com', 'sharklasers.com', 'getnada.com', 'throwawaymail.com', 'maildrop.cc', 'dispostable.com'];
const fakeEmail = e => { const m = /^([^\s@]+)@([^\s@]+\.[a-z]{2,})$/i.exec(String(e || '').trim().toLowerCase()); if (!m) return true; const junk = ['test', 'asdf', 'fake', 'none', 'noemail', 'nope', 'spam', 'abc', 'qwerty', 'null']; return FAKE_MAIL.includes(m[2]) || (junk.includes(m[1]) && junk.includes(m[2].split('.')[0])); };
// A phone number that could be real: enough digits, not one digit repeated or a run like 1234567, and for US and Canada numbers an area code and exchange that exist.
function phoneReal(v) {
  const d = String(v || '').replace(/\D/g, ''); if (d.length < 7 || d.length > 15 || /^(\d)\1+$/.test(d) || '012345678901234567890'.includes(d) || '09876543210987654321'.includes(d)) return false;
  const us = d.length === 11 && d[0] === '1' ? d.slice(1) : d.length === 10 && d[0] !== '0' ? d : ''; if (!us) return true;
  return !(/^[01]/.test(us) || /^[01]/.test(us.slice(3)) || /^(\d)\1+$/.test(us.slice(3)));
}
function leadLooksFake(form, answers) {
  if ((form.spam || {}).check === false) return ''; const d = formLeadData(form, answers);
  if (d.email && fakeEmail(d.email)) return 'Please enter your real email address.';
  if (d.phone && !phoneReal(d.phone)) return 'Please enter a real phone number, with the area code.';
  return '';
}
/* One person, one open lead: see openLead. */
function submitLeadForm(form, answers, opt = {}) {
  const d = formLeadData(form, answers); let p = null;
  // The same person sending the same form again within a day updates their lead; it does not make a second one.
  if (d.email && (form.spam || {}).dup !== false) {
    const ids = new Set(contactsByEmail(d.email).map(c => c.id)), old = ids.size && S.projects.find(x => ids.has(x.contactId) && x.status === 'active' && Date.now() - new Date(x.created).getTime() < 864e5 && S.formSends.some(s => s.projectId === x.id && s.formId === form.id && !s.part));
    if (old) { const fs = S.formSends.filter(s => s.projectId === old.id && s.formId === form.id).pop(); fillLead(old, d); formExtras(old, form, answers, d); fs.answers = answers; fs.submittedAt = nowISO(); log(old, 'form', `Sent "${form.name}" again`); return old; }
  }
  /* A form for people the studio already knows (members, clients, vendors): form.known. Each one makes a card of its own in the pipeline the form goes to.
     It is never counted as a new lead, and nothing that welcomes a new lead starts. */
  if (form.known) {
    p = createLead(Object.assign({ source: form.name }, d, { projectName: `${d.name || 'Someone'}: ${form.name}` }), { via: form.name, pipe: form.pipe, silent: true, home: !form.pipe }); p.notLead = true; p.firstResponseAt = p.created; formExtras(p, form, answers, d);
    S.formSends.push({ id: uid('fs'), formId: form.id, projectId: p.id, status: 'submitted', sentAt: nowISO(), submittedAt: nowISO(), answers }); if (!opt.quiet) emit('lead.again', p, { form: form.name, label: formLabel(form), known: true, fid: form.id }); return p;
  }
  // Somebody who is already an open lead, however old, or who booked a call before filling this in: their answers go on that lead.
  // Two different people asking about two different dates from one address (a planner, say) stay two leads. With "one lead per person" off, only a call joins them.
  if (!p && d.email) {
    const o = openLead(d.email, { pipe: form.pipe || '' }), nm = o && nameKey(contactOf(o).name).split(' ')[0];
    if (o && ((form.spam || {}).dup !== false || callAhead(o)) && !(d.eventDate && o.eventDate && d.eventDate !== o.eventDate && nm && d.name && nm !== nameKey(d.name).split(' ')[0])) p = o;
  }
  if (p) {
    const booked = callAhead(p) && !S.formSends.some(s => s.projectId === p.id); fillLead(p, Object.assign({ viaForm: true }, d)); wakeLead(p, `they sent "${form.name}"`); log(p, 'form', `Answered "${form.name}"`);
    if (!booked && Date.now() - new Date(p.created).getTime() > 6 * 36e5) { p.againAt = nowISO(); if (!opt.quiet) emit('lead.again', p, { form: form.name, label: formLabel(form), fid: form.id }); }
  } else p = createLead(Object.assign({ source: 'Website form' }, d), { via: form.name, form: formLabel(form), pipe: form.pipe, fid: form.id });
  formExtras(p, form, answers, d);
  S.formSends.push({ id: uid('fs'), formId: form.id, projectId: p.id, status: 'submitted', sentAt: nowISO(), submittedAt: nowISO(), answers });
  return p;
}
// A lead form was sent all the way: starts the workflows set to begin with this very form. (One set to "any form" is about questionnaires, as before.)
function leadFormDone(p, form) { trigger('form_submitted', p, { formId: form.id, lead: true }); }
// The rest of a form whose first page was saved when the calendar step was passed.
function finishLeadForm(form, answers, fs) {
  const p = proj(fs.projectId), d = formLeadData(form, answers); fs.answers = answers; fs.submittedAt = nowISO(); delete fs.part; delete fs.resume;
  if (p) { fillLead(p, d); formExtras(p, form, answers, d); log(p, 'form', `Finished "${form.name}"`); }
  return p;
}

/* ---------- email ---------- */
// What an email that goes with one document can say about it: the button, and for an invoice its number, the next payment and when it is due.
function docFields(f, link) {
  const x = fileFields(f, link), inv = f && f.kind === 'invoice' && S.invoices.find(i => i.id === f.id); if (!inv) return x; const n = (inv.schedule || []).find(y => !y.paidAt);
  return Object.assign(x, { 'invoice.number': inv.number, 'payment.amount': money(n ? n.amount : invTotals(inv).total), 'payment.label': n ? n.label : '', 'payment.due': n && n.due ? (n.due <= today() ? 'today' : fmtD(n.due)) : 'today' });
}
// The files that go with an email or sit on a template: up to ten, each a file already kept in Elevate.
const mailFileList = l => (Array.isArray(l) ? l : []).filter(f => f && f.id).slice(0, 10).map(f => ({ id: String(f.id), name: String(f.name || 'File').slice(0, 120), size: Number(f.size) || 0 }));
/* An email to the list with the studio's signature under it, once. A sign-off typed by hand that the signature already says (the name,
   the same link) makes room for it, so nobody reads the name twice. "Talk soon," stays. */
function listSigned(body) {
  const sig = String(S.settings.email.signature || '').trim(), text = String(body || '').replace(/\s+$/, ''); if (!sig || text.includes(sig) || /(?:^|\n)\s*sent from my [\w ]{2,20}\.?$/i.test(text)) return text;   // an email made to look typed on a phone stays that way
  const low = s => String(s || '').trim().toLowerCase(), url = u => low(u).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#]+$/, ''), URL_RX = /^(?:https?:\/\/|www\.)?[^\s/]+\.[^\s/]+(?:\/\S*)?$/i;
  const said = emailPlain(sig.replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, '')).split('\n').map(low).filter(Boolean), names = said.filter(x => !URL_RX.test(x)), owner = low(S.settings.studio.owner), links = (sig.replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, '').match(/https?:\/\/[^\s)]+/g) || []).map(url).concat(said.filter(x => URL_RX.test(x)).map(url));
  if (owner && names.some(x => x.includes(owner))) names.push(owner, owner.split(/\s+/)[0]); else if (names[0] && /^[^\s]+ [^\s]+$/.test(names[0])) names.push(names[0].split(' ')[0]);
  const lines = text.split('\n'), same = l => { const k = /^\[[^\]\n]*\]\((https?:\/\/[^\s)]+)\)$/.exec(l.trim()), t = low(emailPlain(l)).replace(/^[-\u2013\u2014~]\s*/, ''); return k ? links.includes(url(k[1])) : names.includes(t) || (URL_RX.test(t) && links.includes(url(t))); };
  let n = lines.length; while (n && (!lines[n - 1].trim() || same(lines[n - 1]))) n--;
  return (n ? lines.slice(0, n).join('\n') : text) + '\n\n' + sig;
}
// Who an email to a client is from, as their inbox shows it: the name the studio chose, or else the business name.
const mailName = v => String(v || '').replace(/[<>"\\,;:@\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
const mailFrom = () => ({ name: S.settings.studio.name, email: S.settings.studio.email, from: mailName(S.settings.email.fromName) });
function sendEmail(p, m, opt = {}) {
  const c = contactOf(p), mode = S.settings.email.mode, gmail = mode === 'gmail', sig = String(S.settings.email.signature || '').trim();
  if (sig && !opt.noSig && !String(m.body).includes(sig)) m = Object.assign({}, m, { body: String(m.body).replace(/\s+$/, '') + '\n\n' + sig });   // the studio's signature, once
  // Anything still waiting to fill in (a button added in the Send window, a signature) fills in here, so a button always leaves with a real address.
  if (/\{\{/.test(m.body + m.subject)) { const x = Object.assign({}, m.link ? { 'portal.link': m.link } : {}, docFields(m.file, m.link || portalUrl(p))); m = Object.assign({}, m, { body: fill(m.body, p, x), subject: fill(m.subject, p, x) }); }
  const msg = { id: uid('m'), projectId: p.id, dir: 'out', to: m.to || c.email, subject: m.subject, body: mailBtns(m.body), ts: opt.ts || nowISO(), auto: !!opt.auto, status: opt.hold || (opt.ask && mode !== 'log' && autoLevel() === 'ask') ? 'queued' : mode === 'live' ? 'sending' : gmail ? (opt.auto ? 'queued' : 'sending') : 'logged', read: true };
  { const fl = mailFileList(m.files); if (fl.length) msg.files = fl; }
  if (opt.auto && !opt.quiet && !opt.ts) (autoLog(p, `${msg.status === 'queued' ? 'Got an email ready:' : msg.status === 'logged' ? 'Wrote, but could not send because your email is not connected:' : 'Emailed'} "${m.subject}"`, opt.why || 'An automatic email', 'send') || {}).mid = msg.id;
  S.messages.push(msg);
  if (!opt.auto && !opt.bulk) {   // one email written to many people is not a personal reply: it moves nobody along
    if (!p.firstResponseAt) p.firstResponseAt = msg.ts;
    wroteTo(p);
  }
  log(p, 'email', msg.status === 'logged' && !opt.ts ? `Not sent, your email is not connected: ${m.subject}` : `${opt.auto ? 'Automated email' : 'Email'}${msg.status === 'queued' ? ' waiting for your approval' : ''}: ${m.subject}`, opt.ts);
  return msg;
}
/* An email that did not go out must never look sent. A document keeps the id of the email it went with (mailId); docFailed says that email failed
   and nothing has replaced it. mailBroken: the last email Elevate tried was refused for a reason that is not the client's address. */
const mailLost = m => !!m && m.dir === 'out' && (m.status === 'failed' || m.dl === 'bounced');
const docMail = x => (x && x.mailId ? S.messages.find(m => m.id === x.mailId) : null) || null;
const docFailed = x => !!x && x.status === 'sent' && !x.viewedAt && mailLost(docMail(x));
const mailFails = () => { const from = new Date(Date.now() - 14 * 864e5).toISOString(), seen = S.settings.meta.mailSeen || ''; return S.messages.filter(m => m.dir === 'out' && m.status === 'failed' && m.ts > from && m.ts > seen && !m.team); };
function mailBroken() { const l = S.messages.filter(m => m.dir === 'out' && ['sent', 'failed'].includes(m.status) && !/valid email address|sample contact/i.test(m.error || '')), m = l.sort((a, b) => String(a.tried || a.ts).localeCompare(String(b.tried || b.ts))).pop(); return m && m.status === 'failed' ? m.error || 'It was refused.' : ''; }
function gmailErrorText(e) {
  const code = e && e.code;
  if (code === 'needs_reauth') return 'Gmail needs reconnecting. Reconnect it in Claude under Settings, Connectors, then try again.';
  if (code === 'server_not_connected' || code === 'selection_required') return 'Gmail is not connected to this Claude account. Add it under Settings, Connectors.';
  if (code === 'not_in_manifest' || code === 'approval_required' || code === 'consent_required') return 'Gmail access was not allowed for this page, so nothing was sent.';
  if (code === 'blocked_by_policy') return 'Your organization blocks sending email from this page.';
  if (code === 'tool_error') return 'Gmail refused the message: ' + String(e.message || '').slice(0, 140);
  if (code === 'server_unavailable' || code === 'upstream_error') return 'Gmail did not confirm. Check your Sent folder before sending again.';
  return 'Email sending is not available in this view.';
}
async function deliverGmail(msg) {
  if (!CAP.mcp) { msg.status = 'failed'; msg.error = 'Email sending is not available in this view.'; return msg; }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(msg.to || '')) { msg.status = 'failed'; msg.error = 'No valid email address for this client.'; return msg; }
  if (/@example\.(com|org|net)$/i.test(msg.to)) { msg.status = 'failed'; msg.error = 'This is a sample contact. Change their email to a real address to send.'; return msg; }
  msg.status = 'sending';
  try { await CAP.mcp.callTool('Gmail', 'send_message', { to: [msg.to], subject: msg.subject, body: msg.body }); msg.status = 'sent'; msg.ts = nowISO(); msg.error = ''; }
  catch (e) { msg.status = 'failed'; msg.error = gmailErrorText(e); }
  return msg;
}
// by: someone with full access who wrote it on their own link. It shows on the shared page like anything the client writes.
function receiveMessage(p, body, by) {
  const c = contactOf(p);
  S.messages.push({ id: uid('m'), projectId: p.id, dir: 'in', to: S.settings.studio.email, from: (by && by.email) || c.email, subject: 'Message from ' + (by ? by.name : coupleName(c)), body, ts: nowISO(), status: 'received', read: false, ...(by ? { by: by.id } : {}) });
  log(p, 'email', 'New message from ' + (by ? by.name : 'client'));
}

/* ---------- tasks ---------- */
/* People. A lead can have an owner and a task can be for one person. A person is someone who can sign in, or someone on the
   team list who cannot (settings.team). Both are plain ids here; the screens turn them into names. */
// Who a new lead goes to: nobody, one person, or the next person in turn.
function leadOwnerNext() { const m = S.settings.meta || {}, to = m.leadsTo || ''; if (!to) return ''; if (to !== 'turns') return to; const who = (m.turnWho || []).filter(Boolean); if (!who.length) return ''; const i = (Number(m.turnAt) || 0) % who.length; m.turnAt = i + 1; return who[i]; }
// Giving a lead to a person, or to nobody. Open tasks on that lead that were the old owner's go with it.
function setOwner(p, id, name) { const was = p.ownerId || ''; id = id || ''; if (was === id) return false; if (id) p.ownerId = id; else delete p.ownerId; S.tasks.forEach(t => { if (t.projectId === p.id && !t.done && (t.who || '') === was) { if (id) t.who = id; else delete t.who; } }); log(p, 'edit', id ? 'Owner: ' + (name || 'changed') : 'Owner removed'); return true; }
// Someone left the team: their leads and tasks go to the person named (the same person's own login, or whoever the owner picked), or back to nobody.
function personGone(id, to) { if (!id || id === to) return; S.projects.forEach(p => { if (p.ownerId === id) { if (to) p.ownerId = to; else delete p.ownerId; } }); S.tasks.forEach(t => { if (t.who === id) { if (to) t.who = to; else delete t.who; } }); const m = S.settings.meta || {}; if (m.leadsTo === id) m.leadsTo = to || ''; if (m.turnWho) m.turnWho = m.turnWho.filter(x => x !== id); }
// A task on a lead is for that lead's owner unless it names someone else.
function addTask(d) { const lead = d.projectId ? proj(d.projectId) : null, who = d.who != null ? d.who : (lead && lead.ownerId) || ''; const t = { id: uid('t'), title: d.title, projectId: d.projectId || '', due: d.due || '', done: false, auto: !!d.auto, created: nowISO(), notes: d.notes || '', remindAt: d.remindAt || '', repeat: d.repeat || '' }; if (who) t.who = who; S.tasks.push(t); return t; }
/* Ticking off a repeating task adds the next one. */
function setTaskDone(t, on) {
  t.done = !!on; if (!on || !t.repeat || t.repeated) return;
  const step = s => t.repeat === 'daily' ? addDays(s, 1) : t.repeat === 'weekly' ? addDays(s, 7) : addMonths(s, 1);
  t.repeated = true; addTask({ title: t.title, projectId: t.projectId, who: t.who || '', notes: t.notes, repeat: t.repeat, due: step(t.due || today()), remindAt: t.remindAt ? step(t.remindAt.slice(0, 10)) + t.remindAt.slice(10) : '' });
}

/* ---------- smart reminders: to-dos the CRM adds by itself ---------- */
const TASK_RULES = [
  { id: 'lead_reply', label: 'A new lead has had no reply', unit: 'days after they came in', days: 1 },
  { id: 'proposal_wait', label: 'A proposal has not been accepted', unit: 'days after it was sent', days: 3 },
  { id: 'contract_unsigned', label: 'A contract has not been signed', unit: 'days after it was sent', days: 3 },
  { id: 'countersign', label: 'A signed contract needs your signature' },
  { id: 'pay_upcoming', label: 'A payment is coming up', unit: 'days before it is due', days: 3 },
  { id: 'pay_overdue', label: 'A payment is overdue', unit: 'days after the due date', days: 1 },
  { id: 'form_wait', label: 'A questionnaire is not filled in', unit: 'days after it was sent', days: 7 },
  { id: 'wedding_prep', label: 'An event is coming up', unit: 'days before the event', days: 7 }
];
function taskRule(id) { if (id === 'pay_call') return { on: true, days: 0 }; if (/^own_/.test(String(id))) { const o = (S.settings.taskRulesOwn || []).find(r => 'own_' + r.id === id); return { on: !!o && o.on !== false, days: o ? Math.max(0, Number(o.days) || 0) : 0 }; }
  const d = TASK_RULES.find(r => r.id === id) || {}, s = (S.settings.taskRules || {})[id] || {}; return { on: s.on !== false, days: s.days != null && s.days !== '' ? Math.max(0, Number(s.days) || 0) : (d.days || 0) }; }
/* Everything that calls for a reminder right now: one entry per lead, proposal, contract, payment or questionnaire. */
/* How long to keep asking about a late payment: reminders.late is a list of days ([1, 7, 14]). An account that never chose one keeps the
   single email it always had (reminders.after). lateStep says which email is due now, or -1. When several came due at once only the newest is sent.
   reminders.from is the day the schedule was chosen: anything that would have gone out before then is left alone, so switching it on never sends a burst. */
const lateDays = () => { const r = S.settings.reminders || {}; return Array.isArray(r.late) ? r.late.map(Number).filter(n => n > 0).sort((a, b) => a - b).slice(0, 6) : null; };
function lateStep(part, td) {
  const r = S.settings.reminders || {}, l = lateDays(), late = dayDiff(td, part.due), m = part.rem || {}, sent = m.lateN || (m.late ? 1 : 0); if (part.paidAt || !part.due) return -1;
  if (!l) return late > r.after && !m.late ? 0 : -1;
  let at = -1; l.forEach((n, i) => { if (late >= n && i >= sent && (!r.from || addDays(part.due, n) >= r.from)) at = i; }); return at;
}
// Every email in the schedule went out and it is still not paid: three days later it is time to call.
function lateCall(part, td) { const r = S.settings.reminders || {}, l = lateDays(), m = part.rem || {}; return !!(r.on && r.call && l && l.length && !part.paidAt && part.due && (m.lateN || 0) >= l.length && dayDiff(td, part.due) >= l[l.length - 1] + 3); }
function smartWanted(td) {
  const out = [], R = {}, ok = p => p && p.status === 'active', who = p => coupleName(contactOf(p)), since = iso => dayDiff(td, iso ? dayOf(iso) : td);
  TASK_RULES.forEach(r => { R[r.id] = taskRule(r.id); });
  const add = (rule, ref, p, title, due) => out.push({ key: rule + ':' + ref, projectId: p.id, title, due: due || td });
  for (const p of S.projects) {
    if (!ok(p)) continue;
    if (R.lead_reply.on && isNewStage(p) && !p.firstResponseAt && since(p.created) >= R.lead_reply.days) add('lead_reply', p.id, p, `Reply to ${who(p)}`);
    if (R.wedding_prep.on && p.bookedAt && p.eventDate && p.eventDate >= td && dayDiff(p.eventDate, td) <= R.wedding_prep.days) add('wedding_prep', p.id, p, `Prepare for ${who(p)}'s event on ${fmtD(p.eventDate)}`, addDays(p.eventDate, -1));
  }
  for (const pr of S.proposals) { const p = proj(pr.projectId); if (R.proposal_wait.on && ok(p) && !docFailed(pr) && (pr.status === 'sent' || pr.status === 'viewed') && since(pr.sentAt) >= R.proposal_wait.days) add('proposal_wait', pr.id, p, `Follow up on the proposal for ${who(p)}`); }
  for (const c of S.contracts) {
    const p = proj(c.projectId); if (!ok(p)) continue;
    if (R.contract_unsigned.on && !docFailed(c) && (c.status === 'sent' || c.status === 'viewed') && since(c.sentAt) >= R.contract_unsigned.days) add('contract_unsigned', c.id, p, `Remind ${who(p)} to sign the contract`);
    if (R.countersign.on && c.status === 'signed') add('countersign', c.id, p, `Countersign the contract for ${who(p)}`);
  }
  for (const inv of S.invoices) {
    const p = proj(inv.projectId); if (inv.status === 'draft' || !ok(p) || awayInv(p, inv) || invShut(inv)) continue;
    for (const part of inv.schedule) {
      if (part.paidAt || !part.due) continue; const dd = dayDiff(part.due, td);
      if (R.pay_upcoming.on && dd >= 0 && dd <= R.pay_upcoming.days) add('pay_upcoming', part.id, p, `Payment coming up: ${money(part.amount)} from ${who(p)} on ${fmtD(part.due)}`, part.due);
      if (dd < 0 && lateCall(part, td)) { add('pay_call', part.id, p, `Call ${who(p)} about the late payment of ${money(part.amount)}`); continue; }
      if (R.pay_overdue.on && dd < 0 && -dd >= R.pay_overdue.days) add('pay_overdue', part.id, p, `Collect the overdue payment of ${money(part.amount)} from ${who(p)}`);
    }
  }
  // The owner's own reminders: someone has sat in a stage for some days, or a date is coming up or has passed.
  (S.settings.taskRulesOwn || []).forEach(r => { if (!r || r.on === false || !r.title) return; const days = Math.max(0, Number(r.days) || 0), stg = /^stage:/.test(r.when || '') ? r.when.slice(6) : '';
    for (const p of S.projects) { if (!ok(p)) continue;
      if (stg) { if (p.stage === stg && since(p.stageAt || p.created) >= days) add('own_' + r.id, p.id + ':' + stg, p, `${r.title}: ${who(p)}`); }
      else if (r.when === 'before') { if (p.eventDate && p.eventDate >= td && dayDiff(p.eventDate, td) <= days) add('own_' + r.id, p.id, p, `${r.title}: ${who(p)}`, p.eventDate); }
      else if (r.when === 'after') { if (p.eventDate && lastDay(p) < td && dayDiff(td, lastDay(p)) >= days && dayDiff(td, lastDay(p)) <= days + 60) add('own_' + r.id, p.id, p, `${r.title}: ${who(p)}`); } } });
  for (const fs of S.formSends) { const p = proj(fs.projectId), f = S.forms.find(x => x.id === fs.formId); if (R.form_wait.on && ok(p) && fs.status === 'sent' && since(fs.sentAt) >= R.form_wait.days) add('form_wait', fs.id, p, `Remind ${who(p)} to complete ${f ? f.name : 'the questionnaire'}`); }
  return out;
}
function smartTasks(td) { let added = 0, last1 = null;
  const want = smartWanted(td), keys = new Set(want.map(w => w.key)), have = new Set(); let changed = false;
  S.tasks.forEach(t => { if (t.smart) have.add(t.smart); });
  want.forEach(w => { if (have.has(w.key)) return; have.add(w.key); const lead = w.projectId ? proj(w.projectId) : null, t = { id: uid('t'), title: w.title, projectId: w.projectId, due: w.due, done: false, auto: true, smart: w.key, created: nowISO(), notes: '', remindAt: '', repeat: '' }; if (lead && lead.ownerId) t.who = lead.ownerId; S.tasks.push(t); changed = true; added++; last1 = [lead, w.title]; });
  if (added === 1) autoLog(last1[0], 'Added a task: ' + last1[1], 'One of your reminder rules'); else if (added) autoLog(null, `Added ${added} tasks`, 'Your reminder rules');
  // The reason went away (it was signed, paid or answered) or the reminder was switched off: clear the task so the list stays true.
  const off = t => !taskRule(t.smart.split(':')[0]).on, n0 = S.tasks.length;
  S.tasks = S.tasks.filter(t => !(t.smart && !t.done && !keys.has(t.smart) && off(t)));   // switched off: its open reminders go away
  S.tasks.forEach(t => { if (t.smart && !t.done && !keys.has(t.smart)) { t.done = true; t.cleared = true; changed = true; } });
  if (S.tasks.length !== n0) changed = true;
  const old = nowISO().slice(0, 10), n = S.tasks.length; S.tasks = S.tasks.filter(t => !(t.smart && t.done && !keys.has(t.smart) && dayDiff(old, String(t.created).slice(0, 10)) > 180));
  return changed || S.tasks.length !== n;
}
/* A reminder on any task: at its time the task is flagged, and on the server the studio gets an email. */
function taskReminders() {
  const d = new Date(), nl = `${today()}T${pad(d.getHours())}:${pad(d.getMinutes())}`; let changed = false;
  S.tasks.forEach(t => {
    if (t.done || t.hidden || !t.remindAt || t.reminded || t.remindAt > nl) return;
    t.reminded = true; changed = true; emit('task.reminder', proj(t.projectId) || null, { taskId: t.id, title: t.title, due: t.due || '', who: t.who || '' });
    if (typeof document !== 'undefined' && typeof toast === 'function' && (typeof taskMine !== 'function' || taskMine(t))) toast('Reminder: ' + t.title);
  });
  return changed;
}

/* ---------- starter content the owner can clear out ----------
   These emails are sent by Elevate itself (receipts, booking confirmations, payment reminders), so they can be reworded but not removed. */
const SYSTEM_EMAILS = ['autoreply', 'appt', 'apptRemind', 'invoice', 'receipt', 'reminder', 'overdue', 'autopayfail', 'gallery'];
const starterWf = w => !w.own && (!!w.from || /^wf\d+$/.test(w.id)), starterMail = t => !t.own && /^e\d+$/.test(t.id), mailLocked = t => SYSTEM_EMAILS.includes(t.key);
const mailUsedBy = id => S.workflows.filter(w => (w.steps || []).some(s => s.type === 'email' && s.tplId === id));
// Deleting a template never breaks a workflow that uses it: the words move into that workflow first.
function dropMail(id) { const t = S.emailTpls.find(x => x.id === id); if (!t || mailLocked(t)) return false; const keep = s => { if (s.type === 'email' && s.tplId === id) Object.assign(s, { tplId: '', subject: t.subject, body: t.body }); }; S.workflows.forEach(w => (w.steps || []).forEach(keep)); S.runs.filter(r => r.status === 'active').forEach(r => r.steps.forEach(keep)); S.emailTpls = S.emailTpls.filter(x => x.id !== id); return true; }

/* ---------- workflows ---------- */
const UNIT = { minutes: 6e4, hours: 36e5, days: 864e5 };
const TRIGGERS = { lead_created: 'A new lead arrives', stage_entered: 'A lead enters a stage', contract_sent: 'A contract is sent', contract_signed: 'A contract is signed', payment_received: 'A payment is received', appointment_booked: 'A call or session is booked', appointment_ended: 'A call or session ends', form_submitted: 'A form is submitted', invoice_sent: 'An invoice is sent', proposal_accepted: 'A proposal is accepted', message_received: 'The client sends a message', payment_failed: 'A payment fails', appointment_cancelled: 'A call or session is cancelled', appointment_rescheduled: 'A call or session is moved', appointment_noshow: 'Someone is marked as a no-show', appointment_showed: 'Someone is marked as showed up', tag_added: 'A tag is added to the contact', marked_lost: 'A lead is marked lost', no_reply: 'A lead has not replied for some days', before_date: 'A date is coming up', recording_ready: 'A new recording is ready', group_call: 'A group call is starting', manual: 'Started by hand' };
const STEP_TYPES = { email: 'Send email', task: 'Create task', text: 'Send text message', claude: 'Leave a job for your AI', form: 'Send questionnaire', send: 'Send a link, file or document', stage: 'Move to stage', tag: 'Tag the contact', meta: 'Send event to Meta', app: 'Do something in another app' };
// Steps the workflow map adds. A workflow has no limit on steps, and an "If / else" step sends the client down one of two paths.
const STEP_MORE = { quote: 'Create a proposal', if: 'If / else', wait: 'Wait', until: 'Wait until something happens', note: 'Add a note', untag: 'Remove a tag', list: 'Add to the email list', start: 'Start another workflow', stop: 'End this workflow' };
const STEP_ALL = Object.assign({}, STEP_TYPES, STEP_MORE);
/* Workflows that are not about one lead. A recording that is ready, and a repeating group call. Their runs have no project (run.studio), so they can only
   use steps that need nobody: another app, a task, a job for Claude, a wait and an end. What they know is in run.ctx, filled in by studioFill. */
const WF_STUDIO = { recording_ready: ['recording.name', 'recording.link', 'recording.transcript', 'recording.when', 'recording.lead'], group_call: ['call.name', 'call.link', 'call.when'] };
const STUDIO_STEPS = ['app', 'task', 'claude', 'wait', 'stop'];
const wfStudio = w => !!(w && w.trigger && WF_STUDIO[w.trigger.type]);
const studioFill = (text, run) => { const st = S.settings.studio || {}, x = Object.assign({ 'studio.name': st.name || '', 'studio.owner': st.owner || '' }, run.ctx); return String(text == null ? '' : text).replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, k) => (x[k] != null ? x[k] : '')); };
// key: what this run is about. The same recording or the same call on the same day never starts it twice.
function startStudioRun(w, ctx, key) {
  if (key && S.runs.some(r => r.wfId === w.id && r.key === key)) return null;
  const run = { id: uid('r'), wfId: w.id, name: w.name, studio: true, key: key || '', ctx, projectId: '', startedAt: nowISO(), status: 'active', steps: w.steps.map(s => Object.assign(clone(s), { status: 'pending', dueAt: null, doneAt: null })) };
  S.runs.push(run); autoLog(null, `Started the workflow "${w.name}"`, ctx['recording.name'] || ctx['call.name'] || (TRIGGERS[w.trigger.type] || '')); return run;
}
function studioRun(run) {
  let ch = false; for (let n = 0; n < 60; n++) {
    const s = run.steps.find(x => x.status === 'pending'); if (!s) { run.status = 'done'; return true; }
    if (!STUDIO_STEPS.includes(s.type) || s.in) { s.status = 'skipped'; ch = true; continue; }
    if (!s.dueAt) { const last = run.steps.filter(x => x.doneAt).map(x => x.doneAt).sort().pop() || run.startedAt, d = s.delay || {}; s.dueAt = new Date(new Date(last).getTime() + (Number(d.n) || 0) * (UNIT[d.unit] || 0)).toISOString(); ch = true; }
    if (new Date(s.dueAt).getTime() > Date.now()) return ch;
    if (s.type === 'app') { const args = {}; Object.entries(s.args || {}).forEach(([k, v]) => { args[k] = studioFill(v, run); }); emit('action.app', null, { tool: s.tool || '', account: s.account || '', slot: s.slot || '', args, types: s.types || {}, id: run.id + '.' + s.id }); autoLog(null, stepText(s), run.name, 'send'); }
    else if (s.type === 'task' || s.type === 'claude') { const t = addTask({ title: studioFill(s.title, run), projectId: '', due: addDays(today(), s.type === 'task' ? Number(s.dueIn) || 0 : 0), auto: true }); if (s.type === 'claude') t.forClaude = true; }
    else if (s.type === 'stop') run.steps.forEach(x => { if (x !== s && x.status === 'pending') x.status = 'skipped'; });
    s.status = 'done'; s.doneAt = nowISO(); ch = true;
  }
  return ch;
}
/* A recording arrived from Zoom or another tool. slot: which Zoom account it came from ("me", a host, or an extra account). Old ones brought in by an import start nothing. */
function recordingReady(d) {
  const at = Date.parse(d.at || '') || Date.now(); if (Date.now() - at > 7 * 864e5) return 0; const p = d.projectId && proj(d.projectId), t = nameKey(d.title); let n = 0;
  S.workflows.filter(w => w.active && w.trigger.type === 'recording_ready').forEach(w => { const has = nameKey(w.trigger.nameHas), acct = w.trigger.acct || ''; if ((has && !t.includes(has)) || (acct && acct !== (d.slot || ''))) return;
    if (startStudioRun(w, { 'recording.name': String(d.title || 'Recording').slice(0, 160), 'recording.link': d.url || '', 'recording.transcript': d.transcript || '', 'recording.when': fmtD(ymd(new Date(at))) + ' at ' + hm12(new Date(at).getHours() * 60 + new Date(at).getMinutes()), 'recording.lead': p ? coupleName(contactOf(p)) : '' }, 'rec:' + String(d.key || d.url || '').slice(0, 200))) n++; });
  return n;
}
/* "A group call is starting". The owner lists the days and times once. It starts so many minutes before, and a run that comes round up to ten minutes late still counts. */
const callTimes = t => (Array.isArray(t.times) ? t.times : []).filter(x => x && /^[0-6]$/.test(String(x.day)) && /^\d\d:\d\d$/.test(x.time || ''));
function groupCalls() {
  let ch = false; const now = new Date(); S.workflows.filter(w => w.active && w.trigger.type === 'group_call').forEach(w => callTimes(w.trigger).forEach(x => { const early = Math.max(0, Math.min(1440, Number(w.trigger.before) || 0));
    for (const add of [0, 1]) { const day = addDays(today(), add); if (pd(day).getDay() !== Number(x.day)) continue; const start = new Date(pd(day).getTime()); start.setHours(0, hm(x.time), 0, 0); const wait = now - (start.getTime() - early * 6e4); if (wait < 0 || wait >= 10 * 6e4) continue;
      if (startStudioRun(w, groupCtx(w.trigger, x.time), `call:${day}T${x.time}`)) ch = true; } }));
  return ch;
}
const groupCtx = (t, time) => ({ 'call.name': t.callName || 'Group call', 'call.link': /^https?:\/\//i.test(t.link || '') ? t.link : '', 'call.when': hm12(hm(time)) });
// What an "If / else" step can check. The second item says what the check needs: a stage, some words, or a number.
const WF_TESTS = { stage: ['Stage is', 'stage'], not_stage: ['Stage is not', 'stage'], booked: ['Has booked'], not_booked: ['Has not booked'], tag: ['Has the tag', 'text'], no_tag: ['Does not have the tag', 'text'], replied: ['Has replied since this workflow started'], not_replied: ['Has not replied since this workflow started'], paid: ['Has paid something'], not_paid: ['Has paid nothing'], form_done: ['Has filled in this form', 'form'], not_form_done: ['Has not filled in this form', 'form'], call: ['Has a call or session coming up'], no_call: ['Has no call or session coming up'], signed: ['Has signed a contract'], not_signed: ['Has not signed a contract'], has_date: ['Has an event date'], no_date: ['Has no event date'], date_open: ['Their date is open'], date_taken: ['Their date is taken'], place: ['Is in this state or country', 'text'], no_place: ['Did not say where it is'], near: ['Miles from home: up to', 'number'], far: ['Miles from home: more than', 'number'], date_within: ['Event is within this many days', 'number'], source: ['Lead source or ad contains', 'text'], answer: ['Any answer or detail contains', 'text'], said: ['Gave this exact answer', 'answer'] };
function wfTest(t, p, run) {
  const k = t.k, neg = /^(not_|no_)/.test(k), v = String(t.v == null ? '' : t.v).trim().toLowerCase(), c = contactOf(p);
  const is = (() => {
    if (k === 'stage' || k === 'not_stage') return p.stage === t.v;
    if (k === 'booked' || k === 'not_booked') return !!p.bookedAt;
    if (k === 'tag' || k === 'no_tag') return (c.tags || []).some(x => String(x).toLowerCase() === v);
    if (k === 'replied' || k === 'not_replied') return (S.messages || []).concat(S.texts || []).some(m => m.projectId === p.id && m.dir === 'in' && m.ts > run.startedAt);
    if (k === 'paid' || k === 'not_paid') return S.invoices.some(i => i.projectId === p.id && (i.schedule || []).some(x => x.paidAt));
    if (k === 'signed' || k === 'not_signed') return S.contracts.some(x => x.projectId === p.id && (x.status === 'signed' || x.status === 'countersigned'));
    if (k === 'form_done' || k === 'not_form_done') return formDone(p, t.v);
    if (k === 'call' || k === 'no_call') return S.appts.some(a => a.projectId === p.id && a.status !== 'cancelled' && a.start >= remindLimit(0));
    if (k === 'has_date' || k === 'no_date') return !!p.eventDate;
    if (k === 'date_open') return !!p.eventDate && p.eventDate >= today() && !conflictsFor(p).length;
    if (k === 'date_taken') return conflictsFor(p).length > 0;
    if (k === 'place') return inPlace(p, t.v);
    if (k === 'no_place') { const r = placeRead(p); return !!(r.zip || r.st || r.city || (p.place && p.place.lat != null)) || placeWords(p).length > 0; }
    if (k === 'near' || k === 'far') { const mi = milesFromHome(p), n = Number(t.v) || 0; return mi != null && (k === 'near' ? mi <= n : mi > n); }
    if (k === 'said' && String(t.f || '').endsWith('|__end')) { const x = S.formSends.filter(y => y.projectId === p.id && y.formId === t.f.split('|')[0] && y.submittedAt).pop(); return !!x && !!t.v && (x.end || '') === (t.v === '__none' ? '' : t.v); }
    if (k === 'said' && t.op && t.op !== 'is') { const [fid, qid] = String(t.f || '').split('|'), f = S.forms.find(y => y.id === fid), x = S.formSends.filter(y => y.projectId === p.id && y.formId === fid && y.answers && (y.submittedAt || y.answers[qid] != null)).pop(); return !!f && !!x && cfHit({ when: [{ f: qid, op: t.op, v: t.v }] }, f, x.answers); }
    if (k === 'said') { const [fid, qid] = String(t.f || '').split('|'), x = S.formSends.filter(y => y.projectId === p.id && y.formId === fid && y.answers && y.answers[qid] != null).pop(), a = x ? String(x.answers[qid]).trim().toLowerCase() : ''; return !!v && !!a && (a === v || a.split(', ').includes(v)); }
    if (k === 'date_within') return !!p.eventDate && p.eventDate >= today() && p.eventDate <= addDays(today(), Math.max(0, Number(t.v) || 0));
    if (k === 'source') return !!v && (String(p.source || '') + ' ' + JSON.stringify(p.tracking || {})).toLowerCase().includes(v);
    if (k === 'answer') return !!v && JSON.stringify(Object.assign({}, p, { activity: null })).toLowerCase().includes(v);
    return false;
  })();
  return neg ? !is : is;
}
function wfIf(s, p, run) { const ts = (s.tests || []).filter(t => WF_TESTS[t.k]); if (!ts.length) return true; return s.any ? ts.some(t => wfTest(t, p, run)) : ts.every(t => wfTest(t, p, run)); }
// A long question named in a few words: its last sentence, cut at a word.
const shortQ = l => { const s = String(l || '').trim(); if (s.length <= 60) return s; const last = s.split(/(?<=[.!?])\s+/).pop(), t = last.length > 12 ? last : s; return t.length <= 60 ? t : t.slice(0, 58).replace(/\s+\S*$/, '') + '…'; };
function wfTestText(t) { const d = WF_TESTS[t.k]; if (!d) return ''; if (t.k === 'near') return 'It is within ' + (t.v || 0) + ' miles of home'; if (t.k === 'far') return 'It is more than ' + (t.v || 0) + ' miles from home'; if (t.k === 'place') return 'It is in ' + (t.v || ''); if (t.k === 'said') { const [fid, qid] = String(t.f || '').split('|'), f0 = S.forms.find(f => f.id === fid) || {}, q = (f0.fields || []).find(f => f.id === qid); if (qid === '__end') return 'The ending they reached is ' + (t.v === '__none' ? 'the usual thank-you' : '"' + (((f0.ends || []).find(e => e.id === t.v) || {}).name || 'an ending') + '"'); return '"' + (q ? shortQ(cfSaid(q.label, f0)) : 'a question') + '" ' + opWords(t.op) + (['filled', 'empty'].includes(t.op) ? '' : ' ' + (t.v || '')); }
  if (d[1] === 'form') return d[0].replace('this form', '"' + ((S.forms.find(f => f.id === t.v) || {}).name || 'a form') + '"');
  return d[0] + (d[1] === 'stage' ? ' ' + stage(t.v).name : d[1] ? ' ' + (t.v == null ? '' : t.v) : ''); }
// A step inside a path is left out when the client went down the other path (or when the "If" it hangs from was itself left out).
function wfOffPath(run, s) { let cur = s; for (let n = 0; n < 30 && cur.in; n++) { const par = run.steps.find(x => x.id === cur.in); if (!par) return false; if (par.status === 'skipped') return true; if ((cur.path === 'no') === !!par.result) return true; cur = par; } return false; }
// Meta's own events, most used first. metaSend in src/worker.js sends any of these by name.
const META_EVENTS = [['Lead', 'Lead'], ['Schedule', 'Schedule (call booked)'], ['Purchase', 'Purchase (with the booking value)'], ['CompleteRegistration', 'Complete registration'], ['SubmitApplication', 'Submit application'], ['Contact', 'Contact'], ['InitiateCheckout', 'Initiate checkout'], ['AddPaymentInfo', 'Add payment info'], ['StartTrial', 'Start trial'], ['Subscribe', 'Subscribe'], ['ViewContent', 'View content'], ['AddToCart', 'Add to cart'], ['AddToWishlist', 'Add to wishlist'], ['CustomizeProduct', 'Customize product'], ['FindLocation', 'Find location'], ['Search', 'Search'], ['Donate', 'Donate']];
const formDone = (p, id) => S.formSends.some(x => x.projectId === p.id && x.formId === id && (x.submittedAt || x.status === 'submitted' || x.status === 'completed'));
/* "Wait until something happens": holds a client at this step until they do the thing, or until the longest wait is over (0 = as long as it takes). */
const WF_UNTIL = { form: 'They fill in a form', signed: 'They sign the contract', paid: 'A payment comes in', call: 'They book a call or session', reply: 'They reply', booked: 'They book you' };
const lastDone = run => run.steps.filter(x => x.doneAt).map(x => x.doneAt).sort().pop() || run.startedAt;
function untilMet(s, p, run) {
  const since = lastDone(run), k = s.until || 'form';
  if (k === 'form') return s.formId ? formDone(p, s.formId) : S.formSends.some(x => x.projectId === p.id && x.submittedAt && x.submittedAt > run.startedAt);
  if (k === 'signed') return wfTest({ k: 'signed' }, p, run); if (k === 'booked') return !!p.bookedAt; if (k === 'reply') return repliedSince(p, since);
  if (k === 'paid') return S.invoices.some(i => i.projectId === p.id && (i.schedule || []).some(x => x.paidAt && x.paidAt > since));
  if (k === 'call') return S.appts.some(a => a.projectId === p.id && a.status !== 'cancelled' && (s.typeId ? apptIs(a, s.typeId) : !a.plain || !leadOpen(p)) && (a.start >= remindLimit(0) || String(a.created || '') > since));
  return true;
}
const untilText = s => { const f = s.until === 'form' || !s.until ? S.forms.find(x => x.id === s.formId) : null, t = s.until === 'call' && s.typeId ? S.settings.sessionTypes.find(x => x.id === s.typeId) : null; return (WF_UNTIL[s.until || 'form'] || '').toLowerCase().replace('a form', f ? '"' + f.name + '"' : 'any form').replace('a call or session', t ? '"' + t.name + '"' : 'a call or session') + (Number(s.max) > 0 ? `, or ${s.max} ${Number(s.max) === 1 ? 'day passes' : 'days pass'}` : ''); };
// A workflow about bookings can name one booking type. With none named, "is booked" means sales calls, as it always has.
function bookHit(tr, type, ctx) { if (!/^appointment_/.test(type)) return true; if (tr.typeId === '@other') return !ctx.typeId && !((S.settings || {}).sessionTypes || []).some(t => typeNamed(t, ctx.title)); if (!tr.typeId) return !(type === 'appointment_booked' && ctx.plain); return apptIs({ typeId: ctx.typeId, title: ctx.title }, tr.typeId); }
// Calls and sessions that finished in the last day start their workflows once. One that was cancelled, or already marked as missed, starts nothing.
function apptsEnded() {
  const now = remindLimit(0), from = remindLimit(-24); let changed = false;
  S.appts.forEach(a => { if (a.ended || a.status === 'cancelled' || !a.end || a.end > now || a.end < from) return; a.ended = true; changed = true; const p = a.projectId && proj(a.projectId); if (p && a.outcome !== 'noshow') trigger('appointment_ended', p, apptCtx(a)); });
  return changed;
}
function trigger(type, p, ctx = {}) {
  // An imported project stays quiet until the studio turns automation on for it. Workflows that only move the stage send nothing, so a missed or cancelled call still moves its card.
  S.workflows.filter(w => w.active && (!(p && p.noAuto) || callMover(w)) && (!callMover(w) || w.steps.some(s => stageFits(s, p))) && w.trigger.type === type && bookHit(w.trigger, type, ctx) && (type !== 'stage_entered' || stageHit(w.trigger.stageId, ctx.stageId, ctx.from)) && (type !== 'payment_received' || !w.trigger.firstOnly || ctx.first)
    && (type !== 'tag_added' || !String(w.trigger.tag || '').trim() || String(w.trigger.tag).trim().toLowerCase() === String(ctx.tag || '').trim().toLowerCase())
    && (type !== 'form_submitted' || (w.trigger.formId ? w.trigger.formId === ctx.formId : !ctx.lead))).forEach(w => { const run = startRun(w, p, { stageId: type === 'stage_entered' ? ctx.stageId : '', apptId: ctx.apptId, pay: ctx.pay }); if (run && callMover(w) && !autoPaused()) { run.steps.forEach(s => { execStep(run, s, p, nowISO()); s.status = 'done'; s.doneAt = nowISO(); }); run.status = 'done'; } });
}
/* What a cancelled, moved, missed or kept call does to the pipeline is a workflow too. Its stage step says where somebody has to be standing for it to
   move them (step.only): '@call' a "call booked" stage, '@missed' a no-show, cancelled or reschedule stage, '@calls' either, or one stage by its id.
   A workflow that is nothing but such steps, with no waiting, is done on the spot, and does not start at all for someone it would not move. */
const STAGE_ONLY = { '@call': 'a call booked stage', '@missed': 'a no-show, canceled or reschedule stage', '@calls': 'a call booked, no-show, canceled or reschedule stage' };
function stageFits(s, p) {
  if (!s.only) return true; const r = stage(p.stage).role, call = p.stage === 'consult' || r === 'call', miss = p.stage === 'noshow' || ['noshow', 'cancelled', 'resched'].includes(r);
  return p.status === 'active' && (s.only === '@call' ? call : s.only === '@missed' ? miss : s.only === '@calls' ? call || miss : p.stage === s.only);
}
const callMover = w => /^appointment_(cancelled|rescheduled|noshow|showed)$/.test((w.trigger || {}).type) && w.steps.length > 0 && w.steps.every(s => s.type === 'stage' && s.only && !s.in && !Number((s.delay || {}).n));
const handOnly = p => (S.settings.pipelines || []).some(x => x.id === p.pipe && x.auto === false);
/* A workflow that starts on a standard stage also starts when a lead enters a stage of its own pipeline that means the same thing
   (once, not again when it moves between two stages of that meaning). */
function stageHit(want, got, from) {
  if (want === got) return true; const st = S.settings.stages.find(s => s.id === got), r = STD_ROLE[want]; if (!st || !st.only || !r || st.role !== r) return false;
  return ((S.settings.stages.find(s => s.id === from) || {}).role || '') !== r;
}
/* Workflows that start on the clock: a lead who has not answered for some days, and a date that is coming up.
   Each starts once for the email or the date it is about (kept on the project), so a daily look never starts it twice. */
function timeTriggers(td) {
  const ws = S.workflows.filter(w => w.active && (w.trigger.type === 'no_reply' || w.trigger.type === 'before_date')); if (!ws.length) return false;
  let changed = false; const lastOut = {}, lastIn = {};
  if (ws.some(w => w.trigger.type === 'no_reply')) S.messages.forEach(m => { if (!m.projectId) return; if (m.dir === 'in' || m.status === 'received') { if (m.ts > (lastIn[m.projectId] || '')) lastIn[m.projectId] = m.ts; } else if (m.status === 'sent' || m.status === 'logged') { if (m.ts > (lastOut[m.projectId] || '')) lastOut[m.projectId] = m.ts; } });
  for (const w of ws) { const days = Math.max(1, Number(w.trigger.days) || 3);
    for (const p of S.projects) { if (p.status !== 'active' || p.noAuto) continue; const seen = p.wfAt || {};
      if (w.trigger.type === 'no_reply') { const out = lastOut[p.id]; if (!out || (p.autoFrom && out < p.autoFrom) || stage(p.stage).kind !== 'lead' || (lastIn[p.id] || '') > out || dayDiff(td, dayOf(out)) < days || seen[w.id] === out) continue; p.wfAt = Object.assign({}, seen, { [w.id]: out }); startRun(w, p, { force: !!w.again }); changed = true; }
      else { const at = wfDate(p, w.trigger.field); if (!at || at < td || dayDiff(at, td) > days || seen[w.id] === at) continue; if (w.trigger.booked !== false && !p.bookedAt) continue; p.wfAt = Object.assign({}, seen, { [w.id]: at }); startRun(w, p, { force: true }); changed = true; } } }
  return changed;
}
function startRun(w, p, opt = {}) {
  if (!opt.force && S.runs.some(r => r.wfId === w.id && r.projectId === p.id && (!w.again || r.status === 'active'))) return null;   // once per client, unless the workflow is set to run again
  const run = { id: uid('r'), wfId: w.id, name: w.name, onLost: w.trigger.type === 'marked_lost', stopWhenBooked: !!w.stopWhenBooked, stopOnReply: !!w.stopOnReply, why: (TRIGGERS[w.trigger.type] || '').toLowerCase(), stopOnLeave: !!w.stopOnLeave, stageId: opt.stageId || (w.trigger.type === 'stage_entered' && w.trigger.stageId) || (w.stopOnLeave ? p.stage : ''), projectId: p.id, startedAt: opt.ts || nowISO(), status: 'active', steps: w.steps.map(s => Object.assign(clone(s), { status: 'pending', dueAt: null, doneAt: null })) };
  if (opt.pay) run.pay = opt.pay;
  if (opt.apptId) { run.apptId = opt.apptId; if (w.trigger.type === 'appointment_ended') run.afterCall = true; }
  S.runs.push(run); log(p, 'workflow', `Workflow started: ${w.name}`, opt.ts); if (!opt.ts) autoLog(p, `Started the workflow "${w.name}"`, TRIGGERS[w.trigger.type] || 'Started by hand'); return run;
}
function stepDue(step, run, p) {
  const d = step.delay || { n: 0, unit: 'minutes', anchor: 'after_prev' };
  if (d.anchor === 'after_prev') {
    const prev = run.steps.filter(s => s.doneAt).map(s => s.doneAt).sort().pop() || run.startedAt;
    return new Date(new Date(prev).getTime() + d.n * UNIT[d.unit]).toISOString();
  }
  if (d.anchor === 'before_appt' || d.anchor === 'after_appt') { const a = runAppt(run, p); if (!a) return null; const at = d.anchor === 'before_appt' ? a.start : a.end || a.start; return new Date(pd(at.slice(0, 10)).getTime() + hm(at.slice(11, 16)) * 6e4 + (d.anchor === 'before_appt' ? -1 : 1) * d.n * UNIT[d.unit]).toISOString(); }
  const base = d.anchor === 'before_field' || d.anchor === 'after_field' ? wfDate(p, d.field) : /^after/.test(d.anchor) ? lastDay(p) : p.eventDate; if (!base) return null;
  const day = addDays(base, /^before/.test(d.anchor) ? -d.n : d.n);
  return new Date(pd(day).getTime() + 9 * 36e5).toISOString();
}
// The booking a run is about: the one that started it, or the client's next one.
const runAppt = (run, p) => (run.apptId ? S.appts.find(a => a.id === run.apptId && a.status !== 'cancelled') : S.appts.filter(a => a.projectId === p.id && a.status !== 'cancelled' && a.start >= remindLimit(0)).sort((a, b) => a.start.localeCompare(b.start))[0]) || null;
// {{payment.amount}} and {{payment.label}}: the payment that started this workflow, else the last one that came in.
const runPay = (p, run) => { if (run && run.pay) return run.pay; const l = S.invoices.filter(i => i.projectId === p.id).flatMap(i => i.schedule || []).filter(x => x.paidAt).sort((a, b) => a.paidAt.localeCompare(b.paidAt)).pop(); return l ? { amount: money(l.amount), label: l.label } : null; };
const runFill = (text, p, run, extra) => fill(text, p, Object.assign(/\{\{\s*payment\.(amount|label)/.test(String(text)) ? (y => (y ? { 'payment.amount': y.amount, 'payment.label': y.label } : {}))(runPay(p, run)) : {}, run && run.apptId ? apptMap(S.appts.find(a => a.id === run.apptId) || null) : {}, run && run.fsId ? (fs => (fs ? { 'form.link': formLink(p, fs) } : {}))(S.formSends.find(x => x.id === run.fsId)) : {}, extra || {}));
// The body of an email a workflow sends: the same, with the booking's links as buttons.
const runMail = (text, p, run, extra) => runFill(apptMail(text, apptMap(run && run.apptId ? S.appts.find(a => a.id === run.apptId) || null : apptFor(p))), p, run, extra);
// Why a step has no time yet, in words, for the list of what is running.
const dueWhy = s => { const a = (s.delay || {}).anchor || ''; return s.type === 'until' ? 'Waiting until ' + untilText(s) : /_appt$/.test(a) ? 'Waiting for a call or session to be booked' : /_field$/.test(a) ? 'Waiting for a date: ' + wfDateName(s.delay.field) : /_event$/.test(a) ? 'Waiting on the event date' : 'Waiting'; };
function delayText(d) {
  if (!d || (d.anchor === 'after_prev' && !d.n)) return 'Right away';
  if (d.anchor === 'after_prev') return `Wait ${d.n} ${d.n === 1 ? d.unit.slice(0, -1) : d.unit}`;
  const u = `${d.n} ${/_appt$/.test(d.anchor) ? (d.n === 1 ? String(d.unit || 'days').slice(0, -1) : d.unit || 'days') : d.n === 1 ? 'day' : 'days'} ${/^before/.test(d.anchor) ? 'before' : 'after'} `;
  if (/_appt$/.test(d.anchor)) return u + (d.anchor === 'before_appt' ? 'the call or session' : 'the call or session ends'); return u + (/_field$/.test(d.anchor) ? wfDateName(d.field).replace(/^The /, 'the ') : 'the event');
}
function stepText(s) {
  if (s.type === 'email') { const t = S.emailTpls.find(x => x.id === s.tplId); return 'Send email: ' + (t ? t.name : s.subject || (s.body ? 'Untitled' : 'template missing')); }
  if (s.type === 'quote') { const n = (s.packageIds || []).map(id => (pkg(id) || {}).name).filter(Boolean); return 'Create a proposal: ' + (n.length ? n.join(', ') : 'the packages that fit'); }
  if (s.type === 'task') return 'Create task: ' + (s.title || 'Untitled');
  if (s.type === 'form') { const f = S.forms.find(x => x.id === s.formId); return 'Send questionnaire: ' + (f ? f.name : 'form missing'); }
  if (s.type === 'stage') return 'Move to ' + stage(s.stageId).name + (s.only ? `, only from ${STAGE_ONLY[s.only] || stage(s.only).name}` : '');
  if (s.type === 'tag') return 'Tag contact: ' + (s.title || '');
  if (s.type === 'app') return (s.appName || 'Another app') + ': ' + (s.toolName || 'no action chosen yet');
  if (s.type === 'meta') return 'Send to Meta: ' + (s.metaCustom != null ? metaName(s.metaCustom) || 'custom event' : s.metaEvent || 'Lead');
  if (s.type === 'text') return 'Text: ' + (s.title || '');
  if (s.type === 'claude') return 'Job for your AI: ' + (s.title || '');
  if (s.type === 'if') return 'If ' + (((l, j) => (l.length > 3 ? l.slice(0, 2).join(j) + ', ' + (s.any ? 'or ' : 'and ') + (l.length - 2) + ' more' : l.join(j)))((s.tests || []).map(wfTestText).filter(Boolean), s.any ? ' or ' : ' and ') || 'always');
  if (s.type === 'wait') return 'Wait';
  if (s.type === 'until') return 'Wait until ' + untilText(s);
  if (s.type === 'send') return 'Send ' + sendWhat(s);
  if (s.type === 'note') return 'Add a note: ' + (s.title || '');
  if (s.type === 'untag') return 'Remove tag: ' + (s.title || '');
  if (s.type === 'list') return 'Add to the email list' + (s.title ? ', tag: ' + s.title : '');
  if (s.type === 'start') { const w = S.workflows.find(x => x.id === s.wfId); return 'Start workflow: ' + (w ? w.name : 'workflow missing'); }
  if (s.type === 'stop') return 'End this workflow';
  return s.type;
}
/* ---------- the "Send" step: a booking link, a guide, or a document that is ready ---------- */
const WF_SEND = { booking: 'A booking link', file: 'A file, such as a pricing guide', link: 'A link', proposal: 'Their proposal', invoice: 'Their invoice', contract: 'Their contract' };
const SEND_DOC = { proposal: 'proposals', invoice: 'invoices', contract: 'contracts' };
const SEND_MAIL = { booking: ['Pick a time', 'Hi {{client.firstName}},\n\nPick a time that suits you here: {{send.link}}\n\n{{studio.owner}}'], file: ['Here is the guide I mentioned', 'Hi {{client.firstName}},\n\nYou can read it here: {{send.link}}\n\nAsk me anything. I am happy to help.\n\n{{studio.owner}}'], link: ['Something for you', 'Hi {{client.firstName}},\n\nHere is the link: {{send.link}}\n\n{{studio.owner}}'], proposal: ['Your proposal is ready', 'Hi {{client.firstName}},\n\nYour proposal is ready to look through here: {{send.link}}\n\n{{studio.owner}}'], invoice: ['Your invoice', 'Hi {{client.firstName}},\n\nYour invoice is ready here: {{send.link}}\n\n{{studio.owner}}'], contract: ['Your agreement is ready to sign', 'Hi {{client.firstName}},\n\nYour agreement is ready to read and sign here: {{send.link}}\n\n{{studio.owner}}'] };
function sendWhat(s) { const t = s.what === 'booking' && s.typeId ? S.settings.sessionTypes.find(x => x.id === s.typeId) : null; return s.what === 'file' ? 'a file: ' + (s.fileName || 'none chosen yet') : s.what === 'link' ? 'a link: ' + (s.url || 'none yet') : t ? 'the booking link for ' + t.name : (WF_SEND[s.what] || 'a link').toLowerCase().replace(/^their/, 'their'); }
// The document to send: the newest one of that kind that is still a draft. Example prices never go out.
function sendDoc(s, p) { const l = SEND_DOC[s.what]; if (!l) return null; return S[l].filter(x => x.projectId === p.id && x.status === 'draft' && !x.payerId && (s.what !== 'invoice' || invTotals(x).total > 0) && (s.what !== 'proposal' || ((x.packageIds || []).length && !quotePacks({ packageIds: x.packageIds }, p).some(k => k.example)))).pop() || null; }
const sentSince = (s, p, run) => S[SEND_DOC[s.what]].some(x => x.projectId === p.id && x.status !== 'draft' && x.status !== 'void' && x.sentAt && x.sentAt > run.startedAt);
function sendLink(s, p) {
  const base = typeof PORTAL_BASE === 'string' ? PORTAL_BASE : '';
  if (s.what === 'booking') { const t = S.settings.sessionTypes.find(x => x.id === s.typeId), all = fieldMap(p)['scheduler.link']; return t && t.slug && !calBooking() && /^http/.test(all) ? all + '/' + t.slug : all; }
  if (s.what === 'link') return /^https?:\/\//i.test(s.url || '') ? s.url : '';
  if (s.what === 'file') return s.fileUrl || (p.portalToken && s.fileId ? base + '/api/public/portal/' + p.portalToken + '/files/' + s.fileId : '');
  return fieldMap(p)['portal.link'];
}
function sendRun(run, s, p, ts) {
  const m = SEND_MAIL[s.what] || SEND_MAIL.link; let doc = null; if (SEND_DOC[s.what]) { doc = sendDoc(s, p); if (!doc) { s.status = 'pending'; delete s.asked; return false; } }
  if (doc) { doc.via = 'email'; if (s.what === 'proposal') sendProposal(doc); else if (s.what === 'contract') sendContract(doc); else { sendInvoice(doc); emit('invoice.sent', p, { invoice: doc.number, total: invTotals(doc).total }); } }
  if (s.what === 'file' && s.fileId && !s.fileUrl) { p.given = (p.given || []).filter(x => x !== s.fileId).concat(s.fileId).slice(-40); }   // this client's own link may open this file, and nobody else's
  const x = Object.assign({ 'send.link': sendLink(s, p) }, doc ? fileFields({ kind: s.what, id: doc.id }, fill('{{portal.link}}', p)) : {}), sent = sendEmail(p, { subject: runFill(s.subject || m[0], p, run, x), body: runMail(s.body || m[1], p, run, x) }, { auto: true, ts, quiet: true }); if (doc && sent) doc.mailId = sent.id; return true;
}
// A step whose words say where a booking is, while its Zoom or Meet link is still on its way.
function stepLinkless(s, run, p) {
  if (!['email', 'text', 'send'].includes(s.type)) return false; const a = run.apptId ? S.appts.find(x => x.id === run.apptId) : apptFor(p); if (!a || !a.linkWait) return false;
  const t = s.type === 'email' && s.tplId ? S.emailTpls.find(x => x.id === s.tplId) : null; return /appt\.where/.test([s.title, s.subject, s.body, t && t.subject, t && t.body].join(' '));
}
function execStep(run, s, p, ts) {
  if (s.type === 'send') { if (sendRun(run, s, p, ts) === false) return false; }
  else if (s.type === 'quote') { if (!quoteSend(run, s, p)) { s.status = 'approval'; return false; } }   // example prices, or no packages: it stays with the owner
  else if (s.type === 'email' && wantsSamples(s) && !sampleWork()) { s.status = 'skipped'; s.doneAt = nowISO(); autoLog(p, 'Left out an email: "' + (s.subject || 'sample work') + '"', 'No links to your work are saved yet. Add them on the workflow.'); return true; }
  else if (s.type === 'email') {
    // An email step uses a saved template, or its own words (email sequences). The automatic first reply swaps to an away reply when one applies.
    const t = S.emailTpls.find(x => x.id === s.tplId), away = t && t.key === 'autoreply' ? awayReply() : null;
    const m = away || (t ? t : s.subject || s.body ? { subject: s.subject || '', body: s.body || '' } : null);
    if (m) { const msg = sendEmail(p, { subject: runFill(m.subject, p, run), body: runMail(m.body, p, run), files: t && m === t ? t.files : !t ? s.files : [] }, { auto: true, ts, quiet: true, hold: !!s.draft }); if (s.draft) msg.draft = true; }   // a draft waits on Home for the owner to finish it
  }
  else if (s.type === 'task') addTask({ title: runFill(s.title, p, run), projectId: p.id, due: addDays(today(), Number(s.dueIn) || 0), auto: true });
  else if (s.type === 'text') sendText(p, runFill(s.title, p, run), { auto: true, ts });
  // Claude cannot be woken up from here. The job waits in a list Claude reads when the owner asks it to (or on a schedule set in Claude).
  else if (s.type === 'claude') { const t = addTask({ title: fill(s.title, p), projectId: p.id, due: today(), auto: true }); t.forClaude = true; }
  else if (s.type === 'form') { const fs = sendForm(p, s.formId, { ts }); if (fs) run.fsId = fs.id; }
  else if (s.type === 'stage' && s.fwd) stageForward(p, s.stageId);
  else if (s.type === 'stage' && s.only) { if (stageFits(s, p) && !(s.keep && handOnly(p))) setStage(p, s.stageId, { auto: true, step: true }); }
  else if (s.type === 'stage') setStage(p, s.stageId, { auto: true, step: true });
  else if (s.type === 'tag') { const c = contactOf(p); c.tags = c.tags || []; if (s.title && !c.tags.includes(s.title)) { c.tags.push(s.title); trigger('tag_added', p, { tag: s.title }); } }
  else if (s.type === 'untag') { const c = contactOf(p); if (c.tags) c.tags = c.tags.filter(x => x !== s.title); }
  else if (s.type === 'list') { const c = contactOf(p); listJoin({ email: c.email, name: c.name, tags: [s.title], source: 'Workflow: ' + run.name }); }
  else if (s.type === 'if') s.result = wfIf(s, p, run);
  else if (s.type === 'note') log(p, 'note', 'Note: ' + fill(s.title || '', p));
  else if (s.type === 'start') { const w = S.workflows.find(x => x.id === s.wfId); if (w && w.id !== run.wfId) startRun(w, p); }
  else if (s.type === 'stop') run.steps.forEach(x => { if (x !== s && x.status === 'pending') x.status = 'skipped'; });
  // These two leave the CRM, so the server sends them (see "workflow steps that reach outside" in src/worker.js). The id stops a repeat.
  else if (s.type === 'meta') { const own = s.metaCustom != null ? metaName(s.metaCustom) : '', nm = own || s.metaEvent || 'Lead', c = contactOf(p);
    if (s.once) { if ((c.metaSent || {})[nm]) { s.status = 'skipped'; s.doneAt = nowISO(); s.note = 'Already sent for this person'; log(p, 'workflow', `"${nm}" was not sent to Meta again: it was already sent for this person`); return true; } c.metaSent = Object.assign({}, c.metaSent, { [nm]: nowISO() }); }
    emit('action.meta', p, own ? { name: own, custom: true, id: run.id + '.' + s.id } : { name: nm, id: run.id + '.' + s.id }); }
  else if (s.type === 'app') { const args = {}; Object.entries(s.args || {}).forEach(([k, v]) => { args[k] = fill(String(v == null ? '' : v), p); }); emit('action.app', p, { tool: s.tool || '', account: s.account || '', slot: s.slot || '', args, types: s.types || {}, id: run.id + '.' + s.id }); }   // sent through the studio's Composio account
  s.status = 'done'; s.doneAt = nowISO(); { const did = stepDid(s, p); if (did) { const a = autoLog(p, did[0], runWhy(run), did[1]) || {}, m = did[1] === 'send' ? S.messages[S.messages.length - 1] : null; if (m && m.auto && m.projectId === p.id) a.mid = m.id; } }
}
/* ---------- text messages ----------
   A text is saved as "sending"; the server sends it through the studio's own Twilio number (deliverTexts in src/worker.js). */
const phoneKey = v => String(v || '').replace(/\D/g, '').slice(-10);
const phoneE164 = v => { const d = String(v || '').replace(/[^\d+]/g, ''); if (/^\+\d{8,15}$/.test(d)) return d; const n = d.replace(/\D/g, ''); return n.length === 10 ? '+1' + n : n.length === 11 && n[0] === '1' ? '+' + n : ''; };
// The people a phone number belongs to: a client, or their partner.
const phoneWho = v => { const k = phoneKey(v); return k.length < 10 ? [] : S.contacts.filter(c => phoneKey(c.phone) === k || (c.partnerPhone && phoneKey(c.partnerPhone) === k)); };
/* The assistant that answers texts. Off until the owner turns it on. "ask" writes a draft and waits; "send" answers by itself. */
function textAiCfg() { const t = S.settings.textAi || {}, hr = v => (/^\d{2}:\d{2}$/.test(v || '') ? v : ''); return { on: !!t.on, mode: t.mode === 'send' ? 'send' : 'ask', name: String(t.name || '').trim().slice(0, 40) || 'the assistant', tone: String(t.tone || '').slice(0, 300), rules: String(t.rules || '').slice(0, 1500), from: hr(t.from), to: hr(t.to), pause: [1, 4, 12, 24, 72].includes(Number(t.pause)) ? Number(t.pause) : 4 }; }
/* The same for Instagram messages. It only ever answers: a chat has to have a message from that person in the last day (igOpen), and nothing
   here can write to someone who never wrote first. app: the owner lets a connected assistant send without an OK. who "new": only chats that began after it was switched on. */
function igAiCfg() { const t = S.settings.igAi || {}, hr = v => (/^\d{2}:\d{2}$/.test(v || '') ? v : ''); return { on: !!t.on, mode: t.mode === 'send' ? 'send' : 'ask', who: t.who === 'new' ? 'new' : 'all', since: String(t.since || ''), name: String(t.name || '').trim().slice(0, 40) || 'the assistant', tone: String(t.tone || '').slice(0, 300), about: String(t.about || '').slice(0, 1500), rules: String(t.rules || '').slice(0, 1500), book: String(t.book || ''), prices: !!t.prices, tell: t.tell !== false, app: !!t.app, bg: !!t.bg, from: hr(t.from), to: hr(t.to), pause: [1, 4, 12, 24, 72].includes(Number(t.pause)) ? Number(t.pause) : 12 }; }
const IG_DAY = 864e5, igThread = sub => igSort((S.texts || []).filter(t => t.ch === 'ig' && t.igSub === sub)), igLastIn = sub => igThread(sub).filter(t => t.dir === 'in').slice(-1)[0] || null;
// Whether an automatic answer is still allowed: they wrote, and it was less than a day ago (a little early, so it is never sent at the last second).
const igOpen = sub => { const t = igLastIn(sub); return !!t && Date.now() - Date.parse(t.ts) < IG_DAY - 6e5; };
function sendText(p, body, opt = {}) {
  const c = contactOf(p), to = phoneE164(opt.to || c.phone), text = String(body || '').trim().slice(0, 1200), media = opt.media && /^https?:\/\//.test(opt.media.url || '') ? { url: String(opt.media.url).slice(0, 600), type: String(opt.media.type || '').slice(0, 60), name: String(opt.media.name || '').slice(0, 120) } : null; if (!text && !media) return null;
  const wa = !!opt.wa, why = !to ? 'No mobile number for this client.' : c.noText && !wa ? 'This client replied STOP, so texts to them are off.' : '';
  const t = { id: uid('x'), projectId: p.id, dir: 'out', to, body: text, ts: opt.ts || nowISO(), auto: !!opt.auto, status: why ? 'failed' : 'sending', error: why };
  if (opt.ai) { t.ai = true; t.aiName = opt.aiName || ''; }   // written by the assistant
  if (opt.by) t.by = opt.by; if (opt.draft && !why) t.status = 'draft';
  if (wa) t.wa = true;   // sent on WhatsApp, from the studio's WhatsApp number in Twilio
  if (opt.via === 'sb' && !wa) t.via = 'sb';   // sent through Sendblue: iMessage to an iPhone, a text to anyone else
  if (media) t.media = media;
  (S.texts = S.texts || []).push(t); if (!why && !opt.draft) log(p, 'text', wa ? 'WhatsApp message sent' : opt.ai ? 'The assistant answered a text' : opt.auto ? 'Text sent automatically' : 'Text sent'); return t;
}
/* ---------- Instagram messages (through the studio's own ManyChat account) ----------
   Kept in the same list as texts, marked ch "ig". A reply is saved as "sending"; the server hands it to ManyChat (deliverDms in src/worker.js).
   igSub is the person's contact number in ManyChat: the only thing a reply needs. */
const igKey = v => String(v || '').trim().toLowerCase().replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/^@/, '').replace(/[/?#\s].*$/, '');
/* The Instagram pipeline. A conversation's stage is kept on its messages: the newest message that has one (igAt) wins, and each new
   message copies it forward so trimming old messages never loses it. With none set: linked to a client is "Moved to pipeline",
   answered is "In conversation", otherwise "New message". */
const IG_STAGES = [['new', 'New message'], ['talk', 'In conversation'], ['follow', 'Follow up'], ['qual', 'Qualified'], ['moved', 'Moved to pipeline'], ['no', 'Not a fit']];
/* The studio's own columns: settings.igCols = [{ id, name, off }], in their order. The six above keep their ids, because "moved" and "follow" mean something;
   they can be renamed and hidden, never removed. A chat in a column that was removed goes back to where it would stand by itself (see igState). */
function igCols() { const own = Array.isArray(S.settings.igCols) ? S.settings.igCols.filter(x => x && x.id) : [], l = own.map(x => ({ id: x.id, name: x.name || (IG_STAGES.find(s => s[0] === x.id) || [])[1] || 'Column', off: !!x.off && x.id !== 'new', own: !IG_STAGES.some(s => s[0] === x.id) })); IG_STAGES.forEach(s => { if (!l.some(x => x.id === s[0])) l.push({ id: s[0], name: s[1], off: false, own: false }); }); return l; }
const igHas = id => IG_STAGES.some(s => s[0] === id) || (S.settings.igCols || []).some(x => x.id === id);
/* What Elevate keeps about one person on Instagram: photo, names, whether they follow you, and what was deleted here.
   gone: Instagram's ids of deleted messages, hid: everything up to this moment was deleted. Both stop the next read from bringing it back. */
const igPerson = sub => (S.igPeople || []).find(x => x.id === sub) || null;
function igPersonOf(sub) { S.igPeople = S.igPeople || []; let x = igPerson(sub); if (!x) { const t = (S.texts || []).find(y => y.ch === 'ig' && y.igSub === sub); x = { id: sub, projectId: t ? t.projectId || '' : '' }; S.igPeople.push(x); } return x; }
const igSort = l => l.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
function igState(sub) {
  const ts = igSort((S.texts || []).filter(t => t.ch === 'ig' && t.igSub === sub && t.status !== 'draft')); let best = null; ts.forEach(t => { if (t.igAt && (!best || t.igAt >= best.igAt)) best = t; });
  const last = ts[ts.length - 1] || null, linked = ts.some(t => t.projectId && proj(t.projectId)), set = best && igHas(best.igStage);
  return { stage: set ? best.igStage : linked ? 'moved' : ts.some(t => t.dir === 'out') ? 'talk' : 'new', follow: set ? best.igFollow || '' : '', last, linked, set: !!set, n: ts.length };
}
function setIgStage(sub, stage, follow) {
  const st = igState(sub); if (!st.last || !igHas(stage)) return false;
  st.last.igStage = stage; st.last.igFollow = /^\d{4}-\d{2}-\d{2}$/.test(follow || '') ? follow : ''; st.last.igAt = nowISO(); return true;
}
const igCarry = (t, st, stage) => { if (st.set || stage) { t.igStage = stage || st.stage; t.igFollow = stage ? '' : st.follow; t.igAt = nowISO(); } return t; };
/* opt.media { url, type } sends a photo, voice message or video; opt.re is the message being answered; opt.heart sends Instagram's own heart. */
function sendDm(sub, body, opt = {}) {
  const text = String(body || '').trim().slice(0, 1000), id = String(sub || '').trim(), md = opt.media && /^https?:\/\//.test(String(opt.media.url || '')) ? { url: opt.media.url, type: opt.media.type || '' } : null; if ((!text && !md) || !id) return null;
  if (!opt.draft) S.texts = (S.texts || []).filter(t => !(t.ch === 'ig' && t.igSub === id && t.ai && t.status === 'draft'));   // an answer that was waiting is out of date once something else is sent
  const all = igSort((S.texts || []).filter(t => t.ch === 'ig' && t.igSub === id)), last = all.slice(-1)[0], p = last ? proj(last.projectId) : null, who = igPerson(id) || {}, inn = all.filter(t => t.dir === 'in').slice(-1)[0];
  const t = { id: uid('x'), ch: 'ig', projectId: p ? p.id : '', igSub: id, igName: (last && last.igName) || who.name || '', igUser: (last && last.igUser) || who.user || '', dir: 'out', body: md ? '' : text, ts: opt.ts || nowISO(), auto: !!opt.auto, status: 'sending', error: '' };
  if (md) t.medias = [md]; if (opt.heart) t.heart = true; if (opt.re) t.re = String(opt.re);
  if (opt.ai) { t.ai = true; t.aiName = opt.aiName || ''; if (!inn || !igOpen(id)) return null; } if (opt.by) t.by = opt.by; if (opt.draft) { t.status = 'draft'; (S.texts = S.texts || []).push(t); return t; }   // an assistant only ever answers
  if (!opt.auto && !opt.ai && inn && Date.now() - Date.parse(inn.ts) > 864e5) t.late = true;   // a person answering after a day: Instagram has its own rule for that
  { const st = igState(id); igCarry(t, st, st.set && st.stage === 'new' ? 'talk' : ''); }
  (S.texts = S.texts || []).push(t); if (p) log(p, 'text', opt.ai ? 'The assistant answered an Instagram message' : 'Instagram message sent'); if (md && text) sendDm(id, text, Object.assign({}, opt, { media: null, re: '', ts: new Date(Date.parse(t.ts) + 5).toISOString() })); return t;
}
function linkDm(sub, pid) { const p = proj(pid); if (!p) return false; const c = contactOf(p); if (c) c.igSub = sub; (S.texts || []).forEach(t => { if (t.ch === 'ig' && t.igSub === sub) t.projectId = p.id; }); igPersonOf(sub).projectId = p.id; setIgStage(sub, 'moved', ''); return true; }
/* ---------- away replies: a different first reply when the studio cannot answer ---------- */
function awayKind() {
  const a = S.settings.away; if (!a) return '';
  const d = new Date(), td = ymd(d), mins = d.getHours() * 60 + d.getMinutes();
  if (a.travel && a.travel.on && a.travel.from && a.travel.to && td >= a.travel.from && td <= a.travel.to) return 'travel';
  if (a.wedding && a.wedding.on && S.projects.some(p => p.status === 'active' && p.bookedAt && evOn(p, td))) return 'wedding';
  if (a.sleep && a.sleep.on) { const f = hm(a.sleep.from || '22:00'), t = hm(a.sleep.to || '08:00'); if (f > t ? (mins >= f || mins < t) : (mins >= f && mins < t)) return 'sleep'; }
  return '';
}
function awayReply() { const k = awayKind(); return k ? { subject: S.settings.away[k].subject, body: S.settings.away[k].body } : null; }
function approveStep(runId, idx, skip) {
  const run = S.runs.find(r => r.id === runId); if (!run) return; const s = run.steps[idx], p = proj(run.projectId);
  if (skip) { s.status = 'skipped'; s.doneAt = nowISO(); } else execStep(run, s, p);
  tick();
}
function runNow(runId) { const run = S.runs.find(r => r.id === runId); if (!run) return; const s = run.steps.find(x => x.status === 'pending'); if (s) { s.dueAt = nowISO(); s.now = true; } tick(); }
function tick(force) {
  if (HOSTED && !force) return false; /* the server runs automations in the hosted app */
  let changed = false; const td = today();
  if (ensureStages()) changed = true;
  if (ensureTypes()) changed = true;
  if (ensureTitles()) changed = true;
  if (S.projects.some(p => p.status === 'active' && p.portalToken && !p.slugs)) { S.projects.forEach(p => { if (p.status === 'active' && p.portalToken && !p.slugs) setPortalName(p, slugFor(p), true); }); changed = true; }   // everyone's link gets their names; the plain one keeps working
  if (!(S.settings.mails || {}).v) { mailCfg(); changed = true; }
  if (schedFlows()) changed = true;
  if (apptsEnded()) changed = true;
  if (linksLate()) changed = true;
  if (groupCalls()) changed = true;
  const off = autoPaused();   // "Pause everything": what starts now is kept, and nothing goes out (see heldItems in auto.js)
  for (const run of S.runs) {
    if (run.status !== 'active' || off) continue;
    if (run.studio) { if (studioRun(run)) changed = true; continue; }
    const p = proj(run.projectId);
    if (!p || (p.status !== 'active' && !(run.onLost && p.status === 'lost'))) { run.status = 'stopped'; changed = true; continue; }   // a workflow that starts on "marked lost" is the one kind that runs for a lost lead
    for (let guard = 0; guard < 400; guard++) {
      const s = run.steps.find(x => x.status === 'pending' || x.status === 'approval');
      if (!s) { run.status = 'done'; changed = true; break; }
      if (s.status === 'approval' && s.type === 'quote' && s.propId) { const pr = quoteOf(s); if (!pr || pr.status !== 'draft') { s.status = pr ? 'done' : 'skipped'; s.doneAt = nowISO(); changed = true; continue; } }   // the owner sent or deleted that proposal by hand
      if (s.status === 'approval') break;
      if (s.in && wfOffPath(run, s)) { s.status = 'skipped'; changed = true; continue; }
      if (run.stopWhenBooked && p.bookedAt) { run.status = 'stopped'; changed = true; break; }
      if (run.stopOnLeave && run.stageId && p.stage !== run.stageId && !(stage(run.stageId).role === 'call' && stage(p.stage).role === 'call')) { run.status = 'stopped'; changed = true; break; }   // the client moved on, so the sequence for that step ends (from one "call booked" stage to another, such as unconfirmed to confirmed, is not moving on)
      if (run.afterCall) { const a = S.appts.find(x => x.id === run.apptId); if (!a || a.status === 'cancelled' || a.outcome === 'noshow') { run.status = 'stopped'; log(p, 'workflow', `Workflow stopped, the call did not happen: ${run.name}`); changed = true; break; } }   // marked as missed before this step came round
      const anc = (s.delay || {}).anchor || 'after_prev';
      if (/_appt$/.test(anc) && !s.now && run.apptId && !runAppt(run, p)) { s.status = 'skipped'; s.doneAt = nowISO(); autoLog(p, 'Left out a step: ' + stepText(s), 'The booking it was about was cancelled'); changed = true; continue; }
      if (anc === 'before_appt' && !s.now) { const a = runAppt(run, p); if (a && a.start <= remindLimit(0)) { s.status = 'skipped'; s.doneAt = nowISO(); changed = true; continue; } }   // too late to say anything "before" it
      if (s.type === 'until') { if (s.now || untilMet(s, p, run)) { s.result = true; s.status = 'done'; s.doneAt = nowISO(); changed = true; continue; } if (Number(s.max) > 0) { const end = new Date(new Date(lastDone(run)).getTime() + Number(s.max) * UNIT.days).toISOString(); if (s.dueAt !== end) { s.dueAt = end; changed = true; } if (end <= nowISO()) { s.result = false; s.doneAt = nowISO(); changed = true; if (s.then === 'stop') { s.status = 'done'; run.status = 'stopped'; log(p, 'workflow', `Workflow ended, nothing happened in time: ${run.name}`); break; } s.status = 'done'; continue; } } break; }
      if (!s.dueAt || (anc !== 'after_prev' && !s.now)) { const due = stepDue(s, run, p); if (due !== s.dueAt) { s.dueAt = due; changed = true; } }   // counted from a date: it follows the date when the date moves
      if (!s.dueAt || new Date(s.dueAt).getTime() > Date.now()) break;
      if (run.stopOnReply && repliedSince(p, run.startedAt)) { run.status = 'stopped'; log(p, 'workflow', `Workflow stopped, they replied: ${run.name}`); changed = true; break; }
      if (geoTests(s) && milesFromHome(p) === undefined && typeof document === 'undefined') { if (!p.geoAsk) { p.geoAsk = true; changed = true; } break; }   // the server looks the place up, then this step runs
      if (s.type === 'send' && SEND_DOC[s.what] && !sendDoc(s, p)) { if (sentSince(s, p, run)) { s.status = 'done'; s.doneAt = nowISO(); changed = true; continue; } if (!s.asked) { s.asked = true; addTask({ title: `Get the ${s.what} ready for ${coupleName(contactOf(p))}. The workflow "${run.name}" sends it as soon as it is saved.`, projectId: p.id, due: today(), auto: true }); changed = true; } break; }
      if (stepLinkless(s, run, p)) break;   // it says where the call is, and the Zoom link is still being made
      if (stepAsks(s, p)) { if (s.type === 'quote') quoteMake(run, s, p); s.status = 'approval'; changed = true; break; }
      execStep(run, s, p, s.dueAt); changed = true;
    }
  }
  // The morning briefing goes out once a day, at 7:30 in the studio's own time zone or the first run after it.
  { const mt = S.settings.meta || (S.settings.meta = {}), nowD = new Date(); if (mt.briefDay !== td && nowD.getHours() * 60 + nowD.getMinutes() >= 450) { mt.briefDay = td; changed = true; if ((S.settings.alerts || {}).brief !== false && nowD.getHours() < 12) { const b = briefing(); if (b) emit('briefing.daily', null, b); } } }
  for (const p of S.projects) {
    // After the date, a booked client moves on to the stage that means "in progress", and to "completed" once everything is delivered.
    // In a pipeline of the owner's own that goes by what its stages mean, and only when it has such a stage.
    const sp = S.settings.stages.find(x => x.id === p.stage) || {}, has = r => S.settings.stages.some(x => x.only === sp.only && !x.off && x.role === r);
    if (p.status === 'active' && p.bookedAt && p.eventDate && lastDay(p) < td && (sp.only ? sp.role === 'won' && has('active') : stageIdx(p.stage) < stageIdx('editing') && stageIdx('editing') >= 0)) { const was = p.stage; setStage(p, 'editing', { auto: true, why: MOVE_WHY.editing }); if (p.stage !== was) changed = true; }
    if (p.status === 'active' && (sp.only ? sp.role === 'active' && has('done') : p.stage === 'editing' && stageIdx('delivered') >= 0) && p.deliverables.length && p.deliverables.every(d => d.done)) { const was = p.stage; setStage(p, 'delivered', { auto: true, why: MOVE_WHY.delivered }); if (p.stage !== was) changed = true; }
  }
  /* repeating invoices: when a copy is due, create it, send it, and move the date forward */
  for (const inv of S.invoices.slice()) {
    const r = inv.recur, p = proj(inv.projectId); if (off || !r || !r.next || r.next > td || inv.status === 'draft' || !p || p.status !== 'active' || awayInv(p, inv)) continue;
    const n = newInvoice(p, { title: r.title || inv.title, items: clone(r.items || inv.items), discount: inv.discount && !r.items ? clone(inv.discount) : null, taxRate: inv.taxRate, notes: inv.notes });
    n.schedule = [{ id: uid('pp'), label: 'Payment', amount: invTotals(n).total, due: addDays(td, 7), paidAt: null, method: '' }]; n.recurFrom = inv.id; n.payLink = inv.payLink || ''; if (inv.noCard) n.noCard = true;
    sendInvoice(n); r.next = addMonths(r.next, Number(r.months) || 1); emit('invoice.sent', p, { invoice: n.number, total: invTotals(n).total });
    const tpl = S.emailTpls.find(t => t.key === 'invoice'), x = { 'invoice.number': n.number, 'payment.amount': money(invTotals(n).total), 'payment.due': fmtD(n.schedule[0].due) }; Object.assign(x, fileFields({ kind: 'invoice', id: n.id }, fill('{{portal.link}}', p)));
    if (tpl) sendEmail(p, { files: tpl.files, subject: fill(tpl.subject, p, x), body: fill(tpl.body, p, x) }, { auto: true, ask: true, why: 'A repeating invoice came due' });
    changed = true;
  }
  if (timeTriggers(td)) changed = true;
  if (smartTasks(td)) changed = true;
  if (taskReminders()) changed = true;
  if (!off && apptReminders()) changed = true;
  if (repliesDue()) changed = true;
  if (propsEnded()) changed = true;
  if (!off && lateFees(td)) changed = true;   // before the reminders, so the next one says the right amount
  mailCfg(); const rem = S.settings.reminders;
  if (!off) for (const inv of S.invoices) {
    if (inv.status === 'draft' || inv.quiet || invShut(inv)) continue; const p = proj(inv.projectId); if (!p || p.status !== 'active' || awayInv(p, inv)) continue;
    for (const part of inv.schedule) {
      if (part.paidAt || !part.due || part.hush) continue;
      const dd = dayDiff(part.due, td);
      /* Autopay is a test-mode demo only. On the hosted server it never runs, because it would record a payment no card made. */
      if (inv.autopay && dd <= 0 && typeof PORTAL_BASE !== 'string') { payPart(inv, part.id, { method: 'Autopay (test mode)' }); changed = true; continue; }
      if (!rem.on || p.noAuto || (p.autoFrom && part.due < dayOf(p.autoFrom)) || (p.autopay && p.autopay.on && dd >= 0)) continue;
      const lateAt = dd < 0 ? lateStep(part, td) : -1, kind = lateAt >= 0 ? 'late' : (dd >= 0 && dd <= rem.before ? 'soon' : null);
      if (kind && !(kind === 'soon' && (part.rem || {}).soon) && !(part.said && dayDiff(td, ymd(new Date(part.said.at))) < 7)) {   // they say it is on its way: give it a week
        part.rem = Object.assign({}, part.rem, kind === 'late' ? { late: true, lateN: lateAt + 1, lateAt: nowISO() } : { soon: true });
        const tpl = S.emailTpls.find(t => t.key === (kind === 'late' ? 'overdue' : 'reminder'));
        const x = { 'payment.amount': money(part.amount) + feeSay(part), 'payment.due': fmtD(part.due), 'payment.label': part.label }; Object.assign(x, fileFields({ kind: 'invoice', id: inv.id }, fill('{{portal.link}}', p)));
        if (tpl) { let sj = fill(tpl.subject, p, x), bd = fill(tpl.body, p, x); if (kind === 'soon' && dd === 0) { sj = sj.replace(/^Reminder: (.*) due .*$/, '$1 is due today'); bd = bd.replace('A quick reminder that your', 'Your').replace(' is due on ' + fmtD(part.due), ' is due today, ' + fmtD(part.due)); }   // the first notice on the day itself is not a reminder
          if (kind === 'late' && lateAt > 0) sj = 'Following up: ' + sj;
          sendEmail(p, { files: tpl.files, subject: sj, body: bd }, { auto: true, ask: true, why: kind === 'late' ? `${lateAt > 0 ? `Reminder ${lateAt + 1}. ` : ''}${part.label} was due ${fmtD(part.due)}` : `${part.label} is due ${fmtD(part.due)}` }); changed = true; }
      }
    }
  }
  return changed;
}

/* ---------- scheduler ---------- */
const PROJECT_TYPES = ['Event', 'Wedding', 'Elopement', 'Engagement', 'Proposal', 'Boudoir', 'Portrait', 'Family', 'Mini session', 'Commercial', 'Other'];
// The owner's own list of project types (Settings, Lists); the standard list until they change it.
const projTypes = () => { const l = S.settings.projectTypes; return Array.isArray(l) && l.length ? l : PROJECT_TYPES; };
const slugOf = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
// Every event type has a short name for its own link. "change" is kept for the link a client uses to move a booking.
function typeSlug(name, skipId) { let base = slugOf(name) || 'session'; if (base === 'change') base = 'change-1'; let out = base, n = 2; while (S.settings.sessionTypes.some(t => t.id !== skipId && t.slug === out)) out = base + '-' + n++; return out; }
function ensureTypes() { let ch = false; ((S.settings && S.settings.sessionTypes) || []).forEach(t => { if (!t.slug) { t.slug = typeSlug(t.name, t.id); ch = true; } if (!t.kind) { t.kind = 'one'; ch = true; } }); return ch; }
const typesOpen = () => S.settings.sessionTypes.filter(t => !t.off);       // can be booked by its own link
const typesListed = () => typesOpen().filter(t => !t.secret);              // shown on the main booking page
const typeCap = t => (t.kind === 'group' ? Math.max(1, Number(t.capacity) || 1) : 1);
/* Hosts. "me" is the studio's owner: the weekly hours and the calendar connected in Settings. Others are added on the
   Scheduler page, each with their own hours, calendar and Zoom. An event type lists who can host it; with more than one,
   a time is open when any of them is free, and a booking goes to the free host with the fewest recent bookings. */
const HOST_ME = 'me';
const hostList = () => [{ id: HOST_ME, name: (S.settings.studio || {}).owner || 'Me' }].concat((S.settings.hosts || []).filter(h => h && h.id && h.id !== HOST_ME));
const hostById = id => hostList().find(h => h.id === id) || null;
const hostName = id => { const h = hostById(id || HOST_ME); return h ? h.name : ''; };
const hostsOf = type => { if (!type || (type.kind && type.kind !== 'one')) return [HOST_ME]; const ok = (type.hosts || []).filter(id => hostById(id)); return ok.length ? ok : [HOST_ME]; };
const hostWins = (hid, dow) => { const av = S.settings.availability, h = hid === HOST_ME ? null : hostById(hid); return ((h && h.own && h.days ? h.days : av.days)[dow]) || []; };
/* Date-specific hours (over): a date with its own windows, or none at all for a day off. They stand in for the weekly hours on that date.
   A host who follows the studio's hours follows its dates too, unless they have one of their own for that day.
   A host with their own hours may keep them in their own time zone (tz); everything else here is the studio's clock, so they are moved across, date by date,
   which keeps them right when clocks change in only one of the two places. */
const overOf = (o, ds) => (o && o.over && Array.isArray(o.over[ds]) ? o.over[ds] : null);
const hostOwn = hid => { const h = hid === HOST_ME ? null : hostById(hid); return h && h.own && h.days ? h : null; };
const hostTz = hid => { const h = hostOwn(hid), st = studioTz(); return h && zoneOk(h.tz) && st && h.tz !== st ? h.tz : ''; };
const hostRaw = (hid, ds) => { const av = S.settings.availability, h = hid === HOST_ME ? null : hostById(hid), own = hostOwn(hid); return overOf(h, ds) || (own ? null : overOf(av, ds)) || hostWins(hid, pd(ds).getDay()); };
function hostDay(hid, ds) {
  const tz = hostTz(hid); if (!tz) return hostRaw(hid, ds); const st = studioTz(), out = [];
  for (const d of [addDays(ds, -1), ds, addDays(ds, 1)]) hostRaw(hid, d).forEach(w => { const a = zMove(`${d}T${w.start}`, tz, st), b = zMove(`${d}T${w.end}`, tz, st); if (a.slice(0, 10) > ds || b.slice(0, 10) < ds) return; const s = a.slice(0, 10) < ds ? '00:00' : a.slice(11), e = b.slice(0, 10) > ds ? '24:00' : b.slice(11); if (s < e) out.push({ start: s, end: e }); });
  return out.sort((x, y) => x.start.localeCompare(y.start));
}
// The studio's own date and clock, also on the phone of someone booking from another country.
const studioNow = () => { const z = studioTz(); return z ? zAt(Date.now(), z) : remindLimit(0); };
const hostExt = hid => ((hid === HOST_ME ? S.settings.availability : hostById(hid) || {}).gcalBusy || []).concat((hid === HOST_ME ? (S.settings.availability.external || []).concat((S.settings.availability.own || []).filter(e => e.busy !== false)) : (hostById(hid) || {}).external) || []);   // your own calendar entries marked busy count like busy times from a connected calendar
const apptHost = a => a.hostId || HOST_ME;
/* Open start times (minutes after midnight) for one event type on one day.
   One client at a time: the hosts' weekly hours, minus anything a host already has. Group: a time stays open until it is full.
   Mini sessions: back-to-back times inside the dates the studio set, whatever the weekly hours say.
   With a host, only that host's open times. Moving a booking keeps its host. */
function slotsFor(type, dateStr, skipId, hostId) {
  if (!type || type.off) return [];
  if (S.settings.availability.hoursSet === false) return [];   // a new studio: nothing can be booked until the owner has saved their hours
  const moving = skipId && S.appts.find(a => a.id === skipId), only = hostId || (moving && type.kind !== 'mini' && type.kind !== 'group' ? apptHost(moving) : ''), ids = hostsOf(type);
  const use = only ? [only] : ids; if (use.length === 1) return slotsHost(type, dateStr, skipId, use[0]);
  const all = new Set(); use.forEach(h => slotsHost(type, dateStr, skipId, h).forEach(t => all.add(t))); return Array.from(all).sort((x, y) => x - y);
}
/* Each event type may have its own rules; an empty one falls back to the main setting on the Scheduler page.
   minNoticeHrs and maxDays: how soon and how far ahead it can be booked. ownHours + days: its own weekly hours.
   maxPerDay: no more than this many of it in one day. bufferSide: free time kept before it, after it, or both. */
const typeNotice = t => (t && t.minNoticeHrs !== '' && t.minNoticeHrs != null && !isNaN(Number(t.minNoticeHrs)) ? Math.max(0, Number(t.minNoticeHrs)) : Number(S.settings.availability.minNoticeHrs) || 0);
// How far ahead, in calendar days. With "weekdays only" (daysBy: 'week') the number counts Monday to Friday after today, so on a Friday "2" reaches Tuesday.
const weekdaysAhead = (n, from) => { let d = 0, left = Math.min(730, Math.max(1, Math.round(n))); while (left > 0) { d++; const w = pd(addDays(from || today(), d)).getDay(); if (w && w !== 6) left--; } return d; };
const typeMaxDays = t => { const o = t && (Number(t.maxDays) > 0 || ['range', 'any'].includes(t.daysBy)) ? t : S.settings.availability, n = Number(o.maxDays) || 30; if (o.daysBy === 'range') return /^\d{4}-\d\d-\d\d$/.test(o.until || '') ? Math.max(-1, Math.min(730, dayDiff(o.until, studioNow().slice(0, 10)))) : 365; if (o.daysBy === 'any') return 365; return o.daysBy === 'week' ? weekdaysAhead(n, studioNow().slice(0, 10)) : n; };
// Free time kept before and after a booking, in milliseconds. bufPre and bufPost: two different lengths; otherwise one length, on one side or both.
const typeBuf = t => { if (t.bufPre != null && t.bufPost != null && t.bufPre !== '' && t.bufPost !== '') return [Number(t.bufPre) * 6e4 || 0, Number(t.bufPost) * 6e4 || 0]; const b = (Number(t.buffer) || 0) * 6e4; return [t.bufferSide === 'after' ? 0 : b, t.bufferSide === 'before' ? 0 : b]; };
/* How the public booking page looks: a ready-made layout, a photo, a line and a color. No code, on purpose (see CLAUDE.md). */
const BOOK_LOOKS = [['', 'Plain'], ['cover', 'Photo on top'], ['side', 'Photo beside it'], ['full', 'Photo behind it']];
/* Everything here is optional; nothing chosen means the studio's own theme. The same look is used on the studio's booking page, inside a website (embed), in the
   client portal and in the preview. type: an event type with a look of its own (type.look, switched on with look.on) is laid over the main one. */
const BOOK_SETS = { rad: ['', 'square', 'round'], cal: ['', 'square', 'soft'], times: ['', 'list'], clock: ['', '24'], week: ['', '1'], size: ['', 'l'], phTimes: ['', '1', '3'], qCols: ['', '1'], ebg: ['', 'clear'], emLay: ['', 'stack', 'swap'], emAlign: ['', 'left', 'right'], emHeadAl: ['', 'center'], emBox: ['', 'none', 'line', 'shadow'] };
// Only on a website: space, width and size, each a number between two ends. Empty means the usual.
const BOOK_NUMS = { emPadY: [0, 120], emPadX: [0, 120], emMax: [280, 1600], emGap: [8, 120], emCell: [32, 72], emZoom: [70, 150], emR: [0, 60] };
const BOOK_COLORS = ['color', 'btnText', 'bg', 'card', 'text', 'muted', 'line2', 'ink', 'emColor', 'emBtnText', 'emBg', 'emCard', 'emText', 'emMuted', 'emLine', 'emSite'], BOOK_OFF = ['noHost', 'noWhere', 'noDesc', 'noTz', 'noTitle', 'noHead', 'phNoTitle', 'phNoDesc', 'emNoTitle'], BOOK_ON = ['emHead', 'emOwn'], BOOK_WORDS = { title: 80, line: 300, btn: 40, pick: 60, next: 40, done: 80 };
function bookLook(type) {
  const own = type && type.look && type.look.on ? type.look : null, x = Object.assign({}, S.settings.book || (S.settings.studio || {}).book || {}, own ? Object.fromEntries(Object.entries(own).filter(([k, v]) => v !== '' && v != null)) : {}), hex = v => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : '');
  const out = { style: BOOK_LOOKS.some(l => l[0] === x.style) ? x.style : '', photo: /^\/api\/public\/asset\/[\w.-]+$/.test(x.photo || '') ? x.photo : '', font: /^[A-Za-z0-9 ]{2,40}$/.test(x.font || '') ? x.font : '', emFont: /^[A-Za-z0-9 ]{2,40}$/.test(x.emFont || '') ? x.emFont : '' };
  Object.keys(BOOK_NUMS).forEach(k => { const n = Number(x[k]), [lo, hi] = BOOK_NUMS[k]; out[k] = x[k] !== '' && x[k] != null && isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : ''; });
  BOOK_COLORS.forEach(k => { out[k] = hex(x[k]); }); Object.keys(BOOK_SETS).forEach(k => { out[k] = BOOK_SETS[k].includes(String(x[k] || '')) ? String(x[k] || '') : ''; }); BOOK_OFF.concat(BOOK_ON).forEach(k => { if (x[k]) out[k] = true; });
  Object.keys(BOOK_WORDS).forEach(k => { out[k] = String(x[k] || '').slice(0, BOOK_WORDS[k]); }); if (type && type.btn) out.btn = String(type.btn).slice(0, 40); return out;
}
/* The open hours of an event type on one date. An event with its own hours keeps them whatever the host's week looks like, but a day the host has taken off
   closes it all the same. */
const typeWins = (t, hid, ds) => { if (!(t && t.ownHours && t.days)) return hostDay(hid, ds); const o = overOf(t, ds); if (o) return o; if (!hostRaw(hid, ds).length && (overOf(hid === HOST_ME ? S.settings.availability : hostById(hid), ds) || (!hostOwn(hid) && overOf(S.settings.availability, ds)))) return []; return t.days[pd(ds).getDay()] || []; };
// A booking that is not a sales call (a coaching call with a client, say) stays out of show rates, close rates and the pipeline.
// Held online? Then the host's own meeting link stands in for "Video call". A session on location or a phone call keeps its place.
/* Paid outside Elevate. A Wise Quick Pay link takes the amount, the currency and a reference in its address; the amount always comes from the invoice. */
const wiseOk = l => /^https:\/\/(www\.)?wise\.com\/pay\/(business|me)\/[A-Za-z0-9._@%-]{1,80}$/i.test(l || '');
const wiseUrl = (l, amount, cur, ref) => (wiseOk(l) && Number(amount) > 0 ? `${l}?amount=${Math.round(Number(amount) * 100) / 100}&currency=${encodeURIComponent(cur || 'USD')}&description=${encodeURIComponent(String(ref || '').slice(0, 60))}` : '');
// A client says they sent it. Nothing is marked paid here: the studio gets a task, and reminders for that payment rest for a week.
let saidPaid = (inv, partId, by) => {
  const part = inv.schedule.find(x => x.id === partId), p = proj(inv.projectId); if (!part || part.paidAt || part.said || !p) return;
  part.said = { at: nowISO(), by: by || '' }; log(p, 'payment', `${by || 'The client'} says ${money(part.amount)} is on its way (${part.label}, invoice ${inv.number})`);
  addTask({ title: `Check that ${money(part.amount)} from ${coupleName(contactOf(p))} arrived, then record it on invoice ${inv.number}`, projectId: p.id, due: today(), auto: true }); emit('payment.said', p, { amount: part.amount, payment: part.label });
};
const onlineType = t => { const l = String((t && t.location) || ''); return !l.trim() || (/video|zoom|meet|online|virtual|web|call|teams|skype|facetime/i.test(l) && !/phone/i.test(l)); };
const salesAppt = a => !!a && !a.plain;
function slotsHost(type, dateStr, skipId, hid) {
  const av = S.settings.availability, now = studioNow(), off = dayDiff(dateStr, now.slice(0, 10)), mini = type.kind === 'mini', dur = Number(type.duration) || 30;
  if (off < 0 || (!mini && off > typeMaxDays(type)) || (!mini && type.daysBy === 'range' && type.from && dateStr < type.from)) return [];
  const wins = mini ? (type.dates || []).filter(d => d.date === dateStr && d.start < d.end) : typeWins(type, hid, dateStr); if (!wins.length) return [];
  if (!mini && type.kind !== 'group' && Number(type.maxPerDay) > 0 && S.appts.filter(a => a.status !== 'cancelled' && a.id !== skipId && a.typeId === type.id && a.start.slice(0, 10) === dateStr).length >= Number(type.maxPerDay)) return [];
  if (!mini && Number(type.maxPerWeek) > 0) { const m = addDays(dateStr, -((pd(dateStr).getDay() + 6) % 7)), z = addDays(m, 6); if (S.appts.filter(a => a.status !== 'cancelled' && a.id !== skipId && a.typeId === type.id && a.start.slice(0, 10) >= m && a.start.slice(0, 10) <= z).length >= Number(type.maxPerWeek)) return []; }
  { const lim = Number((hid === HOST_ME ? av : hostById(hid) || {}).maxPerDay) || 0; if (!mini && lim > 0 && S.appts.filter(a => a.status !== 'cancelled' && a.id !== skipId && apptHost(a) === hid && a.start.slice(0, 10) === dateStr).length >= lim) return []; }   // the most one person takes in a day, all event types together
  if (!mini && hid === HOST_ME && av.blockEventDays && (S.projects.some(p => p.status === 'active' && p.bookedAt && evOn(p, dateStr)) || (S.busyDays || []).includes(dateStr))) return [];
  const minL = studioTz() ? zAt(Date.now() + typeNotice(type) * 36e5, studioTz()) : remindLimit(typeNotice(type)), bz = mini ? [(Number(type.buffer) || 0) * 6e4, (Number(type.buffer) || 0) * 6e4] : typeBuf(type), bufB = bz[0], bufA = bz[1], cap = typeCap(type), step = mini ? dur + (Number(type.buffer) || 0) : (Number(type.step) || 30);
  const ext = hostExt(hid).filter(e => e.start.slice(0, 10) <= dateStr && e.end.slice(0, 10) >= dateStr);
  const day = S.appts.filter(a => a.status !== 'cancelled' && a.id !== skipId && apptHost(a) === hid && a.start.slice(0, 10) === dateStr), out = [];
  for (const w of wins) {
    for (let t = hm(w.start); t + dur <= hm(w.end); t += step) {
      const start = `${dateStr}T${hmStr(t)}`, s = new Date(start).getTime(), e = s + dur * 6e4;
      if (start < minL) continue;
      const same = a => cap > 1 && a.typeId === type.id && a.start === start;   // others already in this same group time
      if (day.filter(same).length >= cap) continue;
      if (day.filter(a => !same(a)).concat(ext).some(a => s < new Date(a.end).getTime() + bufB && new Date(a.start).getTime() - bufA < e)) continue;   // bufB: free time before this one; bufA: free time after it
      out.push(t);
    }
  }
  return out;
}
/* Sessions that come with a package or an add-on (its "Sessions they book"). Until one is booked, their page shows it as a next step. Only for somebody
   who has booked, whose event is not over, and never for one the studio marked as not needed (p.noSess). A cancelled or missed one counts as not booked. */
function sessDue(p) {
  if (!p || p.status !== 'active' || !p.bookedAt || (p.eventDate && lastDay(p) < today())) return [];
  const ids = new Set(), add = k => ((k && k.sess) || []).forEach(i => ids.add(i)), extra = id => add(S.addons.find(a => a.id === id)); add(pkg(p.packageId));
  S.proposals.forEach(x => { if (x.projectId === p.id && x.status === 'accepted' && x.selected) { add(pkg(x.selected.packageId)); (x.selected.addonIds || []).forEach(extra); } });
  S.invoices.forEach(i => { if (i.projectId === p.id && i.status !== 'draft' && i.status !== 'void') (i.items || []).forEach(y => { if (y.pkgId) add(pkg(y.pkgId)); if (y.addId) extra(y.addId); }); });
  if (!ids.size) return []; const mine = S.appts.filter(a => a.projectId === p.id && a.status !== 'cancelled' && a.outcome !== 'noshow'), no = p.noSess || [];
  return S.settings.sessionTypes.filter(t => ids.has(t.id) && !t.off && !no.includes(t.id) && !mine.some(a => apptIs(a, t.id)));
}
// Who takes a new booking at this time: of the hosts who are free, the one with the fewest bookings in the last 30 days and ahead.
function pickHost(type, dateStr, mins, skipId) {
  const free = hostsOf(type).filter(h => slotsHost(type, dateStr, skipId, h).includes(mins)); if (!free.length) return '';
  const since = addDays(today(), -30), load = h => S.appts.filter(a => a.status !== 'cancelled' && apptHost(a) === h && a.start.slice(0, 10) >= since).length;
  return free.map((h, i) => [load(h), i, h]).sort((x, y) => x[0] - y[0] || x[1] - y[1])[0][2];
}
const slotLeft = (type, dateStr, mins) => typeCap(type) - S.appts.filter(a => a.status !== 'cancelled' && a.typeId === type.id && a.start === `${dateStr}T${hmStr(mins)}`).length;
const apptChangeLink = a => (typeof PORTAL_BASE === 'string' && typeof STUDIO_SLUG === 'string' && a.token ? PORTAL_BASE + '/book/' + STUDIO_SLUG + '/change/' + a.token : '');
// A small calendar file for one booking. Apple, Google and Outlook all open it, and each shows it in the person's own time.
const apptCalLink = a => (apptChangeLink(a) ? `${PORTAL_BASE}/book/${STUDIO_SLUG}/calendar/${a.token}` : '');
/* One event type can go its own way (its Notifications section): mail 'on' or 'off' for the confirmation, remind a number of hours or 0 for none.
   Without a choice of its own it follows the main setting. */
const apptType = a => ((S.settings.sessionTypes || []).find(t => t.id === a.typeId) || {});
const apptHrs = a => { const r = apptType(a).remind; return r === '' || r == null ? (mailOn('bookRemind') ? mailHrs() : 0) : Number(r) || 0; };
const apptConfirms = a => { const m = apptType(a).mail; return m === 'on' ? true : m === 'off' ? false : mailOn('booking'); };
function apptEmail(p, a, key) {
  if (key === 'apptRemind' ? !apptHrs(a) : !apptConfirms(a)) return;
  const tpl = S.emailTpls.find(t => t.key === key) || (key === 'apptRemind' ? { subject: 'Reminder: {{appt.name}}', body: 'Hi {{client.firstName}},\n\nA quick reminder that your {{appt.name}} is {{appt.when}}.\nWhere: {{appt.where}}\n\n{{studio.owner}}' } : null); if (!tpl) return;
  const link = apptChangeLink(a), cal = key === 'appt' && link ? apptCalLink(a) : '', x = apptMap(a), own = k => new RegExp('appt\\.' + k).test(tpl.body);
  sendEmail(p, { subject: fill(tpl.subject, p, x), files: tpl.files, body: mailFill(tpl.body, p, x) + (cal && !own('calendar') ? `\n\n[button:Add it to your calendar|s](${cal})` : '') + (link && !own('change') ? `\n\n[Change or cancel this booking](${link})` : '') }, { auto: true, why: key === 'apptRemind' ? 'Their booking is coming up' : 'They booked or moved a time' });
}
/* The Zoom or Google Meet link for this booking is made by the server a moment after it is saved (zoomTodo), so the confirmation waits for it: one
   email, with the link in it. linkWait is when the wait began. If the link cannot be made, or takes more than ten minutes, the confirmation goes without. */
function linkComing(type, hid) {
  if (!(type.zoom || type.meet) || (type.kind || 'one') !== 'one' || !(HOSTED || typeof document === 'undefined')) return false;
  const o = id => (id === HOST_ME ? S.settings.availability : hostById(id)) || {}, acct = type.zoom && !type.meet ? String(type.zoomAcct || '') : ''; if (type.meet) return !!o(hid).meetOn;
  if (/^a/.test(acct) && (S.settings.appAccts || []).some(y => y.id === acct && y.app === 'zoom')) return true; return !!o(acct === HOST_ME || hostById(acct) ? acct : hid).zoomOn;
}
function linkDone(a) { if (!a.linkWait) return false; delete a.linkWait; const p = a.projectId && proj(a.projectId); if (p && a.status === 'confirmed') apptEmail(p, a, 'appt'); return true; }
function linksLate() { const old = new Date(Date.now() - 6e5).toISOString(); let any = false; S.appts.forEach(a => { if (a.linkWait && (a.linkWait < old || a.status === 'cancelled') && linkDone(a)) any = true; }); return any; }
const remindLimit = hrs => { const d = new Date(Date.now() + hrs * 36e5); return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
/* What a booking does to the pipeline is decided by workflows that start on "A call or session is booked", never by the event type.
   Two things those workflows can do that no other can: add somebody new (trigger.add: 'lead', or 'type:' and a kind of project), and a stage step that only
   ever moves people forward (step.fwd), which is how the event types used to do it by themselves. schedFlows() turns what each event type did before 3.19
   into such a workflow, once. A workflow the owner already made for that event type is used instead of making a second one. */
function schedFlows() {
  if (!S.settings || S.settings.schedFlow || !Array.isArray(S.workflows)) return false; S.settings.schedFlow = 1;
  (S.settings.sessionTypes || []).forEach(t => {
    const add = t.noLead ? '' : t.projType ? 'type:' + t.projType : 'lead', move = !t.plain; if (!add && !move) return;
    const mine = S.workflows.filter(w => w.active && w.trigger && w.trigger.type === 'appointment_booked' && w.trigger.typeId === t.id), w = mine.find(x => x.steps.some(s => s.type === 'stage')) || (move ? null : mine[0]);
    if (w) { if (add) w.trigger.add = add; return; }
    S.workflows.push({ id: uid('wf'), name: `${t.name} booked`, active: true, own: true, again: true, from: 'sched', trigger: Object.assign({ type: 'appointment_booked', typeId: t.id }, add ? { add } : {}), steps: move ? [{ id: uid('ws'), type: 'stage', stageId: 'consult', fwd: true, delay: { n: 0, unit: 'minutes', anchor: 'after_prev' } }] : [] });
  });
  // The same for a call that is cancelled, moved, missed or kept. A workflow the owner already has for one of these is left to do it.
  const step = (stageId, only, keep) => Object.assign({ id: uid('ws'), type: 'stage', stageId, only, delay: { n: 0, unit: 'minutes', anchor: 'after_prev' } }, keep ? { keep: true } : {}), sts = S.settings.stages || [];
  [['appointment_cancelled', 'Call canceled: move to No-show or canceled', [step('noshow', '@call', true)]],
    ['appointment_noshow', 'No-show: move to No-show or canceled', [step('noshow', '@call')]],
    ['appointment_rescheduled', 'Call moved to a new time: back to Call booked', [step('consult', '@missed', true)]],
    ['appointment_showed', 'Showed up: move past the call', (sts.some(s => s.id === 'showed' || s.role === 'taken') ? [step('showed', '@calls')] : []).concat(step('consult', 'noshow'))]].forEach(([type, name, steps]) => {
    if (S.workflows.some(w => w.active && w.trigger && w.trigger.type === type && !w.trigger.typeId && w.steps.some(s => s.type === 'stage'))) return;
    S.workflows.push({ id: uid('wf'), name, active: true, own: true, again: true, from: 'sched', trigger: { type }, steps });
  });
  return true;
}
/* The first booking that arrives from another calendar and matches none of the event types makes the workflow that handles those, once. */
function otherFlow() {
  if (S.settings.schedOther) return; S.settings.schedOther = 1; if (S.workflows.some(w => (w.trigger || {}).typeId === '@other')) return;
  const has = S.workflows.some(w => w.active && w.trigger && w.trigger.type === 'appointment_booked' && !w.trigger.typeId && w.steps.some(s => s.type === 'stage'));
  S.workflows.push({ id: uid('wf'), name: 'Booked in another calendar', active: true, own: true, again: true, from: 'sched', trigger: { type: 'appointment_booked', typeId: '@other', add: 'lead' }, steps: has ? [] : [{ id: uid('ws'), type: 'stage', stageId: 'consult', fwd: true, delay: { n: 0, unit: 'minutes', anchor: 'after_prev' } }] });
}
const bookFlows = ctx => S.workflows.filter(w => w.active && w.trigger && w.trigger.type === 'appointment_booked' && bookHit(w.trigger, 'appointment_booked', ctx));
// Is this a booking for the sales pipeline? Yes when the event counts as a sales call, or when one of its workflows puts people on a "call booked" stage.
const bookSales = ctx => !ctx.plain || bookFlows(ctx).some(w => w.steps.some(s => s.type === 'stage' && (s.stageId === 'consult' || stage(s.stageId).role === 'call')));
// Who is this? By what they typed when booking: their email, then their phone number, then their full name when the one person who has it has no email on file.
function whoBooked(who, plain) {
  let p = who.email ? leadForBooking(who.email, plain) : null; if (p) return p;
  const pick = cs => { const ids = new Set(cs.map(c => c.id)), l = S.projects.filter(x => ids.has(x.contactId)).sort(newestFirst), on = l.filter(x => x.status === 'active'); return (plain ? on.find(x => !leadOpen(x)) : on.find(x => leadOpen(x))) || on[0] || l[0] || null; };
  const nm = v => String(v || '').trim().toLowerCase().replace(/\s+/g, ' '), n = nm(who.name);
  // Two people can share a phone. Then the name decides, and with no name that fits nobody is guessed at.
  if (who.phone) { const cs = phoneWho(who.phone), named = cs.filter(c => nm(c.name) === n); p = pick(cs.length > 1 ? named : cs); if (p) return p; }
  if (!/\s/.test(n)) return null; const same = S.contacts.filter(c => String(c.name || '').trim().toLowerCase().replace(/\s+/g, ' ') === n);
  if (same.length !== 1 || same[0].email) return null; p = pick(same); if (p && who.email) same[0].email = who.email; return p;
}
// Used by a stage step with "only move forward": a missed or cancelled call goes back to "call booked", an open lead moves on to it, anyone further along stays.
function stageForward(p, id) { if (handOnly(p)) return; const to = pipeStageFor(p, id), o = { auto: true, step: true }; if (p.stage === 'noshow' || ['noshow', 'cancelled', 'resched', 'followup'].includes(stage(p.stage).role)) setStage(p, to, o); else if (stage(p.stage).kind === 'lead' && stageIdx(to) > stageIdx(p.stage)) setStage(p, to, o); }
function bookAppt(type, dateStr, mins, who, opt = {}) {
  schedFlows(); const ctx0 = { typeId: type.id, title: type.name, plain: !!type.plain };
  if (!who.phone) { const i = (type.qs || []).findIndex((q, k) => q && q.type === 'phone' && String((who.answers || [])[k] || '').trim()); if (i >= 0) who = Object.assign({}, who, { phone: String(who.answers[i]).trim().slice(0, 40) }); }
  let p = who.projectId ? proj(who.projectId) : null;
  // Someone you already know is never made into a new lead: the booking goes on the lead they have, the one that is still open for a sales call.
  const sales = bookSales(ctx0); if (!p) p = whoBooked(who, !sales);
  if (p && sales && leadOpen(p)) wakeLead(p, 'they booked a call');
  const adder = !p && who.name ? bookFlows(ctx0).find(w => w.trigger.add) : null; if (adder) {
    const pt = /^type:/.test(adder.trigger.add) ? adder.trigger.add.slice(5) : '';   // a session type (engagement, boudoir, mini session) starts its own kind of project, dated the day of the session
    p = createLead(Object.assign({ name: who.name, email: who.email, phone: who.phone || '', source: 'Booking page', notes: who.notes || '' }, pt ? { type: pt, projectName: `${who.name} ${pt}`, eventDate: dateStr, estValue: Number(type.price) || 0 } : {}), { via: 'Booking page' });
    if (who.tracking && Object.keys(who.tracking).length) p.tracking = who.tracking;
  }
  if (p && who.web) webKeep(p, who.web);
  const answers = (type.questions || []).slice(0, 12).map((q, i) => ({ q, a: String((who.answers || [])[i] || '').slice(0, 1000) })).filter(x => x.a);
  const a = { id: uid('a'), typeId: type.id, title: type.name, projectId: p ? p.id : '', name: who.name || (p ? contactOf(p).name : ''), email: who.email || '', start: `${dateStr}T${hmStr(mins)}`, end: `${dateStr}T${hmStr(mins + (Number(type.duration) || 30))}`, status: 'confirmed', notes: who.notes || '', location: type.location || '', answers, token: typeof mkToken === 'function' ? mkToken() : '', created: nowISO() };
  if (zoneOk(who.tz)) a.tz = who.tz;   // where the person was when they booked: their emails say their own time
  if (type.plain) a.plain = true;
  // The host: the one asked for if still free, else whoever is free with the fewest bookings. The meeting link: a Zoom
  // meeting made for this booking, else the host's own meeting link, else what the event type says.
  const hid = type.kind && type.kind !== 'one' ? HOST_ME : (who.hostId && hostsOf(type).includes(who.hostId) ? who.hostId : pickHost(type, dateStr, mins) || hostsOf(type)[0]), hh = hostById(hid);
  if (hid !== HOST_ME || hostsOf(type).length > 1) { a.hostId = hid; a.host = hostName(hid); }
  if (opt.zoom && /^https:\/\//i.test(opt.zoom.url || '')) { a.location = opt.zoom.url; if (opt.zoom.meet) a.meet = true; else { a.zoomId = String(opt.zoom.id || ''); a.zoomAt = a.start; if (opt.zoom.by) a.zoomBy = opt.zoom.by; } }
  else if (!onlineType(type)) { /* in person: the place on the event type stands */ }
  else if (hh && /^https:\/\//i.test(hh.link || '')) a.location = hh.link;
  else if (hid === HOST_ME && /^https:\/\//i.test((S.settings.availability || {}).link || '')) a.location = S.settings.availability.link;
  if (opt.zoomNote) a.zoomNote = String(opt.zoomNote).slice(0, 160);
  if (Number(type.price) > 0) a.price = Number(type.price);
  if (a.start <= remindLimit(apptHrs(a) || mailHrs())) a.reminded = true;   // booked inside the reminder window: the confirmation is the reminder
  if (!opt.zoom && !opt.zoomNote && linkComing(type, hid)) a.linkWait = nowISO();
  S.appts.push(a);
  if (p && !opt.silent) {
    log(p, 'appt', `${type.name} booked for ${fmtD(dateStr)} at ${hm12(mins)}${a.host ? ' with ' + a.host : ''}` + (answers.length ? '. ' + answers.map(x => `${x.q}: ${x.a}`).join(' · ') : ''));
    if (!a.linkWait) apptEmail(p, a, 'appt');
    emit('appointment.booked', p, { session: type.name, start: a.start, end: a.end, location: a.location, answers, host: a.hostId || '' });
    if (a.price && type.invoice) {   // a paid session: one invoice for the full price, due now
      const inv = newInvoice(p, { title: type.name, items: [{ desc: `${type.name}, ${fmtLong(dateStr)} at ${hm12(mins)}`, qty: 1, price: a.price }] });
      inv.schedule = [{ id: uid('pp'), label: 'Payment', amount: invTotals(inv).total, due: today(), paidAt: null, method: '' }]; a.invoiceId = inv.id;
      sendInvoice(inv); emit('invoice.sent', p, { invoice: inv.number, total: invTotals(inv).total });
      const tpl = S.emailTpls.find(t => t.key === 'invoice'), x = { 'invoice.number': inv.number, 'payment.amount': money(invTotals(inv).total), 'payment.due': fmtD(today()) };
      if (tpl) sendEmail(p, { files: tpl.files, subject: fill(tpl.subject, p, x), body: fill(tpl.body, p, x) }, { auto: true });
    }
    trigger('appointment_booked', p, apptCtx(a));   // a workflow that names no booking type is for sales calls only (see bookHit)
  }
  return a;
}
function moveAppt(a, dateStr, mins, opt = {}) {
  const type = S.settings.sessionTypes.find(t => t.id === a.typeId), dur = type ? Number(type.duration) || 30 : Math.round((new Date(a.end) - new Date(a.start)) / 6e4), p = a.projectId && proj(a.projectId);
  a.start = `${dateStr}T${hmStr(mins)}`; a.end = `${dateStr}T${hmStr(mins + dur)}`; a.status = 'confirmed'; delete a.outcome;
  a.reminded = a.start <= remindLimit(apptHrs(a) || mailHrs());
  if (!p) return a;
  log(p, 'appt', `${a.title} moved to ${fmtD(dateStr)} at ${hm12(mins)}${opt.by === 'client' ? ' by the client' : ''}`); if (!a.linkWait) apptEmail(p, a, 'appt');
  emit('appointment.rescheduled', p, { session: a.title, start: a.start, end: a.end, by: opt.by || 'studio', host: a.hostId || '', location: a.location }, apptCtx(a));
  return a;
}
/* One reminder email before each call or session. Settings: Scheduler, "Remind clients". */
function apptReminders() {
  const now = remindLimit(0), lims = {}, lim = h => lims[h] || (lims[h] = remindLimit(h)); let changed = false;
  S.appts.forEach(a => {
    if (a.status !== 'confirmed' || a.reminded || a.linkWait || a.start <= now) return; const hrs = apptHrs(a); if (!hrs || a.start > lim(hrs)) return;
    a.reminded = true; changed = true; const p = a.projectId && proj(a.projectId); if (p && p.status === 'active' && !p.noAuto) apptEmail(p, a, 'apptRemind');
  });
  return changed;
}

/* ---------- bookings and recordings that arrive from other tools (Calendly, Zapier, anything with a key) ---------- */
const isoLocal = iso => { const x = new Date(iso); return iso && !isNaN(x) ? `${ymd(x)}T${pad(x.getHours())}:${pad(x.getMinutes())}` : ''; };
function externalBooking(d) {
  const start = isoLocal(d.start), src = d.source || 'Calendly'; if (!start) return { error: 'A start time is required.' };
  const had = d.key && S.appts.find(x => x.extKey === d.key); if (had) return { id: had.id, projectId: had.projectId, existing: true };   // the same booking sent twice is one booking
  const end = isoLocal(d.end) || isoLocal(new Date(new Date(d.start).getTime() + 30 * 6e4).toISOString()), email = String(d.email || '').trim(), name = String(d.name || '').trim() || email;
  // Which event type this is, by its name. A call for clients (coaching, say) never makes a lead, moves a stage or counts as a sales call.
  schedFlows(); const type = (S.settings.sessionTypes || []).find(t => typeNamed(t, d.title)) || null, plain = !!(type && type.plain); if (!type) otherFlow();
  const ctx = { typeId: type ? type.id : '', title: d.title || 'Call', plain }, adder = bookFlows(ctx).find(w => w.trigger.add) || null, sales = bookSales(ctx);
  let p = whoBooked({ email, name, phone: d.phone || '' }, !sales); if (p && sales && leadOpen(p)) wakeLead(p, 'they booked a call');
  if (!p && name && adder) { const pt = adder && /^type:/.test(adder.trigger.add) ? adder.trigger.add.slice(5) : ''; if (!S.settings.sources.includes(src)) S.settings.sources.push(src); p = createLead(Object.assign({ name, email, source: src }, pt ? { type: pt } : {}), { via: src }); if (d.tracking && Object.keys(d.tracking).length) p.tracking = d.tracking; }
  const a = { id: uid('a'), typeId: '', title: d.title || 'Call', projectId: p ? p.id : '', name, email, start, end, status: 'confirmed', notes: '', location: d.location || '', answers: (d.answers || []).slice(0, 8), token: '', created: nowISO(), ext: src, extKey: d.key || '', links: { cancel: d.cancelUrl || '', move: d.rescheduleUrl || '' }, reminded: true };   // the other tool sends its own confirmation and reminders
  if (plain) a.plain = true; if (d.host) a.hostEmail = String(d.host).trim().toLowerCase().slice(0, 200); if (d.hostName) a.host = String(d.hostName).slice(0, 80);
  S.appts.push(a);
  if (p) {
    log(p, 'appt', `${a.title} booked through ${src} for ${fmtD(start.slice(0, 10))} at ${hm12(hm(start.slice(11)))}`); emit('appointment.booked', p, { session: a.title, start, end, location: a.location, via: src });
    trigger('appointment_booked', p, apptCtx(a));
  }
  return { id: a.id, projectId: a.projectId };
}
function externalCancel(d) {
  const a = d.key && S.appts.find(x => x.extKey === d.key && x.status !== 'cancelled'); if (!a) return { ok: false };
  if (d.rescheduled) { a.status = 'cancelled'; const p = a.projectId && proj(a.projectId); if (p) log(p, 'appt', `${a.title} is being moved to a new time (${a.ext})`); } else cancelAppt(a, { by: 'client' });
  return { ok: true };
}
/* ---------- which call a recording belongs to ----------
   A time alone proves nothing: a group call can start in the same minute as a sales call. In this order: names on the "never" list are left alone;
   the exact meeting made for the booking; the email of the person; the host's own account, the person's name in the meeting's name and a close start.
   Anything else is not a guess worth making, and waits in the call library. */
const recNever = title => { const k = nameKey(title); return !!k && ((S.settings || {}).recNever || []).some(n => { const x = nameKey(n); return !!x && k.includes(x); }); };
const zoomNo = v => (/zoom\.(?:us|com)\/(?:j|w|s|my\/j)\/(\d{9,12})/i.exec(String(v || '')) || [])[1] || '';
const apptMeet = a => String(a.zoomId || zoomNo(a.location) || '').replace(/\D/g, '');
// The person's first and last name both in the meeting's name, as whole words.
const nameInTitle = (title, name) => { const t = ' ' + nameKey(title) + ' ', w = nameKey(name).split(' ').filter(x => x.length > 1); return !!w.length && (w.length > 1 ? [w[0], w[w.length - 1]] : w[0].length > 2 ? w : ['\n']).every(x => t.includes(' ' + x + ' ')); };
function recMeeting(d, live, gap, at) {
  const id = String(d.meeting || '').replace(/\D/g, ''); if (id.length < 9) return null; const l = live.filter(a => apptMeet(a) === id && (!at || gap(a) <= 180));
  return l.length === 1 && live.filter(a => apptMeet(a) === id).length === 1 ? l[0] : null;   // a room used for more than one call says nothing by itself
}
const hostMail = id => String((id === HOST_ME || !id ? (S.settings.studio || {}).email : (hostById(id) || {}).email) || '').toLowerCase();
// Did this Zoom account host that call? Only a clear "no" rules it out: an account or a Calendly host Elevate cannot place says nothing either way.
function recHostOk(d, a) {
  if (!d.host || (a.hostEmail && a.hostEmail === String(d.hostEmail || '').toLowerCase())) return true;
  const by = a.zoomBy || a.hostId || (a.hostEmail ? (hostList().find(h => hostMail(h.id) === a.hostEmail) || {}).id || '' : a.ext ? '' : HOST_ME); return !by || by === d.host || (!hostById(d.host) && !a.zoomBy);
}
function recNamed(d, live, gap) {
  const said = [d.title].concat(d.names || []).join(' \u00b7 '), who = a => a.name || ((a.projectId && proj(a.projectId) && contactOf(proj(a.projectId))) || {}).name || '';
  const l = live.filter(a => gap(a) <= 30 && nameInTitle(said, who(a)) && recHostOk(d, a)); return l.length === 1 ? l[0] : null;
}
/* A recording link for a call. */
function addRecording(d) {
  const url = /^https:\/\/[^\s"'<>]+$/i.test(String(d.url || '').trim()) ? String(d.url).trim() : ''; if (!url) return { error: 'A recording link that starts with https:// is required.' };
  const at = isoLocal(d.start), email = String(d.email || '').toLowerCase(), live = S.appts.filter(a => a.status !== 'cancelled'), gap = a => (at ? Math.abs(new Date(a.start) - new Date(at)) / 6e4 : 1e9);
  let a = d.apptId ? S.appts.find(x => x.id === d.apptId) : null;
  if (!a && recNever(d.title)) return { error: `Recordings called "${String(d.title).slice(0, 80)}" are never put on a lead.`, never: true };
  if (!a) a = recMeeting(d, live, gap, at);
  if (!a && email) a = live.filter(x => (x.email || '').toLowerCase() === email && (!at || gap(x) <= 180)).sort((x, y) => (at ? gap(x) - gap(y) : y.start.localeCompare(x.start)))[0];
  if (!a && at) a = recNamed(d, live, gap);
  if (!a) return { error: 'No call matches that recording for certain. Send the email of the person on the call.' };
  const p = a.projectId && proj(a.projectId), key = String(d.key || '').slice(0, 120), script = /^https:\/\/[^\s"'<>]+$/i.test(String(d.transcript || '')) ? String(d.transcript) : '', had = a.recording, same = had && (had.url === url || (key && had.key === key));
  // A recording that is already on a call is never replaced. The same one told twice changes nothing, except a transcript that was not ready the first time.
  if (same) { if (script && !had.transcript) had.transcript = script; }
  else if (!had) { a.recording = { url, title: String(d.title || 'Recording').slice(0, 120), at: nowISO() }; if (key) a.recording.key = key; if (script) a.recording.transcript = script; if (p) log(p, 'appt', `Recording added for ${a.title}`); }
  return { ok: true, apptId: a.id, projectId: a.projectId || '', url, title: a.title, at: a.start ? new Date(a.start).toISOString() : '' };
}
/* Who a call in the library was with: an email on it that belongs to one of our contacts, or the person's name on it at the right time (recNamed).
   Only a recording made with Elevate's own record button may go by the time alone, and only when one call fits. The rest waits to be placed by hand. */
function callMatch(d) {
  if (recNever(d.title)) return { projectId: '', apptId: '' };
  const at = isoLocal(d.at), gap = a => Math.abs(new Date(a.start) - new Date(at)) / 6e4, live = S.appts.filter(a => a.status !== 'cancelled' && at && gap(a) <= 30);
  const ids = new Set((d.emails || []).map(contactByEmail).filter(Boolean).map(c => c.id)), theirs = S.projects.filter(p => ids.has(p.contactId)).sort((x, y) => (y.status === 'active') - (x.status === 'active') || String(y.created).localeCompare(String(x.created)));
  let a = live.filter(x => (x.email && (d.emails || []).includes(String(x.email).toLowerCase())) || (theirs.length && theirs.some(p => p.id === x.projectId))).sort((x, y) => gap(x) - gap(y))[0];
  if (theirs.length) { const p = a && a.projectId && proj(a.projectId) ? proj(a.projectId) : theirs[0]; return { projectId: p.id, apptId: a ? a.id : '' }; }
  if (!a) a = recNamed({ title: d.title, names: d.names }, live, gap); if (!a && d.loose && live.length === 1) a = live[0]; return { projectId: a && a.projectId && proj(a.projectId) ? a.projectId : '', apptId: a ? a.id : '' };
}
// A call in the library was put on someone, or taken away again. The appointment remembers which call it was.
function callAdded(d) {
  if (d.gone) { S.appts.forEach(a => { if (a.callId === d.gone) delete a.callId; }); return { ok: true }; }
  const a = d.apptId && S.appts.find(x => x.id === d.apptId), p = d.projectId && proj(d.projectId); if (a) a.callId = d.id; if (p) log(p, 'call', `Call recording: ${String(d.title || 'Call').slice(0, 120)}`); return { ok: true };
}

/* ---------- wedding-day timeline ---------- */
function draftTimeline(ceremony, services, type) {
  const c = hm(ceremony || '16:30'), v = services !== 'photo';
  // A wedding gets the full wedding-day draft. Anything else gets a short plan to build on.
  if (type && !/wedding|elopement/i.test(type)) return [[-60, 'Arrive and set up', ''], [-15, 'Final check', 'Confirm the plan with the client'], [0, 'Start', ''], [60, 'Main part', ''], [150, 'Wrap up', 'Confirm next steps before leaving'], [180, 'Pack down', '']].map(([off, title, notes]) => ({ id: uid('tl'), time: hmStr(Math.max(0, Math.min(1439, c + off))), title, notes }));
  const rows = [[-240, 'Arrive and scout the light', 'Details: rings, invitation suite, florals, attire'], [-180, 'Getting ready coverage', 'Both sides if a second shooter is booked'], [-105, 'First look', 'Private location, 10 to 15 minutes'], [-90, 'Couple portraits', ''], [-55, 'Wedding party portraits', ''], [-30, 'Guests arrive', 'Couple out of sight; ceremony site details' + (v ? '; mic the officiant and groom' : '')], [0, 'Ceremony', ''], [30, 'Family formals', 'Work from the shot list, largest groups first'], [55, 'Cocktail hour candids', 'Reception room details before guests enter'], [90, 'Grand entrance and first dance', ''], [110, 'Toasts and dinner', v ? 'Audio feed from the DJ board' : ''], [170, 'Golden hour portraits', 'Adjust to sunset: aim for 20 minutes before'], [200, 'Cake cutting and open dancing', ''], [300, 'Grand exit', 'Confirm sparklers or send-off plan with the planner']];
  return rows.map(([off, title, notes]) => ({ id: uid('tl'), time: hmStr(Math.max(0, Math.min(1439, c + off))), title, notes }));
}

/* ---------- the team on a project: messages, their own page for the job, and yes or no ----------
   p.jobs[memberId] = { k: the secret part of that person's link, sent, ans: 'yes' | 'no', at, rem }. The link opens that one job and
   nothing else (jobSlice in src/ctx-extra.js). Messages to the team go through the same email and text queues as everything else, but
   with no projectId, so they never land in the client's conversation. */
const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
const tmOf = id => (S.settings.team || []).find(t => t.id === id) || null, onJob = p => (p.team || []).map(tmOf).filter(Boolean);
const jobOf = (p, id) => { const j = p.jobs = p.jobs || {}; if (!j[id]) j[id] = { k: hex(16), sent: '', ans: '', at: '' }; return j[id]; };
const jobUrl = (p, id, sid) => `${PORTAL_BASE}/job/${sid}.${jobOf(p, id).k}`;
const jobPay = (p, t) => { const c = (p.crewPay || {})[t.id]; return c ? Number(c.amount) || 0 : Number(t.rate) || 0; };
const JOB_WORDS = { ask: ['Can you work {event} on {date}?', 'Hi {first},\n\nCan you work {event} on {date}{place}? Everything about the day is here, and you can answer yes or no on the page:\n\n{link}\n\nThank you,\n{me}'], info: ['Details for {event}, {date}', 'Hi {first},\n\nHere is everything for {event} on {date}{place}: the timeline, the must-have list and who is on the team.\n\n{link}\n\nThe page always shows the latest version.\n\n{me}'], remind: ['Reminder: {event} on {date}', 'Hi {first},\n\nA reminder that you are working {event} on {date}{place}. The timeline and all the details are here:\n\n{link}\n\n{me}'], own: ['{event}', 'Hi {first},\n\n'] };
function jobFill(text, p, t, sid) { const v = { first: first(t.name), event: projLabel(p), date: p.eventDate ? evLong(p) : 'a date to be set', place: p.venue ? ' at ' + p.venue : '', link: jobUrl(p, t.id, sid), me: S.settings.studio.owner || S.settings.studio.name, venue: p.venue || '' }; return String(text || '').replace(/\{(first|event|date|place|link|me|venue)\}/g, (m, k) => v[k]); }
// how: 'email', 'text' or 'both'. Returns who it went to and who has no address for it.
function teamSend(p, ids, how, subject, body, o = {}) {
  const sid = o.sid || STUDIO_REF(), sent = [], none = [], made = [], live = S.settings.email.mode === 'live' || S.settings.email.mode === 'gmail', ts = nowISO();
  ids.map(tmOf).filter(Boolean).forEach(t => { let ok = 0; const say = jobFill(body, p, t, sid).slice(0, 6000);
    if (how !== 'text' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t.email || '')) { const m = { id: uid('m'), projectId: '', team: t.id, jobId: p.id, dir: 'out', to: t.email, subject: jobFill(subject, p, t, sid).slice(0, 200) || projLabel(p), body: say, ts, auto: !!o.auto, status: live ? 'sending' : 'logged', read: true }; S.messages.push(m); made.push(m.id); ok++; }
    if (how !== 'email' && phoneE164(t.phone)) { const x = { id: uid('x'), projectId: '', team: t.id, jobId: p.id, dir: 'out', to: phoneE164(t.phone), body: say.slice(0, 1200), ts, auto: !!o.auto, status: 'sending', error: '' }; if (o.via === 'sb') x.via = 'sb'; (S.texts = S.texts || []).push(x); made.push(x.id); ok++; }
    if (ok) { sent.push(t.id); jobOf(p, t.id).sent = ts; } else none.push(t.id); });
  if (sent.length) { p.teamMsgs = [{ id: uid('tw'), at: ts, by: o.by || '', how, to: sent, subject: String(subject || '').slice(0, 200), body: String(body || '').slice(0, 2000), ids: made }].concat(p.teamMsgs || []).slice(0, 30); log(p, 'note', `${o.auto ? 'Reminder sent' : 'Message sent'} to ${sent.map(id => tmOf(id).name).join(', ')}`); }
  return { sent, none };
}
// A yes or a no from someone on the team. A no becomes a task, because the day needs someone else.
function jobAnswer(p, id, yes) { const t = tmOf(id), j = jobOf(p, id), a = yes ? 'yes' : 'no'; if (!t || j.ans === a) return; j.ans = a; j.at = nowISO(); log(p, 'note', `${t.name} said ${a} to ${p.eventDate ? evShort(p) : 'the job'}`); if (!yes) addTask({ title: `${t.name} cannot work ${projLabel(p)}`, projectId: p.id, due: today(), auto: true, notes: 'Find someone else for the day. Crew and pay shows who is free.' }); }
// Reminders to the team before a job. Off until the owner turns them on under Team hub, People.
function teamTick(sid) {
  const c = S.settings.teamRemind || {}; if (!c.on || autoPaused()) return 0; const td = today(), end = addDays(td, Math.max(1, Math.min(60, Number(c.days) || 7))); let n = 0;
  S.projects.forEach(p => { if (n >= 5 || p.status !== 'active' || !p.bookedAt || !p.eventDate || p.eventDate < td || p.eventDate > end) return; const ids = onJob(p).filter(t => t.id !== 'tm1' && jobOf(p, t.id).rem !== p.eventDate && jobOf(p, t.id).ans !== 'no').map(t => t.id); if (!ids.length) return; ids.forEach(id => { jobOf(p, id).rem = p.eventDate; }); teamSend(p, ids, c.how || 'email', JOB_WORDS.remind[0], JOB_WORDS.remind[1], { auto: true, sid }); n++; }); return n;
}
const STUDIO_REF = () => (typeof STUDIO_ID === 'string' ? STUDIO_ID : '');
