'use strict';
/* Customize: one page where a studio makes the CRM its own. Everything here is saved as settings (S.settings.custom),
   so it survives updates. Nothing on this page is needed to get started; an empty "custom" means the standard CRM. */

const czGet = () => (S && S.settings && S.settings.custom) || {};
const czEdit = () => (S.settings.custom = S.settings.custom || {});
const czFields = on => (czGet().fields || []).filter(f => !on || f.on === on);
// The short menu: these sections show first and the rest fold under "More". Off, every section shows.
const NAV_CORE = ['home', 'pipeline', 'clients', 'calendar', 'messages', 'money'], TAB_MORE = { messages: ['texts', 'instagram', 'list'], money: ['cashflow', 'ads'] };
const simpleOn = () => czGet().simple === true;   // the full menu is the standard; the short menu is a choice on the Customize page
// Pages that only do something once a tool is connected stay out of the way until it is.
const linked = k => typeof ME !== 'undefined' && ME && ME.config && !!ME.config[k];
const textingOn = () => linked('twilio') || linked('sendblue') || linked('manychat');
function tabMoreNow(sec) { const m = (simpleOn() && TAB_MORE[sec]) || []; return sec !== 'messages' ? m : m.filter(r => !(r === 'texts' && textingOn()) && !(r === 'instagram' && (linked('manychat') || linked('igdm'))) && !(r === 'texts' && linked('igdm'))); }
// Pages for tools a solo studio may never use stay out of the menu until the tool is connected, a teammate is added, or the owner asks for the page.
const QUIET = { ads: ['Ads', () => linked('metaAds') || linked('meta')], store: ['Store', () => { const st = (S.settings && S.settings.store) || {}; return !!st.on || (st.products || []).length > 0; }], instagram: ['Instagram', () => linked('manychat') || linked('igdm')], hub: ['Team hub', () => typeof ME !== 'undefined' && !!ME && (ME.team || []).length > 1], crew: ['Crew and pay', () => ((S.settings && S.settings.team) || []).length > 1] };
const quiet = r => !!QUIET[r] && simpleOn() && !QUIET[r][1]() && !(czGet().shown || {})[r] && !(typeof V !== 'undefined' && V.route === r);
const quietList = () => Object.keys(QUIET).filter(quiet);
const NAV_LOCK = ['dashboard', 'setup-home', 'customize', 'studio-settings', 'status', 's:setup', 's:home'];   // always shown, so nobody can lock themselves out
const DASH_CARDS = [['ok', 'Ready for your OK'], ['today', 'Today'], ['tasks', 'Tasks'], ['attention', 'Needs attention'], ['rate', 'Leads who book'], ['money', 'Money in (chart)'], ['goal', 'Your yearly goal'], ['funnel', 'Pipeline (bars)'], ['setup', 'Setup checklist'], ['numbers', 'Key numbers'], ['weddings', 'Upcoming events'], ['calls', 'Upcoming calls'], ['sources', 'Where leads come from'], ['ads', 'Ads: spend and return (with a Meta ad account)']];
const CARD_FIELDS = [['date', 'Event date'], ['venue', 'Location'], ['value', 'Value'], ['source', 'Lead source'], ['owner', 'Owner'], ['alerts', 'Flags: no reply yet, date taken, date clash'], ['type', 'Project type'], ['package', 'Package'], ['budget', 'Budget'], ['ad', 'Ad it came from'], ['email', 'Email'], ['phone', 'Phone'], ['inquired', 'Date they came in'], ['instage', 'Time in this stage'], ['last', 'Last contact'], ['task', 'Next task']];
const CARD_STD = ['date', 'venue', 'value', 'source', 'alerts'];
// What a pipeline card shows. A choice saved before the date and the flags could be switched off keeps both.
function cardWant() { const c = czGet().card || {}; if (!c.fields) return CARD_STD.slice(); return c.v2 ? c.fields.slice() : c.fields.concat(['date', 'alerts'].filter(k => !c.fields.includes(k))); }
const cardSize = () => ((czGet().card || {}).size === 'compact' ? 'compact' : '');
// The same choices on the Customize page and in the window opened from the Pipeline page.
function cardPicker() {
  const want = cardWant(), extra = czFields().map(f => [f.id, f.label]);
  return `<label class="field" style="margin-bottom:14px"><span>What new leads are called</span><select class="inp" data-chg="cz.naming" id="cz-naming">${opts(NAMINGS, S.settings.naming || '')}</select><small>A name you type yourself always wins. To rename one, open it and press More, then Rename.</small></label><div class="cz-checks">${CARD_FIELDS.concat(extra).map(([k, l]) => `<label class="check"><input type="checkbox" data-chg="cz.pick" data-g="card" data-k="${k}" ${want.includes(k) ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div>
    <div class="row" style="margin-top:14px;gap:10px"><label class="row nowrap" style="gap:8px"><span class="small muted">Card size</span><select class="inp" style="width:auto" data-chg="cz.cardSize" id="cz-card-size" aria-label="Card size">${opts([['', 'Regular'], ['compact', 'Compact']], cardSize())}</select></label><button type="button" class="btn sm ghost" data-act="cz.cardReset">Back to the standard card</button></div>`;
}
ACT['pipe.cards'] = () => openModal('What each card shows', `<p class="small muted" style="margin-bottom:12px">Choose how names are written, then tick what else you want to see at a glance. The board behind this window changes as you tick.</p><div id="card-picker">${cardPicker()}</div><div class="modal-foot"><button type="button" class="btn primary" data-act="modal.close">Done</button></div>`, { noFocus: true });
CHG['cz.naming'] = v => { S.settings.naming = NAMINGS.some(x => x[0] === v) ? v : ''; commit(); };
CHG['cz.cardSize'] = v => { const c = czEdit(); c.card = Object.assign({ fields: cardWant(), v2: true }, c.card || {}, { size: v === 'compact' ? 'compact' : '' }); commit(); };
ACT['cz.cardReset'] = () => { delete czEdit().card; commit(); const el = document.getElementById('card-picker'); if (el) el.innerHTML = cardPicker(); };
const WORD_TERMS = ['Lead', 'Leads', 'Client', 'Clients', 'Project', 'Projects', 'Pipeline', 'Event', 'Events', 'Location', 'Package', 'Packages', 'Proposal', 'Proposals', 'Workflow', 'Workflows', 'Booked', 'Booking', 'Bookings', 'Inquiry', 'Inquiries', 'Studio', 'Contract', 'Contracts', 'Invoice', 'Invoices', 'Task', 'Tasks'];
const DASH_SPAN = { s: 2, m: 3, l: 4, f: 6 }, DASH_SIZE = { ok: 'f', today: 'm', tasks: 'm', money: 'm', rate: 'm', funnel: 'm', attention: 'm', setup: 'f', numbers: 'f', weddings: 's', calls: 's', sources: 's', ads: 'm' };   // Home is six columns wide; a card takes 2, 3, 4 or all 6
const czOrder = (list, order) => list.slice().sort((a, b) => { const i = (order || []).indexOf(a[0]), j = (order || []).indexOf(b[0]); return (i < 0 ? 99 + list.indexOf(a) : i) - (j < 0 ? 99 + list.indexOf(b) : j); });

/* ---------- what the rest of the app asks ---------- */
function navNow(all) {
  const c = czGet().nav || {}, hid = c.hidden || {}, lab = c.labels || {};
  // The store sits beside Galleries. Where Galleries is switched off or out of this person's reach, it stays under Numbers. It holds money, so it needs that page.
  const apart = typeof V !== 'undefined' && (hid['s:delivery'] || roleBlocks('delivery')) && !roleBlocks('money'), nav = NAV.map(g => (g[2].some(x => x[0] === 'store') && (apart || roleBlocks('money')) ? [g[0], g[1], g[2].filter(x => x[0] !== 'store')] : apart && g[0] === 'money' && !all ? [g[0], g[1], g[2].concat([['store', 'Store']])] : g));
  const ord = (c.order || []).slice(); if (ord.length && !ord.includes('clients')) ord.splice(ord.indexOf('pipeline') + 1, 0, 'clients');   // a menu put in order before Clients had its own place
  return czOrder(nav, ord).map(([k, l, items]) => [k, lab['s:' + k] || l, czOrder(items, c.pages).filter(x => all || ((!hid[x[0]] || NAV_LOCK.includes(x[0])) && !(x[0] === 'scheduler' && calBooking()) && !quiet(x[0]) && !(x[0] === 'refer' && !rfMine()) && !(x[0] === 'editplan' && (S.settings.studio || {}).kind === 'other' && !S.settings.planner && V.route !== 'editplan'))).map(x => [x[0], lab[x[0]] || (x[0] === 'projects' ? kw('Booked', 'Current clients') : x[1])])])
    .filter(s => all || (s[2].length && (!hid['s:' + s[0]] || NAV_LOCK.includes('s:' + s[0]))))
    .filter(s => !roleBlocks(s[0]));   // a login with a made role only gets the sections the owner ticked
}
const roleBlocks = section => { const a = typeof ME !== 'undefined' && ME && ME.user && ME.user.access; return !!(a && !a.pages.includes(section === 'tools' ? 'setup' : section === 'clients' ? 'pipeline' : section)); };   // Tools follows Setup: the server guards them as one. Clients follows Pipeline the same way
const tabHid = k => { const h = (czGet().tabs || {}).hidden || {}; return h[k] != null ? !!h[k] : S.settings.studio.kind === 'other' && (k === 'day' || k === 'deliverables'); };
function tabsNow(all) { const c = czGet().tabs || {}, lab = c.labels || {}; return czOrder(P_TABS, c.order).filter(t => all || t[0] === 'overview' || (!tabHid(t[0]) && !(t[0] === 'texts' && simpleOn() && !textingOn() && V.tab !== 'texts'))).map(t => [t[0], lab[t[0]] || t[1]]); }
function leadColsAll() { return LEAD_COLS.concat(czFields().map(f => [f.id, f.label])); }
function leadColsNow() { const c = czGet().leadCols, all = leadColsAll(); if (!c || !c.length) { const std = LEAD_COLS.filter(x => (x[0] !== 'owner' || ownersOn()) && (x[0] !== 'referrer' || S.projects.some(p => p.referrer))); return (S.settings.studio || {}).kind === 'other' && !S.projects.some(p => p.eventDate || p.venue) ? std.filter(x => x[0] !== 'date' && x[0] !== 'venue') : std; } const out = c.map(k => all.find(b => b[0] === k)).filter(Boolean); return out.some(x => x[0] === 'name') ? out : [all[0]].concat(out); }
const cfVal = (p, k) => { const v = p[k] != null && p[k] !== '' ? p[k] : (contactOf(p) || {})[k]; return v == null ? '' : v; };
function cardExtra(p, want) {
  const c = contactOf(p), bits = [], w = k => want.includes(k), day = d => (d ? fmtD(String(d).slice(0, 10)) : '');
  if (w('owner') && p.ownerId) bits.push(esc(ownerOf(p)));
  if (w('type') && p.type) bits.push(esc(p.type));
  if (w('package')) { const k = S.packages.find(x => x.id === p.packageId); if (k) bits.push(esc(k.name)); }
  if (w('budget') && p.budget) bits.push('Budget ' + esc(p.budget));
  if (w('ad') && typeof adOf === 'function' && adOf(p)) bits.push('Ad: ' + esc(String(adOf(p)).slice(0, 60)));
  if (w('email') && c.email) bits.push(`<button type="button" class="card-copy" data-act="copy" data-text="${esc(c.email)}" title="Copy email" aria-label="Copy email ${esc(c.email)}">${esc(c.email)}</button>`); if (w('phone') && c.phone) bits.push(`<button type="button" class="card-copy" data-act="copy" data-text="${esc(c.phone)}" title="Copy phone number">${esc(c.phone)}</button>`);
  if (w('inquired') && p.created) bits.push('Came in ' + esc(day(p.created)));
  if (w('instage') && p.stageAt) bits.push('In stage ' + esc(ago(p.stageAt).replace(' ago', '')));
  if (w('last')) { const m = S.messages.filter(x => x.projectId === p.id).map(x => x.ts || x.at || x.created || '').sort().pop(); bits.push(m ? 'Last contact ' + esc(day(m)) : 'No contact yet'); }
  if (w('task')) { const t = (S.tasks || []).filter(x => x.projectId === p.id && !x.done).sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')))[0]; if (t) bits.push('Next: ' + esc(t.title) + (t.due ? ' (' + esc(day(t.due)) + ')' : '')); }
  czFields().forEach(f => { if (w(f.id) && cfVal(p, f.id) !== '') bits.push(esc(f.label) + ': ' + esc(cfVal(p, f.id))); });
  return bits.map(b => `<div class="meta">${b}</div>`).join('');
}
/* Custom fields in the edit dialogs, and on the project page. */
function cfInputs(on, obj) {
  return czFields(on).map(f => { const v = obj[f.id] == null ? '' : obj[f.id];
    return f.type === 'select' ? sel(f.label, f.id, f.options || [], v, { blank: 'Not set' }) : f.type === 'checkbox' ? `<div class="field">${chk(esc(f.label), f.id, v === 'Yes', { value: 'Yes' })}</div>` : fld(f.label, f.id, v, { type: f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text' }); }).join('');
}
function cfSave(on, obj, v) { czFields(on).forEach(f => { obj[f.id] = f.type === 'checkbox' ? (v[f.id] ? 'Yes' : '') : (v[f.id] == null ? '' : String(v[f.id]).trim()); }); }
function cfRows(on, obj, kv) { return czFields(on).filter(f => obj[f.id] != null && obj[f.id] !== '').map(f => kv(esc(f.label), esc(f.type === 'date' ? fmtD(obj[f.id]) : obj[f.id]))).join(''); }
const fieldMapsNow = () => FIELD_MAPS.concat(czFields().map(f => [f.on + '.' + f.id, 'Your field: ' + f.label]));   // on the lead, or on the person

/* ---------- applying it ---------- */
function applyCustom() {
  if (typeof document === 'undefined') return; const c = czGet(), d = c.dash || {}, root = document.documentElement, css = [], ok = k => /^[\w-]+$/.test(k);
  Object.keys(d.hidden || {}).forEach(k => { if (d.hidden[k] && ok(k)) css.push(`[data-dash="${k}"]{display:none!important}`); });
  if ((d.order || []).length) { root.setAttribute('data-dashflat', '1'); d.order.forEach((k, i) => { if (ok(k)) css.push(`[data-dash="${k}"]{order:${i + 1}}`); }); } else root.removeAttribute('data-dashflat');
  Object.keys(d.size || {}).forEach(k => { const n = DASH_SPAN[d.size[k]]; if (n && ok(k)) css.push(`@media (min-width:821px){html .home .dash [data-dash="${k}"]{grid-column:span ${n}!important}}`); });
  if (c.density === 'compact') root.setAttribute('data-density', 'compact'); else root.removeAttribute('data-density');
  if (c.css) css.push(String(c.css).replace(/<\/style/gi, ''));
  let el = document.getElementById('custom-style'); if (!el) { el = document.createElement('style'); el.id = 'custom-style'; document.head.appendChild(el); }
  const text = css.join('\n'); if (el.textContent !== text) el.textContent = text;
}
/* Swaps the studio's own words into headings, buttons and labels. Names and other saved data are left alone. */
const WORD_SEL = 'h1,h2,h3,h4,th,label>span,.check>span,button,a.btn,a.back,.subnav a,#nav a>span,summary,.page-head p,legend,.kv>span,.empty,.empty b,small,p.small,.pill,option,.kpi>span,.hs>span,.hf-row>span,.pn>span';
/* A business that is not weddings does not "book projects": it closes clients. These phrases are swapped for it on every screen.
   The first group is listed only so the longer phrase wins and stays as it is ("Leads who booked a call" must not become "closed"). */
const KIND_SAY = { other: [
  ['Leads who booked a call'], ['Booked a call'], ['Calls booked'], ['Call booked'], ['booked a call'], ['calls booked'], ['call is booked'],
  ['Projects booked', 'Clients closed'], ['Booking value', 'Closed value'], ['Booked value', 'Closed value'], ['Booked after a call', 'Closed after a call'],
  ['Leads who booked', 'Leads who closed'], ['Leads who book', 'Leads who close'], ['Booked this month', 'Closed this month'], ['Booked this year', 'Closed this year'],
  ['Clients booked', 'Clients closed'], ['Booked clients', 'Clients'], ['Booked client', 'Client'], ['Not booked yet', 'Not closed yet'], ['No booked clients yet', 'No clients yet'],
  ['New bookings', 'New clients'], ['Average booking', 'Average sale'], ['Lead to booking', 'Lead to close'], ['Booking rate', 'Close rate'], ['Cost per booking', 'Cost per client'],
  ['Booked in the last', 'Closed in the last'], ['Nothing booked', 'Nothing scheduled'], ['Upcoming events', 'Coming up'], ['No upcoming events', 'Nothing coming up'],
  ['Leads (not booked)', 'Leads (not closed)'], ['Stop when the client books', 'Stop when they become a client'], ['Stop this workflow when the client books', 'Stop this workflow when they become a client'],
  ['At booking', 'When they join'], ['at booking', 'when they join'], ['Days after booking', 'Days after they join'], ['days after booking', 'days after they join'], ['Days before the event', 'Days before the start date'], ['days before the event', 'days before the start date'], ['Days after the event', 'Days after the start date'], ['days after the event', 'days after the start date'],
  ['Packages and add-ons', 'Offers and add-ons'], ['Packages to offer', 'Offers to include'], ['New package', 'New offer'], ['Edit package', 'Edit offer'], ['Change my packages and prices', 'Change my offers and prices'], ['Change my packages', 'Change my offers'], ['Package name', 'Offer name'], ['Package price', 'Offer price'], ['What the package includes', 'What the offer includes'], ['Your packages', 'Your offers'], ['A note and your packages', 'A note and your offers'], ['Choose your package', 'Choose your option'], ['Choose a package', 'Choose an option'],
  ['Open project', 'Open'], ['Project notes', 'Notes'], ['No project', 'No client'], ['Choose a project', 'Choose a client'], ['For which project', 'For which client'], ['Project type', 'Type'], ['Project name', 'Name'],
  ['Wedding date', 'Start date'] ] };   // whole phrases only: a single word such as "Booked" could be one of the owner's own stage or offer names
/* The names the owner typed (packages, add-ons, forms, stages, clients, tasks, invoice lines) are theirs and are never changed, even when they hold
   one of these words. Whatever they typed is put aside first, and only the words around it are swapped. */
function ownNames(rx) {
  const out = new Set(), add = v => { const s = String(v == null ? '' : v).trim(); if (s.length > 1 && s.length < 400) { rx.lastIndex = 0; const m = rx.exec(s); if (m && m[0] !== s) out.add(s); } }, L = k => S[k] || [];
  L('packages').forEach(x => { add(x.name); add(x.desc); pkgLines(x).forEach(add); }); L('addons').forEach(x => { add(x.name); add(x.desc); }); ['contractTpls', 'planTpls', 'emailTpls', 'workflows', 'forms'].forEach(k => L(k).forEach(x => { add(x.name); add(x.subject); })); L('planTpls').forEach(x => (x.parts || []).forEach(y => add(y.label)));
  ['proposals', 'contracts'].forEach(k => L(k).forEach(x => add(x.title))); L('invoices').forEach(x => { add(x.title); (x.items || []).forEach(y => add(y.desc)); }); L('projects').forEach(x => { add(x.name); add(x.venue); (x.deliverables || []).forEach(y => add(y.name)); }); L('contacts').forEach(x => { add(x.name); add(x.partnerName); }); L('tasks').forEach(x => add(x.title)); L('appts').forEach(x => add(x.title)); L('messages').slice(-400).forEach(x => add(x.subject));
  const s = S.settings || {}; (s.stages || []).concat(s.sessionTypes || [], s.docDesigns || [], s.clauses || [], (s.pipelines || []), (s.pipelines || []).flatMap(p => p.stages || [])).forEach(x => add(x && x.name)); add((s.studio || {}).name); (s.sources || []).forEach(add); return [...out].sort((a, b) => b.length - a.length).slice(0, 1500);
}
function wordSwap() {
  const w = czGet().words || {}, map = {}; Object.keys(w).forEach(k => { const v = String(w[k] || '').trim(); if (v && v !== k) { map[k] = v; map[k.toLowerCase()] = v.toLowerCase(); } });
  (KIND_SAY[(S.settings.studio || {}).kind] || []).forEach(x => { if (map[x[0]] == null) map[x[0]] = x[1] == null ? x[0] : x[1]; });
  const keys = Object.keys(map).sort((a, b) => b.length - a.length); if (!keys.length) return null; const q = k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp('\\b(' + keys.map(q).join('|') + ')\\b', 'g'), one = s => { const t = s.replace(rx, m => map[m]); return t === s ? s : t.replace(/\b([Aa])n (?=[bcdfgjklmnpqrstvwxyz])/g, '$1 ').replace(/\b([Aa]) (?=[aeio])/g, '$1n '); };   // "an event" becomes "a wedding"
  const own = ownNames(rx), has = s => { rx.lastIndex = 0; return rx.test(s); };
  return s => { if (!has(s)) return s; const mine = own.filter(n => s.includes(n)); if (!mine.length) return one(s); let parts = [[s, true]]; mine.forEach(n => { parts = parts.flatMap(([x, free]) => (!free || !x.includes(n) ? [[x, free]] : x.split(n).flatMap((y, i) => (i ? [[n, false], [y, true]] : [[y, true]])))); }); return parts.map(([x, free]) => (free ? one(x) : x)).join(''); };
}
const czWord = s => { const f = wordSwap(); return f ? f(s) : s; };
// On a client's page the same words are used. Never inside an agreement, a message or anything they type.
const WORD_CLIENT = WORD_SEL + ',.stepbar b,.stepbar span,.todo b,.item b,.dd-bar span,.portal p,.portal div', WORD_NOT = '[data-nowords],.body,.mail-body,.msg,.dd-doc,.spots,.sigbox,textarea,.inc,.fp-w,.fp-h,.portal-about,.ph-in,.portal-hero,.pp-b,.pay-bank';
function applyWords(root, client) {
  if (!root) return; const swap = wordSwap(); if (!swap) return;
  root.querySelectorAll(client ? WORD_CLIENT : WORD_SEL).forEach(el => { if (el.closest('[data-nowords]') || (client && el.closest(WORD_NOT) && !el.closest('.pp-card,.stepbar'))) return; if (client && el.closest('.body,.dd-doc,.spots')) return; el.childNodes.forEach(n => { if (n.nodeType === 3 && n.nodeValue.trim()) { const t = swap(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; } }); });
  root.querySelectorAll('input[placeholder],textarea[placeholder]').forEach(el => { if (!el.closest('[data-nowords]')) el.placeholder = swap(el.placeholder); });
}

/* ---------- the page ---------- */
const CZ_TABS = [['brand', 'Brand'], ['portal', 'Client portal'], ['menu', 'Menu'], ['words', 'Wording'], ['dash', 'Dashboard'], ['lists', 'Pipeline and leads'], ['tabs', 'Project page'], ['fields', 'Your own fields'], ['adv', 'Advanced'], ['ask', 'Ask an assistant']];
const czShow = (g, k, on, lock) => `<label class="check"><input type="checkbox" data-chg="cz.show" data-g="${g}" data-k="${k}" ${on ? 'checked' : ''} ${lock ? 'disabled' : ''}><span>Show</span></label>`;
const czName = (g, k, val, std) => `<input class="inp" data-chg="cz.label" data-g="${g}" data-k="${k}" value="${esc(val)}" placeholder="${esc(std)}" aria-label="Name for ${esc(std)}">`;
const czMove = (g, k, i, n) => `<button type="button" class="btn sm ghost" data-act="cz.move" data-g="${g}" data-k="${k}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">▲</button><button type="button" class="btn sm ghost" data-act="cz.move" data-g="${g}" data-k="${k}" data-dir="1" ${i === n - 1 ? 'disabled' : ''} aria-label="Move down">▼</button>`;
function czColor(label, key) {
  const v = (czGet().brand || {})[key] || ''; return `<div class="fb-color"><input type="color" data-chg="cz.brand" data-k="${key}" id="cz-${key}" value="${esc(/^#[0-9a-f]{6}$/i.test(v) ? v : '#888888')}" aria-label="${esc(label)}"><span>${esc(label)}${v ? '' : ' <span class="muted small">(theme color)</span>'}</span>${v ? `<button type="button" class="btn sm ghost" data-act="cz.brandOff" data-k="${key}">Use theme color</button>` : ''}</div>`;
}
// One uploaded picture on the Brand tab: the logo or the tab icon. Without a server to keep the file (the preview), a web address is asked for.
function czImg(k, title, help, val) {
  const v = brandImg(val), can = typeof brandUpload === 'function';
  return `<div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--line)"><h3 style="margin-bottom:4px">${title}</h3><p class="small muted" style="margin-bottom:10px">${help}</p>
    <div class="czlogo">${v ? `<div class="prev ${k === 'icon' ? 'sq' : ''}"><img src="${esc(v)}" alt=""></div>` : ''}
      ${can ? `<label class="btn"><input type="file" accept="image/*" data-chg="cz.img" data-k="${k}" hidden>${v ? 'Replace' : 'Upload'}</label>` : `<input class="inp" style="max-width:360px" data-chg="cz.brand" data-k="${k}" value="${esc(val || '')}" placeholder="https://" aria-label="${title} address">`}
      ${v ? `<button type="button" class="btn ghost" data-act="cz.imgOff" data-k="${k}">Remove</button>` : ''}</div></div>`;
}
// The studio's own font files on the Brand tab. Shown only where a server keeps the file.
function czFonts() {
  if (typeof fontUpload !== 'function') return ''; const list = myFonts();
  return `<div id="cz-fonts" style="margin-top:18px;padding-top:16px;border-top:1px solid var(--line)"><h3 style="margin-bottom:4px">Your own fonts</h3><p class="small muted" style="margin-bottom:10px">Upload a font you have a licence to use on the web. It then appears in every font list: your brand, forms, proposals, the portal and your website.</p>
    ${list.map((f, i) => `<div class="row" style="gap:12px;align-items:center;margin-bottom:8px"><b style="font:400 20px/1.2 '${f.name}',system-ui,sans-serif;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.name)}</b><button type="button" class="btn ghost" data-act="cz.fontOff" data-i="${i}">Remove</button></div>`).join('')}
    ${list.length < 6 ? `<label class="btn"><input type="file" accept=".woff2,.woff,.ttf,.otf" data-chg="cz.font" id="cz-font-file" hidden>Upload a font</label><span class="small muted" style="margin-left:10px">.woff2, .woff, .ttf or .otf, up to 1.5 MB</span>` : '<p class="small muted">You can keep six fonts. Remove one to add another.</p>'}</div>`;
}
/* The brand, set once. Colors and fonts here are what every client page starts from; "Saved looks" keeps other sets to switch to or to use on one page. */
function brandCard(b, fonts, has) {
  const saved = savedBrands(), now = JSON.stringify(BRAND_KEYS.map(k => b[k] || '')), tile = (x, inner) => `<div class="bl-row" data-id="${esc(x[0])}"><span class="pal-sw" style="background:${x[2]}"><i style="background:${x[3]};color:${x[4]}${x[6] ? `;font-family:'${esc(x[6])}',serif` : ''}">Aa</i><u style="background:${x[5]}"></u></span>${inner}</div>`;
  return `<div class="card" id="cz-brand" style="margin-bottom:14px"><div class="card-head"><h2>Your brand</h2>${has ? '<button class="btn sm" data-act="cz.brandClear">Back to the theme</button>' : ''}</div><p class="small muted" style="margin-bottom:12px">Set your colors and fonts once. Your client portal, booking page, galleries and proposals use them, and so can every form.</p>
    <div class="fb-colors">${czColor('Buttons and highlights', 'accent')}${czColor('Page background', 'bg')}${czColor('Cards', 'surface')}${czColor('Text', 'ink')}</div>
    <div class="fgrid" style="margin-top:14px">${sel('Heading font', 'headFont', fonts, b.headFont || '', { attrs: 'data-chg="cz.brand" data-k="headFont"' })}${sel('Text font', 'font', fonts, b.font || '', { attrs: 'data-chg="cz.brand" data-k="font"' })}</div>
    <label class="check" style="margin-top:14px"><input type="checkbox" data-chg="cz.brandForms" id="cz-brand-forms" ${b.forms === 'on' ? 'checked' : ''} ${has ? '' : 'disabled'}><span><b>Use my brand on all my forms too.</b> A form where you picked other colors keeps those.</span></label>
    <h3 style="margin:18px 0 4px">Saved looks</h3><p class="small muted" style="margin-bottom:8px">Save these colors and fonts under a name. Every saved look then shows up wherever you pick colors: forms, proposals and client portals.</p>
    <div class="stack tight" id="cz-looks">${saved.map(x => tile(brandPal(x, x.id, x.name), `<input class="inp grow" value="${esc(x.name || '')}" maxlength="40" data-chg="cz.lookName" data-id="${esc(x.id)}" aria-label="Name of this look">${JSON.stringify(BRAND_KEYS.map(k => x[k] || '')) === now ? '<span class="pill good">My brand now</span>' : `<button type="button" class="btn sm" data-act="cz.lookUse" data-id="${esc(x.id)}">Make this my brand</button>`}<button type="button" class="btn sm ghost" data-act="cz.lookRm" data-id="${esc(x.id)}">Delete</button>`)).join('')}</div>
    <div class="row" style="margin-top:10px"><button type="button" class="btn" data-act="cz.lookSave" id="cz-look-save" ${has ? '' : 'disabled'}>Save this look</button>${has ? '' : '<span class="small muted">Pick a color or a font first.</span>'}</div></div>`;
}
const CZ = {
  brand: () => { const b = czGet().brand || {}, fonts = [['', 'Theme font']].concat(myFontOpts(), CF_FONTS.map(f => [f, f]));
    const hasColors = ['accent', 'bg', 'surface', 'ink', 'headFont', 'font'].some(k => b[k]), lk = lookOf(S.settings.studio.look), lkName = lk.name + (lookDark(S.settings.studio.look || 'prism') ? ', dark' : ', light');
    return brandCard(b, fonts, hasColors) + `<div class="card cn${V.czTheme ? ' open' : ''}" id="cz-theme" style="margin-bottom:14px"><button type="button" class="cn-head" data-act="cz.theme" aria-expanded="${!!V.czTheme}"><span class="cn-name"><b>Theme</b><span class="small muted">${esc(lkName)}. ${S.settings.studio.clientLook ? 'What you see while you work.' : 'Applies to your CRM and to client pages.'}</span></span><span class="cn-chev" aria-hidden="true"></span></button>${V.czTheme ? `<div class="cn-body">${themePicker()}</div>` : ''}</div>
    <div class="card" id="cz-client" style="margin-bottom:14px"><div class="card-head"><h2>What clients see</h2></div><p class="small muted" style="margin-bottom:10px">Client portals, forms, proposals and the booking page. A dark CRM can still have bright client pages.</p>
      <div class="seg" role="group" aria-label="Theme for client pages"><button type="button" class="${S.settings.studio.clientLook ? '' : 'on'}" data-act="cz.client" data-v="" id="cz-client-same">Same theme as my CRM</button><button type="button" class="${S.settings.studio.clientLook ? 'on' : ''}" data-act="cz.client" data-v="own" id="cz-client-own">Its own theme</button></div>
      ${S.settings.studio.clientLook ? `<div style="margin-top:12px">${themePicker('clientLook')}</div>` : ''}
      ${hasColors ? `<label class="check" style="margin-top:14px"><input type="checkbox" data-chg="cz.brandCrm" id="cz-brand-crm" ${b.only === 'clients' ? '' : 'checked'}><span>Use my brand colors and fonts inside my CRM too</span></label>` : ''}</div>
    ${typeof bmBox === 'function' ? bmBox('brand').replace('<div class="card bm">', '<div class="card bm" style="margin-bottom:14px">') : ''}<div class="card" style="margin-bottom:14px"><label class="check"><input type="checkbox" data-chg="cz.credit" ${S.settings.studio.credit === false ? '' : 'checked'}><span><b>Show "Made with Elevate"</b> in small type at the foot of the pages your clients see. Untick to remove it.</span></label></div><div class="card"><div class="card-head"><h2>Logo and your own fonts</h2></div>
    ${czFonts()}
    ${czImg('logo', 'Your logo', 'Shown at the top of your client pages: the portal, forms and booking page.', b.logo)}
    ${czImg('icon', 'Browser tab icon', 'The small picture on the browser tab. A square image works best.', b.icon)}</div>`; },
  menu: () => { const secs = navNow(true), hid = (czGet().nav || {}).hidden || {}, lab = (czGet().nav || {}).labels || {};
    return `<div class="card"><div class="card-head"><h2>Menu</h2><div class="row"><button class="btn sm" data-act="pick.open">Choose what you use</button><button class="btn sm" data-act="cz.reset" data-g="nav">Reset the menu</button></div></div><p class="small muted" style="margin-bottom:12px">Rename anything, reorder the sections, and hide pages you do not use.</p><label class="check" style="margin-bottom:14px"><input type="checkbox" data-chg="cz.keys" id="cz-keys" ${czGet().keys ? 'checked' : ''}><span><b>Keyboard shortcuts.</b> Off unless you tick this. N adds a lead, / or Ctrl+K jumps to search, and the arrow keys step between leads. They never fire while you are typing.</span></label><label class="check" style="margin-bottom:14px"><input type="checkbox" data-chg="cz.simple" ${simpleOn() ? 'checked' : ''}><span><b>Short menu.</b> Off as standard: every page shows. Tick it to keep the five pages used most and fold the rest under "More".</span></label>${isBoss() ? `<label class="check" style="margin-bottom:14px"><input type="checkbox" data-chg="cz.club" id="cz-club" ${(czGet().noClub) ? '' : 'checked'}><span><b>Free community link.</b> Shows ${CLUB} at the top of every page, only to you. Your clients and team never see it.</span></label>` : ''}
    <div class="stack tight">${secs.map(([k, , items], i) => { const std = NAV.find(s => s[0] === k); return `<div class="cz-sec"><div class="cz-row">${czMove('nav', k, i, secs.length)}${czName('nav', 's:' + k, lab['s:' + k] || '', std[1])}${czShow('nav', 's:' + k, !hid['s:' + k], NAV_LOCK.includes('s:' + k))}</div>
      ${items.map(([r]) => `<div class="cz-row sub">${czName('nav', r, lab[r] || '', std[2].find(x => x[0] === r)[1])}${czShow('nav', r, !hid[r], NAV_LOCK.includes(r))}</div>`).join('')}</div>`; }).join('')}</div></div>`; },
  words: () => { const w = czGet().words || {};
    return `<div class="card" data-nowords><div class="card-head"><h2>Wording</h2><button class="btn sm" data-act="cz.reset" data-g="words">Reset the wording</button></div><p class="small muted" style="margin-bottom:12px">Use your own words on headings, buttons and labels. Leave a box empty to keep the standard word.</p>
    <div class="row" style="margin-bottom:12px"><button class="btn sm" data-act="cz.wordsWedding">Weddings: say "Wedding" and "Venue"</button></div>
    <div class="cz-words">${WORD_TERMS.map(t => `<label class="field"><span>${t}</span><input data-chg="cz.word" data-k="${t}" value="${esc(w[t] || '')}" placeholder="${t}"></label>`).join('')}</div></div>`; },
  dash: () => { const d = czGet().dash || {}, cards = czOrder(DASH_CARDS, d.order);
    return `<div class="card"><div class="card-head"><h2>Dashboard</h2><button class="btn sm" data-act="cz.reset" data-g="dash">Reset the dashboard</button></div><p class="small muted" style="margin-bottom:12px">Choose what Home shows, and in what order. You can also do this on Home itself: press Edit this page at the bottom of the menu.</p>
    <div class="stack tight">${cards.map(([k, l], i) => `<div class="cz-row">${czMove('dash', k, i, cards.length)}<span class="grow">${l}</span>${czShow('dash', k, !(d.hidden || {})[k])}</div>`).join('')}</div></div>`; },
  lists: () => { const cols = czGet().leadCols || LEAD_COLS.map(c => c[0]), extra = czFields().map(f => [f.id, f.label]);
    return `<div class="card"><div class="card-head"><h2>Pipeline cards</h2></div><p class="small muted" style="margin-bottom:10px">What each card on the Pipeline board shows at a glance. The name is always shown.</p><div id="card-picker">${cardPicker()}</div></div>
    <div class="card"><div class="card-head"><h2>Leads table columns</h2><button class="btn sm" data-act="cz.reset" data-g="leadCols">Reset the columns</button></div><div class="cz-checks">${leadColsAll().map(([k, l]) => `<label class="check"><input type="checkbox" data-chg="cz.pick" data-g="leadCols" data-k="${k}" ${cols.includes(k) ? 'checked' : ''} ${k === 'name' ? 'disabled' : ''}><span>${esc(l)}</span></label>`).join('')}</div></div>`; },
  tabs: () => { const tabs = tabsNow(true), c = czGet().tabs || {};
    return `<div class="card"><div class="card-head"><h2>Project page</h2><button class="btn sm" data-act="cz.reset" data-g="tabs">Reset the tabs</button></div><p class="small muted" style="margin-bottom:12px">The tabs on every project. Rename, reorder or hide them.</p>
    <div class="stack tight">${tabs.map(([k], i) => `<div class="cz-row">${czMove('tabs', k, i, tabs.length)}${czName('tabs', k, (c.labels || {})[k] || '', P_TABS.find(t => t[0] === k)[1])}${czShow('tabs', k, !(c.hidden || {})[k], k === 'overview')}</div>`).join('')}</div></div>`; },
  fields: () => { const fs = czGet().fields || [];
    return `<div class="card"><div class="card-head"><h2>Your own fields</h2></div><p class="small muted" style="margin-bottom:12px">Add anything you want to track, such as ${kw('"Parking on site" or "Second person needed"', '"Budget", "Company size" or "Start date"')}. Each one shows in Edit details on every client or contact, and can be used in the Everyone table, on Pipeline cards, in forms and in imports. You can also add one while you are on a client: press Edit this page.</p>
    ${fs.length ? '<div class="cz-frow cz-fhead" aria-hidden="true"><span>Name</span><span>Kind of answer</span><span>Belongs to</span><span></span></div>' : ''}<div class="stack tight" id="cz-fields">${fs.map((f, i) => `<div class="cz-fwrap"><div class="cz-frow"><input class="inp" value="${esc(f.label)}" data-chg="cz.field" data-i="${i}" data-k="label" aria-label="Name"><select class="inp" data-chg="cz.field" data-i="${i}" data-k="type" aria-label="Kind of answer">${opts([['text', 'Short answer'], ['number', 'Number'], ['date', 'Date'], ['select', 'Dropdown'], ['checkbox', 'Yes or no']], f.type)}</select><select class="inp" data-chg="cz.field" data-i="${i}" data-k="on" aria-label="Belongs to">${opts([['project', kw('A project', 'A lead or client')], ['contact', 'A contact']], f.on)}</select><button type="button" class="btn sm ghost" data-act="cz.fieldRm" data-i="${i}" aria-label="Delete the field ${esc(f.label)}">✕</button></div>${f.type === 'select' ? `<input class="inp cz-fopts" value="${esc((f.options || []).join(', '))}" data-chg="cz.field" data-i="${i}" data-k="options" placeholder="The choices, separated by commas" aria-label="Choices for ${esc(f.label)}">` : ''}</div>`).join('') || '<p class="small muted">No fields of your own yet.</p>'}</div>
    <div class="row" style="margin-top:12px"><button class="btn primary" data-act="cz.fieldAdd">Add a field</button></div></div>`; },
  adv: () => { const c = czGet(), pages = navNow().flatMap(s => s[2]);
    return `<div class="card"><div class="card-head"><h2>Advanced</h2></div><div class="fgrid">${sel('Open the CRM on', 'start', pages, c.start || 'dashboard', { attrs: 'data-chg="cz.set" data-k="start"' })}${sel('Spacing', 'density', [['', 'Roomy'], ['compact', 'Compact, more on screen']], c.density || '', { attrs: 'data-chg="cz.set" data-k="density"' })}
      ${area('Custom CSS for the CRM itself', 'css', c.css || '', { h: 140, attrs: 'data-chg="cz.set" data-k="css" spellcheck="false" style="font:12.5px/1.45 ui-monospace,monospace"', help: 'For anything the other tabs do not cover. It applies to your CRM screens, not to the client portal or forms.' })}</div></div>
    <div class="card"><div class="card-head"><h2>Start over</h2></div><p class="small" style="margin-bottom:10px">Puts every choice on this page back to standard. Your clients, projects and templates are not touched.</p><button class="btn danger" data-act="cz.resetAll">Reset all customizations</button></div>`; },
  ask: () => `<div class="card"><div class="card-head"><h2>Ask an assistant</h2></div><p style="margin-bottom:12px"><b>Optional.</b> For anything this page cannot do (a new feature, a different layout, a button somewhere else), an AI that can work with code can change the CRM itself, such as Claude or ChatGPT. Say what you want in your own words, then copy the request and paste it there${HOSTED ? (ME.git && ME.git.ci ? ', with your copy of Elevate on GitHub connected' : ' with your CRM folder open') : ''}.</p>
    <label class="field"><span>What do you want to change?</span><textarea id="cz-ask" style="min-height:90px" placeholder="For example: add a mileage tracker under Numbers, with a yearly total.">${esc(V.czAsk || '')}</textarea></label>
    <label class="field" style="margin-top:12px"><span>Your request</span><textarea id="cz-prompt" readonly style="min-height:240px;font:12.5px/1.5 ui-monospace,monospace">${esc(czPrompt(V.czAsk || ''))}</textarea></label>
    <div class="row" style="margin-top:10px"><button class="btn primary" data-act="copy" data-from="cz-prompt">Copy the request</button></div>
    <p class="small muted" style="margin-top:10px">Changes made on the other tabs survive updates. Changes an AI makes to the code are yours to keep, but a new version of the CRM will not include them unless it applies them again.</p></div>`
};
/* ---------- Customize, Client portal: the cover, the words, the sections and the look, with a live preview beside it ---------- */
const PE_LAYOUTS = [['classic', 'Classic', { cover: 'band', cols: 2, width: 'medium' }], ['photo', 'Photo cover', { cover: 'photo', cols: 2, width: 'medium' }], ['split', 'Photo beside the welcome', { cover: 'split', cols: 2, width: 'wide' }], ['simple', 'One column', { cover: 'plain', cols: 1, width: 'narrow' }]];
const peGet = () => czGet().portal || {};
const peIn = (label, k, val, o = {}) => `<label class="field ${o.full === false ? '' : 'full'}"><span>${esc(label)}</span><input data-chg="pe.set" data-k="${k}" id="pe-${k.replace(/\./g, '-')}" value="${esc(val == null ? '' : val)}" ${o.type ? `type="${o.type}"` : ''} placeholder="${esc(o.ph || '')}" ${o.attrs || ''}>${o.help ? `<small>${esc(o.help)}</small>` : ''}</label>`;
const peArea = (label, k, val, o = {}) => `<label class="field full"><span>${esc(label)}</span><textarea data-chg="pe.set" data-k="${k}" id="pe-${k.replace(/\./g, '-')}" style="min-height:${o.h || 70}px" placeholder="${esc(o.ph || '')}">${esc(val == null ? '' : val)}</textarea>${o.help ? `<small>${esc(o.help)}</small>` : ''}</label>`;
const peSel = (label, k, list, val) => `<label class="field"><span>${esc(label)}</span><select data-chg="pe.set" data-k="${k}" id="pe-${k.replace(/\./g, '-')}">${opts(list, val)}</select></label>`;
function pePhoto(label, k, val) {
  const v = typeof ppUrl === 'function' ? ppUrl(val) : '', can = typeof pbUpload === 'function';
  return `<div class="field full"><span>${esc(label)}</span><div class="czlogo">${v ? `<div class="prev"><img src="${esc(v)}" alt=""></div>` : ''}${can ? `<label class="btn sm"><input type="file" accept="image/*" data-chg="pe.img" data-k="${k}" id="pe-up-${k.replace(/\./g, '-')}" hidden>${v ? 'Replace' : 'Upload a photo'}</label>` : `<input class="inp" data-chg="pe.set" data-k="${k}" id="pe-${k.replace(/\./g, '-')}" value="${esc(val || '')}" placeholder="https://" aria-label="${esc(label)}">`}${v ? `<button type="button" class="btn sm ghost" data-act="pe.off" data-k="${k}">Remove</button>` : ''}</div></div>`;
}
function peColor(label, key) { const own = /^#[0-9a-f]{6}$/i.test((peGet().style || {})[key] || '') ? peGet().style[key] : ''; return `<div class="fb-color"><input type="color" data-chg="pe.set" data-k="style.${key}" id="pe-style-${key}" value="${esc(own || '#888888')}" aria-label="${esc(label)}"><span>${esc(label)}${own ? '' : ' <span class="muted small">(same as my brand)</span>'}</span>${own ? `<button type="button" class="btn sm ghost" data-act="pe.off" data-k="style.${key}">Reset</button>` : ''}</div>`; }
CZ.portal = () => {
  const c = peGet(), order = portalOrder(c), hid = c.hidden || {}, lab = c.labels || {}, st = c.style || {}, ab = c.about || {}, fonts = [['', 'Same as my brand']].concat(myFontOpts(), PP_FONTS.map(f => [f, f])), p = activeProjects()[0] || null, open = V.peOpen || 'cover';
  const sec = (k, title, body) => `<div class="card cn${open === k ? ' open' : ''}"><button type="button" class="cn-head" data-act="pe.open" data-k="${k}" aria-expanded="${open === k}"><span class="cn-name"><b>${title}</b></span><span class="cn-chev" aria-hidden="true"></span></button>${open === k ? `<div class="cn-body">${body()}</div>` : ''}</div>`;
  const dzOn = typeof pzCard === 'function' && portalDesign(null); if (dzOn) return `<div class="stack">${pzCard()}<div class="card"><div class="card-head"><h2>Helpful links</h2></div><p class="small muted" style="margin-bottom:10px">They show in the "Helpful links" section of your design.</p>${peArea('One link per line: the words, then a bar, then the address', 'links', (c.links || []).map(x => `${x.q} | ${x.a}`).join('\n'), { h: 100, ph: 'Planning guide | https://yourwebsite.com/guide' })}</div></div>`;
  return `<div class="pe"><div class="pe-side stack tight">${typeof pzCard === 'function' ? pzCard() : ''}
    <div class="card"><div class="card-head"><h2>The simple page</h2><button class="btn sm" data-act="cz.reset" data-g="portal">Start over</button></div><p class="small muted" style="margin-bottom:10px">What every client sees on their private page. Pick a layout, then change anything. The preview updates as you go.</p>
      <div class="pe-lays">${PE_LAYOUTS.map(l => `<button type="button" class="btn sm${(c.cover || 'band') === l[2].cover ? ' primary' : ''}" data-act="pe.layout" data-k="${l[0]}">${l[1]}</button>`).join('')}</div></div>
    ${sec('cover', 'Cover and welcome', () => `<div class="fgrid">${peSel('Cover', 'cover', [['band', 'Color band'], ['photo', 'Photo behind the words'], ['split', 'Photo beside the words'], ['plain', 'Words only']], c.cover || 'band')}${peSel('Page width', 'width', [['narrow', 'Narrow'], ['medium', 'Medium'], ['wide', 'Wide']], c.width || 'medium')}${['photo', 'split'].includes(c.cover) ? pePhoto('Cover photo', 'src', c.src) : ''}${peIn('Small line above the name', 'kicker', c.kicker, { ph: S.settings.studio.name })}${peIn('Headline', 'title', c.title, { ph: 'Their names', help: 'Empty shows their names. You can write your own, like: Welcome, {{client.firstName}}' })}${peArea('Welcome note (optional)', 'note', c.note, { ph: 'A line or two they read first.' })}</div>`)}
    ${sec('secs', 'Sections', () => `<p class="small muted" style="margin-bottom:10px">Move, rename or hide each part. A part with nothing in it yet is left out by itself.</p><div class="stack tight">${order.map((k, i) => `<div class="cz-row">${czMove('portal', k, i, order.length)}${czName('portal', k, lab[k] || '', PORTAL_SECS.find(s => s[0] === k)[1])}${czShow('portal', k, !hid[k], k === 'steps')}</div>`).join('')}</div><div class="fgrid" style="margin-top:12px">${peSel('Columns', 'cols', [[2, 'Two: small parts sit side by side'], [1, 'One']], Number(c.cols) === 1 ? 1 : 2)}</div>`)}
    ${sec('about', 'A note from you', () => `<div class="fgrid">${peIn('Heading', 'about.title', ab.title, { ph: 'A note for you' })}${peArea('Your note', 'about.text', ab.text, { h: 110, ph: 'Who you are and how to reach you. Shown once you write something here.' })}${pePhoto('Your photo (optional)', 'about.src', ab.src)}</div>`)}
    ${sec('links', 'Helpful links', () => `<div class="fgrid">${peArea('One link per line: the words, then a bar, then the address', 'links', (c.links || []).map(x => `${x.q} | ${x.a}`).join('\n'), { h: 100, ph: 'Planning guide | https://yourwebsite.com/guide' })}</div>`)}
    ${sec('look', 'Colors, fonts and shape', () => `<p class="small muted" style="margin-bottom:10px">The portal follows your brand. Change something here only if the portal should look different. One client can also have their own look: open their portal and press "Change how it looks".</p>${palTiles('pe.pal', palOf(st))}<div class="fb-colors">${peColor('Page background', 'bg')}${peColor('Cards', 'card')}${peColor('Text', 'ink')}${peColor('Buttons and cover', 'accent')}</div><div class="fgrid" style="margin-top:12px">${peSel('Heading font', 'style.headFont', fonts, st.headFont || '')}${peSel('Text font', 'style.bodyFont', fonts, st.bodyFont || '')}${peSel('Buttons', 'style.btn', [['', 'Same as my brand'], ['pill', 'Rounded ends'], ['soft', 'Slightly rounded'], ['square', 'Square']], st.btn || '')}${peIn('Corner roundness, 0 to 40', 'style.radius', st.radius == null ? '' : st.radius, { full: false, type: 'number', attrs: 'min="0" max="40"', ph: 'Same as my brand' })}${peSel('Logo size', 'style.logoSize', [['', 'Standard'], ['lg', 'Large'], ['xl', 'Extra large']], st.logoSize || '')}${peSel('Logo position', 'style.logoAlign', [['', 'Left'], ['center', 'Centered']], st.logoAlign || '')}</div><div class="row" style="margin-top:12px"><button type="button" class="btn sm" data-act="cz.tab" data-t="brand">Open my brand</button></div>`)}
  </div>
  <div class="pe-main"><div class="pe-pv-head small muted">${p ? `Preview with ${esc(coupleName(contactOf(p)))}. Nothing here is sent.` : 'Add a lead to see the preview.'}</div><div class="pe-pv" id="pe-preview">${p ? `<div class="portal" style="${esc(pvStyle(c))}">${peHead()}${portalHome(p)}</div>` : ''}</div></div></div>`;
};
// The logo row a client sees above their portal, for the preview.
const peHead = () => { const br = czGet().brand || {}, logo = brandImg(br.logo), n = S.settings.studio.name || 'S'; const ps = peGet().style || {}; return `<div class="pub-head${['lg', 'xl'].includes(ps.logoSize) ? ' lg-' + ps.logoSize : ''}${ps.logoAlign === 'center' ? ' lg-center' : ''}">${logo ? `<img class="brand-logo" src="${esc(logo)}" alt="">` : `<div class="brand-mark">${esc(n.trim().charAt(0).toUpperCase())}</div><b style="font-family:var(--font-display);font-size:17px">${esc(n)}</b>`}</div>`; };
function peSetPath(k, v) { const c = czGroup('portal'), parts = k.split('.'), key = parts.pop(); let o = c; parts.forEach(x => { o = o[x] = o[x] || {}; }); if (v === '' || v == null) delete o[key]; else o[key] = v; }
ACT['pe.open'] = d => { V.peOpen = V.peOpen === d.k ? '' : d.k; render(); };
ACT['pe.layout'] = d => { const l = PE_LAYOUTS.find(x => x[0] === d.k); if (!l) return; Object.assign(czGroup('portal'), l[2]); if (['photo', 'split'].includes(l[2].cover)) V.peOpen = 'cover'; commit(); };
ACT['pe.pal'] = d => { const x = pals().find(y => y[0] === d.k), c = czGroup('portal'), st = (c.style = c.style || {}); if (palOf(st) === d.k) ['bg', 'card', 'ink', 'accent'].forEach(k => delete st[k]); else Object.assign(st, { bg: x[2], card: x[3], ink: x[4], accent: x[5] }, x[6] ? { headFont: x[6] } : {}, x[7] ? { bodyFont: x[7] } : {}); commit(); };
ACT['pe.off'] = d => { peSetPath(d.k, ''); commit(); };
CHG['pe.set'] = (v, d, el) => {
  const k = d.k; v = String(v == null ? '' : v);
  if (k === 'links') v = v.split('\n').map(l => { const i = l.indexOf('|'); return i < 0 ? null : { q: l.slice(0, i).trim().slice(0, 60), a: l.slice(i + 1).trim().slice(0, 300) }; }).filter(x => x && x.q && /^https:\/\/[^\s"'<>]+$/i.test(x.a)).slice(0, 12);
  else if (k === 'cols') v = Number(v) === 1 ? 1 : 2;
  else if (k === 'style.radius') v = v === '' ? '' : Math.min(40, Math.max(0, Number(v) || 0));
  else if (k === 'src' || k === 'about.src') { v = v.trim(); if (v && !ppUrl(v)) return toast('The address must start with https://', 'bad'); }
  else v = v.trim().slice(0, k === 'note' || k === 'about.text' ? 1200 : 120);
  peSetPath(k, Array.isArray(v) && !v.length ? '' : v); commit();
};
CHG['pe.img'] = async (v, d, el) => {
  const f = el.files && el.files[0], lab = el.closest('label'); if (!f || typeof pbUpload !== 'function') return; if (lab) lab.lastChild.textContent = 'Uploading…';
  try { peSetPath(d.k, await pbUpload(f)); toast('Photo saved'); commit(); } catch (e) { toast(e.message || 'That photo could not be uploaded.', 'bad'); render(); }
};
VIEWS.customize = () => { const t = CZ[V.cz] ? V.cz : 'brand';
  return `<div class="page-head"><div><h1>Customize</h1><p>Make the CRM your own. Switch pages on or off under Menu. Nothing here is required.</p></div></div>
  <div class="cz"><div class="cz-nav" role="tablist" data-nowords>${CZ_TABS.map(([k, l]) => `<button role="tab" aria-selected="${t === k}" class="${t === k ? 'on' : ''}" data-act="cz.tab" data-t="${k}">${l}</button>`).join('')}</div><div class="cz-body stack">${CZ[t]()}</div></div>`; };
const CZ_FILES = [[/pipeline|lead|dashboard|project page|kanban|board/i, 'public/js/views-a.js'], [/invoice|payment|contract|proposal|calendar|message|task|contact/i, 'public/js/views-b.js'], [/workflow|template|report|expense|financ|setting|booking|schedul/i, 'public/js/views-c.js'], [/form|questionnaire|embed/i, 'public/js/formbuilder.js and public/js/forms.js'], [/portal|client (see|view)|sign/i, 'public/js/portal.js'], [/import|honeybook|dubsado/i, 'public/js/import.js'], [/color|font|look|theme|layout|spacing|css|button/i, 'public/css/app.css'], [/email|gmail|server|stripe|file|upload|login|team/i, 'src/worker.js']];
function czPrompt(ask) {
  const c = czGet(), want = String(ask || '').trim() || '(write what you want changed in the box above)', files = CZ_FILES.filter(([rx]) => rx.test(want)).map(x => x[1]);
  const hidden = Object.keys((c.nav || {}).hidden || {}).filter(k => c.nav.hidden[k]).map(k => k.replace(/^s:/, '')), mine = (c.fields || []).map(f => f.label);
  return [HOSTED ? 'I use the Elevate CRM in this folder. Please read CLAUDE.md first.' : 'I use the Elevate CRM. Its code is the files of this app (index.html, css/app.css and the js folder).', '', 'What I want changed:', want, '',
    'About my setup:', `- Theme: ${lookOf(S.settings.studio.look).name}`, hidden.length ? `- Pages I have hidden: ${hidden.join(', ')}` : '- No pages hidden', mine.length ? `- My own fields: ${mine.join(', ')}` : '- No fields of my own', files.length ? `- Files this probably touches: ${files.join(', ')}` : '',
    '', 'How to work:', '- First tell me in plain words what you plan to change, and wait for my OK.', '- Keep all my saved data, my settings and my Customize choices working.', '- Use plain words on anything I will see: no jargon.',
    HOSTED ? '- When you are done, run "npm run check". If it passes, ask me before you put it online with "npx wrangler deploy".' : '- When you are done, show me the change so I can try it before anything is replaced.'].filter(x => x !== '').join('\n').replace(/\n(What I want changed:|About my setup:|How to work:)/g, '\n\n$1');
}
document.addEventListener('input', e => { if (e.target.id !== 'cz-ask') return; V.czAsk = e.target.value; const p = document.getElementById('cz-prompt'); if (p) p.value = czPrompt(V.czAsk); });

/* ---------- changes ---------- */
ACT['cz.tab'] = d => { V.cz = d.t; render(); };
const czGroup = g => { const c = czEdit(); return (c[g] = c[g] || {}); };
CHG['cz.credit'] = on => { S.settings.studio.credit = !!on; commit(); };
CHG['cz.keys'] = on => { const c = czEdit(); if (on) c.keys = true; else delete c.keys; commit(); };
CHG['cz.simple'] = on => { czEdit().simple = !!on; commit(); };
/* The side menu is yours: switch whole sections on or off, and pin any single page (Scheduler, Forms) as its own quick link.
   "Edit this page" at the foot of the side menu changes the same things where they are. */
const navPins = () => ((czGet().nav || {}).pins || []).filter(r => ROUTES.includes(r));
CHG['nav.pin'] = (on, d) => { const g = czGroup('nav'), list = (g.pins || []).filter(r => r !== d.k); if (on) { if (list.length >= 12) return toast('That is the most quick links the menu holds.', 'bad'); list.push(d.k); } g.pins = list; commit(); };
CHG['cz.show'] = (on, d) => { const g = czGroup(d.g); g.hidden = g.hidden || {}; if (on && d.g === 'tabs') g.hidden[d.k] = false; else if (on) delete g.hidden[d.k]; else g.hidden[d.k] = true; commit(); };
CHG['cz.label'] = (v, d) => { const g = czGroup(d.g); g.labels = g.labels || {}; v = String(v).trim().slice(0, 40); if (v) g.labels[d.k] = v; else delete g.labels[d.k]; commit(); };
ACT['cz.move'] = d => {
  const g = czGroup(d.g), list = d.g === 'nav' ? navNow(true) : d.g === 'tabs' ? tabsNow(true) : d.g === 'portal' ? portalOrder(g).map(k => [k]) : czOrder(DASH_CARDS, g.order), ids = list.map(x => x[0]), i = ids.indexOf(d.k), j = i + Number(d.dir);
  if (i < 0 || j < 0 || j >= ids.length) return; ids.splice(j, 0, ids.splice(i, 1)[0]); g.order = ids; commit();
};
CHG['cz.pick'] = (on, d) => {
  const c = czEdit(), cur = d.g === 'card' ? cardWant() : (c.leadCols || LEAD_COLS.map(x => x[0])).slice(), i = cur.indexOf(d.k);
  if (on && i < 0) cur.push(d.k); if (!on && i >= 0) cur.splice(i, 1);
  if (d.g === 'card') c.card = { fields: cur, v2: true, size: (c.card || {}).size || '' }; else { const all = leadColsAll().map(x => x[0]); c.leadCols = all.filter(k => cur.includes(k)); }
  commit();
};
ACT['cz.theme'] = () => { V.czTheme = !V.czTheme; render(); };
ACT['set.theme'] = () => { V.cz = 'brand'; V.czTheme = true; go('customize'); };
// Choosing a separate theme starts from white, the one most websites match. The other way round, the client side follows the CRM again.
ACT['cz.client'] = d => { const st = S.settings.studio; if (!d.v) delete st.clientLook; else if (!st.clientLook) st.clientLook = lookDark(st.look || 'prism') ? lookId(lookBase(st.look) || 'prism', false) : lookFix(st.look) || 'prism-light'; commit(); };
CHG['cz.brandCrm'] = on => { const b = czGroup('brand'); if (on) delete b.only; else b.only = 'clients'; applyBrand(); commit(); };
CHG['cz.brand'] = (v, d) => { const b = czGroup('brand'); v = String(v).trim(); if ((d.k === 'logo' || d.k === 'icon') && v && !brandImg(v)) return toast('The address must start with https://', 'bad'); if (v && BRAND_KEYS.includes(d.k) && !brandSet(b) && b.forms == null) b.forms = 'on';   /* the first time a brand is set, forms follow it from the start */
  if (v) b[d.k] = v; else delete b[d.k]; commit(); };
CHG['cz.brandForms'] = v => { czGroup('brand').forms = v ? 'on' : 'off'; toast(v ? 'Your forms now follow your brand' : 'Your forms keep their own look'); commit(); };
ACT['cz.brandClear'] = () => { const b = czGroup('brand'); BRAND_KEYS.forEach(k => delete b[k]); toast('Back to the theme'); commit(); };
ACT['cz.lookSave'] = () => { const b = czGroup('brand'), c = czEdit(), l = (c.brands = c.brands || []); if (!brandSet(b)) return; if (l.length >= 12) return toast('You can keep twelve looks. Delete one first.', 'bad'); const o = { id: uid('bl'), name: 'Look ' + (l.length + 1) }; BRAND_KEYS.forEach(k => { if (b[k]) o[k] = b[k]; }); l.push(o); commit(); toast('Saved. Give it a name.'); const el = document.querySelector(`[data-chg="cz.lookName"][data-id="${o.id}"]`); if (el) { el.focus(); el.select(); } };
CHG['cz.lookName'] = (v, d) => { const x = (czEdit().brands || []).find(y => y.id === d.id); if (x) { x.name = String(v).trim().slice(0, 40) || 'My look'; commit(); } };
ACT['cz.lookUse'] = d => { const x = (czEdit().brands || []).find(y => y.id === d.id), b = czGroup('brand'); if (!x) return; if (!brandSet(b) && b.forms == null) b.forms = 'on'; BRAND_KEYS.forEach(k => { if (x[k]) b[k] = x[k]; else delete b[k]; }); toast('This is your brand now'); commit(); };
ACT['cz.lookRm'] = d => { const c = czEdit(); c.brands = (c.brands || []).filter(y => y.id !== d.id); toast('Look deleted. Pages that used its colors keep them.'); commit(); };
ACT['cz.brandOff'] = d => { delete czGroup('brand')[d.k]; commit(); };
CHG['cz.word'] = (v, d) => { const w = czGroup('words'); v = String(v).trim().slice(0, 30); if (v && v !== d.k) w[d.k] = v; else delete w[d.k]; commit(); };
ACT['cz.wordsWedding'] = () => { Object.assign(czGroup('words'), { Event: 'Wedding', Events: 'Weddings', Location: 'Venue' }); toast('Now says "Wedding" and "Venue"'); commit(); };
CHG['cz.set'] = (v, d) => { const c = czEdit(); if (v === '' || v == null) delete c[d.k]; else c[d.k] = d.k === 'css' ? String(v).slice(0, 20000) : v; commit(); };
ACT['cz.fieldAdd'] = () => { const c = czEdit(); c.fields = c.fields || []; if (c.fields.length >= 30) return toast('That is the most fields you can add.', 'bad'); c.fields.push({ id: 'cf_' + uid('').replace(/\W/g, ''), label: 'New field', type: 'text', on: 'project', options: [] }); commit(); };
CHG['cz.field'] = (v, d) => { const f = (czEdit().fields || [])[Number(d.i)]; if (!f) return; if (d.k === 'options') f.options = String(v).split(',').map(s => s.trim()).filter(Boolean); else if (d.k === 'label') f.label = String(v).trim().slice(0, 40) || 'Field'; else if (d.k === 'on') { const n = fieldMove(f, v); if (n) toast(`${n} saved answer${n === 1 ? '' : 's'} moved with it`); } else f[d.k] = v; commit(); };
/* A field that moves between the lead and the person takes its answers along, and every form that fills it follows. A person with several leads gets the
   newest answer. Moving it back puts the person's answer on their leads; one that has its own older answer keeps it when there are several. */
function fieldMove(f, to) {
  if (f.on === to) return 0; f.on = to; let n = 0; const id = f.id, has = v => v != null && v !== '', by = {}; S.projects.forEach(p => { (by[p.contactId] = by[p.contactId] || []).push(p); });
  S.contacts.forEach(c => { const l = (by[c.id] || []).slice().sort((a, b) => String(b.created || '').localeCompare(String(a.created || ''))); if (to === 'contact') { const p = l.find(x => has(x[id])); if (p) { c[id] = p[id]; n++; } } else if (has(c[id])) l.forEach(p => { if (l.length === 1 || !has(p[id])) { p[id] = c[id]; n++; } }); });
  const was = (to === 'contact' ? 'project.' : 'contact.') + id; S.forms.forEach(x => (x.fields || []).forEach(q => { if (q.map === was) q.map = to + '.' + id; })); return n;
}
ACT['cz.fieldRm'] = d => confirmModal('Delete this field', 'The field is removed from every screen. Answers already saved are kept in your data but no longer shown.', 'cz.fieldRm2', { i: d.i }, 'Delete');
ACT['cz.fieldRm2'] = d => { const c = czEdit(), f = (c.fields || [])[Number(d.i)]; if (f) { c.fields.splice(Number(d.i), 1); if (c.leadCols) c.leadCols = c.leadCols.filter(k => k !== f.id); if (c.projCols) c.projCols = c.projCols.filter(k => k !== f.id); if (c.card && c.card.fields) c.card.fields = c.card.fields.filter(k => k !== f.id); } closeModal(); commit(); };
CHG['cz.img'] = async (v, d, el) => {
  const f = el.files && el.files[0], lab = el.closest('label'); if (!f || typeof brandUpload !== 'function') return;
  if (lab) lab.lastChild.textContent = 'Uploading';
  try { czGroup('brand')[d.k] = await brandUpload(f, d.k === 'icon'); toast(d.k === 'icon' ? 'Tab icon saved' : 'Logo saved'); commit(); } catch (e) { toast(e.message, 'bad'); render(); }
};
ACT['cz.imgOff'] = d => { delete czGroup('brand')[d.k]; commit(); };
CHG['cz.font'] = async (v, d, el) => {
  const f = el.files && el.files[0], lab = el.closest('label'); if (!f || typeof fontUpload !== 'function') return;
  const list = myFonts(); if (list.length >= 6) return toast('You can keep six fonts. Remove one first.', 'bad');
  const base = fontLabel(String(f.name || '').replace(/\.[a-z0-9]+$/i, '').replace(/[-_.]+/g, ' ')) || 'My font'; let name = base, i = 2; while (list.some(x => x.name === name)) name = base.slice(0, 36).trim() + ' ' + i++;
  if (lab) lab.lastChild.textContent = 'Uploading';
  try { const url = await fontUpload(f); czGroup('brand').myFonts = list.concat([{ name, url }]); toast(`${name} added. Pick it in any font list`); commit(); } catch (e) { toast(e.message, 'bad'); render(); }
};
// Taking a font away also clears it where the brand used it. A form or proposal that used it falls back to the plain font.
ACT['cz.fontOff'] = d => { const b = czGroup('brand'), list = myFonts(), f = list[Number(d.i)]; if (!f) return; b.myFonts = list.filter(x => x !== f); if (!b.myFonts.length) delete b.myFonts; ['headFont', 'font'].forEach(k => { if (b[k] === f.name) delete b[k]; }); toast(`${f.name} removed`); commit(); };
ACT['cz.reset'] = d => { delete czEdit()[d.g]; if (d.g === 'leadCols') delete czEdit().card; toast('Back to standard'); commit(); };
ACT['cz.resetAll'] = () => confirmModal('Reset all customizations', 'Every choice on the Customize page goes back to standard, including your own fields. Your clients, projects and templates are not touched.', 'cz.resetAll2', {}, 'Reset');
ACT['cz.resetAll2'] = () => { S.settings.custom = {}; closeModal(); toast('Everything is back to standard'); commit(); };
/* Opening a page that is switched off (from a button, a link or the setup checklist) switches it back on. */
function czReveal(to) {
  const hid = (czGet().nav || {}).hidden; if (!hid) return;
  const sec = NAV.find(g => g[2].some(x => x[0] === to)); if (!sec || (!hid[to] && !hid['s:' + sec[0]])) return;
  const c = czEdit(); delete c.nav.hidden[to]; delete c.nav.hidden['s:' + sec[0]];
  const name = ((c.nav.labels || {})[to]) || sec[2].find(x => x[0] === to)[1]; toast(name + ' is now in your menu'); save();
}

/* ---------- Customizing Home on Home itself: move, resize, hide and bring back cards ---------- */
ACT['cz.open'] = d => { V.cz = d.k; go('customize'); };
ACT['dash.edit'] = () => ACT['pg.go']();
ACT['dash.mv'] = d => { const g = czGroup('dash'), ids = czOrder(DASH_CARDS, g.order).map(x => x[0]), on = [...document.querySelectorAll('.home .dash [data-dash]')].filter(e => e.offsetParent !== null).map(e => e.dataset.dash), vis = ids.filter(k => on.includes(k)), i = vis.indexOf(d.k), j = i + Number(d.dir);
  if (i < 0 || j < 0 || j >= vis.length) return; const a = ids.indexOf(vis[i]), b = ids.indexOf(vis[j]); ids.splice(b, 0, ids.splice(a, 1)[0]); g.order = ids; commit(); };
CHG['dash.size'] = (v, d) => { const g = czGroup('dash'); g.size = g.size || {}; if (DASH_SPAN[v] && v !== DASH_SIZE[d.k]) g.size[d.k] = v; else delete g.size[d.k]; commit(); };
ACT['dash.hero'] = d => { const g = czGroup('dash'); g.hero = g.hero || {}; g.hero[d.k] = d.on !== '1'; commit(); };
ACT['dash.hide'] = d => { const g = czGroup('dash'); g.hidden = g.hidden || {}; g.hidden[d.k] = true; commit(); };
ACT['dash.show'] = d => { const g = czGroup('dash'); if (g.hidden) delete g.hidden[d.k]; commit(); };
ACT['dash.reset'] = () => { delete czEdit().dash; commit(); toast('Home is back to how it started.'); };
// The strip above the cards while customizing, and the small controls put on each card.
function dashEditBar() { const d = czGet().dash || {}, hid = DASH_CARDS.filter(c => (d.hidden || {})[c[0]]);
  return `<div class="dash-bar" id="dash-bar"><div><span class="small muted">Drag a panel onto another one to swap them. You can also change its width or hide it.</span></div>${hid.length ? `<div class="dash-hid"><span class="small muted">Hidden:</span>${hid.map(c => `<button class="btn sm" data-act="dash.show" data-k="${c[0]}">+ ${esc(c[1])}</button>`).join('')}</div>` : ''}</div>`; }
/* Drag one panel (or one number at the top) onto another and the two change places. The arrows do the same, for a phone or a keyboard. */
function dashDrag(sel, attr, drop) { let from = null; document.querySelectorAll(sel).forEach(el => { if (el.dataset.drag) return; el.dataset.drag = '1'; el.draggable = true;
  el.addEventListener('dragstart', e => { from = el.dataset[attr]; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', from); el.classList.add('dragging'); }); el.addEventListener('dragend', () => { from = null; document.querySelectorAll('.dragging,.drag-to').forEach(x => x.classList.remove('dragging', 'drag-to')); });
  el.addEventListener('dragover', e => { if (!from || from === el.dataset[attr]) return; e.preventDefault(); el.classList.add('drag-to'); }); el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) el.classList.remove('drag-to'); });
  el.addEventListener('drop', e => { if (!from) return; e.preventDefault(); const a = from; from = null; if (a !== el.dataset[attr]) drop(a, el.dataset[attr]); }); }); }
const dashSwap = (ids, a, b) => { const i = ids.indexOf(a), j = ids.indexOf(b); if (i < 0 || j < 0) return ids; ids[i] = b; ids[j] = a; return ids; };
function dashEditWire() { if (typeof document === 'undefined') return; dashDrag('.home .dash [data-dash]', 'dash', (a, b) => { const g = czGroup('dash'); g.order = dashSwap(czOrder(DASH_CARDS, g.order).map(x => x[0]), a, b); commit(); });
  document.querySelectorAll('.home-nums .hs').forEach(el => { el.removeAttribute('href'); el.removeAttribute('data-act'); el.classList.add('hs-edit'); }); dashDrag('.home-nums .hs', 'hs', (a, b) => { const g = czGroup('dash'), o = [...document.querySelectorAll('#hero-pick [data-k]')].map(x => x.dataset.k); g.heroOrder = dashSwap(o, a, b); commit(); }); const d = czGet().dash || {};
  document.querySelectorAll('.home .dash [data-dash]').forEach(el => { if (el.querySelector(':scope > .dash-tools')) return; if (el.tagName === 'A') { el.removeAttribute('href'); el.removeAttribute('data-act'); }   /* while customizing, a card is not a link */ const k = el.dataset.dash, name = (DASH_CARDS.find(c => c[0] === k) || [k, k])[1], sz = (d.size || {})[k] || DASH_SIZE[k] || 'f', t = document.createElement('div'); t.className = 'dash-tools';
    t.innerHTML = `<span class="dash-name">${esc(name)}</span><button type="button" class="btn sm" data-act="dash.mv" data-k="${k}" data-dir="-1" aria-label="Move ${esc(name)} up" title="Move up">&uarr;</button><button type="button" class="btn sm" data-act="dash.mv" data-k="${k}" data-dir="1" aria-label="Move ${esc(name)} down" title="Move down">&darr;</button><select class="dash-size" data-chg="dash.size" data-k="${k}" aria-label="Width of ${esc(name)}">${[['s', 'Narrow'], ['m', 'Half'], ['l', 'Wide'], ['f', 'Full width']].map(o => `<option value="${o[0]}"${o[0] === sz ? ' selected' : ''}>${o[1]}</option>`).join('')}</select><button type="button" class="btn sm" data-act="dash.hide" data-k="${k}">Hide</button>`;
    el.classList.add('dash-editing'); el.insertBefore(t, el.firstChild); }); }

/* ---------- Edit this page ----------
   One button at the foot of the menu, no others. While it is on, every name that can change is outlined; pressing one opens a small box with its name, hide, move and
   its original name. What is changed is kept where Customize keeps it (custom.nav, custom.tabs), and headings and buttons in custom.texts: { 'page|Original words': 'New words' }.
   Words that are data (a client's name, a stage) are not outlined: a stage and an Instagram column have their own window behind the same press. */
const secHid = k => !!((czGet().nav || {}).hidden || {})['s:' + k] && !NAV_LOCK.includes('s:' + k), pageHid = r => !!((czGet().nav || {}).hidden || {})[r] && !NAV_LOCK.includes(r);
const edMay = () => typeof ME === 'undefined' || !ME || !ME.user || !HOSTED || ((ME.user.role === 'owner' || ME.user.role === 'manager') && !(ME.user.access && !ME.user.access.pages.includes('setup')));
const ED_TEXT = 'h1,h2,h3,.btn,.page-head p', ED_SKIP = '.list,.item,.kcard,.kcol,table,[data-nowords],.ed-bar,.dash-bar,.toast,.modal,.subnav,.tabs,.pill,.box-list,.box-thread,.wf-list,.cal,#portal-list,.portal';
const edKey = t => V.route + '|' + t, edNode = el => [...el.childNodes].find(n => n.nodeType === 3 && n.nodeValue.trim());
const edTextOk = el => !el.closest(ED_SKIP) && !(/^(project|dashboard|call)$/.test(V.route) && el.tagName === 'H1') && !/^(pg|dash)\./.test(el.dataset.act || '');
function applyTexts(root) {
  const T = czGet().texts || {}, any = Object.keys(T).some(k => k.startsWith(V.route + '|')); if (!root || !any) return;
  root.querySelectorAll(ED_TEXT).forEach(el => { if (!edTextOk(el)) return; const n = edNode(el), w = n && n.nodeValue.trim(), to = w && T[edKey(w)]; if (!to) return; n.nodeValue = n.nodeValue.replace(w, () => to); el.dataset.was = w; el.dataset.nowords = ''; });
}
const edBar = () => (V.editPage ? `<div class="banner ed-bar" id="ed-bar"><span><b>Editing.</b> Press anything outlined to rename, hide or move it.</span>${V.route === 'project' ? '<button class="btn sm" data-act="pg.field">+ Add a field</button>' : ''}<button class="btn sm ghost" data-act="pg.reset">Back to default</button><button class="btn sm primary" data-act="pg.go">Done</button></div>` : '');
ACT['pg.go'] = () => { if (!edMay()) return toast('Ask the account owner to change this.', 'bad'); edClose(); if ($('#modal-root.open')) closeModal(); V.editPage = !V.editPage; V.dashEdit = V.editPage; if (V.editPage && /^(form-edit|proposal-edit|workflow-edit|doc-design|post-edit|gallery-design)$/.test(V.route)) { V.editPage = V.dashEdit = false; return toast('This is already an editor. Open another page to change its names.'); } render(); };
function edMark() {
  document.querySelectorAll('#nav a[data-sec]').forEach(e => e.classList.add('ed-t')); const c = document.getElementById('content'); if (!c) return;
  c.querySelectorAll('.subnav a[data-to], .tabs[role="tablist"] button[data-act="tab"]').forEach(e => { if (V.route !== 'setup-home' && !e.closest('.crumb')) e.classList.add('ed-t'); });
  c.querySelectorAll('.kcol-name,.ig-name').forEach(e => e.classList.add('ed-g'));   // a column's name opens its own window, editing or not
  c.querySelectorAll(ED_TEXT).forEach(e => { if (edTextOk(e) && edNode(e) && !e.querySelector('input')) e.classList.add('ed-t'); });
}
const edClose = () => { const p = document.getElementById('ed-pop'); if (p) p.remove(); };
// What was pressed: { g, k, std, now, list } where list is its row, for moving.
function edWhat(el) {
  if (el.matches('#nav a')) { const k = el.dataset.sec, all = navNow(true); return { g: 'nav', k: 's:' + k, std: (NAV.find(s => s[0] === k) || [])[1], now: all.find(s => s[0] === k)[1], ids: all.map(s => s[0]), id: k, off: secHid(k), lock: NAV_LOCK.includes('s:' + k), to: el.dataset.to, up: 'Move up', down: 'Move down' }; }
  if (el.closest('.subnav')) { const r = el.dataset.to, sec = navNow(true).find(s => s[2].some(x => x[0] === r)); if (!sec) return null; return { g: 'page', k: r, std: NAV.flatMap(s => s[2]).find(x => x[0] === r)[1], now: sec[2].find(x => x[0] === r)[1], ids: sec[2].map(x => x[0]), id: r, off: pageHid(r), lock: NAV_LOCK.includes(r), to: r, pin: !NAV_LOCK.includes(r) || r === 'studio-settings' }; }
  if (el.closest('.tabs')) { const k = el.dataset.tab, all = tabsNow(true); return { g: 'tabs', k, std: (P_TABS.find(t => t[0] === k) || [])[1], now: (all.find(t => t[0] === k) || [])[1], ids: all.map(t => t[0]), id: k, off: tabHid(k), lock: k === 'overview', tab: k }; }
  const n = edNode(el); return n ? { g: 'text', k: el.dataset.was || n.nodeValue.trim(), std: el.dataset.was || n.nodeValue.trim(), now: n.nodeValue.trim() } : null;
}
let ED = null;
function edOpen(el) {
  edClose(); const w = ED = edWhat(el); if (!w || !w.now) return; const i = w.ids ? w.ids.indexOf(w.id) : -1, p = document.createElement('div'); p.id = 'ed-pop'; p.className = 'ed-pop'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Change ' + w.now);
  p.innerHTML = `<form data-form="pg.save"><label class="field"><span>Name</span><input class="inp" name="name" id="ed-name" maxlength="${w.g === 'text' ? 160 : 40}" value="${esc(w.now)}" autocomplete="off"></label>
    ${w.ids ? `<div class="row ed-row"><button type="button" class="btn sm" data-act="pg.mv" data-by="-1" ${i > 0 ? '' : 'disabled'}>${w.up || '‹ Left'}</button><button type="button" class="btn sm" data-act="pg.mv" data-by="1" ${i < w.ids.length - 1 ? '' : 'disabled'}>${w.down || 'Right ›'}</button>${w.lock ? '' : `<button type="button" class="btn sm" data-act="pg.hide">${w.off ? 'Show' : 'Hide'}</button>`}</div>` : ''}
    ${w.pin && !simpleOn() ? `<label class="check small"><input type="checkbox" data-chg="pg.pin" ${navPins().includes(w.k) ? 'checked' : ''}><span>Also show it in the side menu</span></label>` : ''}
    <div class="row between ed-row">${w.std && w.std !== w.now ? '<button type="button" class="linkbtn small" data-act="pg.std">Use the original name</button>' : w.to || w.tab ? '<button type="button" class="linkbtn small" data-act="pg.open">Open this page</button>' : '<span></span>'}<button class="btn sm primary">Save</button></div></form>`;
  document.body.appendChild(p); const r = el.getBoundingClientRect(), W = p.offsetWidth, H = p.offsetHeight; if (innerWidth > 700) { p.style.left = Math.max(8, Math.min(r.left, innerWidth - W - 8)) + 'px'; p.style.top = (r.bottom + 8 + H > innerHeight ? Math.max(8, r.top - H - 8) : r.bottom + 8) + 'px'; }
  const n = document.getElementById('ed-name'); if (n) { n.focus({ preventScroll: true }); n.select(); }
}
function edName(v) { const w = ED; if (!w) return; v = String(v || '').trim(); if (v === w.std) v = ''; if (w.g === 'text') { const T = czGroup('texts'), k = edKey(w.k); if (v) T[k] = v.slice(0, 160); else delete T[k]; } else { const g = czGroup(w.g === 'tabs' ? 'tabs' : 'nav'); g.labels = g.labels || {}; if (v) g.labels[w.k] = v.slice(0, 40); else delete g.labels[w.k]; } }
FORM['pg.save'] = v => { edName(v.name); edClose(); commit(); };
ACT['pg.std'] = () => { edName(''); edClose(); commit(); };
ACT['pg.open'] = () => { const w = ED; edClose(); if (w && w.tab) { V.tab = w.tab; render(); } else if (w) go(w.to); };
ACT['pg.hide'] = () => { const w = ED; if (!w || w.lock) return; const g = czGroup(w.g === 'tabs' ? 'tabs' : 'nav'); g.hidden = g.hidden || {}; if (w.off) { if (w.g === 'tabs') g.hidden[w.k] = false; else delete g.hidden[w.k]; } else g.hidden[w.k] = true; edClose(); commit(); };
CHG['pg.pin'] = on => { if (ED) CHG['nav.pin'](on, { k: ED.k }); };
ACT['pg.mv'] = d => { const w = ED; if (!w) return; const ids = w.ids.slice(), i = ids.indexOf(w.id), j = i + Number(d.by); if (i < 0 || j < 0 || j >= ids.length) return; ids.splice(j, 0, ids.splice(i, 1)[0]); if (w.g === 'page') { const n = czGroup('nav'); n.pages = (n.pages || []).filter(r => !ids.includes(r)).concat(ids); } else czGroup(w.g === 'tabs' ? 'tabs' : 'nav').order = ids; commit();
  const at = w.g === 'nav' ? `#nav a[data-sec="${w.id}"]` : w.g === 'page' ? `.subnav a[data-to="${w.id}"]` : `.tabs button[data-tab="${w.id}"]`, e = document.querySelector(at); if (e) edOpen(e); };
/* Back to default, for the page being edited: its headings and buttons, its row of tabs, and on Home its panels. The side menu itself goes back too. */
ACT['pg.reset'] = () => {
  const was = clone(czGet()), c = czEdit(), sec = NAV.find(g => g[2].some(x => x[0] === V.route)), n = c.nav || {}; edClose();
  Object.keys(c.texts || {}).forEach(k => { if (k.startsWith(V.route + '|')) delete c.texts[k]; }); if (V.route === 'project') delete c.tabs; if (V.route === 'dashboard') delete c.dash;
  if (sec) sec[2].forEach(([r]) => { if (n.labels) delete n.labels[r]; if (n.hidden) delete n.hidden[r]; }); if (n.pages && sec) n.pages = n.pages.filter(r => !sec[2].some(x => x[0] === r)); delete n.order; ['labels', 'hidden'].forEach(g => { if (n[g]) Object.keys(n[g]).forEach(k => { if (k.startsWith('s:')) delete n[g][k]; }); });
  commit(); if (JSON.stringify(was) === JSON.stringify(czGet())) return toast('This page is already the way it came.'); toastUndo('This page and the menu are back to default.', () => { S.settings.custom = was; commit(); });
};
/* A field of your own, added from the client it shows on. */
ACT['pg.field'] = () => { edClose(); openModal('Add a field', `<form data-form="pg.field"><p class="small muted" style="margin-bottom:10px">A field is one more thing to keep about every client, like ${kw('"Parking on site" or "Second person needed"', '"Budget" or "Company size"')}. It shows in Edit details on each client, and you can ask for it in a form.</p><div class="fgrid">${fld('Name', 'label', '', { req: 1, attrs: 'maxlength="40"' })}${sel('Kind of answer', 'type', [['text', 'Short answer'], ['number', 'Number'], ['date', 'Date'], ['select', 'Dropdown'], ['checkbox', 'Yes or no']], 'text', { attrs: 'data-chg="pg.ftype"' })}<div class="full" id="ed-opts" hidden>${fld('Choices, with a comma between them', 'options', '')}</div></div>${foot('Add the field')}</form>`); };
CHG['pg.ftype'] = v => { const e = document.getElementById('ed-opts'); if (e) e.hidden = v !== 'select'; };
FORM['pg.field'] = v => { const c = czEdit(), n = String(v.label || '').trim().slice(0, 40), o = String(v.options || '').split(',').map(x => x.trim()).filter(Boolean); if (!n) return toast('Give it a name.', 'bad'); if (v.type === 'select' && o.length < 2) return toast('Type at least two choices.', 'bad'); c.fields = c.fields || []; if (c.fields.length >= 30) return toast('That is the most fields you can add.', 'bad'); if (c.fields.some(f => f.label.toLowerCase() === n.toLowerCase())) return toast('You already have a field with that name.', 'bad');
  c.fields.push({ id: 'cf_' + uid('').replace(/\W/g, ''), label: n, type: v.type, on: 'project', options: o }); closeModal(); commit(); if (V.route === 'project' && V.id && typeof ACT['proj.edit'] === 'function') ACT['proj.edit']({ id: V.id }); toast(`${n} is on every client now`); };
// While editing, a press on something outlined opens its box instead of doing what it does.
if (typeof document !== 'undefined') { document.addEventListener('click', e => { if (!V.editPage) return; if (e.target.closest('#ed-pop')) return; const t = e.target.closest('.ed-t'); if (!t) return edClose(); e.preventDefault(); e.stopPropagation(); edOpen(t); }, true);
  document.addEventListener('keydown', e => { if (e.key !== 'Escape' || !V.editPage) return; if (document.getElementById('ed-pop')) edClose(); else if (!$('#modal-root.open')) ACT['pg.go'](); }); }
