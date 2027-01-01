'use strict';
/* What Elevate does by itself, shared by the browser and the server: how much it may do, the pause switch, the log of what
   it did and why, proposals a workflow drafts, where an event is, timelines read from a questionnaire, and first replies.
   The screens for all of this are in autoui.js. */

/* ---------- how much it may do ---------- */
const AUTO_LEVELS = [
  ['ask', 'Ask me first', 'Everything written for a client waits for your OK. Receipts and emails about a booking still go out by themselves if you switched them on.'],
  ['routine', 'Do the routine things', 'Each workflow step does what you set on it. Proposals and first replies wait for your OK.'],
  ['all', 'Do it all', 'Nothing waits, not even steps marked "Ask me first". Proposals and first replies go out by themselves.']
];
const autoLevel = () => (AUTO_LEVELS.some(l => l[0] === S.settings.autoLevel) ? S.settings.autoLevel : 'routine');
const autoPaused = () => !!(S.settings.pause && S.settings.pause.on);
const STEP_CLIENT = { send: 1, email: 1, text: 1, form: 1, quote: 1, app: 1 };   // steps that can reach a client
// Does this step wait for the owner? A proposal with example prices on it always does.
function stepAsks(s, p) {
  if (s.type === 'quote' && quotePacks(s, p).some(k => k.example)) return true;
  if (s.type === 'email' && s.draft) return false;   // a draft goes nowhere until the owner finishes it
  const lv = autoLevel(); if (lv === 'all') return false;
  return !!s.approve || (lv === 'ask' && !!STEP_CLIENT[s.type]);
}

/* ---------- the log: everything Elevate did by itself, and why ---------- */
const AUTOLOG_MAX = 600;
function autoLog(p, what, why, kind) {
  const L = S.autolog = S.autolog || [];
  L.push({ id: uid('al'), ts: nowISO(), projectId: p && p.id ? p.id : '', what: String(what || '').slice(0, 240), why: String(why || '').slice(0, 240), kind: kind || 'do' }); return L[L.length - 1];
  if (L.length > AUTOLOG_MAX) L.splice(0, L.length - AUTOLOG_MAX);
}
const MOVE_WHY = { responded: 'You wrote to them', booked: 'A payment came in', signed: 'They signed the contract', proposal: 'A proposal was sent', consult: 'They booked a call', noshow: 'The call was missed or cancelled', editing: 'The event date has passed', delivered: 'Everything on the delivery list is done' };
const runWhy = run => `Workflow "${run.name}"${run.why ? ': ' + run.why : ''}`;
function stepDid(s, p) {
  if (s.type === 'email') { const t = S.emailTpls.find(x => x.id === s.tplId); return [(S.settings.email.mode === 'log' ? 'Wrote, but could not send because your email is not connected: "' : s.draft ? 'Left a draft for you to finish: "' : 'Emailed "') + fill((t || s).subject || (t ? t.name : ''), p) + '"', 'send']; }
  if (s.type === 'text') return ['Texted them', 'send'];
  if (s.type === 'form') return ['Sent a questionnaire: ' + ((S.forms.find(f => f.id === s.formId) || {}).name || ''), 'send'];
  if (s.type === 'quote') return ['Sent a proposal', 'send'];
  if (s.type === 'if') return ['Checked: ' + stepText(s) + '. ' + (s.result ? 'Yes' : 'No'), 'do'];
  if (s.type === 'task') return ['Added a task: ' + fill(s.title, p), 'do'];
  if (s.type === 'wait' || s.type === 'until') return null;
  if (s.type === 'send') return ['Sent ' + sendWhat(s), 'send'];
  return [stepText(s), s.type === 'stage' ? 'move' : 'do'];
}

/* ---------- where an event is ---------- */
const US_STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', PR: 'Puerto Rico', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };
const CA_STATES = { ON: 'Ontario', QC: 'Quebec', BC: 'British Columbia', AB: 'Alberta', MB: 'Manitoba', SK: 'Saskatchewan', NS: 'Nova Scotia', NB: 'New Brunswick', PE: 'Prince Edward Island', NL: 'Newfoundland' };
const ALL_STATES = Object.assign({}, US_STATES, CA_STATES), STATE_BY_NAME = Object.fromEntries(Object.entries(ALL_STATES).map(([k, v]) => [v.toLowerCase(), k]));
// The first three digits of a ZIP code say which state it is in: [state, first, last].
const ZIP_STATES = 'NY005 PR006-007 VI008 PR009 MA010-027 RI028-029 NH030-038 ME039-049 VT050-054 MA055 VT056-059 CT060-069 NJ070-089 NY100-149 PA150-196 DE197-199 DC200 VA201 DC202-205 MD206-219 VA220-246 WV247-268 NC270-289 SC290-299 GA300-319 FL320-339 FL341-349 AL350-369 TN370-385 MS386-397 GA398-399 KY400-427 OH430-459 IN460-479 MI480-499 IA500-528 WI530-549 MN550-567 DC569 SD570-577 ND580-588 MT590-599 IL600-629 MO630-658 KS660-679 NE680-693 LA700-714 AR716-729 OK730-731 TX733 OK734-749 TX750-799 CO800-816 WY820-831 ID832-838 UT840-847 AZ850-865 NM870-884 TX885 NV889-898 CA900-961 HI967-968 OR970-979 WA980-994 AK995-999'.split(' ').map(x => [x.slice(0, 2), Number(x.slice(2, 5)), Number(x.slice(6) || x.slice(2, 5))]);
const zipState = z => (ZIP_STATES.find(r => Number(String(z).slice(0, 3)) >= r[1] && Number(String(z).slice(0, 3)) <= r[2]) || [''])[0];
// Everything a lead has said about where it is: the venue, the city, and any answer to a question about the place.
function placeWords(p) {
  const out = [p.venue, p.city];
  (S.formSends || []).filter(x => x.projectId === p.id && x.answers).forEach(x => { const f = S.forms.find(y => y.id === x.formId); if (f) f.fields.forEach(fl => { if (/venue|location|where|\bcity\b|\bstate\b|country|address|destination/i.test(fl.label || '') && !/heard|find me|find us|hear about|getting ready|get ready/i.test(fl.label || '')) { const v = x.answers[fl.id]; if (typeof v === 'string' && v.length < 300) out.push(v); } }); });
  return out.map(v => String(v || '').trim()).filter((v, i, a) => v && a.indexOf(v) === i);
}
// Reads "Asheville, NC", "Asheville NC 28801" or "The Barn, 12 Oak St, Asheville, North Carolina" into { city, st, zip }.
function readPlace(text) {
  const out = { city: '', st: '', zip: '' }, parts = String(text || '').replace(/\bU\.?S\.?A?\.?$|\bUnited States( of America)?\b/i, '').replace(/washington,?\s*d\.?\s*c\.?\b/i, 'Washington, DC').split(/[,\n;]+/).map(x => x.trim()).filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    let w = parts[i]; const z = /(?:^|\s)(\d{5})(?:-\d{4})?$/.exec(w); if (z && (parts.length > 1 || w === z[1] || /[A-Za-z]{2}\s+\d{5}/.test(w)) && zipState(z[1])) { out.zip = z[1]; out.st = out.st || zipState(z[1]); w = w.slice(0, z.index).trim(); }
    if (!w) continue; const low = w.toLowerCase(), whole = STATE_BY_NAME[low] || (ALL_STATES[w.toUpperCase()] && (w === w.toUpperCase() || i > 0) ? w.toUpperCase() : '');
    if (whole && !(whole === 'NY' && low === 'new york' && i === 0 && parts.length > 1) && !(whole === 'WA' && parts[i + 1] && /^dc$/i.test(parts[i + 1]))) { out.st = whole; if (i > 0 && !out.city) out.city = parts[i - 1]; continue; }
    const tail = /^(.*\S)\s+([A-Z]{2})$/.exec(w); if (tail && ALL_STATES[tail[2]]) { out.st = tail[2]; out.city = tail[1]; continue; }
    const nm = Object.keys(STATE_BY_NAME).filter(n => low.endsWith(' ' + n)).sort((a, b) => b.length - a.length)[0]; if (nm && !out.st) { out.st = STATE_BY_NAME[nm]; out.city = w.slice(0, -nm.length).trim(); }
  }
  if (/\d/.test(out.city)) out.city = out.city.replace(/^.*\d\S*\s+(st|street|rd|road|ave|avenue|dr|drive|ln|lane|blvd|hwy|way|ct|pl)\.?\s+/i, ''); if (/\d/.test(out.city)) out.city = '';
  return out;
}
function placeRead(p) { const all = placeWords(p).map(readPlace); const zip = all.find(x => x.zip), cs = all.find(x => x.city && x.st), st = all.find(x => x.st), city = String(p.city || '').trim(); return { zip: zip ? zip.zip : '', city: cs ? cs.city : city && !/\d/.test(city) ? city : '', st: (cs || st || {}).st || '' }; }
// Is it in one of these places? "TN, North Carolina" or "Italy". A comma or "or" between them means any of them.
function inPlace(p, want) {
  const words = placeWords(p), low = ' ' + words.join(' | ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') + ' ', sts = new Set(words.map(w => readPlace(w).st).filter(Boolean));
  return String(want || '').split(/,|\bor\b/i).map(x => x.trim()).filter(Boolean).some(w => {
    const st = ALL_STATES[w.toUpperCase()] ? w.toUpperCase() : STATE_BY_NAME[w.toLowerCase()]; if (st && sts.has(st)) return true;
    if (/^(us|u\.s\.|usa|u\.s\.a\.|united states|america)$/i.test(w)) return [...sts].some(x => US_STATES[x]) || /\b(usa|united states)\b/.test(low);
    if (/^canada$/i.test(w)) return [...sts].some(x => CA_STATES[x]) || /\bcanada\b/.test(low);
    if (st) return false;   // a state is only a match when the address says that state, so "Virginia Street" is not Virginia
    return new RegExp('[^a-z]' + w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^a-z]').test(low);
  });
}
/* How far from home, in miles. The city and ZIP tables ship with Elevate and are read on the server, so nothing is sent to a map
   service. null: not known. undefined: known in a moment (the server has been asked to look the place up). */
const geoKey = p => { const r = placeRead(p); return r.zip ? r.zip : r.city ? r.city.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim() + '|' + r.st : ''; };
const homeOf = () => { const h = (S.settings.studio || {}).home; return h && isFinite(Number(h.lat)) && isFinite(Number(h.lon)) && h.lat !== '' && h.lat != null ? { lat: Number(h.lat), lon: Number(h.lon) } : null; };
function milesFromHome(p) {
  const h = homeOf(); if (!h) return null; let at = null;
  if (p.place && isFinite(Number(p.place.lat)) && isFinite(Number(p.place.lon)) && p.place.lat != null) at = { lat: Number(p.place.lat), lon: Number(p.place.lon) };
  else { const k = geoKey(p); if (!k) return null; if (!p.geo || p.geo.k !== k) return undefined; if (p.geo.miss) return null; at = p.geo; }
  const r = Math.PI / 180, a = Math.sin((at.lat - h.lat) * r / 2) ** 2 + Math.cos(h.lat * r) * Math.cos(at.lat * r) * Math.sin((at.lon - h.lon) * r / 2) ** 2;
  return Math.round(3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(a))));
}
const geoTests = s => s.type === 'if' && (s.tests || []).some(t => t.k === 'near' || t.k === 'far');
const geoWanted = () => S.projects.filter(p => p.geoAsk).slice(0, 25).map(p => ({ id: p.id, k: geoKey(p) }));
function geoSave(list) { (list || []).forEach(g => { const p = proj(g.id); if (!p) return; delete p.geoAsk; p.geo = g.lat != null ? { k: g.k, lat: g.lat, lon: g.lon } : { k: g.k, miss: true }; }); }

/* ---------- proposals a workflow makes ---------- */
// The packages on offer: the ones picked on the step, or the ones that match what the lead asked for.
function quotePacks(s, p) {
  const on = S.packages.filter(k => (s.packageIds || []).includes(k.id)); if (on.length) return on;
  const fit = p ? S.packages.filter(k => k.svc === p.services || k.svc === 'any') : []; return (fit.length ? fit : S.packages).slice(0, 4);
}
const quoteOf = s => (s.propId && S.proposals.find(x => x.id === s.propId)) || null;
function quoteMake(run, s, p) {
  const have = quoteOf(s); if (have) return have; const pks = quotePacks(s, p); if (!pks.length) return null;
  const own = (S.settings.proposalTpls || []).find(t => t.id === s.look), page = own ? clone(own.page) : s.page ? clone(s.page) : null; if (page && Array.isArray(page.blocks)) page.blocks.forEach(b => { b.id = uid('b'); });
  const pr = newProposal(p, { message: fill(s.message || 'Hi {{client.firstName}},\n\nHere is what I would suggest, based on what you told me. Pick the one that fits.', p), packageIds: pks.map(k => k.id), addonIds: (s.addonIds || []).filter(id => S.addons.some(a => a.id === id)), contractTplId: S.contractTpls.some(t => t.id === s.contractTplId) ? s.contractTplId : '', planTplId: S.planTpls.some(t => t.id === s.planTplId) ? s.planTplId : '', page });
  pr.auto = true; s.propId = pr.id; log(p, 'proposal', 'Proposal drafted, not sent yet'); autoLog(p, 'Drafted a proposal: ' + pks.map(k => k.name).join(', '), runWhy(run)); return pr;
}
// Marks it sent and emails the client their link. False when it must not go out yet.
function quoteSend(run, s, p) {
  const pr = quoteMake(run, s, p); if (!pr || quotePacks({ packageIds: pr.packageIds }, p).some(k => k.example)) return false; if (pr.status !== 'draft') return true; if (proposalMissing(pr).length) return false;   // its contract has a blank only the owner can fill
  sendProposal(pr); pr.via = 'email'; const t = S.emailTpls.find(x => x.key === 'proposal') || { subject: 'Your proposal is ready', body: 'Hi {{client.firstName}},\n\nYour proposal is ready here: {{portal.link}}\n\n{{studio.owner}}' };
  sendEmail(p, { files: t.files, subject: fill(t.subject, p), body: fill(t.body, p, fileFields({ kind: 'proposal', id: pr.id }, fill('{{portal.link}}', p))) }, { auto: true, quiet: true }); return true;
}
// Links to finished work, for {{sample.work}} in an email. Kept once, used in every workflow.
const sampleWork = () => (S.settings.samples || []).filter(x => x && /^https?:\/\//i.test(x.url || '')).map(x => (x.name ? x.name + ': ' : '') + x.url).join('\n');
const wantsSamples = s => { if (s.type !== 'email') return false; const t = S.emailTpls.find(x => x.id === s.tplId) || s; return /\{\{\s*sample\.work\s*\}\}/.test((t.subject || '') + (t.body || '')); };

/* ---------- pause everything ----------
   While it is on, nothing starts or goes out by itself: workflows, sequences, campaigns, reminders, repeating invoices and autopay.
   Turning it back on never sends a backlog: heldItems says what came due meanwhile and resumeAll does only what the owner ticked. */
function pauseAll() { S.settings.pause = { on: true, at: nowISO() }; autoLog(null, 'Everything was paused', 'You pressed Pause', 'do'); }
// The steps of one workflow that would run the moment it is let go. Follows the If / else paths without changing anything.
function runHeld(run, p, now) {
  const out = [], res = {}; let last = run.steps.filter(s => s.doneAt).map(s => s.doneAt).sort().pop() || run.startedAt, first1 = true;
  if (run.stopWhenBooked && p.bookedAt) return out; if (run.stopOnReply && repliedSince(p, run.startedAt)) return out;
  const off = s => { let cur = s; for (let n = 0; n < 30 && cur.in; n++) { const par = run.steps.find(x => x.id === cur.in); if (!par) return false; if (par.status === 'skipped') return true; const r = par.id in res ? res[par.id] : !!par.result; if ((cur.path === 'no') === r) return true; cur = par; } return false; };
  for (const s of run.steps) {
    if (s.status === 'approval') break; if (s.status !== 'pending' || off(s)) continue; const d = s.delay || { n: 0, unit: 'minutes', anchor: 'after_prev' };
    if (s.type === 'until') { if (untilMet(s, p, run)) continue; break; } if (s.type === 'send' && SEND_DOC[s.what] && !sendDoc(s, p)) break;
    const due = s.dueAt || (d.anchor === 'after_prev' ? (first1 ? new Date(new Date(last).getTime() + d.n * UNIT[d.unit]).toISOString() : d.n ? '' : now) : stepDue(s, run, p));
    if (!due || due > now) break; first1 = false; if (s.type === 'if') { if (geoTests(s) && milesFromHome(p) === undefined) break; res[s.id] = wfIf(s, p, run); } if (s.type === 'stop') break; out.push([s, due]);
  }
  return out;
}
function heldItems() {
  const out = [], now = nowISO(), td = today(), who = p => coupleName(contactOf(p)) || p.name, live = p => p && p.status === 'active' && !p.noAuto;
  S.runs.forEach(run => { if (run.status !== 'active') return; const p = proj(run.projectId); if (!p || (p.status !== 'active' && !run.onLost)) return; runHeld(run, p, now).forEach(([s, due]) => { if (!STEP_CLIENT[s.type] || stepAsks(s, p)) return; out.push({ k: 'step', id: 'step:' + run.id + ':' + s.id, group: 'Workflows', who: who(p), what: stepText(s).replace(/^Send email: /, 'Email: '), when: due }); }); });
  mailCfg(); const rem = S.settings.reminders || {};
  S.invoices.forEach(inv => { if (inv.status === 'draft') return; const p = proj(inv.projectId); if (!live(p)) return;
    if (inv.recur && inv.recur.next && inv.recur.next <= td) out.push({ k: 'recur', id: 'recur:' + inv.id, group: 'Repeating invoices', who: who(p), what: `Send the next invoice for ${inv.recur.title || inv.title || inv.number}, ${money(recurTotal(inv))}`, when: inv.recur.next });
    inv.schedule.forEach(x => { if (x.paidAt || !x.due) return; const dd = dayDiff(x.due, td), auto = p.autopay && p.autopay.on;
      if (auto && x.due <= td && !x.apSkip && (x.apFails || 0) < 3) return out.push({ k: 'charge', id: 'charge:' + inv.id + ':' + x.id, group: 'Automatic card payments', who: who(p), what: `Charge ${money(x.amount)} for ${x.label}`, when: x.due });
      if (!rem.on || inv.quiet || x.hush || (auto && dd >= 0)) return; const kind = dd < 0 && lateStep(x, td) >= 0 ? 'late' : dd >= 0 && dd <= rem.before ? 'soon' : ''; if (kind && !(kind === 'soon' && (x.rem || {}).soon)) out.push({ k: 'remind', id: 'remind:' + inv.id + ':' + x.id + ':' + kind, group: 'Payment reminders', who: who(p), what: `${kind === 'late' ? 'Overdue' : 'Coming up'}: ${money(x.amount)} for ${x.label}`, when: x.due }); }); });
  { const a0 = remindLimit(0); S.appts.forEach(a => { if (a.status !== 'confirmed' || a.reminded || a.start <= a0) return; const hrs = apptHrs(a), a1 = hrs ? remindLimit(hrs) : ''; if (!hrs) return; const p = a.projectId && proj(a.projectId); if (a.status !== 'confirmed' || a.reminded || a.start <= a0 || a.start > a1 || !live(p)) return; out.push({ k: 'appt', id: 'appt:' + a.id, group: 'Booking reminders', who: who(p), what: `Remind them about ${a.title}`, when: a.start }); }); }
  if (autoLevel() === 'all' && replyCfg().on) S.projects.forEach(p => { if (p.replyDue && live(p) && !p.firstResponseAt) out.push({ k: 'reply', id: 'reply:' + p.id, group: 'First replies', who: who(p), what: 'Reply to them', when: p.replyDue }); });   // on the other levels these wait for an OK anyway
  (S.campaigns || []).forEach(c => {
    if (c.kind === 'seq') { if (!c.on) return; const n = (S.subscribers || []).filter(s => s.status === 'on' && s.seq && s.seq[c.id] && !s.seq[c.id].done && s.seq[c.id].due <= now).length; if (n) out.push({ k: 'seq', id: 'seq:' + c.id, group: 'Email sequences', who: c.name, what: `${n} ${n === 1 ? 'email' : 'emails'} due`, when: now }); return; }
    if (c.status === 'scheduled' && c.sendAt && c.sendAt <= now) out.push({ k: 'camp', id: 'camp:' + c.id, group: 'Email campaigns', who: c.name || c.subject, what: 'Was set to go out while you were paused', when: c.sendAt });
    if (c.status === 'sending') out.push({ k: 'camp', id: 'camp:' + c.id, group: 'Email campaigns', who: c.name || c.subject, what: `${Math.max(0, (c.to || []).length - (c.at || 0))} people had not been sent it yet`, when: c.startedAt || now }); });
  return out;
}
// Back on. pick: the ids to let go. Everything else that came due is skipped, and what comes later carries on as normal.
function resumeAll(pick) {
  const go = new Set(pick || []), now = nowISO(), td = today(); let n = 0, skipped = 0; const list = heldItems();
  const runs = {}; list.filter(h => h.k === 'step').forEach(h => { const [, r, s] = h.id.split(':'); (runs[r] = runs[r] || []).push(s); });
  Object.keys(runs).forEach(id => { const run = S.runs.find(r => r.id === id); if (!run) return; runs[id].forEach(sid => { const s = run.steps.find(x => x.id === sid); if (go.has('step:' + id + ':' + sid)) { s.dueAt = new Date(Date.now() + 9e4 * n++).toISOString(); s.now = true; }   // a minute and a half apart, never all at once
    else { s.status = 'skipped'; s.doneAt = now; skipped++; } }); });
  list.forEach(h => {
    const yes = go.has(h.id), [, a, b, kind] = h.id.split(':'); if (h.k === 'step') return; if (yes) n++; else skipped++;
    if (h.k === 'recur') { const inv = S.invoices.find(i => i.id === a), r = inv.recur, step = Number(r.months) || 1; let nx = addMonths(r.next, step); while (nx <= td) { r.next = nx; nx = addMonths(nx, step); } if (!yes) r.next = nx; return; }   // at most one, however long the pause was
    const inv = S.invoices.find(i => i.id === a), part = inv && inv.schedule.find(x => x.id === b);
    if (h.k === 'charge' && !yes) { part.apSkip = true; log(proj(inv.projectId), 'payment', `Automatic payment of ${money(part.amount)} skipped by you. Collect this one yourself.`); }
    if (h.k === 'remind' && !yes) part.rem = Object.assign({}, part.rem, kind === 'late' ? { late: true, lateN: lateStep(part, td) + 1 } : { soon: true });
    if (h.k === 'reply' && !yes) { const p = proj(a); if (p) delete p.replyDue; }
    if (h.k === 'appt' && !yes) { const ap = S.appts.find(x => x.id === a); if (ap) ap.reminded = true; }
    if (h.k === 'camp' && !yes) { const c = S.campaigns.find(x => x.id === a); if (c.status === 'scheduled') { c.status = 'draft'; delete c.sendAt; } else { c.status = 'sent'; c.sentAt = now; c.stopped = true; } }
    if (h.k === 'seq' && !yes) { const c = S.campaigns.find(x => x.id === a); (S.subscribers || []).forEach(s => { const e = s.seq && s.seq[a]; if (!e || e.done || e.due > now) return; const nx = c.steps[++e.n]; if (nx) e.due = new Date(Date.now() + Math.max(1, Number(nx.days) || 0) * 864e5).toISOString(); else e.done = 'end'; }); }
  });
  delete S.settings.pause; S.settings.pause = { on: false, at: now };
  autoLog(null, 'Everything was turned back on', `You let ${n} go out and skipped ${skipped}`, 'do'); return { sent: n, skipped };
}
const repliedSince = (p, ts) => (S.messages || []).concat(S.texts || []).some(m => m.projectId === p.id && m.dir === 'in' && m.ts > ts);

/* ---------- a timeline from the questionnaire ----------
   Reads the times a client wrote, puts them on the standard day in order, and works the rest out around them. Every row says
   whether the client gave it or it is a suggestion. It is only ever a draft: the owner chooses to use it. */
const TL_DAY = [   // key, minutes from the ceremony, title, note, what the client might call it
  ['ready', -180, 'Getting ready', '', /getting ready|get ready|hair (and|&|\+)? ?make ?-?up|hair|make ?-?up|\bprep\b|bridal suite/i],
  ['look', -105, 'First look', 'Private spot, 10 to 15 minutes', /first look/i],
  ['pair', -90, 'Portraits of the two of them', '', /couple'?s? (portraits|photos|pictures)|portraits of (us|the two)|bride (and|&) groom (portraits|photos)/i],
  ['party', -55, 'Wedding party photos', '', /wedding party|bridal party|bridesmaids|groomsmen/i],
  ['guests', -30, 'Guests arrive', '', /guests? arriv/i],
  ['ceremony', 0, 'Ceremony', '', /ceremony|\bvows\b|\bi do\b/i],
  ['family', 30, 'Family photos', 'Largest groups first', /family (photo|formal|portrait|picture|group)|formals|group photo/i],
  ['cocktail', 45, 'Cocktail hour', '', /cocktail/i],
  ['entrance', 90, 'Grand entrance', '', /grand entrance|introductions|reception (start|begin)|\breception\b/i],
  ['dance', 100, 'First dance', '', /first dance/i],
  ['dinner', 115, 'Dinner', '', /dinner|\bmeal\b|buffet/i],
  ['speech', 145, 'Speeches', '', /speech|toast/i],
  ['parents', 175, 'Parent dances', '', /(father|mother|parent)[^.\n]{0,24}dance/i],
  ['cake', 200, 'Cake cutting', '', /cake/i],
  ['floor', 210, 'Dance floor opens', '', /open dancing|dance floor|\bdancing\b|dj starts/i],
  ['exit', 300, 'Exit', '', /\bexit\b|send ?-?off|sparkler|leaving the reception|reception end|\bends?\b.*night|last song|last dance/i]
];
const TL_ASK = { ceremony: 'What time does the ceremony start?', ready: 'Where is each of you getting ready, and from what time?', look: 'Do you want a first look before the ceremony?', family: 'Which family group photos do you want, and who should be in each?', speech: 'Who is giving a speech, and about when?', dance: 'About when is the first dance?', exit: 'How and when are you leaving at the end of the night?' };
// The times in a piece of text, as minutes after midnight. A bare number only counts when `loose` is set (the question asked for a time).
function readTimes(text, loose, key) {
  const out = [], re = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\b\.?|p\.?m\b\.?|o'?clock)?|\b(noon|midday|midnight)\b/gi; let m;
  while ((m = re.exec(String(text || '')))) {
    if (m[4]) { out.push({ at: m.index, min: /midnight/i.test(m[4]) ? 1439 : 720 }); continue; }
    let h = Number(m[1]); const mi = m[2] ? Number(m[2]) : 0, ap = m[3] && /^[ap]/i.test(m[3]) ? m[3][0].toLowerCase() : ''; if (h > 23 || mi > 59) continue; if (!m[2] && !m[3] && !loose) continue; if (!m[2] && !m[3] && /^\s*(people|guests|hours?|hrs?|min|months?|of us|%|\/|-\d)/i.test(String(text).slice(m.index + m[0].length))) continue;
    if (ap === 'p' && h < 12) h += 12; else if (ap === 'a' && h === 12) h = 0; else if (!ap && h < 12) { if (key === 'ready' ? h < 6 : key === 'exit' ? true : h < 9 || (h < 12 && ['dance', 'speech', 'cake', 'floor', 'dinner', 'parents'].includes(key))) h += 12; }   // with no am or pm, take the one that makes sense for that part of the day
    out.push({ at: m.index, min: Math.min(1439, h * 60 + mi) });
  }
  return out;
}
const tlKind = p => (/wedding|elopement/i.test(p.type || '') ? 'day' : 'other');
// What the client said, from every questionnaire and form they sent: { times: {key: min}, extra: [{min,title}], notes: {key: text}, no: {look: true}, said: {key: true} }
function tlAnswers(p) {
  const got = { times: {}, extra: [], notes: {}, no: {}, said: {} }, day = tlKind(p) === 'day';
  S.formSends.filter(x => x.projectId === p.id && x.answers && x.submittedAt).sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt))).forEach(x => { const f = S.forms.find(y => y.id === x.formId); if (!f) return;
    f.fields.forEach(fl => { const v = String(x.answers[fl.id] == null ? '' : x.answers[fl.id]).trim(), label = String(fl.label || ''); if (!v || /best time|time to (call|reach|talk)|when can (we|i) call|phone|time ?zone|how long|how many/i.test(label) || ['email', 'phone', 'hidden', 'date', 'number'].includes(fl.type)) return;
      const inLabel = TL_DAY.filter(r => r[4].test(label)).map(r => r[0]), key1 = inLabel.length === 1 ? inLabel[0] : inLabel.includes('ceremony') && !inLabel.includes('entrance') ? 'ceremony' : inLabel.find(k => k !== 'entrance') || inLabel[0] || '', asks = /\btime\b|what time|\bwhen\b|start|begin|\bend\b/i.test(label);
      if (day && inLabel.length) inLabel.forEach(k => { got.said[k] = true; }); if (day && key1 === 'look' && /^no\b/i.test(v)) got.no.look = true;
      const bits = v.split(/\n|;|,(?=\s*[^,]{0,40}\d{1,2}(?:[:.]\d{2}|\s*[ap]\.?m))/).map(b => b.trim()).filter(Boolean);
      bits.forEach(b => { const own = day ? TL_DAY.filter(r => r[4].test(b)).sort((r1, r2) => b.search(r1[4]) - b.search(r2[4]))[0] : null, k = own ? own[0] : bits.length === 1 || asks ? key1 : '', ts = readTimes(b, (asks && b.length < 24) || (!!own && /\b(at|around|about|by|from)\s+\d{1,2}\s*$/i.test(b)), k); if (!ts.length) { if (day && k && ['ready', 'exit'].includes(k) && !/^(yes|no)$/i.test(b)) got.notes[k] = got.notes[k] ? got.notes[k] + '; ' + b : b; return; }
        const t = ts[0].min; if (day && k) { got.times[k] = t; const rest = b.replace(/\b\d{1,2}([:.]\d{2})?\s*([ap]\.?m\b\.?)?/gi, '').replace(/^[\s:,\-–at]+|[\s:,\-–]+$/gi, '').trim(); if (k === 'ready' && rest.length > 3 && !own) got.notes[k] = b.slice(0, 300); return; }
        const title = b.replace(/\b\d{1,2}([:.]\d{2})?\s*([ap]\.?m\b\.?|o'?clock)?(\s*(to|-|–|until)\s*\d{1,2}([:.]\d{2})?\s*([ap]\.?m\b\.?)?)?/gi, '').replace(/^\W*(at|from|around|about|by)?\W*|\W*(at|from|around|about|by)?\W*$/gi, '').trim(), name = title.length > 2 ? title[0].toUpperCase() + title.slice(1) : label.replace(/^(what|which) time (does|do|is|will|should) (the|your)?\s*/i, '').replace(/^(when|what) (is|does|do|are|will) (the|your|you)?\s*/i, '').replace(/\b(start|begin|end)( time)?\b|\btime\b|\?|\(.*?\)/gi, m => (/^(start|begin)/i.test(m) ? 'starts' : /^end/i.test(m) ? 'ends' : '')).replace(/\s+/g, ' ').trim();
        if (name && got.extra.length < 24) got.extra.push({ min: t, title: name.slice(0, 80).replace(/^./, c => c.toUpperCase()) }); });
    }); });
  return got;
}
/* The draft, or null when their answers say nothing about the day's timing. */
function timelineFromAnswers(p) {
  const got = tlAnswers(p), day = tlKind(p) === 'day', any = Object.keys(got.times).length || got.extra.length; if (!any && !(day && Object.keys(got.said).length)) return null;
  const sun = typeof sunRows === 'function' && p.eventDate ? sunRows(p.eventDate, p.place).find(r => r.id === 'sun-set') : null, set = sun ? hm(sun.time) : 0;
  const mk = (min, title, notes, by) => ({ id: uid('tl'), time: hmStr(Math.max(0, Math.min(1439, Math.round(min / 5) * 5))), title, notes: notes || '', by }), own = (min, title, notes) => Object.assign(mk(min, title, notes, 'client'), { time: hmStr(min) }); let rows = []; const miss = [];
  if (day) {
    const list = TL_DAY.filter(r => !(got.no[r[0]]) && !(p.type && /elopement/i.test(p.type) && !got.times[r[0]] && !['ready', 'ceremony', 'pair'].includes(r[0]))), off = r => (r[0] === 'pair' && got.no.look ? 50 : r[1]); if (got.no.look) list.sort((a, b) => off(a) - off(b));
    const known = []; list.forEach((r, i) => { const t = got.times[r[0]]; if (t != null && (!known.length || t >= known[known.length - 1].min)) known.push({ i, off: off(r), min: t }); });   // a time the client put out of the usual order is kept as its own row, and the rest is planned around the others
    // With no ceremony time to go by: two and a half hours before sunset, or 4:30.
    if (!known.length) { const i = list.findIndex(r => r[0] === 'ceremony'); known.push({ i, off: 0, min: p.ceremony ? hm(p.ceremony) : set ? Math.round((set - 150) / 15) * 15 : 990 }); }
    list.forEach((r, i) => { const mine = got.times[r[0]]; if (mine != null) return rows.push(own(mine, r[2], got.notes[r[0]] || r[3]));
      const near = known.slice().sort((a, b) => Math.abs(a.off - off(r)) - Math.abs(b.off - off(r)))[0], before = known.filter(k => k.i < i).pop(), after = known.find(k => k.i > i); let t = near.min + off(r) - near.off; if (before) t = Math.max(t, before.min + 5); if (after) t = Math.min(t, after.min - 5);
      if (before && after && after.min - before.min < 15) return;   // the client's own times leave no room for it
      rows.push(mk(t, r[2], got.notes[r[0]] || r[3], 'us')); });
    if (set) rows.push(mk(set - 30, 'Sunset portraits', 'Sunset is at ' + hm12(set) + '. Slip out for 15 minutes.', 'us'));
    Object.keys(TL_ASK).forEach(k => { if (got.times[k] != null || got.no[k]) return; if (k === 'ceremony') return miss.push([k, TL_ASK[k]]); if (/elopement/i.test(p.type || '') && !['ready'].includes(k)) return; if (k === 'ready' && got.notes.ready) return; if (['look', 'family'].includes(k) && got.said[k]) return; miss.push([k, TL_ASK[k]]); });
    if (!p.venue) miss.push(['venue', 'What is the name and address of the venue?']); if (!p.eventDate) miss.unshift(['date', 'What is the date?']);
  }
  got.extra.forEach(x => { if (!rows.some(r => r.by === 'client' && r.time === hmStr(x.min))) rows.push(own(x.min, x.title, '')); });
  if (!day) { if (!p.eventDate) miss.push(['date', 'What is the date?']); if (!p.venue) miss.push(['venue', 'Where does it take place? Please send the full address.']); if (!/start|begin/i.test(rows.map(r => r.title).join(' '))) miss.push(['start', 'What time does it start?']); if (!/\bends?\b|finish|wrap/i.test(rows.map(r => r.title).join(' '))) miss.push(['end', 'What time does it end?']); }
  rows.sort((a, b) => a.time.localeCompare(b.time)); return { rows, miss: miss.slice(0, 8).map(m => m[1]), at: nowISO(), ceremony: got.times.ceremony != null ? hmStr(got.times.ceremony) : '' };
}
const tlSig = rows => (rows || []).map(r => [r.time, r.title, r.notes || ''].join('~')).join('|');
// True when the timeline on the project is not exactly what Elevate last put there.
const tlEdited = p => !!(p.timeline || []).length && p.tlSig !== tlSig(p.timeline);
function timelineDraft(p, why) {
  const d = timelineFromAnswers(p); if (!d || !d.rows.length) return false; if (p.tlDraft && tlSig(p.tlDraft.rows) === tlSig(d.rows)) return false; if (tlSig(p.timeline) === tlSig(d.rows)) return false;
  p.tlDraft = d; log(p, 'note', 'Timeline drafted from their answers'); autoLog(p, 'Drafted a timeline', why || 'They sent their questionnaire'); return true;
}
function timelineUse(p) { const d = p.tlDraft; if (!d) return; p.timeline = d.rows.map(r => clone(r)); p.tlSig = tlSig(p.timeline); p.tlMiss = d.miss; if (d.ceremony) p.ceremony = d.ceremony; delete p.tlDraft; }

/* ---------- a first reply for every new lead ----------
   Written from the owner's own wording, the lead's answers and the date check. It needs no AI. With an AI key connected and that
   box ticked, the server then rewrites it to match how the owner writes (aiReplies in src/worker.js). */
const REPLY_SUBJECT = 'Thank you for reaching out, {{client.firstName}}';
const REPLY_BODY = 'Hi {{client.firstName}},\n\nThank you for reaching out{{lead.about}}. {{date.check}}{{lead.ask}}\n\n{{lead.answers}}\n\nThe easiest next step is a short call. You can pick a time here: {{scheduler.link}}\n\n{{studio.owner}}';
const replyCfg = () => S.settings.replies || {};
// How the owner usually opens and closes, counted from emails they wrote themselves.
function voiceBits() {
  const mine = S.messages.filter(m => m.dir === 'out' && !m.auto && m.body && m.status !== 'failed').slice(-60), n = {}, e = {};
  mine.forEach(m => { const lines = String(m.body).split('\n').map(x => x.trim()).filter(Boolean), h = /^(hi|hey|hello|hi there|hey there|good morning|dear)\b/i.exec(lines[0] || ''); if (h) { const k = h[1][0].toUpperCase() + h[1].slice(1).toLowerCase(); n[k] = (n[k] || 0) + 1; }
    const z = lines.slice(1).slice(-5).find(x => x.length < 40 && /^(thanks|thank you|best|warmly|cheers|talk soon|talk to you soon|sincerely|all the best|looking forward|can'?t wait|chat soon|much love|xo)\b/i.test(x)); if (z) e[z] = (e[z] || 0) + 1; });
  const top = o => Object.keys(o).filter(k => o[k] >= 2).sort((a, b) => o[b] - o[a])[0] || ''; return { hi: top(n), bye: top(e) };
}
const WORD_SKIP = new Set('about after also anything around because been before being could does doing done from have here into just know like make more much need only other over really should some than that their them then there these they thing this those time very want what when where which will with would your you the and for are can how our'.split(' '));
const wordsOf = t => [...new Set(String(t || '').toLowerCase().match(/[a-z]{4,}/g) || [])].filter(w => !WORD_SKIP.has(w)).map(w => w.replace(/(ing|ed|es|s)$/, ''));
// What the lead wrote in their own words: long answers and notes.
function leadSaid(p) {
  const out = []; S.formSends.filter(x => x.projectId === p.id && x.answers).forEach(x => { const f = S.forms.find(y => y.id === x.formId); if (f) f.fields.forEach(fl => { const v = x.answers[fl.id]; if (typeof v === 'string' && v.trim() && !['email', 'phone', 'hidden'].includes(fl.type) && !/^contact\./.test(fl.map || '')) out.push([cfSaid(fl.label, f, x.answers), v.trim()]); }); });
  if (p.notes && !out.some(x => x[1].includes(String(p.notes).trim()))) out.push(['Their message', String(p.notes).trim()]); return out;
}
const PRICE_RX = /how much|\bpric|\bcosts?\b|\brates?\b|\bquote\b|packages?\b|\bbudget/i, priceFaq = () => (S.settings.faqs || []).find(f => f && String(f.a || '').trim() && PRICE_RX.test(f.q || '')) || null;
function priceLine() {
  const from = replyCfg().priceFrom || '', real = S.packages.filter(k => !k.example && Number(k.price) > 0).map(k => Number(k.price)).sort((a, b) => a - b), pick = from && S.packages.find(k => k.id === from && Number(k.price) > 0); if (from === 'none' || !real.length) return '';
  const n = pick ? Number(pick.price) : real[0], more = real[real.length - 1] > n; return `You asked about pricing. It ${more ? 'starts at' : 'is'} ${money(n)}. I will send you the details that fit what you need.`;
}
function leadAnswers(p) {
  const said = leadSaid(p).filter(x => x[1].length > 12).map(x => x[1]).join('\n'), out = []; if (!said) return '';
  // Price: the owner's own saved answer first, then the package they picked to start from, then the lowest one. "No price" says nothing.
  const own = priceFaq(); if (PRICE_RX.test(said)) { if (own) out.push(own.a); else { const t = priceLine(); if (t) out.push(t); } }
  const asked = said.split(/(?<=[?.!\n])\s+/).filter(s => /\?|do you|can you|are you|would you/i.test(s)).map(wordsOf);
  (S.settings.faqs || []).filter(f => f !== own).map(f => { const w = wordsOf(f.q); let best = 0; asked.forEach(a => { const hit = w.filter(x => a.includes(x)).length; best = Math.max(best, hit >= 2 || (w.length === 1 && hit) ? hit / w.length : 0); }); return [best, f]; }).filter(x => x[0] >= 0.5 && x[1].a).sort((a, b) => b[0] - a[0]).slice(0, 2).forEach(x => out.push(/^(yes|no)\b/i.test(x[1].a) ? x[1].q + ' ' + x[1].a : x[1].a));   // "Yes" on its own would not say to what
  return out.join('\n\n');
}
function leadFields(p) {
  const kind = String(p.type || '').toLowerCase(), wed = (S.settings.studio || {}).kind !== 'other', what = kind && !['event', 'other'].includes(kind) && wed ? ` about your ${kind}` : '', where = p.venue && wed ? (what ? ` at ${p.venue}` : ` about your event at ${p.venue}`) : '', faq = leadAnswers(p);
  return { 'lead.about': what + where, 'lead.answers': faq, 'lead.ask': !p.eventDate && wed ? 'What date do you have in mind? ' : '' };
}
const tidyText = t => String(t || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/ +([.,!?])/g, '$1').trim();
function replyDraft(p) {
  const c = replyCfg(), x = leadFields(p), v = voiceBits(); let body = c.body || REPLY_BODY; if (v.hi) body = body.replace(/^(Hi|Hey|Hello)\b/, v.hi); if (v.bye && !c.body) body = body.replace(/\n\n\{\{studio\.owner\}\}\s*$/, '\n\n' + v.bye + '\n{{studio.owner}}');
  return { subject: tidyText(fill(c.subject || REPLY_SUBJECT, p, x)), body: tidyText(fill(body, p, x)) };
}
// Drafts the replies that are due. A form saved half way waits until it is finished, or an hour has passed.
function repliesDue() {
  let ch = false; if (autoPaused()) return ch;
  S.projects.forEach(p => { if (!p.replyDue) return; const c = contactOf(p), early = (c.tags || []).includes('Started a form, not finished'); if (early && Date.now() - new Date(p.replyDue).getTime() < 36e5) return;
    delete p.replyDue; ch = true; if (!replyCfg().on || p.status !== 'active' || p.noAuto || p.firstResponseAt || p.bookedAt || !c.email || S.messages.some(m => m.projectId === p.id && m.reply)) return;
    const r = replyDraft(p), all = autoLevel() === 'all', ai = !!replyCfg().ai, msg = sendEmail(p, r, { auto: true, hold: !all || ai, noSig: false, why: 'A new lead came in' }); msg.reply = true; if (ai) { msg.aiAsk = true; if (all) msg.autoGo = true; } });
  return ch;
}
/* What an AI needs to write the reply the way the owner would: past emails with names, addresses, links and amounts taken out. */
function styleSamples(n) {
  return S.messages.filter(m => m.dir === 'out' && !m.auto && m.body && String(m.body).length > 80 && m.status !== 'failed').slice(-(n || 6)).map(m => { const p = proj(m.projectId), c = p ? contactOf(p) : {}; let t = String(m.body).slice(0, 900);
    [c.name, c.partnerName].filter(Boolean).flatMap(x => [x].concat(x.split(/\s+/))).filter(x => x.length > 2).forEach(x => { t = t.replace(new RegExp('\\b' + x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi'), '[name]'); }); if (p && p.venue) t = t.split(p.venue).join('[place]');
    return t.replace(/https?:\/\/\S+/g, '[link]').replace(/[^\s@]+@[^\s@]+\.\w+/g, '[email]').replace(/\+?\d[\d\s().-]{7,}\d/g, '[phone]').replace(/[$£€]\s?[\d,.]+/g, '[amount]'); });
}

/* ---------- a forwarded email becomes a lead ---------- */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// "June 14, 2027", "14 June 2027", "6/14/2027" or "2027-06-14" as 2027-06-14. '' when it is not a full date: nothing is guessed.
function readDate(t) {
  t = String(t || ''); let m, y, mo, d; if ((m = /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/.exec(t))) { y = m[1]; mo = m[2]; d = m[3]; }
  else if ((m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b/i.exec(t))) { y = m[3]; mo = MONTHS.indexOf(m[1].toLowerCase()) + 1; d = m[2]; }
  else if ((m = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+(20\d{2})\b/i.exec(t))) { y = m[3]; mo = MONTHS.indexOf(m[2].toLowerCase()) + 1; d = m[1]; }
  else if ((m = /\b(\d{1,2})[\/.](\d{1,2})[\/.](20\d{2}|\d{2})\b/.exec(t))) { y = m[3].length === 2 ? '20' + m[3] : m[3]; mo = m[1]; d = m[2]; if (Number(mo) > 12) [mo, d] = [d, mo]; } else return '';
  if (Number(mo) < 1 || Number(mo) > 12 || Number(d) < 1 || Number(d) > 31) return ''; const s = `${y}-${pad(Number(mo))}-${pad(Number(d))}`; return ymd(pd(s)) === s ? s : '';
}
const NOT_PERSON = /no-?reply|do-?not-?reply|notifications?@|mailer|@(.*\.)?(theknot|weddingwire|squarespace|wix|showit|zola|jotform|typeform|formspree|wordpress|honeybook|dubsado|thumbtack|bark)\./i;
/* Takes an email apart: who really wrote it, and any "Name: ..." lines a contact form put in it. Fields it cannot find stay empty. */
function readInquiry(m) {
  const text = String(m.text || '').replace(/\r/g, '').replace(/^[ \t]*>+ ?/gm, ''), head = /(?:^|\n)\*?From:\*?\s*(.+)\n(?:.*\n){0,8}?/i.exec(text), out = { name: '', email: '', phone: '', eventDate: '', venue: '', partnerName: '', message: '', subject: '' }; let body = text;
  if (head) { const from = head[1].replace(/\*/g, ''), em = /([^\s<>"(\[]+@[^\s<>")\]]+)/.exec(from.replace(/mailto:/i, '')); out.email = em ? em[1].toLowerCase() : ''; out.name = from.replace(/[<(\[].*$/, '').replace(/["']/g, '').trim(); if (/@/.test(out.name)) out.name = '';
    const rest = text.slice(head.index).replace(/^\n/, '').split('\n'); let i = 0; while (i < rest.length && i < 14 && (/^\*?(From|Date|Sent|Subject|To|Cc|Reply-To):/i.test(rest[i].trim()) || (i && rest[i].trim() && !rest.slice(1, i).some(l => !l.trim())))) { const s = /^\*?Subject:\*?\s*(.+)/i.exec(rest[i].trim()); if (s) out.subject = s[1]; i++; } body = rest.slice(i).join('\n').trim(); }
  if (!out.subject) out.subject = String(m.subject || '').replace(/^\s*((fwd?|re):\s*)+/i, '').trim(); if (NOT_PERSON.test(out.email)) { out.email = ''; out.name = ''; }
  // "Label: value", or a label on one line and the value on the next.
  const lines = body.split('\n').map(l => l.replace(/\*/g, '').trim()), lab = re => { for (let i = 0; i < lines.length; i++) { const x = new RegExp('^(?:' + re + ')\\s*[:?]\\s*(.*)$', 'i').exec(lines[i]); if (x) { const v = x[1] || lines.slice(i + 1).find(Boolean) || ''; if (v && !/^[\w' ]{2,30}[:?]\s*$/.test(v)) return v.trim(); } } return ''; };
  const nm = (lab("(?:your |full |contact |client |couple'?s? |both )?(?:full )?names?(?: \\(.*?\\))?") || [lab('first name'), lab('last name')].filter(Boolean).join(' ') || lab("(?:first name|what(?:'s| is| are) your (?:full |first )?names?)")) || [lab('first name'), lab('last name')].filter(Boolean).join(' '); if (nm) out.name = nm.slice(0, 120); const em = lab("(?:your |contact |best |what(?:'s| is) your )?e-?mail(?: address)?"), e2 = /([^\s<>"(\[]+@[^\s<>")\]]+\.[a-z]{2,})/i.exec(em || ''); if (e2) out.email = e2[1].toLowerCase();
  const ph = lab("(?:your |contact |best |what(?:'s| is) your )?(?:phone|mobile|cell|telephone)(?: number)?"); if (ph && ph.replace(/\D/g, '').length >= 7) out.phone = ph.slice(0, 40); else { const x = /(?:^|\s)(\+?1?[\s.-]?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4})\b/.exec(body); if (x) out.phone = x[1].trim(); }
  out.partnerName = lab("(?:partner|fianc[eé]+|spouse)(?:'?s)?(?: name)?").slice(0, 120); out.eventDate = readDate(lab('(?:event |wedding |session |preferred )?date(?: of (?:event|wedding))?')) || readDate(body); out.venue = lab('(?:event |wedding |ceremony )?(?:venue|location|place)(?: name)?(?: and location)?').slice(0, 200);
  if (!out.email) { const x = /([^\s<>"(\[]+@[^\s<>")\]]+\.[a-z]{2,})/i.exec(body); if (x && !NOT_PERSON.test(x[1])) out.email = x[1].toLowerCase(); }
  out.message = body.trim().slice(0, 6000); return out;
}
/* The form an owner already has on their website, sent here by whatever built it. Every tool packs its answers differently, so this
   looks for "question and answer" pairs anywhere in what arrived, and falls back to the plain field names. Returns "Question: answer" lines. */
function formLines(j) {
  const val = v => { if (v == null) return ''; if (Array.isArray(v)) return v.map(val).filter(Boolean).join(', '); if (typeof v === 'object') { if (v.first || v.last) return [v.first, v.last].filter(Boolean).join(' '); if (v.year && v.month && v.day) return `${v.year}-${String(v.month).padStart(2, '0')}-${String(v.day).padStart(2, '0')}`; return val(v.label || v.labels || v.value || v.text || v.name || ''); } return typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v).trim(); };
  const pairs = [], add = (k, v) => { k = String(k || '').replace(/<[^>]+>/g, ' ').replace(/[\s*:?]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 160); v = val(v).slice(0, 4000); if (k && v && pairs.length < 60 && !pairs.some(x => x[0].toLowerCase() === k.toLowerCase())) pairs.push([k, v]); };
  // Typeform keeps the questions and the answers in two lists.
  const tf = j && (j.form_response || (j.definition && j.answers ? j : null)); if (tf && Array.isArray(tf.answers)) { const qs = {}; (((tf.definition || {}).fields) || []).forEach(f => { qs[f.id || f.ref] = f.title; }); tf.answers.forEach(a => { const f = a.field || {}; add(qs[f.id] || qs[f.ref] || f.ref || a.type, a[a.type]); }); }
  const LAB = ['label', 'question', 'title', 'field_label', 'fieldLabel', 'fieldName', 'name', 'key'], VAL = ['value', 'answer', 'response', 'fieldValue', 'text'];
  const walk = (o, d) => { if (!o || typeof o !== 'object' || d > 6) return; if (Array.isArray(o)) { o.slice(0, 80).forEach(x => { if (x && typeof x === 'object' && !Array.isArray(x)) { const l = LAB.find(k => typeof x[k] === 'string' && x[k].trim()), v = VAL.find(k => x[k] != null && k !== l); if (l && v) { let y = x[v]; if (Array.isArray(y) && Array.isArray(x.options)) y = y.map(id => { const op = x.options.find(q => q && q.id === id); return op ? op.text || op.label : id; }); return add(x[l], y); } } walk(x, d + 1); }); return; }
    Object.keys(o).slice(0, 80).forEach(k => { const x = o[k]; if (x && typeof x === 'object' && !Array.isArray(x)) { const l = LAB.slice(0, 5).find(q => typeof x[q] === 'string'), v = VAL.find(q => x[q] != null); if (l && v) return add(x[l], x[v]); } walk(x, d + 1); }); };
  if (!pairs.length) walk(j, 0);
  const SKIP = /(^|\s)(ids?|uuid|token|nonce|hash|ip|agent|referr?er|re ?captcha|captcha|honeypot|consent|utm|gclid|fbclid)(\s|$)|^(locale|language|created( at| date| time)?|is organic|updated( at)?|submitted( at)?|timestamp|time|url|link|slug|status|type|event|event type|version|form|form name|page( url| title)?|action|post|source|site|metasite|instance|revision|signature|subscription|domain|ok)$/i;
  const flat = (o, d, name) => { if (!o || typeof o !== 'object' || d > 5) return; Object.keys(o).slice(0, 80).forEach(k => { if (/^form[ _-]?(name|title|id)$/i.test(k)) return; const x = o[k], n = k.replace(/^(field|fields|form_fields|form|data|your)[:._\-\[]+/i, '').replace(/[\]\[]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-.:]+/g, ' ').replace(/\s[0-9a-f]{4,8}$/i, '').trim(); if (x && typeof x === 'object' && !Array.isArray(x)) { if (x.first || x.last) add(n || 'name', x); else flat(x, d + 1, n); return; } if (/^\d+$/.test(n) || !n || SKIP.test(n)) return; const v = val(x); if (v && !/^https?:\/\/\S+$/.test(v) && !/^[0-9a-f-]{24,}$/i.test(v)) add(n === 'value' ? name : n, v); }); };
  if (!pairs.some(x => /mail|phone/i.test(x[0]) || /@/.test(x[1]))) flat(j, 0, '');
  return pairs.map(x => x[0] + ': ' + x[1]).join('\n');
}
/* Which ad someone came from, out of a form the studio already had. The names are written many ways (utm_source, utmSource, "UTM Source",
   field:utm_source), and some tools only send the address of the page with everything in it. Same names as our own forms keep (CF_TRACKING). */
const trackKey = k => { k = String(k || '').trim().replace(/^(?:field|fields|form_fields|form|data)[:._\-\[]+/i, '').replace(/[\[\]]/g, '').replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase().replace(/[\s.\-]+/g, '_'); const u = /^utm_?(source|medium|campaign|content|term)(?:_[0-9a-f]{4,8})?$/.exec(k); return u ? 'utm_' + u[1] : { campaign_name: 'utm_campaign', adset_name: 'utm_term', ad_name: 'utm_content' }[k] ? { campaign_name: 'utm_campaign', adset_name: 'utm_term', ad_name: 'utm_content' }[k] : /^(fbclid|gclid|msclkid|ttclid|page_url|referrer)$/.test(k) ? k : ''; };
function formTrack(j, text) {
  const out = {}, urls = [], put = (k, v) => { if ((k = trackKey(k)) && !out[k] && v != null && typeof v !== 'object' && String(v).trim() && !/^(null|undefined|none|\{\{.*\}\})$/i.test(String(v).trim())) out[k] = String(v).trim().slice(0, 500); };
  const walk = (o, d) => { if (!o || d > 6) return; if (typeof o === 'string') { if (/^https?:\/\/\S+\?\S+$/.test(o)) urls.push(o); return; } if (typeof o !== 'object') return; if (Array.isArray(o)) return o.slice(0, 80).forEach(x => walk(x, d + 1));
    const l = ['label', 'question', 'title', 'fieldLabel', 'field_label', 'fieldName', 'name', 'key'].find(q => typeof o[q] === 'string' && trackKey(o[q])); if (l) put(o[l], ['value', 'answer', 'fieldValue', 'text'].map(q => o[q]).find(x => x != null)); Object.keys(o).slice(0, 80).forEach(k => { put(k, o[k]); walk(o[k], d + 1); }); };
  walk(j, 0); String(text || '').split('\n').forEach(l => { const x = /^\s*([\w :.\-]{3,40}?)\s*:\s*(\S.*)$/.exec(l); if (x) put(x[1], x[2]); });
  urls.forEach(u => { try { new URLSearchParams(u.slice(u.indexOf('?') + 1).replace(/#.*$/, '')).forEach((v, k) => { if (/^(utm|.*clid$)/i.test(k)) put(k, v); }); } catch (e) { /* not a real address */ } }); return out;
}
// The questions in "Question: answer" lines, without the ad tracking.
const formQs = text => [...new Set(String(text || '').split('\n').map(l => (/^([^:]{2,160}): \S/.exec(l) || [])[1]).filter(q => q && !trackKey(q)))].slice(0, 40);
/* What they said about how they found the studio. The owner can name the question (settings.formSource, '-' for none); otherwise it is known by its words.
   A name already on the studio's list keeps the studio's spelling. A long story is not a source: it stays in the notes. */
const FOUND_Q = /\b(how|where)\b.{0,24}\b(find|found|hear|heard|discover\w*|come across|came across|know about)\b|\b(heard|found) (about )?(us|me)\b|^(lead |referral )?source$|^referred by\b/i;
function formSource(text) {
  const own = S.settings.formSource || '', eq = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase(); if (own === '-') return '';
  const lines = String(text || '').split('\n').map(l => l.replace(/\*/g, '').trim()), hit = q => { q = q.replace(/[\s:?]+$/, ''); return own ? eq(q, own.replace(/[\s:?]+$/, '')) : FOUND_Q.test(q) && !/\b(venue|each other|partner|planner|dress|location)\b/i.test(q); }; let v = '';
  for (let i = 0; i < lines.length && !v; i++) { const x = /^([^:?]{3,160})(?:\?\s*:?|:)\s*(.*)$/.exec(lines[i]); if (!x || !hit(x[1])) continue; v = x[2]; if (!v) { const n = lines.slice(i + 1).find(Boolean) || ''; if (!/^[^:?]{3,160}[:?]/.test(n)) v = n; } }
  v = v.replace(/\s+/g, ' ').trim(); if (!v || /^https?:/i.test(v)) return ''; return S.settings.sources.find(s => eq(s, v)) || (v.length <= 60 ? v : '');
}
/* Makes the lead, or adds the email to the lead that person already has. Returns { id, was } or { error }. */
function leadFromEmail(m, via, from) {
  const d = readInquiry(m), mid = String(m.mid || '').slice(0, 300); if (mid && S.messages.some(x => x.mid === mid)) return { error: 'This email is already here.' };
  if (!d.email && !d.name && !d.phone) { return { error: 'No name, email or phone number was found in it.' }; }
  const c = d.email && S.contacts.find(x => String(x.email || '').toLowerCase() === d.email), old = c && S.projects.filter(x => x.contactId === c.id && x.status === 'active').pop();
  // `from` is set for a form on the studio's own website: it can carry the ad they came from and how they found the studio.
  const track = from ? formTrack(m.raw, d.message) : {}, said = from ? formSource(d.message) : ''; if (from) d.message = d.message.split('\n').filter(l => { const x = /^\s*([\w :.\-]{3,40}?)\s*:\s*\S/.exec(l); return !(x && trackKey(x[1]) && track[trackKey(x[1])]); }).join('\n');
  const p = old || createLead({ name: d.name || d.email || d.phone, email: d.email, phone: d.phone, partnerName: d.partnerName, eventDate: d.eventDate, venue: d.venue, source: said || from || 'Email', notes: '', tracking: track }, { via: via || 'a forwarded email' });
  if (old && Object.keys(track).length) old.tracking = Object.assign({}, old.tracking || {}, track); if (old && said && (!old.source || ['Website', 'Website form', 'Booking page', 'Other'].includes(old.source))) old.source = said;
  S.messages.push({ id: uid('m'), projectId: p.id, dir: 'in', to: S.settings.studio.email, from: d.email, subject: (d.subject || '(no subject)').slice(0, 300), body: d.message || '(This email had no text.)', ts: nowISO(), status: 'received', read: false, via: 'email', mid });
  if (!old) { p.notes = d.message.slice(0, 2000); autoLog(p, from ? 'Made a lead from your website form' : 'Made a lead from an email', from ? 'Your form is connected to Elevate' : 'You forwarded it to Elevate'); } log(p, 'email', from ? 'Website form answers added' : 'Inquiry email added'); return { id: p.id, was: !!old };
}
