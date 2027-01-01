'use strict';
/* Shell, routing, dialogs and small HTML builders shared by every view. */
const ACT = {}, FORM = {}, CHG = {}, VIEWS = {};
/* Right after an update a browser can still hold one old file beside the new ones, and a screen then asks for something the old file
   does not have. Fetch every file fresh and open the page again, at most once in ten minutes. True while that is happening. */
let HEALING = false;
function mixedFiles(e) {
  if (!HOSTED || !/is not defined|is not a function/.test(String(e && e.message))) return false; if (HEALING) return true;
  try { if (Date.now() - Number(sessionStorage.getItem('healed') || 0) < 6e5) return false; sessionStorage.setItem('healed', String(Date.now())); } catch (x) { return false; }
  HEALING = true; const files = [...document.querySelectorAll('script[src],link[rel="stylesheet"][href]')].map(x => x.src || x.href).filter(u => u.startsWith(location.origin));
  const saved = typeof flushNow === 'function' ? Promise.resolve().then(flushNow).catch(() => 0) : Promise.resolve();
  Promise.race([saved, new Promise(r => setTimeout(r, 8000))]).then(() => Promise.all(files.map(u => fetch(u, { cache: 'reload' }).catch(() => 0)))).then(() => location.reload()); return true;
}
const ICON = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20H10v-6h4v6h4.5V9.5"/>',
  pipeline: '<rect x="3.5" y="4" width="4.6" height="16" rx="1.4"/><rect x="9.7" y="4" width="4.6" height="11" rx="1.4"/><rect x="15.9" y="4" width="4.6" height="6.5" rx="1.4"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  messages: '<path d="M4.5 4.5h15A1.5 1.5 0 0 1 21 6v9a1.5 1.5 0 0 1-1.5 1.5H12l-5 4v-4H4.5A1.5 1.5 0 0 1 3 15V6a1.5 1.5 0 0 1 1.5-1.5z"/>',
  money: '<circle cx="12" cy="12" r="9"/><path d="M14.8 9.4c-.4-.9-1.4-1.5-2.8-1.5-1.6 0-2.8.8-2.8 2 0 2.8 5.7 1.2 5.7 4.1 0 1.2-1.2 2.1-2.9 2.1-1.5 0-2.6-.6-3-1.6M12 6v1.9M12 16.1V18"/>',
  tools: '<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="2"/><rect x="13" y="13" width="7.5" height="7.5" rx="2"/><path d="M16.75 3.5v7.5M13 7.25h7.5M3.5 16.75H11"/>',
  setup: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>'
};
const icon = k => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
/* Six places. Each one lists the screens inside it, shown as tabs across the top of the page. */
const NAV = [
  ['home', 'Home', [['dashboard', 'Dashboard'], ['tasks', 'Tasks']]],
  ['pipeline', 'Pipeline', [['pipeline', 'Pipeline'], ['calls', 'Calls']]],
  // Pipeline is winning the client. Clients is everything about them after that.
  ['clients', 'Clients', [['leads', 'Everyone'], ['projects', 'Booked'], ['progress', 'Progress'], ['contacts', 'Contacts'], ['documents', 'Documents'], ['client-view', 'Portals']]],
  ['calendar', 'Calendar', [['calendar', 'Calendar']]],
  ['messages', 'Messages', [['inbox', 'Emails']]],
  // The section is called Numbers: it opens on the rates and ad costs an owner checks most, with the money pages beside them. Its key stays 'money' (roles and saved menus use it).
  ['money', 'Numbers', [['numbers', 'Overview'], ['invoices', 'Invoices'], ['expenses', 'Expenses'], ['reports', 'Reports'], ['cashflow', 'Cash flow'], ['ads', 'Ads']]],
  // What you build and reuse is its own section, so the builders are one click away and Setup is only what you set once.
  ['tools', 'Tools', [['forms', 'Forms'], ['scheduler', 'Scheduler'], ['workflows', 'Workflows'], ['designs', 'Designs'], ['templates', 'Templates']]],
  ['setup', 'Setup', [['setup-home', 'All setup'], ['customize', 'Customize'], ['connections', 'Integrations'], ['studio-settings', 'Settings']]]
];
if (HOSTED) NAV[NAV.length - 1][2].push(['status', 'Status']);   // version, what is working, backups: only where there is a server
const ROUTES = NAV.flatMap(g => g[2].map(x => x[0])).concat(['project', 'call', 'form-edit', 'proposal-edit', 'workflow-edit', 'autolog', 'gallery-design', 'post-edit', 'doc-design', 'maker']);
const sectionOf = r => r === 'gallery-design' || r === 'post-edit' ? NAV.find(g => g[0] === 'delivery') || NAV[0] : r === 'project' ? (V.id && proj(V.id) && proj(V.id).bookedAt ? NAV.find(g => g[0] === 'clients') : NAV[1]) : r === 'call' || r === 'proposal-edit' ? NAV[1] : r === 'form-edit' || r === 'workflow-edit' || r === 'autolog' || r === 'doc-design' || r === 'maker' ? NAV.find(g => g[0] === 'tools') : NAV.find(g => g[2].some(x => x[0] === r)) || NAV[0];
/* Pages that belong together share one tab, and a row of views under it moves between them. Every page keeps its own address, its own name in
   Customize and everything it could do. [the tab's name, the pages in it, what each view is called unless the owner renamed the page] */
const SUB_GROUPS = {
  money: { l: 'Overview', of: ['numbers', 'reports'], say: () => ({ numbers: 'Sales and ads', reports: 'Year by year' }) }
};
// The tabs of a section, with grouped pages as one: { r: where it goes, l, on, n }.
function subTabs(sec, items, counts) {
  const g = SUB_GROUPS[sec], mine = g ? g.of.map(r => items.find(x => x[0] === r)).filter(Boolean) : [], lead = mine.length && items.find(x => g.of.includes(x[0]))[0], out = []; if (mine.length < 2 || V.editPage) return items.map(([r, l]) => ({ r, l, on: V.route === r, n: counts[r] || 0 }));
  items.forEach(([r, l]) => { if (!g.of.includes(r)) return out.push({ r, l, on: V.route === r, n: counts[r] || 0 }); if (r !== lead) return; const last = (V.subLast || {})[sec]; out.push({ r: mine.some(x => x[0] === last) ? last : mine[0][0], l: g.l, on: mine.some(x => x[0] === V.route), n: mine.reduce((t, x) => t + (counts[x[0]] || 0), 0), group: true }); }); return out;
}
function subViews(sec, items) {
  const g = SUB_GROUPS[sec]; if (!g || V.editPage || !g.of.includes(V.route) || (V.route === 'client-view' && V.portalProject && proj(V.portalProject))) return ''; const mine = g.of.map(r => items.find(x => x[0] === r)).filter(Boolean); if (mine.length < 2) return ''; (V.subLast = V.subLast || {})[sec] = V.route;
  const own = r => ((((S.settings.custom || {}).nav || {}).labels || {})[r]), say = g.say(), one = (r, l, on, act) => `<button type="button" class="${on ? 'on' : ''}" ${on ? 'aria-current="page"' : ''} ${act || `data-act="go" data-to="${r}"`}>${esc(l)}</button>`;
  return `<div class="subviews" role="group" aria-label="${esc(g.l)}">${mine.map(([r, l]) => one(r, own(r) || say[r] || l, V.route === r)).join('')}</div>`;
}
ACT['cl.view'] = d => { V.lf = Object.assign(V.lf, { show: d.v === 'leads' ? 'leads' : 'all', view: '', n: LEAD_PAGE }); if (V.route === 'leads') render(); else go('leads'); };
const TAB_ALIAS = { payments: 'files', activity: 'tasks' };
const tabKey = t => TAB_ALIAS[t] || t;

/* ---------- builders ---------- */
const pill = (text, tone = '') => `<span class="pill ${tone}">${esc(text)}</span>`;
const TONE = { draft: '', sent: 'info', viewed: 'info', accepted: 'good', signed: 'warn', countersigned: 'good', paid: 'good', partial: 'accent', overdue: 'bad', refunded: 'warn', submitted: 'good', logged: '', queued: 'warn', sending: 'info', failed: 'bad', received: 'accent', confirmed: 'good', cancelled: '' };
const LABEL = { signed: 'Signed, needs countersign', countersigned: 'Fully signed', partial: 'Partly paid', logged: 'Not emailed', queued: 'Waiting for approval', sent: 'Sent' };
// A document the owner shared by link, or only marked as sent, never reads "Sent": that word means an email went out.
const statusPill = (s, x) => (x && x.until && propEnded(x) ? pill('Ended ' + fmtD(x.until), 'warn') : s === 'sent' && docFailed(x) ? pill('Email failed', 'bad') : s === 'sent' && x && (x.via === 'link' || x.via === 'none') ? pill(x.via === 'link' ? 'Link shared' : 'Marked sent', TONE.sent || '') : pill(LABEL[s] || s.charAt(0).toUpperCase() + s.slice(1), TONE[s] || ''));
function dateBlock(ds) {
  if (!ds) return '<div class="dateblock tbd" aria-label="Date not set"><i>Date</i><b>TBD</b></div>';
  const d = pd(ds); return `<div class="dateblock" aria-label="${esc(fmtD(ds))}"><i>${d.toLocaleDateString('en-US', { month: 'short' })}${d.getFullYear() === new Date().getFullYear() ? '' : ' ’' + String(d.getFullYear()).slice(2)}</i><b>${d.getDate()}</b></div>`;
}
// One word for a wedding business, another for everyone else.
const kw = (wed, other) => ((S.settings.studio || {}).kind === 'other' ? other : wed);
/* People: everyone who can sign in, then the people on the team list who cannot. The same person listed both ways counts once
   (the login wins), so an owner an import brought in by name becomes that person's own as soon as they have a login. */
let PPL = null;
function peopleAll() {
  const me = typeof ME !== 'undefined' && ME ? ME : null, nm = t => t.name || String(t.email || '').split('@')[0] || 'Someone', low = s => String(s || '').trim().toLowerCase();
  const raw = (me && (me.people || me.team)) || [], key = raw.map(t => t.id + (t.name || '')).join() + '|' + (S.settings.team || []).map(t => t && t.id + (t.name || '') + (t.email || '')).join(); if (PPL && PPL.key === key) return PPL.v;
  const logins = raw.map(t => ({ id: t.id, name: nm(t), email: low(t.email), login: true, owner: !!(t.owner || t.role === 'owner') }));
  const crew = (S.settings.team || []).filter(t => t && t.name).map(t => { const same = logins.find(l => (t.id === 'tm1' && l.owner) || (low(t.email) && low(t.email) === l.email) || low(t.name) === low(l.name)); return { id: t.id, name: t.name, email: low(t.email), login: false, is: same ? same.id : '' }; });
  PPL = { key, v: { logins, crew } }; return PPL.v;
}
const peopleNow = () => { const a = peopleAll(); return a.logins.concat(a.crew.filter(c => !c.is)); };
// One id for one person: a team-list entry that is really a login answers to that login.
function personKey(id) { if (!id) return ''; const a = peopleAll(), c = a.crew.find(x => x.id === id); return c && c.is ? c.is : id; }
function personName(id) { if (!id) return ''; const a = peopleAll(), x = a.logins.find(t => t.id === id) || a.crew.find(t => t.id === id); return x ? x.name : 'Someone who left'; }
// A login whose role is kept to its own leads, and may not hand them to someone else. The server holds this line; the screen only stops offering it.
const ownOnly = () => !!(typeof ME !== 'undefined' && ME && ME.user && ME.user.access && ME.user.access.own), canReassign = () => !ownOnly() || ME.user.access.reassign !== false;
const meId = () => (typeof ME !== 'undefined' && ME && ME.user && ME.user.id) || '';
const isMe = id => !!id && !!meId() && personKey(id) === meId();
const ownerOf = p => (p.ownerId ? personName(p.ownerId) : '');
// Owner tools show once there is someone to choose between: a second login, a lead that has an owner, or a rule for new leads.
const ownersOn = () => peopleAll().logins.length > 1 || !!(S.settings.meta || {}).leadsTo || S.projects.some(p => p.ownerId);
const ownerChoices = () => { const me = meId(); return (me ? [['me', 'Mine']] : []).concat(peopleNow().filter(x => x.id !== me).map(x => [x.id, x.name]), [['none', 'No owner']]); };
const ownerHit = (id, f) => !f || (f === 'me' ? isMe(id) : f === 'none' ? !id : personKey(id) === f);
const taskMine = t => !t.who || !meId() || isMe(t.who);
const opts = (list, val) => list.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val ?? '') ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
const fld = (label, name, val = '', o = {}) => `<label class="field ${o.full ? 'full' : ''}"><span>${esc(label)}</span><input id="f-${esc(o.id || name)}" name="${esc(name)}" type="${o.type || 'text'}" value="${esc(val)}" ${o.req ? 'required' : ''} ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.attrs || ''}>${o.help ? `<small>${esc(o.help)}</small>` : ''}</label>`;
const sel = (label, name, list, val, o = {}) => `<label class="field ${o.full ? 'full' : ''}"><span>${esc(label)}</span><select id="f-${esc(o.id || name)}" name="${esc(name)}" ${o.attrs || ''}>${o.blank != null ? `<option value="">${esc(o.blank)}</option>` : ''}${opts(list, val)}</select>${o.help ? `<small>${esc(o.help)}</small>` : ''}</label>`;
const area = (label, name, val = '', o = {}) => `<label class="field ${o.full === false ? '' : 'full'}"><span>${esc(label)}</span><textarea id="f-${esc(o.id || name)}" name="${esc(name)}" ${o.req ? 'required' : ''} style="min-height:${o.h || 90}px" ${o.attrs || ''}>${esc(val)}</textarea>${o.help ? `<small>${esc(o.help)}</small>` : ''}</label>`;
const chk = (label, name, on, o = {}) => `<label class="check"><input type="checkbox" id="f-${esc(o.id || name)}" name="${esc(name)}" value="${esc(o.value || '1')}" ${on ? 'checked' : ''} ${o.attrs || ''}><span>${label}</span></label>`;
const foot = (label = 'Save', extra = '') => `<div class="modal-foot">${extra}<button type="button" class="btn" data-act="modal.close">Cancel</button><button class="btn primary">${esc(label)}</button></div>`;
/* Small drawings that give empty pages and Setup some character. Each is a glass panel with one bright line drawing on it.
   The colours come from the look (--i1, --i2, --i3 in app.css), so every look gets its own version. */
const ILLO = {
  board: '<rect x="14" y="20" width="26" height="56" rx="7"/><rect x="47" y="20" width="26" height="40" rx="7"/><rect x="80" y="20" width="26" height="26" rx="7"/><path class="il" d="M21 32h12M21 41h8M54 32h12M54 41h8M87 32h12"/>',
  mail: '<rect x="18" y="24" width="84" height="52" rx="10"/><path class="il" d="M26 34l34 24 34-24"/><circle class="id" cx="96" cy="26" r="7"/>',
  chat: '<rect x="14" y="18" width="62" height="38" rx="12"/><rect x="46" y="46" width="60" height="34" rx="12"/><path class="il" d="M26 32h34M26 42h20M58 60h34M58 69h18"/>',
  cal: '<rect x="20" y="20" width="80" height="60" rx="10"/><path class="il" d="M20 36h80M38 14v12M82 14v12"/><circle class="id" cx="44" cy="52" r="4"/><circle class="id" cx="60" cy="52" r="4"/><circle class="id" cx="76" cy="66" r="4"/>',
  check: '<rect x="22" y="16" width="76" height="66" rx="10"/><path class="il" d="M34 34l6 6 10-11M34 58l6 6 10-11M60 37h26M60 61h20"/>',
  money: '<rect x="16" y="26" width="88" height="50" rx="10"/><circle class="il" cx="60" cy="51" r="13"/><path class="il" d="M60 43v16M55 47c0-5 10-5 10 0s-10 3-10 8 10 5 10 0"/>',
  doc: '<rect x="28" y="12" width="64" height="74" rx="9"/><path class="il" d="M40 30h40M40 42h40M40 54h24M42 72c6-8 10 4 16-2s8-4 14 0"/>',
  people: '<rect x="14" y="18" width="92" height="62" rx="12"/><circle class="il" cx="46" cy="42" r="9"/><path class="il" d="M28 68c2-11 10-15 18-15s16 4 18 15"/><circle class="il" cx="78" cy="44" r="7"/><path class="il" d="M70 60c6-3 18-2 22 8"/>',
  chart: '<rect x="16" y="16" width="88" height="64" rx="10"/><path class="il" d="M30 64l16-16 12 9 24-25"/><circle class="id" cx="82" cy="32" r="5"/>',
  flow: '<rect x="12" y="34" width="28" height="28" rx="8"/><rect x="46" y="12" width="28" height="28" rx="8"/><rect x="46" y="56" width="28" height="28" rx="8"/><rect x="80" y="34" width="28" height="28" rx="8"/><path class="il" d="M40 44l6-12M40 52l6 12M74 26l6 14M74 70l6-14"/>',
  brush: '<rect x="18" y="18" width="84" height="60" rx="12"/><circle class="id" cx="40" cy="40" r="7"/><circle class="il" cx="62" cy="36" r="7"/><circle class="il" cx="82" cy="46" r="7"/><path class="il" d="M32 64h56"/>',
  plug: '<rect x="18" y="20" width="36" height="56" rx="10"/><rect x="66" y="20" width="36" height="56" rx="10"/><path class="il" d="M54 40h12M54 56h12"/><circle class="id" cx="36" cy="48" r="5"/><circle class="id" cx="84" cy="48" r="5"/>',
  gear: '<rect x="18" y="16" width="84" height="64" rx="12"/><path class="il" d="M32 34h56M32 48h56M32 62h56"/><circle class="id" cx="48" cy="34" r="5"/><circle class="id" cx="74" cy="48" r="5"/><circle class="id" cx="42" cy="62" r="5"/>',
  pulse: '<rect x="16" y="20" width="88" height="56" rx="12"/><path class="il" d="M26 50h16l8-16 12 30 9-20 5 6h18"/>',
  spark: '<rect x="24" y="16" width="72" height="64" rx="14"/><path class="il" d="M60 30v36M42 48h36M48 36l24 24M72 36L48 60"/>'
};
// One shared colour run for every drawing's lines, taken from the look's three colours.
if (typeof document !== 'undefined' && !document.getElementById('illo-run')) document.addEventListener('DOMContentLoaded', () => { if (!document.getElementById('illo-run')) document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="illo-run" gradientUnits="userSpaceOnUse" x1="10" y1="0" x2="110" y2="96"><stop offset="0" style="stop-color:var(--i1,var(--accent))"/><stop offset=".5" style="stop-color:var(--i2,var(--accent))"/><stop offset="1" style="stop-color:var(--i3,var(--accent))"/></linearGradient></defs></svg>'); });
const illo = (kind, size) => `<svg class="illo" viewBox="0 0 120 96" width="${size || 120}" height="${Math.round((size || 120) * 0.8)}" aria-hidden="true">${ILLO[kind] || ILLO.spark}</svg>`;
const ILLO_FOR = { dashboard: 'chart', tasks: 'check', pipeline: 'board', leads: 'board', contacts: 'people', documents: 'doc', 'client-view': 'people', calendar: 'cal', scheduler: 'cal', inbox: 'mail', texts: 'chat', teamfiles: 'people', list: 'mail', invoices: 'money', expenses: 'money', reports: 'chart', hub: 'people', forms: 'doc', workflows: 'flow', templates: 'doc', customize: 'brush', connections: 'plug', 'studio-settings': 'gear', status: 'pulse' };
const ILLO_TAB = { emails: 'mail', texts: 'chat', files: 'doc', day: 'cal', deliverables: 'check', tasks: 'check' };
// An empty spot on a page: a small drawing, a title, one line. The drawing follows the page unless one is named.
const empty = (title, text, kind) => `<div class="empty">${illo(kind || (V.route === 'project' ? ILLO_TAB[V.tab] : ILLO_FOR[V.route]) || 'spark', 96)}<b>${esc(title)}</b>${esc(text || '')}</div>`;
const projLink = p => p ? `<a href="#project-${p.id}" data-act="go" data-to="project-${p.id}">${esc(projLabel(p))}</a>` : '<span class="muted">No project</span>';
function formVals(f) {
  const out = {}; const fd = new FormData(f);
  for (const [k, v] of fd.entries()) { if (k.endsWith('[]')) (out[k.slice(0, -2)] = out[k.slice(0, -2)] || []).push(v); else out[k] = typeof v === 'string' ? v.trim() : v; }
  return out;
}

/* ---------- toast + modal ---------- */
/* A win: a lead just became a client. The best moment in the owner's week gets more than a grey toast: the stage, the name and
   the amount, which counts up, and the card on the board lights for a moment. With reduced motion it simply appears. */
function win(p, label, amount, more = {}) {
  if (typeof document === 'undefined') return; const amt = Math.round(amount || projMoney(p).count || p.estValue || 0), calm = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
  const t = document.createElement('div'); t.className = 'win'; t.setAttribute('role', 'status');
  const k = document.createElement('span'); k.className = 'win-k'; k.textContent = label || stage(p.stage).name; const n = document.createElement('b'); n.className = 'win-n'; n.textContent = coupleName(contactOf(p)); t.append(k, n);
  if (amt > 0) { const v = document.createElement('span'); v.className = 'win-v'; v.textContent = money(calm ? amt : 0); t.appendChild(v);
    if (!calm) { const t0 = performance.now(), run = now => { const f = Math.min(1, (now - t0) / 900), e = 1 - Math.pow(1 - f, 3); v.textContent = money(Math.round(amt * e)); if (f < 1 && t.isConnected) requestAnimationFrame(run); }; requestAnimationFrame(run); } }
  // Closed and passed on to another pipeline: say where they went, with a way to go there and a way back.
  if (more.undo) { const pl = (S.settings.pipelines || []).find(x => x.id === more.to), r = document.createElement('div'); r.className = 'win-go'; if (pl) { const s = document.createElement('span'); s.textContent = `Also in ${pl.name} now: ${stage(p.stage).name}`; r.appendChild(s); }
    const add = (text, run) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.addEventListener('click', () => { t.remove(); run(); }); r.appendChild(b); }; if (pl) add('View', () => { S.settings.meta.pipe = pl.id; save(); go('pipeline'); }); add('Undo', more.undo); t.appendChild(r); }
  $('#toasts').appendChild(t); setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, more.undo ? 9000 : 4200);
  setTimeout(() => { const c = document.querySelector('.kcard[data-id="' + p.id + '"]'); if (c) { c.classList.add('just-won'); setTimeout(() => c.classList.remove('just-won'), 1800); } }, 60);
}
// An old "that did not work" must not sit beside good news: anything that works clears it.
const clearBad = () => document.querySelectorAll('#toasts .toast.bad').forEach(x => x.remove());
function toast(text, tone = '') { clearBad(); const t = document.createElement('div'); t.className = 'toast ' + tone; t.textContent = text; t.setAttribute('role', 'status'); $('#toasts').appendChild(t); setTimeout(() => t.remove(), tone === 'bad' ? 7000 : 3200); }
/* Leaving a window by accident. LEAVE_W.typed: something was typed that is not saved. LEAVE_W.down and LEAVE_W.up: where the mouse was pressed and let go, so
   highlighting text and letting go outside the window is never taken for a click outside it. */
const LEAVE_W = { typed: false, title: '', saving: false, down: null, up: null };
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', e => { LEAVE_W.down = e.target; LEAVE_W.up = null; }, true); document.addEventListener('pointerup', e => { LEAVE_W.up = e.target; }, true);
  document.addEventListener('input', e => { const t = e.target; if (t && t.closest && t.closest('#modal-root form') && (t.isContentEditable || t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.name && !/^(checkbox|radio|range|color|file|search|hidden)$/.test(t.type)))) LEAVE_W.typed = true; }, true);
}
// A click outside, Escape and the Back button come here. The Close button and a finished save use closeModal. True when the window closed.
function modalLeave() {
  const r = $('#modal-root'); if (!r || !r.classList.contains('open')) return true; if (document.getElementById('modal-ask')) { ACT['modal.keep'](); return false; }
  if (!LEAVE_W.typed || (typeof drHolds === 'function' && drHolds())) { closeModal(); return true; }
  LEAVE_W.at = document.activeElement; const a = document.createElement('div'); a.id = 'modal-ask'; a.setAttribute('role', 'alertdialog'); a.setAttribute('aria-modal', 'true'); a.setAttribute('aria-labelledby', 'modal-ask-t');
  a.innerHTML = '<div class="ask-box"><h3 id="modal-ask-t">Keep editing?</h3><p>What you typed here is not saved.</p><div class="row"><button type="button" class="btn" data-act="modal.drop">Discard</button><button type="button" class="btn primary" data-act="modal.keep">Keep editing</button></div></div>';
  r.appendChild(a); a.querySelector('.primary').focus({ preventScroll: true }); return false;
}
ACT['modal.keep'] = () => { const a = document.getElementById('modal-ask'); if (a) a.remove(); if (LEAVE_W.at && LEAVE_W.at.isConnected) try { LEAVE_W.at.focus({ preventScroll: true }); } catch (e) { /* it can be pressed */ } };
ACT['modal.drop'] = () => { LEAVE_W.typed = false; closeModal(); };
function openModal(title, body, o = {}) {
  const r = $('#modal-root'), fresh = !r.classList.contains('open'); if (fresh || LEAVE_W.saving || LEAVE_W.title !== title) LEAVE_W.typed = false; LEAVE_W.title = title;   // a window eases in when it opens, not each time it redraws
  r.innerHTML = `<div class="modal ${o.full ? 'full' : o.wide ? 'wide' : ''}${fresh ? ' fresh' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><h2>${esc(title)}</h2>${o.full ? ELEVATE_LOGO : ''}<button class="btn ghost sm" data-act="modal.close">Close</button></div><div class="modal-body">${body}</div></div>`;
  r.classList.add('open'); r.scrollTop = 0; if (fresh) backGuard();
  if (typeof applyWords === 'function') applyWords(r);
  const f = r.querySelector('input:not([type=hidden]):not([type=checkbox]),textarea,select'); if (f && !o.noFocus) try { f.focus({ preventScroll: true }); } catch (e) { }
}
function closeModal() { const r = $('#modal-root'); r.classList.remove('open'); r.innerHTML = ''; LEAVE_W.typed = false; }
ACT['modal.close'] = closeModal;
/* The Back button closes an open window before it leaves the page, the way an app on a phone does. Opening a window adds one step to the
   browser's history (marked, same address); Back takes that step and the window closes. Closed another way, the spare step is skipped. */
const BG = { on: !!(history.state && history.state.win), hash: location.hash };
function backGuard() { try { if (!(history.state && history.state.win)) history.pushState({ win: 1 }, '', location.href); BG.on = true; BG.hash = location.hash; } catch (e) { /* Back works as before */ } }
window.addEventListener('popstate', () => {
  const on = !!(history.state && history.state.win), was = BG.on, same = location.hash === BG.hash; BG.on = on; BG.hash = location.hash; if (!was || on || !same) return;
  if ($('#modal-root') && $('#modal-root').classList.contains('open')) { if (!modalLeave()) backGuard(); } else history.back();
});
/* A small "More" menu for the things a page needs now and then. Each row is a button or a line: [label, act, data as text, what it does]. */
const moreMenu = (id, rows, label = 'More') => { const l = rows.filter(Boolean); return l.length ? `<details class="mnu" id="${id}"><summary class="btn">${esc(label)}<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></summary><div class="mnu-list">${l.map(([t, act, data, say, bid]) => `<button type="button" data-act="${act}" ${data || ''}${bid ? ` id="${bid}"` : ''}><span>${esc(t)}</span>${say ? `<small>${esc(say)}</small>` : ''}</button>`).join('')}</div></details>` : ''; };
document.addEventListener('click', e => { document.querySelectorAll('details.mnu[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('.mnu-list button')) d.open = false; }); });
// The list opens under its button and is nudged back in where it would run off the screen.
document.addEventListener('toggle', e => { const d = e.target; if (!d.matches || !d.matches('details.mnu') || !d.open) return; const l = d.querySelector('.mnu-list'); l.style.transform = ''; const r = l.getBoundingClientRect(), x = r.left < 10 ? 10 - r.left : r.right > innerWidth - 10 ? innerWidth - 10 - r.right : 0; if (x) l.style.transform = `translateX(${Math.round(x)}px)`; }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('details.mnu[open]').forEach(d => { d.open = false; d.querySelector('summary').focus(); }); });
function confirmModal(title, text, act, data = {}, label = 'Confirm') {
  if (UNDO_ASKED.has(act) && typeof ACT[act] === 'function') return undoable('undo.del', null, () => ACT[act](data));   // removed at once, with Undo, instead of a question
  const d = Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');
  openModal(title, `<p>${esc(text)}</p><div class="modal-foot"><button class="btn" data-act="modal.close">Cancel</button><button class="btn primary" data-act="${act}" ${d}>${esc(label)}</button></div>`, { noFocus: true });
}
function showCopyModal(filename, data) {
  openModal(filename, `<p class="small muted" style="margin-bottom:8px">Saving files is not available in this view. Copy the contents instead.</p><textarea class="inp" id="copy-area" style="min-height:260px;font:12px/1.4 ui-monospace,monospace" readonly>${esc(data)}</textarea><div class="modal-foot"><button class="btn primary" data-act="copy" data-from="copy-area">Copy</button></div>`, { wide: true, noFocus: true });
}
document.addEventListener('input', e => { if (e.target.id !== 'do-find') return; const q = e.target.value.trim().toLowerCase(), box = e.target.parentNode.querySelector('.do-list'); if (box) box.innerHTML = doRows(q, box.dataset.kind); });
document.addEventListener('focusin', e => { if (e.target.id === 'ds-link') e.target.select(); });
ACT.copy = d => { const el = d.from ? document.getElementById(d.from) : null; const text = el ? (el.value ?? el.textContent) : d.text; try { navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Copy was blocked. Select the text and copy it by hand.', 'bad')); } catch (e) { toast('Copy was blocked. Select the text and copy it by hand.', 'bad'); } };

/* ---------- routing ---------- */
function parseHash() {
  const h = (location.hash || '').replace(/^#/, '');
  if (h.startsWith('project-') && proj(h.slice(8))) return { route: 'project', id: h.slice(8) };
  if (/^call-[a-z0-9]{6,40}$/.test(h)) return { route: 'call', id: h.slice(5) };
  if (/^teamfiles-w[a-z0-9]{6,40}$/.test(h)) return { route: 'teamfiles', id: h.slice(10) };
  const first = !h && S && S.settings && (S.settings.custom || {}).start;   // the studio can choose which page opens first
  return { route: ROUTES.includes(h) && h !== 'project' && h !== 'call' ? h : (ROUTES.includes(first) ? first : 'dashboard'), id: null };
}
// A page outside this person's role (a role the owner made in Settings, Team) opens Home instead.
const roleStops = to => typeof roleBlocks === 'function' && (to === 'store' ? roleBlocks('money') : roleBlocks(sectionOf(to.startsWith('project-') ? 'project' : /^call-/.test(to) ? 'call' : to.replace(/^teamfiles-.*/, 'teamfiles'))[0]));
/* ---------- back to where you were ----------
   A lead's page and a call's page can be opened from anywhere, so their back link goes to the page they were opened from, at the spot it was
   scrolled to. WAY.from: page -> the page it was opened from. WAY.pos: page -> how far it was scrolled. Page names only; this tab only. */
const WAY = { from: {}, pos: {} };
try { const w = JSON.parse(sessionStorage.getItem('way') || 'null'); if (w && w.from && w.pos) Object.assign(WAY, { from: w.from, pos: w.pos }); } catch (e) { /* private window */ }
const hereIs = () => (V.id && ['project', 'call', 'teamfiles'].includes(V.route) ? V.route + '-' + V.id : V.route);
const wayPage = to => /^(project|call)-/.test(to);
// Called just before the page changes. `o.keep`: going back, or closing an editor, so where the next page was opened from stays as it was.
function wayLeave(to, o = {}) {
  const at = hereIs(), c = $('#content'); if (!V.route || at === to) return;
  if (c) WAY.pos[at] = { top: c.scrollTop, wide: wideKeep(c) };
  if (wayPage(to) && !o.keep) {
    let from = at; const cf = V.cameFrom && V.cameFrom.to;
    if (o.walk) from = WAY.from[at];   // Previous and Next: still the same list
    else if (['proposal-edit', 'form-edit', 'client-view'].includes(at) && cf === to) from = null;   // an editor opened from this very page
    else if (at === 'proposal-edit') from = cf || null;
    for (let x = from, n = 0; x && n < 50; x = WAY.from[x], n++) if (x === to) from = null;   // already on the way here: no going round in circles
    if (from) WAY.from[to] = from;
  }
  try { sessionStorage.setItem('way', JSON.stringify(WAY)); } catch (e) { /* works until the page is reloaded */ }
}
function wayScroll(to) { const p = WAY.pos[to], c = $('#content'); if (!p || !c) return; wideBack(c, p.wide || []); c.scrollTop = p.top || 0; }
function wayName(to) {
  if (to.startsWith('project-')) return projLabel(proj(to.slice(8))); if (to.startsWith('call-')) return 'Call'; if (to.startsWith('teamfiles-')) return 'Team files';
  const own = { 'form-edit': 'Form', 'workflow-edit': 'Workflow', autolog: 'What Elevate did' }[to]; if (own) return own;
  for (const s of (typeof navNow === 'function' ? navNow(true) : NAV)) { const x = s[2].find(y => y[0] === to); if (x) return to === (NAV.find(g => g[0] === s[0]) || s)[2][0][0] ? s[1] : x[1]; }
  return 'Back';
}
// The back link itself. `other` is where it goes when the page was opened from a link or an email.
function wayBack(other) { let to = WAY.from[hereIs()]; if (!to || roleStops(to) || (to.startsWith('project-') && !proj(to.slice(8)))) to = other; return `<a href="#${esc(to)}" data-act="way.back" data-to="${esc(to)}" class="back" id="way-back">‹ ${esc(wayName(to))}</a>`; }
ACT['way.back'] = d => { if (d.to.startsWith('project-')) V.tabNext = (V.tabMem || {})[d.to.slice(8)] || null; go(d.to, { keep: true }); wayScroll(d.to); };
function go(to, opt) {
  if (roleStops(to)) to = 'dashboard';
  if (V.route === 'project' && V.id) (V.tabMem = V.tabMem || {})[V.id] = V.tab;   // so the Back button returns to the tab that was open
  wayLeave(to, { keep: !!(opt && (opt.keep || opt.replace)), walk: !!(opt && opt.walk) });
  if ((to === 'form-edit' || to === 'proposal-edit' || to === 'client-view') && V.route !== to && !(opt && opt.keep)) V.cameFrom = { to: V.route === 'project' ? 'project-' + V.id : V.route, tab: V.tab };
  document.body.classList.remove('tools-open');
  const prev = V.route + '|' + V.id;
  if (typeof czReveal === 'function') czReveal(to);   // a page that was switched off comes back the first time it is opened
  if (to.startsWith('project-')) { V.route = 'project'; V.id = to.slice(8); } else if (/^call-[a-z0-9]{6,40}$/.test(to)) { V.route = 'call'; V.id = to.slice(5); } else if (/^teamfiles-w[a-z0-9]{6,40}$/.test(to)) { V.route = 'teamfiles'; V.id = to.slice(10); } else { V.route = to; V.id = null; }
  V.mode = V.route === 'client-view' ? 'client' : 'studio';
  if (prev !== V.route + '|' + V.id && V.route === 'project') V.tab = V.tabNext || 'overview';
  if (prev !== V.route + '|' + V.id) V.homeIn = true;   // the Home page plays its opening once each time it is opened
  V.tabNext = null;
  try { if (location.hash !== '#' + to) { if (opt && opt.replace && history.replaceState) history.replaceState(null, '', '#' + to); else location.hash = to; } } catch (e) { }
  render();
}
// Leaving an editor or a preview: back to the page it was opened from, and the editor does not stay in the Back history.
function goBackOr(fallback, tab) { const f = V.cameFrom; V.cameFrom = null; if (f && f.to && !['form-edit', 'proposal-edit', 'client-view'].includes(f.to)) { V.tabNext = f.tab || null; go(f.to, { replace: true }); if (f.tab && V.route === 'project') { V.tab = tabKey(f.tab); render(); } return; } if (tab) V.tabNext = tab; go(fallback, { replace: true }); }
ACT.go = d => { if ($('#modal-root').classList.contains('open')) closeModal();   // a link inside a window goes to its page, so the window steps out of the way
  const t = d.tab && tabKey(d.tab); if (t) V.tabNext = t; go(d.to, d.walk ? { walk: true } : undefined); if (t) { V.tab = t; render(); } };
ACT.tab = d => { V.tab = tabKey(d.tab); render(); };
window.addEventListener('hashchange', () => { const r = parseHash(); if (roleStops(r.route)) return go('dashboard'); if (r.route !== V.route || r.id !== V.id) { if ($('#modal-root').classList.contains('open')) closeModal(); const to = r.id ? r.route + '-' + r.id : r.route; wayLeave(to, { keep: !!WAY.from[to] }); V.route = r.route; V.id = r.id; V.mode = r.route === 'client-view' ? 'client' : 'studio'; if (r.route === 'project') V.tab = (V.tabMem || {})[r.id] || 'overview'; render(); wayScroll(to); } });

/* ---------- shell ---------- */
function navCounts() {
  const td = today();
  return {
    texts: (S.texts || []).filter(t => t.ch !== 'ig' && (t.status === 'draft' || (t.dir === 'in' && !t.read))).length,
    inbox: S.messages.filter(m => (m.dir === 'in' && !m.read) || m.status === 'queued').length,
    tasks: S.tasks.filter(t => !t.done && !t.hidden && t.due && t.due <= td && taskMine(t)).length,
    pipeline: activeProjects().filter(p => isNewStage(p) && !p.firstResponseAt).length
  };
}
// The logo is type, not a picture, so each theme can draw it its own way.
const ELEVATE_LOGO = '<div class="logo" role="img" aria-label="Elevate, by Peyton Helm"><span class="logo-word" aria-hidden="true">Elevate</span><span class="logo-by" aria-hidden="true">by Peyton Helm</span></div>';
/* ---------- phones ----------
   A phone shows five sections in the bottom bar and a "More" button for the rest. These pieces are hidden on a computer
   (the "phone" block at the end of app.css), so the desktop layout does not change. */
ICON.clients = '<circle cx="12" cy="8.2" r="3.9"/><path d="M4.5 20c.8-4 3.700-6.200 7.500-6.200s6.700 2.200 7.500 6.200"/>';
ICON.more = '<circle cx="5.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18.5" cy="12" r="1.6"/>';
function navMore(list, sec, counts) {
  const rest = list.slice(5); if (!rest.length) return ''; const here = rest.some(s => s[0] === sec[0]), n = rest.reduce((t, s) => t + s[2].reduce((u, x) => u + (counts[x[0]] || 0), 0), 0);
  return `<a href="#more" class="nav-more ${here ? 'on' : ''}" data-act="nav.more" ${here ? 'aria-current="page"' : ''}>${icon('more')}<span>More</span>${n ? `<span class="count">${n}</span>` : ''}</a>`;
}
ACT['nav.more'] = (d, el, e) => { if (e) e.preventDefault(); const rest = (typeof navNow === 'function' ? navNow() : NAV).slice(5);
  openModal('More', `<div class="more-list">${rest.map(([k, l, items]) => `<div class="more-sec"><span class="more-ic">${icon(k)}</span><b>${esc(l)}</b></div>${items.map(x => `<a class="more-row" href="#${x[0]}" data-act="nav.pick" data-to="${x[0]}"><span>${esc(x[1])}</span><span aria-hidden="true">›</span></a>`).join('')}`).join('')}<div class="more-sec"><span class="more-ic">${HELP_ICON}</span><b>Help and community</b></div>${outTo(HELP_URL, 'more-row', '<span>Ask the support chat</span><span aria-hidden="true">›</span>')}${HOSTED ? '<button class="more-row" data-act="help.report"><span>Report a problem</span><span aria-hidden="true">›</span></button>' : ''}${clubOn() ? outTo(CLUB_URL, 'more-row', '<span>' + CLUB + ' (free)</span><span aria-hidden="true">›</span>', 'data-act="club.go"') : ''}${referOn() ? '<a class="more-row" href="#refer" data-act="nav.pick" data-to="refer" id="more-refer"><span>Refer friends</span><span aria-hidden="true">›</span></a>' : ''}<button class="more-row" data-act="help.tour"><span>Tutorials</span><span aria-hidden="true">›</span></button><div class="more-sec"></div><button class="more-row" data-act="pg.go"><span>Edit this page</span><span aria-hidden="true">›</span></button>${HOSTED && typeof ACT['biz.menu'] === 'function' ? '<button class="more-row" data-act="biz.menu"><span>Switch business</span><span aria-hidden="true">›</span></button>' : ''}${HOSTED ? '<button class="more-row" data-act="h.logout"><span>Log out</span><span aria-hidden="true">›</span></button>' : ''}</div>${HOSTED ? legalLinks() : ''}`); };
ACT['nav.pick'] = (d, el, e) => { if (e) e.preventDefault(); closeModal(); go(d.to); };
ACT['nav.fold'] = () => { V.navMore = !V.navMore; const b = document.querySelector('.nav-fold'), x = document.getElementById('nav-extra'); if (b && x) { const on = !x.classList.contains('open'); V.navMore = on; x.classList.toggle('open', on); b.classList.toggle('open', on); b.setAttribute('aria-expanded', on); } };
ACT['nav.all'] = () => { S.settings.custom = S.settings.custom || {}; S.settings.custom.simple = false; toastUndo('Every section now shows in the menu.', () => { S.settings.custom.simple = true; commit(); }); commit(); };
ACT['sub.more'] = d => { V.tabMore = V.tabMore === d.sec ? '' : d.sec; render(); };
// On a phone, long lists of choices stay folded until asked for: a card's extra rows (data-more) and a page's filters.
ACT['ui.more'] = (d, el) => { const box = el.closest('[data-more]'); if (box) { const open = box.classList.toggle('open'); el.textContent = open ? 'Show less' : el.dataset.label; } };
ACT['ui.tools'] = (d, el) => { const open = document.body.classList.toggle('tools-open'); el.textContent = open ? 'Hide filters' : (d.label || 'Filters'); if (V.route === 'pipeline') render(); };
/* ---------- Help, and the free community ----------
   Two links that are on every page: Help (the support chat, the tutorials, reporting a problem) and Peyton's free group for wedding pros.
   They are plain links to other websites. Nothing about the studio is sent along. The owner can take the community off under Customize, Menu. */
const HELP_URL = 'https://support.elevatecrm.co', CLUB_URL = 'https://www.skool.com/weddingprocollective', CLUB = 'Wedding Pro Collective';
const isBoss = () => !HOSTED || typeof ME === 'undefined' || !ME || !ME.user || ME.user.role === 'owner';
const clubOn = () => isBoss() && !((S.settings.custom || {}).noClub);
const outTo = (url, cls, body, more = '') => `<a class="${cls}" href="${url}" target="_blank" rel="noopener" data-out ${more}>${body}</a>`;
const CLUB_ICON = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8.5" r="3.2"/><path d="M3 19c.5-3.4 2.8-5.2 6-5.2s5.5 1.8 6 5.2"/><path d="M15.5 5.6a3 3 0 0 1 0 5.700M17.5 14.2c2 .6 3.2 2.3 3.5 4.8"/></svg>';
const HELP_ICON = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1.1.8-1.1 1.6v.3"/><path d="M12 16.8h.01"/></svg>';
// What the group is for, in Peyton's own voice (the first-run screen).
const clubPerks = () => `<ul class="club-list"><li><b>Free training</b> on marketing, pricing, sales and ads for wedding photographers and filmmakers.</li><li><b>Ask anything</b> about your wedding business and get answers from me and other wedding pros.</li><li><b>Help with Elevate</b> from me, the person who built it.</li></ul>`;
// Elevate's own legal pages. Never shown to clients: a studio's pages carry the studio's own policy.
const legalLinks = () => `<p class="legal small muted">${outTo('https://elevatecrm.co/terms', '', 'Terms')} ${outTo('https://elevatecrm.co/privacy', '', 'Privacy')}</p>`;
const BUG_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4.500M5 5c4-2.500 7 2.500 14 0v9c-7 2.500-10-2.500-14 0"/></svg>';
const betaFoot = () => (HOSTED ? `<button type="button" class="beta-foot" data-act="help.report" id="beta-foot" title="Report a problem"><b>Beta</b><span>Report a problem</span></button>` : '');
const REFER_ICON = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11h16v8.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5zM3 7.5h18V11H3zM12 7.5V21M12 7.5C9 7.5 7 6.3 7 4.7 7 3.600 7.800 3 8.7 3 10.5 3 12 5 12 7.5zm0 0c3 0 5-1.200 5-2.800C17 3.600 16.200 3 15.3 3 13.5 3 12 5 12 7.5z"/></svg>';
// The owner's own referral link (refer.js). Nobody else on the team sees it.
const referOn = () => typeof rfMine === 'function' && rfMine();
const topLinks = () => `<button type="button" class="top-b" data-act="help.menu" id="help-btn" aria-haspopup="dialog" title="Help">${HELP_ICON}<span>Help</span></button>${referOn() ? `<button type="button" class="top-b" data-act="go" data-to="refer" id="refer-btn" title="Refer friends">${REFER_ICON}<span>Refer friends</span></button>` : ''}${clubOn() ? outTo(CLUB_URL, 'top-b club', CLUB_ICON + '<span>Free community</span>', `id="club-btn" data-act="club.go" title="${CLUB}"`) : ''}`;
// The link opens by itself. This only remembers that it was pressed, so Home stops asking.
ACT['club.go'] = () => { const m = S.settings.meta; if (m.club) return; m.club = 'joined'; save(); const c = document.getElementById('home-club'); if (c) c.remove(); };
ACT['club.open'] = () => { window.open(CLUB_URL, '_blank', 'noopener'); ACT['club.go'](); };
ACT['club.hide'] = () => { S.settings.meta.club = 'no'; toast('Hidden. It is still at the top of every page.'); commit(); };
CHG['cz.club'] = on => { const c = (S.settings.custom = S.settings.custom || {}); if (on) delete c.noClub; else c.noClub = true; commit(); };
// On a phone the card sits above the greeting, so it is seen without scrolling. On a computer it sits right under it.
const clubFits = () => S.settings.studio.kind !== 'other';   // the first-run screen and the Home card are for wedding businesses; the link at the top is for everyone
const homeClub = top => (clubOn() && clubFits() && !S.settings.meta.club && !!top === (typeof innerWidth === 'number' && innerWidth <= 700) ? `<section class="club-card" id="home-club" aria-label="${CLUB}"><span class="club-ic">${CLUB_ICON}</span><div class="grow"><b>Join the free ${CLUB}</b><span>Free wedding business and marketing training, a community to ask anything, and help with Elevate from Peyton.</span></div>${outTo(CLUB_URL, 'btn primary', 'Join free', 'data-act="club.go"')}<button type="button" class="btn ghost" data-act="club.hide">Hide</button></section>` : '');
ACT['help.menu'] = () => { const row = (t, s) => `<span class="grow"><b>${t}</b><small>${s}</small></span><span aria-hidden="true">›</span>`;
  openModal('Help', `<div class="help-menu" data-nowords>${outTo(HELP_URL, 'help-row top', row('Ask the support chat', 'Type your question and get the steps, any time of day.'), 'id="help-chat"')}${HOSTED ? `<button type="button" class="help-row" data-act="help.report" id="help-report">${row('Report a problem', 'Elevate is in beta. Tell us what broke, without leaving this page.')}</button>` : ''}<button type="button" class="help-row" data-act="walk.help" id="help-walk">${row('Follow one client', 'See how it works with a made-up client. About two minutes.')}</button><button type="button" class="help-row" data-act="help.tour">${row('Watch the tutorials', 'Short videos with the steps written out.')}</button>${clubOn() ? outTo(CLUB_URL, 'help-row', row('Ask in ' + CLUB, 'Peyton\'s free group for wedding pros. Ask about Elevate or your business.'), 'data-act="club.go"') : ''}</div>${HOSTED ? legalLinks() : ''}`, { noFocus: true }); };
// Boxes that scroll sideways (the pipeline, wide tables) stay where they were when a page is drawn again.
const SIDEWAYS = '.kanban,.tblwrap,.pboard,.igboard,.tabs';
function wideKeep(c) { return [...c.querySelectorAll(SIDEWAYS)].map((e, i) => [i, e.scrollLeft, e.className]).filter(x => x[1] > 0); }
function wideBack(c, l) { if (!l.length) return; const now = [...c.querySelectorAll(SIDEWAYS)]; l.forEach(([i, x, k]) => { const e = now[i]; if (e && e.className === k) e.scrollLeft = x; }); }
function renderShell() {
  $('#app').innerHTML = `
  <aside class="rail" id="rail"><div class="brand" id="brand"></div>
    <nav class="nav" id="nav" aria-label="Main"></nav><div class="rail-foot" id="rail-foot"></div><button type="button" class="rail-fold" id="rail-fold" data-act="rail.fold"></button></aside>
  <div class="main"><div id="banners"></div>
    <div class="topbar"><div class="search"><input id="search" type="search" placeholder="Search, or type what you want to do" autocomplete="off" aria-label="Search everything, or type a command" title="Search or jump anywhere"><div id="search-pop" class="search-pop hide"></div></div><div class="top-links" id="top-links"></div>
      <button class="btn primary" data-act="quick.open" id="quick-btn" aria-haspopup="dialog"><span aria-hidden="true">+</span> New</button></div>
    <main class="content" id="content"></main></div>`;
}
/* The main menu folds down to its icons. The website, gallery and document builders open with it folded, to give the page the room; what was
   chosen there and everywhere else is remembered on this device. */
const BUILDERS = ['website', 'gallery-design', 'doc-design'], railGet = k => { try { return localStorage.getItem(k); } catch (e) { return ''; } }, railMin = () => (BUILDERS.includes(V.route) ? railGet('rail-builder') !== 'open' : railGet('rail') === 'min');
function railDraw() { const b = BUILDERS.includes(V.route), min = railMin(), x = document.getElementById('rail-fold'); document.body.classList.toggle('in-builder', b); document.body.classList.toggle('rail-min', min); if (x) { x.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${min ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'}"/></svg><span>Fold menu</span>`; x.setAttribute('aria-expanded', String(!min)); x.title = min ? 'Open the menu' : 'Fold the menu'; x.setAttribute('aria-label', x.title); } document.querySelectorAll('#nav a, #nav .nav-fold').forEach(a => { const s = a.querySelector('span'); if (min && s) a.title = s.textContent; else a.removeAttribute('title'); }); }
ACT['rail.fold'] = () => { const b = BUILDERS.includes(V.route), min = railMin(); try { localStorage.setItem(b ? 'rail-builder' : 'rail', min ? 'open' : 'min'); } catch (e) { /* not kept in a private window */ } railDraw(); window.dispatchEvent(new Event('resize')); };
let lastKey = '';
function render() {
  applyLook(S.settings && S.settings.studio && S.settings.studio.look);
  if (typeof ensureStages === 'function' && S.settings && S.settings.stages && ensureStages()) save();
  if (typeof ensureTypes === 'function' && S.settings && S.settings.sessionTypes && ensureTypes()) save();
  if (typeof ensureTitles === 'function' && ensureTitles()) save();
  if (typeof ensureFullNames === 'function' && S.settings && ensureFullNames()) save();
  if (typeof ensureKindPages === 'function' && S.settings && ensureKindPages()) save();
  const c = $('#content'); if (!c) return;
  const key = [V.route, V.id, V.tab, V.mode].join('|'); const key0 = key === lastKey, keep = key0 ? c.scrollTop : 0; lastKey = key;
  // The form builder's settings panel scrolls by itself. A redraw keeps it where it was, so changing a setting does not jump to the top.
  const wide0 = key0 ? wideKeep(c) : [], side0 = V.route === 'form-edit' ? document.querySelector('.fbx .fb-side') : null, sideKeep = side0 && typeof FBX !== 'undefined' ? [FBX.tab || '', side0.scrollTop, FBX.view + (FBX.mode || ''), (document.querySelector('.fbt-body') || {}).scrollTop, (document.querySelector('.fbt-left') || {}).scrollTop] : null;
  const counts = navCounts();
  { const br = (S.settings.custom || {}).brand || {}, name = S.settings.studio.name || 'Your studio', box = $('#brand');   // the Elevate logo, drawn by the theme (app.css, "the logo"), then the studio this is
    // On a hosted CRM the name is a button: one login can hold several businesses, each with its own leads, pipeline and numbers.
    box.innerHTML = HOSTED && typeof bizMenu === 'function' ? `${ELEVATE_LOGO}<button type="button" class="logo-studio biz" id="biz-btn" data-act="biz.menu" title="Switch business" aria-haspopup="dialog"><span>${esc(name)}</span><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></button>` : `${ELEVATE_LOGO}<div class="logo-studio" title="${esc(name)}">${esc(name)}</div>`;
    const fav = document.getElementById('fav'); if (fav) fav.href = brandImg(br.icon) || '/icon-192.png'; }
  const navList = typeof navNow === 'function' ? navNow(!!V.editPage) : NAV, sec0 = sectionOf(V.route), sec = navList.find(s => s[0] === sec0[0]) || sec0;
  if (typeof applyCustom === 'function') applyCustom();
  // The menu. In the short menu (the standard), the five pages everyone uses show first, the rest fold under "More",
  // and Setup sits at the bottom. "Show everything" (or Customize, Menu) lists every section the old way.
  const edNav = !!V.editPage, navA = ([k, l, items], cls = '') => { const n = items.reduce((t, x) => t + (counts[x[0]] || 0), 0); return `<a href="#${items[0][0]}" data-act="go" data-to="${items[0][0]}" data-sec="${k}" class="${sec[0] === k ? 'on' : ''}${cls}${edNav && secHid(k) ? ' ed-off' : ''}" ${sec[0] === k ? 'aria-current="page"' : ''}>${icon(k)}<span>${l}</span>${n ? `<span class="count">${n}</span>` : ''}</a>`; };
  const simple = typeof simpleOn === 'function' && simpleOn() && !V.editPage; let navHtml;
  if (simple) {
    const core = navList.filter(s => NAV_CORE.includes(s[0])), setup = navList.find(s => s[0] === 'setup'), extra = navList.filter(s => !NAV_CORE.includes(s[0]) && s[0] !== 'setup'), open = !!V.navMore || extra.some(s => s[0] === sec[0]);
    navHtml = core.map(s => navA(s)).join('') + (extra.length ? `<button type="button" class="nav-fold${open ? ' open' : ''}" data-act="nav.fold" aria-expanded="${open}" aria-controls="nav-extra">${icon('more')}<span>More</span><svg class="nav-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button><div class="nav-extra${open ? ' open' : ''}" id="nav-extra"><div>${extra.map(s => navA(s)).join('')}<button type="button" class="nav-all" data-act="nav.all">Always show these</button></div></div>` : '') + (setup ? navA(setup, ' nav-set') : '') + (typeof pickLink === 'function' ? pickLink() : '') + '<button type="button" class="nav-edit" data-act="pg.go">Edit this page</button>';
  } else { // The full menu: every section that is switched on, each followed by any of its pages pinned as a quick link.
    const pins = typeof navPins === 'function' ? navPins() : [], all = typeof navNow === 'function' ? navNow(true) : NAV, shown = new Set(navList.map(s => s[0]));
    const pinA = (k, [r, l]) => `<a href="#${r}" data-act="go" data-to="${r}" class="nav-pin${V.route === r ? ' on' : ''}" ${V.route === r ? 'aria-current="page"' : ''}>${icon(k)}<span>${esc(l)}</span>${counts[r] ? `<span class="count">${counts[r]}</span>` : ''}</a>`;
    navHtml = all.map(s => (shown.has(s[0]) ? navA(navList.find(x => x[0] === s[0])) : '') + s[2].filter(x => pins.includes(x[0])).map(x => pinA(s[0], x)).join('')).join('') + (typeof pickLink === 'function' ? pickLink() : '') + '<button type="button" class="nav-edit" data-act="pg.go">' + (V.editPage ? 'Done editing' : 'Edit this page') + '</button>'; }
  $('#nav').innerHTML = navHtml + navMore(navList, sec, counts);
  $('#nav').classList.toggle('short', simple); railDraw(); { const t = document.getElementById('top-links'), h = topLinks(); if (t && t.dataset.h !== String(h.length)) { t.innerHTML = h; t.dataset.h = String(h.length); } }
  // Tabs across a section work the same way: the ones used every day, then "More" for the rest.
  const tabMore = typeof tabMoreNow === 'function' ? tabMoreNow(sec[0]) : [], tabOpen = V.tabMore === sec[0], tabs0 = sec[2].filter(([r]) => !tabMore.includes(r) || tabOpen || V.route === r), tabHid = sec[2].length - tabs0.length, tabs = subTabs(sec[0], tabs0, counts);
  const noSub = V.route === 'project' || V.route === 'gallery-design' || V.route === 'post-edit' || V.route === 'doc-design' || V.route === 'form-edit' || V.route === 'workflow-edit' || V.route === 'proposal-edit';
  // Setup opens on one page of cards, so its pages show a way back to it and no row of eight tabs.
  const sub = noSub ? '' : sec[0] === 'setup' ? (V.route === 'setup-home' ? '' : `<nav class="subnav crumb" aria-label="${sec[1]}"><a href="#setup-home" data-act="go" data-to="setup-home"><span aria-hidden="true">‹</span> ${sec[1]}</a></nav>`)
    : sec[2].length > 1 ? `<nav class="subnav" aria-label="${sec[1]}">${tabs.map(x => `<a href="#${x.r}" data-act="go" data-to="${x.r}" class="${x.on ? 'on' : ''}${V.editPage && pageHid(x.r) ? ' ed-off' : ''}" ${x.on ? 'aria-current="page"' : ''}>${x.l}${x.n ? `<span class="count">${x.n}</span>` : ''}</a>`).join('')}${tabHid || (tabOpen && tabMore.length) ? `<button type="button" class="subnav-more" data-act="sub.more" data-sec="${sec[0]}" aria-expanded="${tabOpen}">${tabOpen ? 'Less' : 'More'}</button>` : ''}</nav>` : '';
  $('#rail-foot').innerHTML = betaFoot() + (CAP.storage === 'server' ? '' : `<span>${esc(storageLabel())}</span>`) + (CREDIT.text ? (/^https:\/\//.test(CREDIT.url) ? `<a href="${esc(CREDIT.url)}" target="_blank" rel="noopener">${esc(CREDIT.text)}</a>` : `<span>${esc(CREDIT.text)}</span>`) : '');
  $('#banners').innerHTML = (typeof edBar === 'function' ? edBar() : '') + (typeof auBanner === 'function' ? auBanner() : '') + (typeof mailNote === 'function' ? mailNote() : '') + (S.settings.meta.sample ? `<div class="banner"><span><b>These are made-up clients.</b><span class="wide-only"> Nobody is emailed. Take them out when you are ready for your own.</span></span><button class="btn sm" data-act="look.done" id="sample-done">Start with my own</button></div>` : '')
    + (CAP.storage === 'memory' ? `<div class="banner info">This view cannot store data, so changes disappear when you close it.</div>` : '')
    + (typeof hostedBanners === 'function' ? hostedBanners() : '')
    + (CAP.loadError ? `<div class="banner info">Your saved studio could not be reached, so this session is using this browser only. Reload to try again.</div>` : '');
  let html;
  try { html = (VIEWS[V.route] || VIEWS.dashboard)(); } catch (e) { console.error(e); html = mixedFiles(e) ? `<div class="card">${empty('Finishing an update', 'One moment. This page reloads by itself.')}</div>` : `<div class="card">${empty('This screen hit a problem', e.message)}</div>`; }
  const top = sub + (noSub ? '' : subViews(sec[0], sec[2])) + (typeof pageTip === 'function' && !/<h1>This screen hit/.test(html) ? pageTip(V.route) : '');
  c.innerHTML = (html.includes('<!--subnav-->') ? html.replace('<!--subnav-->', top) : top + html) + (CREDIT.text ? `<div class="foot-credit">${/^https:\/\//.test(CREDIT.url) ? `<a href="${esc(CREDIT.url)}" target="_blank" rel="noopener">${esc(CREDIT.text)}</a>` : esc(CREDIT.text)}</div>` : ''); c.scrollTop = keep;
  // Rows that scroll sideways on a phone always show where you are.
  c.querySelectorAll('.subnav,.subviews,.tabs,.tab-sub,.seg').forEach(r => { const x = r.querySelector('.on'); if (x && r.scrollWidth > r.clientWidth + 4) r.scrollLeft = x.offsetLeft - r.offsetLeft - (r.clientWidth - x.offsetWidth) / 2; });
  wideBack(c, wide0.filter(x => !/\btabs\b/.test(x[2])));
  if (V.route === 'form-edit' && typeof fbPreview === 'function') { fbPreview(); const side1 = document.querySelector('.fbx .fb-side'); if (side1 && sideKeep && sideKeep[0] === (FBX.tab || '') && sideKeep[1]) side1.scrollTop = sideKeep[1]; if (side1 && sideKeep && sideKeep[2] === FBX.view + (FBX.mode || '')) { const bd = document.querySelector('.fbt-body'), lf = document.querySelector('.fbt-left'); if (bd && sideKeep[3]) bd.scrollTop = sideKeep[3]; if (lf && sideKeep[4]) lf.scrollTop = sideKeep[4]; } }
  if (V.route === 'workflow-edit' && typeof wfcAfter === 'function') wfcAfter();
  if (typeof homeAfter === 'function') homeAfter();
  if (typeof chatAfter === 'function') chatAfter();
  if (typeof applyTexts === 'function') applyTexts(c);
  if (typeof applyWords === 'function') applyWords(document.getElementById('app'));
  if (V.editPage && typeof edMark === 'function') edMark();
  if (typeof afterRender === 'function') afterRender();
}
function commit() { tick(); save(); render(); }

/* ---------- global events ---------- */
document.addEventListener('click', e => {
  if (e.target.id === 'modal-ask') return LEAVE_W.down === e.target ? ACT['modal.keep']() : undefined;
  if (e.target.id === 'modal-root') { if (LEAVE_W.down === e.target && (!LEAVE_W.up || LEAVE_W.up === e.target)) modalLeave(); return; }
  const el = e.target.closest('[data-act]'); if (!el) { if (!e.target.closest('.search')) $('#search-pop')?.classList.add('hide'); return; }
  if ((el.tagName === 'A' && !el.hasAttribute('data-out')) || e.target.closest('a[href^="#"]')) e.preventDefault();   // a button inside a linked card must not also follow the link
  const inner = e.target.closest('input,select,textarea,label,a[target]'); if (inner && inner !== el && el.contains(inner)) return;
  const fn = ACT[el.dataset.act]; if (fn) undoable(el.dataset.act, el, () => busyWhile(el, fn(el.dataset, el, e)));
});
document.addEventListener('submit', e => { const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault(); const fn = FORM[f.dataset.form]; if (!fn) return; LEAVE_W.saving = true; let r; try { r = fn(formVals(f), f, e.submitter); } finally { Promise.resolve(r).catch(() => { }).then(() => { LEAVE_W.saving = false; }); } busyWhile(e.submitter, r); });
document.addEventListener('change', e => { const el = e.target.closest('[data-chg]'); if (el && CHG[el.dataset.chg]) CHG[el.dataset.chg](el.type === 'checkbox' ? el.checked : el.value, el.dataset, el); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.isComposing) { modalLeave(); $('#search-pop')?.classList.add('hide'); } });
// The letters always show at once; the results follow when the typing pauses. Enter and the arrows never wait for that.
let FIND_T = 0;
function searchNow() {
  clearTimeout(FIND_T); FIND_T = 0; const box = $('#search'), pop = $('#search-pop'); if (!box || !pop) return; const q = box.value.trim().toLowerCase(); if (q.length < 2) return searchStart();
  pop.innerHTML = (typeof findAll === 'function' ? findAll(q) : cmdMatch(q) + searchAll(q)) || '<div class="empty">Nothing matches that. Try a client\'s name, or one or two words such as "invoice", "domain" or "reminders". <button type="button" class="btn sm" data-act="go" data-to="features">See everything Elevate can do</button></div>';
  if (document.activeElement === box) pop.classList.remove('hide');
}
document.addEventListener('input', e => { if (e.target.id !== 'search') return; clearTimeout(FIND_T); FIND_T = setTimeout(searchNow, 110); });
// Something was picked from the list: it has done its job, so it closes and the box is empty for the next search.
document.addEventListener('click', e => { if (!(e.target.closest && e.target.closest('#search-pop [data-act]'))) return; clearTimeout(FIND_T); FIND_T = 0; const box = $('#search'), pop = $('#search-pop'); if (box) { box.value = ''; if (document.activeElement === box) box.blur(); } if (pop) pop.classList.add('hide'); });
document.addEventListener('keydown', e => { if (FIND_T && e.target.id === 'search' && ['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) searchNow(); });
/* The search box is also a command bar: type a page ("invoices") or a job ("new lead") and press Enter. With nothing typed it shows
   a few things to try, so people can see what it does without being told. Ctrl K (Cmd K on a Mac) or / opens it from anywhere. */
function cmdList() {
  const out = [['New lead', 'lead.new', ''], ['New task', 'quick.task', ''], ['Watch the tutorial', 'help.tour', '']]; if (typeof ACT['wf.open'] === 'function') out.push(['New workflow', 'wf.open', '']);
  if (typeof HOSTED !== 'undefined' && HOSTED && typeof ACT['biz.menu'] === 'function') out.push(['Switch business', 'biz.menu', '']);
  (typeof navNow === 'function' ? navNow() : NAV).forEach(g => g[2].forEach(([r, l]) => out.push(['Go to ' + (l === g[1] || g[2].length === 1 ? g[1] : g[1] + ', ' + l), 'go', r])));
  return out;
}
const cmdBtn = c => `<button data-act="${c[1]}"${c[1] === 'go' ? ` data-to="${esc(c[2])}"` : ' data-id=""'} class="cmd"><span><b>${esc(c[0])}</b></span><span class="small muted nowrap">${c[1] === 'go' ? 'Page' : 'Action'}</span></button>`;
// Things people type in their own words ("send an invoice", "change my prices"). Each is: what the row says, the action, its
// data attributes, the words that mean it, and one line on what happens. Matched on the words that carry meaning, so the
// order and the small words do not matter.
const DO_LIST = [
  ['Add a lead', 'lead.new', '', 'lead inquiry enquiry client couple prospect person contact', 'Opens the new lead window'],
  ['Add a task', 'quick.task', '', 'task todo to-do reminder remind', 'Opens the new task window'],
  ['Send an invoice', 'do.pick', 'data-kind="invoice"', 'invoice invoices bill billing charge deposit retainer payment', 'Pick the client, then the invoice opens'],
  ['Send a proposal', 'do.pick', 'data-kind="proposal"', 'proposal proposals quote quotes estimate pricing offer', 'Pick the client, then the proposal opens'],
  ['Send a contract', 'do.pick', 'data-kind="contract"', 'contract contracts agreement sign signature signed', 'Pick the client, then the contract opens'],
  ['Add a note', 'do.pick', 'data-kind="note"', 'note notes jot write remember', 'Pick the lead, then type the note'],
  ['Log a call', 'do.pick', 'data-kind="call"', 'call calls phone log logged spoke talked rang', 'Pick the lead, then say how it went'],
  ['Pause everything', 'au.pause', '', 'pause stop halt everything automation automations workflows sequences reminders autopay', 'Stops everything Elevate does by itself'],
  ['See what Elevate did by itself', 'go', 'data-to="autolog"', 'log history automation automations automatic did why activity', 'Opens the list'],
  ['Add a lead from an email', 'lead.email', '', 'forward forwarded paste email inquiry lead', 'Paste it and Elevate reads it'],
  ['Set up from my website', 'sw.open', '', 'website import packages prices faq faqs questionnaire set up setup scan read', 'Reads your packages, prices and questions'],
  ['Google tag and Meta Pixel', 'tags.open', '', 'google analytics tag ga4 meta facebook pixel tracking', 'Opens Integrations'],
  ['Clear or delete tasks', 'task.clearAll', '', 'delete clear remove tasks task done finished tidy', 'Opens Clear tasks'],
  ['Write an email', 'go', 'data-to="inbox"', 'email emails message write reply inbox mail', 'Opens Emails'],
  ['Set my hours and booking link', 'go', 'data-to="scheduler"', 'hours availability available booking bookings book call calls schedule scheduler scheduling calendly meeting link', 'Opens the Scheduler'],
  ['Change my packages and prices', 'start.pkg', '', 'price prices pricing package packages add-on addon addons rate rates', 'Opens Templates, Packages'],
  ['Change my email or contract wording', 'go', 'data-to="templates"', 'template templates wording canned contract email reply auto-reply autoreply', 'Opens Templates'],
  ['Connect my email', 'set.open', 'data-s="email"', 'gmail email connect outlook send sending delivered deliver', 'Opens Settings, Email'],
  ['Set up card payments', 'set.open', 'data-s="payments"', 'stripe card cards payments payment paypal square pay paid tips autopay', 'Opens Settings, Payments'],
  ['Change my logo, colors or menu', 'go', 'data-to="customize"', 'logo color colors colour colours brand branding look font fonts theme menu rename hide dark light', 'Opens Customize'],
  ['Put a form on my website', 'start.form', '', 'form forms website embed inquiry enquiry questionnaire contact', 'Opens Forms'],
  ['Turn automatic emails on or off', 'go', 'data-to="workflows"', 'workflow workflows automation automations automatic auto follow-up followup follow sequence', 'Opens Workflows'],
  ['Deliver a gallery or film', 'go', 'data-to="delivery"', 'gallery galleries photos photo pictures deliver delivery film films video proof proofs download', 'Opens Galleries'],
  ['See what I earned', 'go', 'data-to="reports"', 'report reports revenue income earned earnings sales tax taxes profit numbers', 'Opens Reports'],
  ['Add an expense', 'go', 'data-to="expenses"', 'expense expenses cost costs receipt receipts mileage spend spent', 'Opens Expenses'],
  ['Bring clients over from another CRM', 'start.imp', '', 'import honeybook dubsado 17hats pixieset studio ninja migrate move spreadsheet csv', 'Opens the import window'],
  ['Back up or check for an update', 'go', 'data-to="status"', 'backup back restore version update updates status', 'Opens Status'],
  ['Change my password or 2-step sign-in', 'set.open', 'data-s="security"', 'password 2-step two-step security login sign-in signin authenticator', 'Opens Settings, Security'],
  ['Add a teammate', 'set.open', 'data-s="team"', 'team teammate staff assistant second shooter associate employee login logins invite', 'Opens Settings, Team'],
  ['See what changed in this version', 'help.news', '', 'new whats changed update updates version release news', 'Opens the list of changes'],
  ['Get help', 'help.menu', '', 'help support chat bot question questions stuck problem issue broken bug contact answer', 'Support chat, tutorials and the community'],
  ['Open the free community', 'club.open', '', 'community skool group collective wedding pro peyton coaching education marketing training course', 'Wedding Pro Collective, free'],
  ['Watch the tutorial', 'help.tour', '', 'help tutorial tutorials how learn guide lost stuck', 'Opens the tutorials']
];
const DO_SKIP = new Set('a an the my me i to do how can want need please for of on in up new make create add send set get it is this that with and or from change edit open show go'.split(' '));
function doMatch(q) {
  const ws = q.split(/[^a-z0-9-]+/).filter(w => w.length > 1 && !DO_SKIP.has(w)); if (!ws.length) return [];
  const routes = new Set((typeof navNow === 'function' ? navNow() : NAV).flatMap(g => g[2].map(x => x[0]))), hit = (w, k) => k === w || (w.length >= 4 && k.startsWith(w)) || (k.length >= 4 && w.startsWith(k));
  return DO_LIST.map(c => { const keys = c[3].split(' '), n = ws.filter(w => keys.some(k => hit(w, k))).length; return [c, n]; })
    .filter(([c, n]) => n > 0 && n >= Math.ceil(ws.length / 2) && typeof ACT[c[1]] === 'function' && (c[1] !== 'go' || routes.has((c[2].match(/data-to="([^"]+)"/) || [])[1])))
    .sort((x, y) => y[1] - x[1]).slice(0, 4).map(x => x[0]);
}
const doBtn = c => `<button data-act="${c[1]}" ${c[2] || 'data-id=""'} class="cmd"><span><b>${esc(c[0])}</b><span class="small muted cmd-how">${esc(c[4])}</span></span><span class="small muted nowrap">Do this</span></button>`;
// "Send an invoice" needs a client first: pick one, and the right window opens on their page.
// Everyone active, newest first; typing looks through all of them, by name or email.
const doRows = (q, kind) => { const l = S.projects.filter(p => p.status === 'active' && (!q || (String(p.name || '') + ' ' + contactOf(p).name + ' ' + (contactOf(p).email || '')).toLowerCase().includes(q))).sort((x, y) => String(y.updatedAt || y.created || '').localeCompare(String(x.updatedAt || x.created || ''))); return l.slice(0, 40).map(p => `<button type="button" class="item click" data-act="do.for" data-kind="${esc(kind)}" data-id="${p.id}"><div class="grow"><b>${esc(projLabel(p))}</b><div class="small muted">${p.eventDate ? esc(fmtD(p.eventDate)) : esc(stage(p.stage).name)}</div></div></button>`).join('') + (l.length > 40 ? `<p class="small muted" style="padding:8px 12px">${l.length - 40} more. Type a name to find one.</p>` : l.length ? '' : '<p class="small muted" style="padding:8px 12px">Nobody by that name.</p>'); };
ACT['do.pick'] = d => { const list = S.projects.filter(p => p.status === 'active').slice(0, 1), word = { invoice: 'invoice', proposal: 'proposal', contract: 'contract', note: 'note', call: 'call' }[d.kind] || 'invoice', ask = word === 'note' ? 'Who is the note about?' : word === 'call' ? 'Who did you talk to?' : 'Who is the ' + word + ' for?';
  $('#search-pop')?.classList.add('hide');
  if (!list.length) { toast(word === 'note' || word === 'call' ? 'Add the lead first.' : 'Add the client first, then send the ' + word + ' from their page.'); return ACT['lead.new']({}); }
  openModal(ask, `<div class="stack"><input class="inp" id="do-find" placeholder="Type a name" aria-label="Find a client" autocomplete="off"><div class="list do-list" data-kind="${word}">${doRows('', word)}</div></div>`); };
ACT['do.for'] = d => { closeModal(); go('project-' + d.id); setTimeout(() => { const a = ACT[d.kind + '.new']; if (typeof a === 'function') a({ id: d.id }); }, 80); };
function cmdMatch(q) { const words = q.replace(/^(go to|open|show)\s+/, '').split(/\s+/).filter(Boolean), dos = doMatch(q), seen = new Set(dos.map(c => c[0])); return dos.map(doBtn).join('') + cmdList().filter(c => !seen.has(c[0]) && words.every(w => c[0].toLowerCase().includes(w))).slice(0, 5).map(cmdBtn).join(''); }
function searchStart() { const pop = $('#search-pop'), box = $('#search'); if (!pop || !box || document.activeElement !== box) return pop && pop.classList.add('hide'); const all = cmdList(), pick = ['New lead', 'New task'].map(n => all.find(c => c[0] === n)).concat(all.filter(c => c[1] === 'go').slice(0, 3)).filter(Boolean); pop.innerHTML = `<div class="cmd-tip small muted">Type a name to find a client, an email or an invoice. Or type what you want to do, such as "send an invoice".</div>${pick.map(cmdBtn).join('')}`; pop.classList.remove('hide'); }
document.addEventListener('focusin', e => { if (e.target.id === 'search' && e.target.value.trim().length < 2) searchStart(); });
/* Keyboard shortcuts are off unless the studio turns them on (Customize, Menu). keyTyping looks at the box the key really went to,
   also inside a form preview, which draws in its own closed-off part of the page, so typing is never taken for a shortcut. */
const keysOn = () => !!(S.settings && S.settings.custom && S.settings.custom.keys);
function keyTyping(e) { const t = (e.composedPath && e.composedPath()[0]) || e.target || {}; return /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') || !!t.isContentEditable || !!(e.target && e.target.shadowRoot) || !!(t.closest && t.closest('[contenteditable]')); }
document.addEventListener('keydown', e => {   // N adds a lead; on a lead's page the arrow keys step to the one before and after
  if (!keysOn() || e.ctrlKey || e.metaKey || e.altKey || keyTyping(e) || $('#modal-root .modal') || !$('#search')) return;
  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); ACT['lead.new']({}); }
  else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && V.route === 'project') { const b = document.querySelectorAll('#lead-walk button')[e.key === 'ArrowLeft' ? 0 : 1]; if (b && !b.disabled) { e.preventDefault(); b.click(); } }
});
document.addEventListener('keydown', e => {
  const box = $('#search'); if (!box) return;
  if (keysOn() && ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !e.ctrlKey && !e.metaKey && !keyTyping(e) && !$('#modal-root .modal')))) { e.preventDefault(); box.focus(); box.select(); return; }
  if (e.target !== box) return; const pop = $('#search-pop'), items = pop ? [...pop.querySelectorAll('button')] : [];
  if (e.key === 'Enter' && items.length) { e.preventDefault(); (pop.querySelector('button.at') || items[0]).click(); box.value = ''; box.blur(); pop.classList.add('hide'); }
  else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) { e.preventDefault(); const i = items.findIndex(b => b.classList.contains('at')), n = (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((b, k) => b.classList.toggle('at', k === (i < 0 && e.key === 'ArrowUp' ? items.length - 1 : i < 0 ? 0 : n))); const at = pop.querySelector('button.at'); if (at) at.scrollIntoView({ block: 'nearest' }); }
});
/* A button that starts something slow shows it is working straight away, so nobody presses twice or wonders if it took. */
function busyWhile(btn, result) { if (!result || typeof result.then !== 'function' || !btn || !btn.classList || !btn.classList.contains('btn')) return result; btn.classList.add('busy'); btn.setAttribute('aria-busy', 'true'); const done = () => { btn.classList.remove('busy'); btn.removeAttribute('aria-busy'); }; result.then(done, done); return result; }
/* Undo instead of "Are you sure?". Removing something that lives only in this CRM's own lists happens at once, with an Undo button for
   a few seconds. Anything that also removes files or cuts a connection on the server cannot be put back, so those still ask first. */
const UNDO_NEVER = /^(h\.|host\.|gal\.|site\.|data\.|imp\.|proj\.delete|cz\.resetAll|portal\.|list\.|wfc\.|fb\.|pb\.|store\.|modal\.)/;
const UNDO_ASKED = new Set(['form.del2', 'cz.fieldRm2', 'payer.rm']);   // invoices and signed agreements still ask first: they are records of money and signatures
let UNDO_IN = false;
function undoable(act, el, run) {
  const removes = !UNDO_NEVER.test(act) && (/(^|\.)(del|delete|remove|rm)[A-Za-z0-9]*$|Del[0-9]?$|Rm[0-9]?$/.test(act) || (el && el.classList && el.classList.contains('danger') && /del|rm|remove/i.test(act)));
  if (!removes || UNDO_IN || typeof S === 'undefined' || typeof KEYS === 'undefined') return run();
  let before; try { before = JSON.stringify(KEYS.map(k => S[k])); } catch (e) { return run(); }
  UNDO_IN = true;
  let out; try { out = run(); } finally { UNDO_IN = false; } if (out && typeof out.then === 'function') return out;
  let after = ''; try { after = JSON.stringify(KEYS.map(k => S[k])); } catch (e) { return out; }
  if (after !== before && !$('#modal-root .modal')) toastUndo('Removed.', () => { const was = JSON.parse(before), then = JSON.parse(after); KEYS.forEach((k, i) => { S[k] = undoPart(was[i], then[i], S[k]); }); commit(); toast('Brought back'); });
  return out;
}
/* Undo puts back what that one action changed and nothing else: what was done since (here, or by somebody else) stays.
   was: before it, then: right after it, now: how things are when Undo is pressed. */
function undoPart(was, then, now) {
  const js = JSON.stringify, w = js(was), t = js(then); if (w === t) return now; if (js(now) === t) return was;
  if ([was, then, now].every(isRecList)) {
    const by = l => new Map(l.map(x => [x.id, x])), W = by(was), T = by(then), N = by(now), out = now.filter(x => W.has(x.id) || !T.has(x.id)).map(x => (W.has(x.id) && T.has(x.id) ? undoPart(W.get(x.id), T.get(x.id), x) : x));
    was.forEach((x, i) => { if (T.has(x.id) || N.has(x.id)) return; let at = -1; for (let k = i - 1; k >= 0 && at < 0; k--) at = out.findIndex(y => y.id === was[k].id); out.splice(at + 1, 0, x); }); return out;
  }
  if ([was, then, now].every(isPlainObj)) { const out = Object.assign({}, now); new Set(Object.keys(was).concat(Object.keys(then))).forEach(k => { if (js(was[k]) === js(then[k])) return; const v = undoPart(was[k], then[k], now[k]); if (v === undefined) delete out[k]; else out[k] = v; }); return out; }
  if ([was, then, now].every(Array.isArray)) return now.concat(was.filter(x => !then.some(y => js(y) === js(x)) && !now.some(y => js(y) === js(x))));
  return now === undefined ? was : now;
}
// The files that went with an email, each one press away. On a client's page they open with that email's own key.
const attSent = m => ((m.files || []).length ? `<div class="att-l">${m.files.map(f => { const pub = document.body.classList.contains('public'), u = !pub ? '/api/files/' + encodeURIComponent(f.id) : m.fk && KEYSID(m) ? `/api/public/mailfile/${KEYSID(m)}/${encodeURIComponent(m.id)}/${m.fk}/${encodeURIComponent(f.id)}` : ''; return u ? `<a class="att-f" href="${u}" download><b>${esc(f.name)}</b></a>` : `<span class="att-f"><b>${esc(f.name)}</b></span>`; }).join('')}</div>` : '');
const KEYSID = () => ((((S.projects || [])[0] || {}).portalToken || '').split('.')[0] || '');
// One box at a time, in the middle at the bottom. A new one takes the place of the last.
function toastUndo(text, undo) { document.querySelectorAll('.toast.undo').forEach(x => x.remove()); const t = document.createElement('div'); t.className = 'toast undo'; t.setAttribute('role', 'status'); const s = document.createElement('span'); s.textContent = text; const b = document.createElement('button'); b.type = 'button'; b.className = 'toast-undo'; b.textContent = 'Undo'; b.addEventListener('click', () => { t.remove(); undo(); }); const x = document.createElement('button'); x.type = 'button'; x.className = 'toast-x'; x.setAttribute('aria-label', 'Close'); x.textContent = '✕'; x.addEventListener('click', () => t.remove()); t.append(s, b, x); document.body.appendChild(t); let left = setTimeout(() => t.remove(), 5000); const hold = () => clearTimeout(left), go = () => { hold(); left = setTimeout(() => t.remove(), 2500); }; t.addEventListener('pointerenter', hold); t.addEventListener('focusin', hold); t.addEventListener('pointerleave', go); t.addEventListener('focusout', go); }

/* ---------- email editor ----------
   A box you type in with Bold, Italic, Underline, Quote, Link and Image. What it saves is the plain markup emailHtml reads
   (core.js), kept in a hidden text box with the field's name, so every form reads it like any other text box. */
const RT_BTNS = [['bold', '<b>B</b>', 'Bold'], ['italic', '<i>I</i>', 'Italic'], ['underline', '<u>U</u>', 'Underline'], ['quote', '&ldquo; Quote', 'Quote'], ['link', 'Link', 'Add a link'], ['button', 'Button', 'Add a button'], ['image', 'Image', 'Add an image']];
const RT_DOC = [['bold', '<b>B</b>', 'Bold'], ['italic', '<i>I</i>', 'Italic'], ['underline', '<u>U</u>', 'Underline'], ['blk', 'Title', 'Large title', 'h2'], ['blk', 'Heading', 'Heading', 'h3'], ['blk', 'Subheading', 'Subheading', 'h4'], ['blk', 'Normal', 'Normal text', 'div'], ['blk', 'Small', 'Small print', 'h6'], ['list', '&bull; List', 'Bulleted list']];
const RT_MINI = [['bold', '<b>B</b>', 'Bold'], ['italic', '<i>I</i>', 'Italic'], ['underline', '<u>U</u>', 'Underline'], ['blk', 'Heading', 'Small heading', 'h3'], ['list', '&bull; List', 'Bulleted list']];
// Details that fill in by themselves ("smart fields") show in an editor as a named chip, never as {{code}}. The saved text still
// holds the code, so nothing about sending changes: mfHtml draws the chips, rtText writes the code back.
const MF_NAME = { 'event.name': 'Event name', 'pay': 'Their pay', 'contractor.name': 'Their name', 'portal.password': 'Their password', 'client.fullNames': 'Full names of both clients', 'client.firstName': "Client's first name", 'client.lastName': "Client's last name", 'partner.lastName': "Partner's last name", 'client.address': 'Mailing address', 'client.email': "Client's email", 'client.phone': "Client's phone", 'delivery.date': 'Next delivery date', 'appt.name': 'Name of their booking', 'appt.when': 'When their booking is', 'appt.where': 'Where their booking is', 'appt.change': 'Link to change the booking', 'appt.calendar': 'Add it to their calendar', 'form.link': 'Their questionnaire', 'send.link': 'The link being sent', 'file.words': 'Words that match the file', 'file.link': 'The file being sent', 'sample.work': 'Links to your work', 'client.name': "Client's full name", 'partner.firstName': "Partner's first name", 'partner.name': "Partner's full name", 'partner.email': "Partner's email", 'client.names': 'Both names', 'event.date': 'Event date', 'event.venue': 'Location', 'date.check': 'Is the date open', 'studio.name': 'Your studio name', 'studio.owner': 'Your name', 'studio.email': 'Your email', 'studio.phone': 'Your phone', 'package.name': 'Package name', 'package.price': 'Package price', 'package.details': 'What the package includes', 'package.addons': 'Add-ons and extras', 'invoice.items': 'Every line on the invoice', 'invoice.total': 'Invoice total', 'invoice.balance': 'Balance left', 'invoice.nextDue': 'Next payment date', 'invoice.nextAmount': 'Next payment amount', 'payment.schedule': 'Payment schedule', 'portal.link': 'Their private link', 'scheduler.link': 'Your booking link', today: "Today's date" };
// Text with smart fields shown as their plain names, never as {{codes}}: for anywhere a step or template is only being read.
const dynName = k => { let m = /^event\.(before|after)\.(\d+)\.(days|weeks|months)$/.exec(k); if (m) return `${m[2]} ${m[2] === '1' ? m[3].slice(0, -1) : m[3]} ${m[1]} the event`; m = /^(?:payment\.(\d+|final)|(retainer))\.(amount|due|percent|name)$/.exec(k); if (m) return `${m[2] ? 'Retainer' : m[1] === 'final' ? 'Final payment' : 'Payment ' + m[1]} ${{ amount: 'amount', due: 'due date', percent: 'percent', name: 'name' }[m[3]]}`; if (/^sign\.here/.test(k)) return k === 'sign.here' ? 'Sign here: everyone' : k === 'sign.here.client' ? 'Sign here: main client' : 'Sign here: partner'; m = /^sign\.(\w+)$/.exec(k); if (m) return (typeof SIGN_NAME === 'object' && SIGN_NAME[m[1]]) || ''; m = /^my\.(\w+)$/.exec(k); if (m) { const has = x => (x.blanks || []).find(y => y.id === m[1]), b = (typeof BLK === 'object' && BLK.find(y => y.id === m[1])) || S.contractTpls.map(has).find(Boolean) || S.contracts.map(has).find(Boolean); return b ? b.name || 'Blank' : ''; } return ''; };
const mfName = k => MF_NAME[k] || dynName(k) || (/^field\./.test(k) ? (ownFields().find(f => 'field.' + f.id === k) || {}).label : '') || '';
const mfWords = t => esc(t).replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, k) => (mfName(k) ? `<span class="mf">${esc(mfName(k))}</span>` : m));
const mfChip = f => `<span class="mf${/^my\./.test(f) ? ' mf-my' : ''}" contenteditable="false" data-f="${esc(f)}" title="${/^my\./.test(f) ? 'Your own blank' : 'Fills in by itself for each client'}">${esc(mfName(f) || f)}</span>`;
const mfHtml = html => String(html).replace(/<a href="([^"]*)" data-btn=/g, '<a href="$1" contenteditable="false" class="mbtn" data-btn=').split(/(<[^>]*>)/).map(part => (part.charAt(0) === '<' ? part : part.replace(/\{\{\s*([A-Za-z][\w.]*)\s*\}\}/g, (m, f) => mfChip(f)))).join('');
// A one-line box (an email subject) that shows chips too. The real value lives in the hidden input beside it.
const mfLine = (label, name, val = '', o = {}) => `<div class="field${o.full ? ' full' : ''}"><span>${esc(label)}</span><div class="inp mf-line" contenteditable="true" role="textbox" aria-label="${esc(label)}" data-for="f-${esc(o.id || name)}">${mfHtml(esc(val))}</div><input type="hidden" name="${esc(name)}" id="f-${esc(o.id || name)}" value="${esc(val)}"></div>`;
const mfLineSync = el => { const inp = document.getElementById(el.dataset.for); if (inp) inp.value = rtText(el).replace(/\s*\n+\s*/g, ' ').trim(); };
document.addEventListener('input', e => { const el = e.target.closest && e.target.closest('.mf-line'); if (el) mfLineSync(el); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest && e.target.closest('.mf-line')) e.preventDefault(); });
document.addEventListener('paste', e => { const el = e.target.closest && e.target.closest('.mf-line'); if (!el) return; e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s*\n+\s*/g, ' ')); });
document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('.mf-line, .rt-ed'); if (el) (el.closest('form') || document).querySelectorAll('.mf-line, .rt').forEach(x => { x._last = x === el || x === el.closest('.rt'); }); });
// The row of chips under an editor: press one and it drops in where the cursor is.
const fieldHelp = () => `<div class="mf-row"><span class="small muted">Add a detail that fills in by itself for each client:</span><div class="mf-picks">${smartFields().map(f => `<button type="button" class="mf mf-add" data-act="mf.add" data-f="${f}">${esc(mfName(f) || f)}</button>`).join('')}</div></div>`;
ACT['mf.add'] = (d, el) => { const form = el.closest('form') || document, line = [...form.querySelectorAll('.mf-line')].find(x => x._last);
  if (line) { line.focus(); const s = window.getSelection(); let r = s.rangeCount && line.contains(s.anchorNode) ? s.getRangeAt(0) : null; if (!r) { r = document.createRange(); r.selectNodeContents(line); r.collapse(false); } const t = document.createElement('template'); t.innerHTML = mfChip(d.f); const c = t.content.firstChild; r.deleteContents(); r.insertNode(c); r.setStartAfter(c); r.collapse(true); s.removeAllRanges(); s.addRange(r); return mfLineSync(line); }
  const boxes = [...form.querySelectorAll('.rt')], box = boxes.find(b => b._last) || boxes.find(b => b._r) || boxes[boxes.length - 1]; if (!box) return; const ed = box.querySelector('.rt-ed'); rtRange(box);
  const sel = window.getSelection(); let r = sel.rangeCount && ed.contains(sel.anchorNode) ? sel.getRangeAt(0) : null; if (!r) { r = document.createRange(); r.selectNodeContents(ed.querySelector('.body') || ed); r.collapse(false); }
  const t = document.createElement('template'); t.innerHTML = mfChip(d.f); const chip = t.content.firstChild, gap = document.createTextNode(' '); r.deleteContents(); r.insertNode(gap); r.insertNode(chip); r.setStartAfter(gap); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); rtRange(box, true); rtSync(box); };
// Font, size and color, for the words that are selected. The three are the same in contracts, emails and the signature.
const rtFont = doc => `<select class="rt-sel" data-rt-sel="font" aria-label="Font" title="Font"><option value="">Font</option>${FMT_FONTS.map(f => `<option value="${f}" style="font-family:'${f}'">${f}</option>`).join('')}</select><select class="rt-sel" data-rt-sel="px" aria-label="Text size" title="Text size"><option value="">Size</option>${[10, 11, 12, 13, 14, 15, 16, 18, 20, 24, 28, 32, 40, 48].map(n => `<option value="${n}">${n}</option>`).join('')}</select><label class="rt-b rt-color" title="Text color"><span>A</span><input type="color" value="#222222" data-rt-sel="color" aria-label="Text color"></label>${[['Left', 'M3 5h18M3 10h11M3 15h18M3 20h11'], ['Center', 'M3 5h18M7 10h10M3 15h18M7 20h10'], ['Right', 'M3 5h18M10 10h11M3 15h18M10 20h11'], ['Full', 'M3 5h18M3 10h18M3 15h18M3 20h18']].filter(x => doc || x[0] !== 'Full').map(([k, p]) => `<button type="button" class="rt-b" data-rt-do="justify${k}" title="${k === 'Full' ? 'Justify' : 'Align ' + k.toLowerCase()}" aria-label="${k === 'Full' ? 'Justify' : 'Align ' + k.toLowerCase()}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="${p}"/></svg></button>`).join('')}<button type="button" class="rt-b" data-rt-do="plain" title="Take the font, size and color off the selected words">Clear</button>`;
// The place of the cursor is remembered while a menu or color box is used, so the choice lands on the words that were selected.
document.addEventListener('selectionchange', () => { const s = window.getSelection(), n = s && s.rangeCount && s.anchorNode, ed = n && (n.nodeType === 1 ? n : n.parentElement) && (n.nodeType === 1 ? n : n.parentElement).closest('.rt-ed'); if (ed) ed.closest('.rt')._r = s.getRangeAt(0).cloneRange(); });
const rtUse = (el, how) => { const box = el.closest('.rt'), v = el.value; if (!v || !box) return; const ed = box.querySelector('.rt-ed'); if (box._r && box._r.collapsed) { el.value = how === 'color' ? el.value : ''; return toast('Select the words first, then choose.', 'bad'); } rtRange(box); document.execCommand('styleWithCSS', false, false);
  if (how === 'font') document.execCommand('fontName', false, v); else if (how === 'color') document.execCommand('foreColor', false, v);
  else { const made = []; document.execCommand('fontSize', false, 7); ed.querySelectorAll('font[size]').forEach(f => { const s = document.createElement('span'); s.dataset.fs = v; s.style.fontSize = v + 'px'; f.querySelectorAll('[data-fs]').forEach(x => x.replaceWith(...x.childNodes)); while (f.firstChild) s.appendChild(f.firstChild); if (f.face || f.color) { f.removeAttribute('size'); f.appendChild(s); } else f.replaceWith(s); made.push(s); }); if (made.length) { const r = document.createRange(), g = window.getSelection(); r.setStartBefore(made[0]); r.setEndAfter(made[made.length - 1]); g.removeAllRanges(); g.addRange(r); } }
  if (how !== 'color') el.value = ''; rtSync(box); };
document.addEventListener('change', e => { const h = e.target.dataset && e.target.dataset.rtSel; if (h && h !== 'color') rtUse(e.target, h); });
document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.rtSel === 'color') { e.stopPropagation(); rtUse(e.target, 'color'); } });
// Where a button in an email can go.
const mailBtnTo = () => [['{{file.link}}', 'The file being sent'], ['{{portal.link}}', 'Their private page'], ['{{scheduler.link}}', 'My booking page']].concat(calBooking() ? [] : (S.settings.sessionTypes || []).filter(t => !t.off && t.slug).map(t => ['{{scheduler.link}}/' + t.slug, 'Book: ' + t.name]), [['{{form.link}}', 'Their questionnaire'], ['{{appt.where}}', 'Join their video call'], ['{{appt.calendar}}', 'Add their booking to a calendar'], ['{{appt.change}}', 'Change or cancel their booking'], ['', 'A web address']]);
document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.k === 'to' && e.target.closest('.rt-btnrow')) { const u = e.target.closest('.rt-btnrow').querySelector('[data-k=u]'); u.hidden = !!e.target.value; if (!u.hidden) u.focus(); } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest('.rt-btnrow')) { e.preventDefault(); e.target.closest('.rt-btnrow').querySelector('[data-rt-do=btnok]').click(); } });
// The studio's own colors, for a button: the ones saved as its brand, each once.
const btnSwatches = () => { const b = brandNow(), z = ((S.settings || {}).custom || {}).brand || {}, l = [b.accent, z.accent].concat(Object.values(b.colors || {}), Object.values(z.colors || {}), b.palette || [], z.palette || []).map(x => hexOf(typeof x === 'string' ? x.trim() : '').toLowerCase()).filter(Boolean); return [...new Set(l)].slice(0, 10); };
// The row that makes or changes a button. box._b holds its size and color while the row is open.
function btnRow(box, a) {
  const row = box.querySelector('.rt-btnrow'); if (!row) return; const g = k => row.querySelector(`[data-k=${k}]`), href = a ? (a.getAttribute('href') || '').replace(/^\{\{portal\.link\}\}#form$/, '{{form.link}}') : '{{portal.link}}', to = g('to'), smart = a && !!a.querySelector('.mf'); box._btn = a || null; box._b = { col: a ? String(a.dataset.btn || '').toLowerCase() : '', sz: a ? a.dataset.sz || 'l' : 'm' }; row.hidden = false;
  if (!a && box.closest('#doc-send')) to.value = '{{file.link}}'; else to.value = [...to.options].some(o => o.value === href) ? href : ''; g('w').value = a && !smart ? a.textContent.trim() : ''; g('u').hidden = !!to.value; g('u').value = to.value ? '' : href; btnHint(row);
  row.querySelector('[data-rt-do=btnrm]').hidden = !a; row.querySelector('[data-rt-do=btnok]').textContent = a ? 'Save the button' : 'Add the button'; btnLook(box); if (!a) g('w').focus();
}
const btnHint = row => { row.querySelector('[data-k=w]').placeholder = row.querySelector('[data-k=to]').value === '{{file.link}}' ? 'Leave empty: the words match the file' : 'Words, such as Book your call'; };
function btnLook(box) { const el = box.querySelector('.rt-btnlook'), b = box._b, l = btnSwatches(), own = b.col && !l.includes(b.col); if (!el) return;
  el.innerHTML = `<div class="seg" role="group" aria-label="Button size">${[['s', 'Small'], ['m', 'Medium'], ['l', 'Large']].map(([k, n]) => `<button type="button" class="${b.sz === k ? 'on' : ''}" aria-pressed="${b.sz === k}" data-rt-do="btnsz" data-z="${k}">${n}</button>`).join('')}</div><div class="rt-sw" role="group" aria-label="Button color"><button type="button" class="rt-swb auto${b.col ? '' : ' on'}" aria-pressed="${!b.col}" data-rt-do="btncol" data-c="" style="--c:${mailBtnColor()}" title="Your main brand color">Brand color</button>${l.map(c => `<button type="button" class="rt-swb${b.col === c ? ' on' : ''}" aria-pressed="${b.col === c}" data-rt-do="btncol" data-c="${c}" style="--c:${c}" title="${c}" aria-label="Color ${c}"></button>`).join('')}<label class="rt-swc${own ? ' on' : ''}" style="--c:${own ? b.col : 'transparent'}"><input type="color" data-btncol value="${b.col || mailBtnColor()}" aria-label="Another color">Custom</label></div>`; }
document.addEventListener('input', e => { if (!e.target.dataset || e.target.dataset.btncol == null) return; e.stopPropagation(); const box = e.target.closest('.rt'); box._b.col = e.target.value.toLowerCase(); const l = e.target.closest('.rt-swc'); l.style.setProperty('--c', e.target.value); l.classList.add('on'); box.querySelectorAll('.rt-swb').forEach(x => x.classList.remove('on')); if (box._btn) btnPaint(box); });
// A button that is open for changes shows the new size and color at once.
const btnPaint = box => { const a = box._btn; if (!a || !a.isConnected) return; const t = document.createElement('template'); t.innerHTML = mfHtml(mailBtn(a.innerHTML, box._b.col, esc(a.getAttribute('href') || ''), box._b.sz)); const n = t.content.firstChild; n.innerHTML = a.innerHTML; a.replaceWith(n); box._btn = n; rtSync(box); };
document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.k === 'to' && e.target.closest('.rt-btnrow')) btnHint(e.target.closest('.rt-btnrow')); });
// Pressing a button in the editor opens it to change it.
document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('.rt-ed a.mbtn'); if (!a) return; e.preventDefault(); if (BDRAG.moved) return; btnRow(a.closest('.rt'), a); });
/* A button is moved by dragging it up or down. A line shows where it will land; it keeps its words, link, size and color. */
const BDRAG = { a: null, moved: false };
const edLines = ed => { const out = []; let cur = []; const push = () => { if (cur.length) out.push(cur); cur = []; }; ed.childNodes.forEach(n => { if (n.classList && n.classList.contains('rt-drop')) return; if (n.nodeType === 1 && /^(DIV|P|BLOCKQUOTE|TABLE|UL|OL)$/.test(n.tagName)) { push(); out.push([n]); } else { cur.push(n); if (n.nodeName === 'BR') push(); } }); push(); return out.map(l => { const r = document.createRange(); r.setStartBefore(l[0]); r.setEndAfter(l[l.length - 1]); let q = r.getBoundingClientRect(); if (!q.height && l[0].getBoundingClientRect) q = l[0].getBoundingClientRect(); return { l, top: q.top, bottom: q.bottom }; }).filter(x => x.bottom > x.top || x.l[0].nodeName === 'BR'); };
document.addEventListener('pointerdown', e => { const a = e.button === 0 && e.target.closest && e.target.closest('.rt-ed a.mbtn'); BDRAG.moved = false; if (!a) return; Object.assign(BDRAG, { a, x: e.clientX, y: e.clientY, id: e.pointerId, at: null }); });
document.addEventListener('dragstart', e => { if (e.target.closest && e.target.closest('.rt-ed a.mbtn')) e.preventDefault(); });
document.addEventListener('pointermove', e => {
  const a = BDRAG.a; if (!a || e.pointerId !== BDRAG.id) return; if (!BDRAG.moved && Math.hypot(e.clientX - BDRAG.x, e.clientY - BDRAG.y) < 6) return; const ed = a.closest('.rt-ed'); if (!ed) return; e.preventDefault(); BDRAG.moved = true; a.classList.add('drag'); document.body.classList.add('btn-dragging');
  const R = ed.getBoundingClientRect(); if (e.clientY > R.bottom - 26) ed.scrollTop += 12; else if (e.clientY < R.top + 26) ed.scrollTop -= 12;
  const L = edLines(ed); if (!L.length) return; let at = L.length, y = L[L.length - 1].bottom; for (let i = 0; i < L.length; i++) if (e.clientY < (L[i].top + L[i].bottom) / 2) { at = i; y = L[i].top; break; }
  BDRAG.at = at < L.length ? L[at].l[0] : null; let bar = document.getElementById('rt-drop'); if (!bar) { bar = document.createElement('div'); bar.id = 'rt-drop'; document.body.appendChild(bar); } Object.assign(bar.style, { left: R.left + 10 + 'px', width: R.width - 20 + 'px', top: Math.max(R.top, Math.min(R.bottom, y)) - 1 + 'px' });
}, { passive: false });
const bdEnd = e => { const a = BDRAG.a; if (!a || e.pointerId !== BDRAG.id) return; BDRAG.a = null; const bar = document.getElementById('rt-drop'); if (bar) bar.remove(); a.classList.remove('drag'); document.body.classList.remove('btn-dragging'); if (!BDRAG.moved || e.type === 'pointercancel') return; const ed = a.closest('.rt-ed'), to = BDRAG.at; setTimeout(() => { BDRAG.moved = false; }, 0); if (to === a) return;
  // Its own line goes with it, so no empty gap is left behind. A line that also holds words stays.
  const mine = edLines(ed).find(x => x.l.some(n => n === a || (n.contains && n.contains(a)))), alone = mine && mine.l.every(n => n === a || n.nodeName === 'BR' || (n.nodeType === 3 && !n.textContent.trim()) || (n.contains && n.contains(a) && n.textContent.trim() === a.textContent.trim())); if (alone && to && mine.l.includes(to)) return; const wrap = alone && mine.l.length === 1 && mine.l[0] !== a ? mine.l[0] : null;
  if (wrap) { ed.insertBefore(wrap, to); } else { a.remove(); if (alone) mine.l.forEach(n => { if (n.parentNode) n.remove(); }); const br = document.createElement('br'); if (to) { ed.insertBefore(a, to); ed.insertBefore(br, to); } else { const last = ed.lastChild; if (last && last.nodeName !== 'BR' && !/^(DIV|P|TABLE|BLOCKQUOTE)$/.test(last.nodeName)) ed.appendChild(document.createElement('br')); ed.appendChild(a); } }
  const box = ed.closest('.rt'); rtSync(box); };
document.addEventListener('pointerup', bdEnd); document.addEventListener('pointercancel', bdEnd);
const rich = (label, name, val = '', o = {}) => { const id = 'f-' + (o.id || name), img = typeof mailUpload === 'function';
  if (o.doc || o.mini) return `<div class="field full rt rt-doc${o.mini ? ' rt-mini' : ''}" data-doc="1"><span>${esc(label)}</span><div class="rt-bar">${(o.mini ? RT_MINI : RT_DOC).map(([k, h, t, b]) => `<button type="button" class="rt-b" data-rt-do="${k}"${b ? ` data-b="${b}"` : ''} title="${t}" aria-label="${t}">${h}</button>`).join('')}${o.mini ? '' : `<button type="button" class="rt-b rt-main" data-rt-do="field" title="Put in a detail that fills in by itself, or a box someone types in">Insert field</button><button type="button" class="rt-b" data-rt-do="signs" title="A line to sign on, a place to sign inside a section, or a saved clause">Signatures and clauses</button>${rtFont(true)}`}<span class="rt-size" hidden></span></div><div class="rt-link" hidden><input type="url"><button type="button" data-rt-do="linkok"></button></div>${o.mini ? '' : `<div class="rt-fieldrow" hidden></div><div class="rt-signrow" hidden>${signRow()}</div>`}
    <div class="rt-ed doc" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${esc(label)}" style="min-height:${o.h || 300}px"><div class="body">${mfHtml(contractBody(val, true))}</div></div>
    <textarea class="rt-src" id="${esc(id)}" name="${esc(name)}" ${o.req ? 'required' : ''} tabindex="-1" aria-hidden="true">${esc(val)}</textarea>${o.help ? `<small>${esc(o.help)}</small>` : ''}</div>`;
  return `<div class="field full rt"><span>${esc(label)}</span><div class="rt-bar">${RT_BTNS.filter(b => img || b[0] !== 'image').map(([k, h, t]) => `<button type="button" class="rt-b" data-rt-do="${k}" title="${t}" aria-label="${t}">${h}</button>`).join('')}${rtFont(false)}
    <span class="rt-size" hidden><span class="small muted">Image size</span>${[['80', 'Tiny'], ['160', 'Small'], ['320', 'Medium'], ['', 'Full']].map(([w, l]) => `<button type="button" class="rt-b" data-rt-do="size" data-w="${w}">${l}</button>`).join('')}<input type="range" min="40" max="600" step="4" data-rt-range="w" aria-label="Image width"><span class="small muted rt-px"></span><span class="small muted">Shape</span>${[['', 'As it is'], ['square', 'Square'], ['circle', 'Circle']].map(([k, l]) => `<button type="button" class="rt-b" data-rt-do="shape" data-k="${k}">${l}</button>`).join('')}<label class="rt-crop" hidden><span class="small muted">Move the photo</span> <input type="range" min="0" max="100" data-rt-range="y" aria-label="Which part of the photo shows"></label></span></div>
    <div class="rt-link" hidden><input type="url" class="inp" placeholder="https://" aria-label="Link address"><button type="button" class="btn sm" data-rt-do="linkok">Add link</button></div>
    <div class="rt-btnrow" hidden><input class="inp" data-k="w" maxlength="60" placeholder="Words, such as Book your call" aria-label="Words on the button"><select class="inp" data-k="to" aria-label="Where it goes">${mailBtnTo().map(o => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('')}</select><input class="inp" type="url" data-k="u" placeholder="https://" aria-label="Web address" hidden><button type="button" class="btn sm" data-rt-do="btnok">Add the button</button><button type="button" class="btn sm ghost" data-rt-do="btnrm" hidden>Remove it</button><div class="rt-btnlook"></div></div>
    <div class="rt-ed" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${esc(label)}" style="min-height:${o.h || 160}px">${mfHtml(emailHtml(val))}</div>
    <textarea class="rt-src" id="${esc(id)}" name="${esc(name)}" ${o.req ? 'required' : ''} tabindex="-1" aria-hidden="true">${esc(val)}</textarea><input type="file" accept="image/*" class="rt-file" hidden>${o.help ? `<small>${esc(o.help)}</small>` : ''}</div>`; };
// What is in the box, written back as markup.
function rtText(node, doc) {
  if (doc) return rtDocText(node);
  let out = ''; const block = t => { if (out && !out.endsWith('\n')) out += '\n'; out += t; if (!t.endsWith('\n')) out += '\n'; }, wrap = (el, a, b) => { const t = rtText(el); out += t.trim() ? t.replace(/^(\s*)([\s\S]*?)(\s*)$/, (m, x, y, z) => x + a + y + (b || a) + z) : t; };
  node.childNodes.forEach(n => {
    if (n.nodeType === 3) { out += n.textContent.replace(/ /g, ' '); return; } if (n.nodeType !== 1) return; const tag = n.tagName;
    if (tag === 'BR') out += '\n';
    else if (tag === 'SPAN' && n.classList.contains('mf')) out += '{{' + (n.dataset.f || '') + '}}';   // a smart-field chip goes back to its code
    else if (tag === 'IMG') { const src = n.getAttribute('src') || '', w = n.getAttribute('width'); if (/^https:\/\//.test(src)) out += `![${(n.getAttribute('alt') || '').replace(/[\]\[|\n]/g, ' ')}${w ? '|' + parseInt(w, 10) : ''}](${src})`; }
    else if (tag === 'FONT' || (tag === 'SPAN' && n.dataset.fs)) { const m = [], f = String(n.getAttribute('face') || '').replace(/["']/g, '').split(',')[0].trim(), c = n.getAttribute('color') || '', t = rtText(n); if (FMT_FONTS.includes(f)) m.push('f:' + f); if (n.dataset.fs) m.push('s:' + parseInt(n.dataset.fs, 10)); if (/^#[0-9a-f]{6}$/i.test(c)) m.push('c:' + c); out += m.length && t.trim() ? t.split('\n').map(l => (l.trim() ? `{${m.join(';')}}${l}{/}` : l)).join('\n') : t; }
    else if (tag === 'B' || tag === 'STRONG') wrap(n, '**'); else if (tag === 'I' || tag === 'EM') wrap(n, '*'); else if (tag === 'U') wrap(n, '__');
    else if (tag === 'A' && n.hasAttribute('data-btn')) { const col = n.dataset.btn; out += `[button:${rtText(n).trim().replace(/[\]\[|()\n]/g, ' ')}${/^#[0-9a-f]{6}$/i.test(col || '') ? '|' + col : ''}${/^[sml]$/.test(n.dataset.sz || '') ? '|' + n.dataset.sz : ''}](${n.getAttribute('href') || ''})`; }
    else if (tag === 'A') { const href = n.getAttribute('href') || '', t = rtText(n); out += /^(https?:\/\/|mailto:)/.test(href) && t.trim() && t.trim() !== href ? `[${t.trim().replace(/[\]\[\n]/g, ' ')}](${href})` : (t.trim() ? t : href); }
    else if ((tag === 'DIV' || tag === 'P') && !n.querySelector('table') && /^(center|right)$/.test((n.style && n.style.textAlign) || n.getAttribute('align') || '')) { const al = n.style.textAlign || n.getAttribute('align'); block(rtText(n).replace(/\n+$/, '').split('\n').map(l => (l.trim() && !/^\{al:/.test(l) ? `{al:${al}}` : '') + l).join('\n')); }
    else if (tag === 'BLOCKQUOTE') block(rtText(n).replace(/\n+$/, '').split('\n').map(l => '> ' + l).join('\n'));
    else if (/^(DIV|P|LI|H[1-6])$/.test(tag)) block(rtText(n)); else out += rtText(n);
  });
  return out;
}
// A contract or other document: one line per paragraph. A mark at the start of a line says what kind of line it is
// ("#+ " title, "# " heading, "## " subheading, "~ " small print, "- " a bullet). contractBody (views-b.js) reads the same marks.
function rtDocText(root) { const lines = [], inl = n => rtText(n).replace(/\n+/g, ' ').trim(), AL = n => { const a = (n.style && n.style.textAlign) || n.getAttribute('align') || ''; return /^(center|right|justify)$/.test(a) ? `{al:${a}}` : ''; }, MARK = { H1: '#+ ', H2: '#+ ', H3: '# ', H4: '## ', H5: '## ', H6: '~ ' };
  let loose = []; const flush = () => { if (!loose.length) return; const d = document.createElement('div'); loose.forEach(n => d.appendChild(n.cloneNode(true))); loose = []; const t = inl(d); if (t) lines.push(t); };
  const walk = node => { node.childNodes.forEach(n => { if (n.nodeType === 3) { loose.push(n); return; } if (n.nodeType !== 1) return; const tag = n.tagName; if (!/^(UL|OL|H[1-6]|DIV|P|BLOCKQUOTE|LI|BR)$/.test(tag)) { loose.push(n); return; } flush();
    if (tag === 'UL' || tag === 'OL') { n.querySelectorAll(':scope > li').forEach(li => { const t = inl(li); if (t) lines.push('- ' + AL(li) + t); }); }
    else if (MARK[tag]) { const t = inl(n); if (t) lines.push(MARK[tag] + AL(n) + t); }
    else if ((tag === 'DIV' || tag === 'P' || tag === 'BLOCKQUOTE') && n.querySelector('div,p,ul,ol,h1,h2,h3,h4,h5,h6')) walk(n);
    else if (tag === 'DIV' || tag === 'P' || tag === 'BLOCKQUOTE' || tag === 'LI') { rtText(n).split('\n').forEach(t => { if (t.trim()) lines.push((n.classList.contains('doc-sm') ? '~ ' : '') + AL(n) + t.trim()); }); }
    }); flush(); };
  walk(root); return lines.join('\n\n').replace(/(^|\n)(- [^\n]*)\n\n(?=- )/g, '$1$2\n'); }
function rtSync(box) { const ta = box.querySelector('.rt-src'); ta.value = rtText(box.querySelector('.rt-ed'), !!box.dataset.doc).replace(/\n{3,}/g, '\n\n').replace(/\s+$/, ''); ta.dispatchEvent(new Event('input', { bubbles: true })); }
// After code puts new text in the hidden box (a template was picked, a draft arrived), show it in the editor.
function rtPull(id) { const ta = document.getElementById(id), box = ta && ta.closest('.rt'); if (box) box.querySelector('.rt-ed').innerHTML = mfHtml(box.dataset.doc ? `<div class="body">${contractBody(ta.value, true)}</div>` : emailHtml(ta.value)); }
function rtRange(box, save) { const sel = window.getSelection(), ed = box.querySelector('.rt-ed'); if (save) { box._r = sel.rangeCount && ed.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null; return; } ed.focus(); if (box._r) { sel.removeAllRanges(); sel.addRange(box._r); } }
document.addEventListener('mousedown', e => { if (e.target.closest('.rt-bar button, .mf-add')) { const f = e.target.closest('form'); if (f && e.target.closest('.mf-add')) f.querySelectorAll('.rt').forEach(b => { if (b._last) rtRange(b, true); }); e.preventDefault(); } });   // keep the selected words selected
document.addEventListener('click', e => {
  const img = e.target.tagName === 'IMG' && e.target.closest('.rt-ed'); document.querySelectorAll('.rt').forEach(b => { const on = img && b.contains(img); b._img = on ? e.target : (b.contains(e.target) && e.target.closest('.rt-bar') ? b._img : null); b.querySelector('.rt-size').hidden = !b._img; if (on) rtImgBar(b); });
  const btn = e.target.closest('[data-rt-do]'); if (!btn) return; const box = btn.closest('.rt'), ed = box.querySelector('.rt-ed'), act = btn.dataset.rtDo, row = box.querySelector('.rt-link');
  if (act === 'bold' || act === 'italic' || act === 'underline') { ed.focus(); document.execCommand(act); }
  else if (/^justify/.test(act)) { ed.focus(); document.execCommand('styleWithCSS', false, true); document.execCommand(act); document.execCommand('styleWithCSS', false, false); }
  else if (act === 'plain') { rtRange(box); document.execCommand('removeFormat'); const s = window.getSelection(); ed.querySelectorAll('[data-fs]').forEach(x => { if (s.containsNode(x, true)) x.replaceWith(...x.childNodes); }); }
  else if (act === 'blk') { ed.focus(); document.execCommand('formatBlock', false, btn.dataset.b); }
  else if (act === 'list') { ed.focus(); document.execCommand('insertUnorderedList'); }
  else if (act === 'quote') { ed.focus(); const n = window.getSelection().anchorNode, inside = n && (n.nodeType === 1 ? n : n.parentElement).closest('blockquote'); document.execCommand('formatBlock', false, inside && ed.contains(inside) ? 'div' : 'blockquote'); }
  else if (act === 'field') return void fieldPanel(box);
  else if (act === 'signs') { rtRange(box, true); const r = box.querySelector('.rt-signrow'); r.hidden = !r.hidden; box.querySelector('.rt-fieldrow').hidden = true; return; }
  else if (act === 'link') { rtRange(box, true); row.hidden = !row.hidden; if (!row.hidden) row.querySelector('input').focus(); return; }
  else if (act === 'button') { rtRange(box, true); const r = box.querySelector('.rt-btnrow'); if (!r.hidden) { r.hidden = true; box._btn = null; return; } return void btnRow(box, null); }
  else if (act === 'btnsz' || act === 'btncol') { if (act === 'btnsz') box._b.sz = btn.dataset.z; else box._b.col = btn.dataset.c; btnLook(box); if (box._btn) btnPaint(box); return; }
  else if (act === 'btnrm') { if (box._btn) box._btn.remove(); box._btn = null; box.querySelector('.rt-btnrow').hidden = true; }
  else if (act === 'btnok') { const r = box.querySelector('.rt-btnrow'), g = k => r.querySelector(`[data-k=${k}]`).value.trim(), w = g('w').replace(/[\]\[|()]/g, ' ').trim(); let to = g('to') || g('u'), auto = !w && to === '{{file.link}}'; if (!w && !auto) return toast('Type the words on the button.', 'bad'); if (to && !/^(https?:\/\/|mailto:|\{\{)/i.test(to)) to = 'https://' + to; if (!/^(https?:\/\/[^\s)]+\.[^\s)]+|mailto:\S+|\{\{[\w.]+\}\}\S*)$/i.test(to)) return toast('Type the full address, starting with https://', 'bad');
    const h = mfHtml(mailBtn(auto ? '{{file.words}}' : esc(w), box._b.col, esc(to), box._b.sz)); if (box._btn) box._btn.outerHTML = h; else { rtRange(box); document.execCommand('insertHTML', false, '<br>' + h + '<br>'); if (!ed.querySelector('a.mbtn')) ed.insertAdjacentHTML('beforeend', '<br>' + h + '<br>'); } box._btn = null; r.hidden = true; }
  else if (act === 'linkok') { const inp = row.querySelector('input'); let u = inp.value.trim(); if (u && !/^(https?:\/\/|mailto:)/i.test(u)) u = 'https://' + u; if (!/^(https?:\/\/|mailto:)\S+$/i.test(u)) return toast('Type the full link, starting with https://', 'bad');
    rtRange(box); const sel = window.getSelection(); if (sel.isCollapsed) document.execCommand('insertHTML', false, `<a href="${esc(u)}">${esc(u)}</a> `); else document.execCommand('createLink', false, u); inp.value = ''; row.hidden = true; }
  else if (act === 'image') { rtRange(box, true); box.querySelector('.rt-file').click(); return; }
  else if (act === 'size' && box._img) { if (btn.dataset.w) box._img.setAttribute('width', btn.dataset.w); else box._img.removeAttribute('width'); box._img.style.width = btn.dataset.w ? btn.dataset.w + 'px' : ''; rtImgBar(box); }
  else if (act === 'shape' && box._img) return void rtShape(box, btn.dataset.k);
  rtSync(box);
});
// The picture that is selected in an editor: its width, its shape, and which part of it shows. A square or a circle is cut into a new
// copy of the picture, because many mail apps ignore a shape that is only asked for in the design.
const rtOrig = new Map();   // the picture each cut copy was made from, so the shape can be changed again while the window is open
function rtImgBar(box) { const i = box._img, bar = box.querySelector('.rt-size'), w = Number(i.getAttribute('width')) || Math.min(600, i.naturalWidth || 600), o = rtOrig.get(i.src) || { k: '' }, r = bar.querySelector('[data-rt-range=w]'); if (!r) return; r.value = w; bar.querySelector('.rt-px').textContent = w + ' px'; bar.querySelectorAll('[data-rt-do=shape]').forEach(b => b.classList.toggle('on', b.dataset.k === o.k)); const c = bar.querySelector('.rt-crop'); c.hidden = !o.k; if (o.k) c.querySelector('input').value = o.y; }
async function rtShape(box, k, y) {
  const img = box._img, was = rtOrig.get(img.src) || { src: img.src, k: '', y: 20 }, pos = y == null ? was.y : Number(y); if (!k) { img.src = was.src; box._img = img; rtImgBar(box); return rtSync(box); }
  try { const r = await fetch(/^\/api\/public\/asset\//.test(new URL(was.src).pathname) ? new URL(was.src).pathname : was.src, { credentials: 'omit' }), bmp = await createImageBitmap(await r.blob()), n = Math.min(bmp.width, bmp.height), z = Math.min(480, n), c = document.createElement('canvas'); c.width = c.height = z; const g = c.getContext('2d');
    if (k === 'circle') { g.beginPath(); g.arc(z / 2, z / 2, z / 2, 0, 7); g.clip(); } const dx = (bmp.width - n) * (bmp.width > bmp.height ? (y == null && !was.k ? 0.5 : pos / 100) : 0.5), dy = (bmp.height - n) * pos / 100; g.drawImage(bmp, dx, dy, n, n, 0, 0, z, z);
    const blob = await new Promise(d => c.toBlob(d, k === 'circle' ? 'image/png' : 'image/jpeg', 0.9)), url = await mailUpload(new File([blob], 'photo.' + (k === 'circle' ? 'png' : 'jpg'), { type: blob.type })), w = Number(img.getAttribute('width')) || 160;
    img.src = url; rtOrig.set(img.src, { src: was.src, k, y: pos }); img.setAttribute('width', Math.min(w, 200)); img.style.width = Math.min(w, 200) + 'px'; box._img = img; rtImgBar(box); rtSync(box);
  } catch (e) { toast('That picture could not be cut. Add it again with Image, then choose the shape.', 'bad'); } }
document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.rtRange; if (k !== 'w') return; e.stopPropagation(); const box = e.target.closest('.rt'); if (!box._img) return; box._img.setAttribute('width', e.target.value); box._img.style.width = e.target.value + 'px'; box.querySelector('.rt-px').textContent = e.target.value + ' px'; rtSync(box); });
document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.rtRange === 'y') { const box = e.target.closest('.rt'), o = box._img && rtOrig.get(box._img.src); if (o) rtShape(box, o.k, e.target.value); } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest('.rt-link')) { e.preventDefault(); e.target.closest('.rt-link').querySelector('button').click(); } });
document.addEventListener('input', e => { const ed = e.target.closest && e.target.closest('.rt-ed'); if (ed) rtSync(ed.closest('.rt')); });
/* ---------- pasting with the formatting kept ----------
   Words copied from HoneyBook, Word, Google Docs, an email or a web page arrive as HTML full of that page's own styling. pasteLines reads
   it into plain lines, each with its kind and its runs of words; pasteHtml writes them back with only what our editors can keep: titles
   and headings, bold, italic, underline, lists and their numbers, links, alignment, colors that are not just black or grey, and words
   that are bigger or smaller than the rest. Nothing of the other page's own code is ever put in: every word is escaped again and every
   link checked. Fields, buttons and pictures copied from one of our own editors come across as they are. */
const PST_SKIP = /^(SCRIPT|STYLE|TEMPLATE|IFRAME|OBJECT|EMBED|SVG|MATH|HEAD|TITLE|NOSCRIPT|SELECT|TEXTAREA|META|LINK|INPUT|VIDEO|AUDIO|CANVAS)$/i, PST_BLOCK = /^(P|DIV|H[1-6]|UL|OL|LI|BLOCKQUOTE|SECTION|ARTICLE|HEADER|FOOTER|MAIN|ASIDE|NAV|FORM|FIELDSET|FIGURE|FIGCAPTION|ADDRESS|DL|DT|DD|PRE|TABLE|THEAD|TBODY|TFOOT|CAPTION|HR|CENTER)$/;
const pstPx = v => { const m = /^([\d.]+)(px|pt|em|rem|%)?/.exec(String(v || '').trim()); if (!m) return { 'x-small': 10, small: 13, medium: 16, large: 18, 'x-large': 24 }[String(v).trim()] || 0; const n = Number(m[1]); return m[2] === 'pt' ? n * 4 / 3 : m[2] === 'em' || m[2] === 'rem' ? n * 16 : m[2] === '%' ? n * 0.16 : n; };
// Black, white and grey are the other page's ordinary text, and would vanish on a dark theme. Only a real color is kept.
const pstColor = v => { let h = /^#([0-9a-f]{3}|[0-9a-f]{6})\b/i.exec(v || ''), c; if (h) { h = h[1].length === 3 ? h[1].replace(/./g, '$&$&') : h[1]; c = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); } else { const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(v || ''); if (m) c = m.slice(1, 4).map(Number); else c = { red: [255, 0, 0], blue: [0, 0, 255], green: [0, 128, 0], purple: [128, 0, 128], orange: [255, 165, 0], maroon: [128, 0, 0], navy: [0, 0, 128] }[String(v || '').trim().toLowerCase()]; } return !c || Math.max(...c) - Math.min(...c) < 50 ? '' : '#' + c.map(x => Math.min(255, x).toString(16).padStart(2, '0')).join(''); };
const pstNum = (n, k) => { if (/alpha|latin|^a$/i.test(k)) { let s = ''; for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(97 + (x - 1) % 26) + s; return k === 'A' || /upper/.test(k) ? s.toUpperCase() : s; } if (/roman|^i$/i.test(k)) { let s = '', x = n; [[100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']].forEach(([v, c]) => { while (x >= v) { s += c; x -= v; } }); return k === 'I' || /upper/.test(k) ? s.toUpperCase() : s; } return String(n); };
function pasteLines(html) {
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html'), lines = []; let cur = [], ctx = { k: 'p', al: '', gap: 0 }, lead = '';
  const push = blank => { const runs = cur; cur = []; while (runs.length && !runs[0].raw && !(runs[0].t = runs[0].t.replace(/^[ \u00a0]+/, ''))) runs.shift(); while (runs.length && !runs[runs.length - 1].raw && !(runs[runs.length - 1].t = runs[runs.length - 1].t.replace(/[ \u00a0]+$/, ''))) runs.pop(); if (!runs.length) { if (blank) lines.push({ blank: 1 }); return; } lines.push({ k: ctx.item && ctx.item.n++ ? 'p' : ctx.k, al: ctx.al, gap: ctx.gap, pre: lead, runs }); lead = ''; };
  const add = (t, st) => { const l = cur[cur.length - 1]; if (/^ /.test(t) && (!l || (!l.raw && / $/.test(l.t)))) t = t.replace(/^ +/, ''); if (!t) return; if (l && !l.raw && ['b', 'i', 'u', 'a', 'c', 'f', 'z'].every(x => l[x] === st[x])) l.t += t; else cur.push({ t, b: st.b, i: st.i, u: st.u, a: st.a, c: st.c, f: st.f, z: st.z }); };
  const sub = (node, st, c) => { push(); const was = ctx; ctx = Object.assign({}, ctx, c); walk(node, st); push(); ctx = was; };
  const one = (node, st) => { const a = cur, b = lines.length, w = ctx; cur = []; ctx = Object.assign({}, ctx); walk(node, st); push(); cur = a; ctx = w; return lines.splice(b).filter(x => !x.blank); };   // what one table cell holds
  function walk(el, st0) { for (const n of el.childNodes) {
    if (n.nodeType === 3) { let t = n.nodeValue; if (st0.u && /^[\u00a0\s]{6,}$/.test(t) && /\u00a0{3}/.test(t)) t = '________'; if (st0.pre && /\n/.test(t)) { t.replace(/\r/g, '').split('\n').forEach((x, i) => { if (i) push(1); add(x.replace(/\t/g, ' '), st0); }); continue; } add((st0.up ? t.toUpperCase() : t).replace(/[ \t\r\n\u200b]+/g, ' '), st0); continue; }
    if (n.nodeType !== 1 || PST_SKIP.test(n.nodeName)) continue; const tag = n.nodeName.toUpperCase(), css = n.getAttribute('style') || '', g = k => { const m = new RegExp('(?:^|;)\\s*' + k + '\\s*:\\s*([^;]+)', 'i').exec(css); return m ? m[1].trim() : ''; };
    if (/mso-list\s*:\s*ignore/i.test(css)) { const m = n.textContent.replace(/[\s\u00a0]+/g, ''); if (/^\(?[0-9a-z]{1,5}([.][0-9a-z]{1,4})*[.)]+$/i.test(m) && m !== 'o') lead = m + ' '; else ctx.k = 'li'; continue; }
    if (/^none$/i.test(g('display')) || /^hidden$/i.test(g('visibility')) || n.classList.contains('Apple-interchange-newline')) continue;
    if (tag === 'BR') { push(1); continue; }
    if (tag === 'SPAN' && n.classList.contains('mf') && n.dataset.f) { cur.push({ raw: 1, t: '{{' + n.dataset.f.replace(/[^\w.]/g, '') + '}}' }); continue; }
    if (tag === 'A' && n.hasAttribute('data-btn')) { cur.push({ raw: 1, btn: [n.textContent.trim(), /^#[0-9a-f]{6}$/i.test(n.dataset.btn) ? n.dataset.btn : '', n.getAttribute('href') || '', n.dataset.sz || ''], t: n.textContent }); continue; }
    if (tag === 'IMG') { const src = n.getAttribute('src') || ''; if (/^https:\/\/[^\s"'<>()]+$/i.test(src)) cur.push({ raw: 1, img: [src, n.getAttribute('alt') || '', parseInt(n.getAttribute('width') || g('width'), 10) || 0], t: '' }); continue; }
    const st = Object.assign({}, st0), fw = g('font-weight') || (/(^|;)\s*font\s*:[^;]*\bbold\b/i.test(css) ? 'bold' : ''), fs = g('font-style'), td = g('text-decoration-line') || g('text-decoration'), ws = g('white-space'), sz = g('font-size'), ff = g('font-family') || (tag === 'FONT' && n.getAttribute('face')) || '', col = g('color') || (tag === 'FONT' && n.getAttribute('color')) || '', tt = g('text-transform');
    if (tag === 'B' || tag === 'STRONG' || tag === 'TH') st.b = 1; if (tag === 'I' || tag === 'EM' || tag === 'CITE') st.i = 1; if (tag === 'U' || tag === 'INS') st.u = 1; if (fw) st.b = /bold|^[6-9]00/i.test(fw) ? 1 : 0; if (fs) st.i = /italic|oblique/i.test(fs) ? 1 : 0; if (/underline/i.test(td)) st.u = 1; if (ws) st.pre = /^(pre|pre-wrap|pre-line|break-spaces)/i.test(ws) ? 1 : 0; if (tag === 'PRE') st.pre = 1; if (tt) st.up = /uppercase/i.test(tt) ? 1 : 0;
    if (sz) st.z = Math.round((/em$|%$/.test(sz) && !/rem$/.test(sz) ? pstPx(sz) / 16 * (st0.z || 16) : pstPx(sz)) * 10) / 10 || st0.z; if (n.dataset.fs) st.z = Number(n.dataset.fs) || st.z; if (ff) { const f = ff.replace(/["']/g, '').split(',')[0].trim().toLowerCase(); st.f = FMT_FONTS.find(x => x.toLowerCase() === f) || ''; } if (col && !/^(inherit|initial|unset|currentcolor)/i.test(col)) st.c = pstColor(col);
    if (tag === 'A') { const h = (n.getAttribute('href') || '').trim(); if (/^(https?:\/\/|mailto:)[^\s"'<>()]+$/i.test(h)) { st.a = h; st.u = 0; st.c = ''; } }
    if (!PST_BLOCK.test(tag)) { if (/^(block|flex|grid|list-item)$/i.test(g('display'))) sub(n, st, {}); else walk(n, st); continue; }
    if (tag === 'HR') { push(); continue; }
    const c = {}, al = (g('text-align') || n.getAttribute('align') || (tag === 'CENTER' ? 'center' : '')).toLowerCase(); if (al) c.al = /^(center|right|justify)$/.test(al) ? al : ''; if (/^H[1-6]$/.test(tag)) { c.k = tag.toLowerCase(); if (!fw) st.b = 0; }
    const mt = g('margin-top') || g('margin').split(/\s+/)[0], mb = g('margin-bottom') || g('margin').split(/\s+/)[2] || g('margin').split(/\s+/)[0]; const far = parseFloat(mt) > 3 || parseFloat(mb) > 3 ? 1 : 0; if (/^(P|H[1-6]|BLOCKQUOTE|PRE|FIGURE)$/.test(tag)) c.gap = mt || mb ? far : 1; else if (far && (tag === 'DIV' || tag === 'SECTION')) c.gap = 1;
    if (tag === 'UL' || tag === 'OL') { push(); let at = parseInt(n.getAttribute('start'), 10) || 1; const kind0 = g('list-style-type') || n.getAttribute('type') || ''; const was = ctx; ctx = Object.assign({}, ctx, c);
      for (const li of n.childNodes) { if (li.nodeType !== 1) continue; if (li.nodeName !== 'LI') { const t = document.createElement('div'); t.appendChild(li.cloneNode(true)); walk(t, st); continue; } const ls = (/list-style-type\s*:\s*([\w-]+)/i.exec(li.getAttribute('style') || '') || [])[1] || kind0, num = /^(decimal|lower|upper|[aAiI1]$)/.test(ls) || (tag === 'OL' && !/^(disc|circle|square|none)$/.test(ls)); if (li.value && li.hasAttribute('value')) at = li.value;
        lead = num ? pstNum(at++, ls) + '. ' : ''; const w2 = ctx; ctx = Object.assign({}, ctx, { k: num ? 'num' : 'li', gap: 0, item: { n: 0 } }); const ist = Object.assign({}, st), lw = /font-weight\s*:\s*([^;]+)/i.exec(li.getAttribute('style') || ''), lz = /font-size\s*:\s*([^;]+)/i.exec(li.getAttribute('style') || ''), lf = /font-style\s*:\s*italic/i.test(li.getAttribute('style') || ''); if (lw) ist.b = /bold|^[6-9]00/i.test(lw[1].trim()) ? 1 : 0; if (lz) ist.z = Math.round(pstPx(lz[1]) * 10) / 10 || ist.z; if (lf) ist.i = 1; walk(li, ist); push(); ctx = w2; lead = ''; }
      ctx = was; continue; }
    if (tag === 'TABLE') { push(); n.querySelectorAll('tr').forEach(tr => { if (tr.closest('table') !== n) return; const cells = [...tr.children].map(td2 => one(td2, Object.assign({}, st, td2.nodeName === 'TH' ? { b: 1 } : {}))).filter(x => x.length); if (!cells.length) return; if (cells.length > 1 && cells.every(x => x.length === 1)) { const runs = []; cells.forEach((x, i) => { if (i) runs.push({ t: ' | ' }); if (x[0].pre) runs.push({ t: x[0].pre }); runs.push(...x[0].runs); }); lines.push({ k: 'p', al: '', gap: 0, pre: '', runs }); } else cells.forEach(x => lines.push(...x)); }); continue; }
    if (/mso-list\s*:\s*l\d/i.test(css)) { c.k = 'p'; c.gap = 0; c.item = null; }
    if (ctx.k === 'li' || ctx.k === 'num') { delete c.k; c.gap = 0; }
    if (/^P$/.test(tag) && !n.textContent.replace(/[\s\u00a0]/g, '') && !n.querySelector('img')) { push(); lines.push({ blank: 1 }); continue; }
    sub(n, st, c);
  } }
  const edge = doc.body.textContent; walk(doc.body, { b: 0, i: 0, u: 0, a: '', c: '', f: '', z: 0 }); push(); while (lines.length && lines[0].blank) lines.shift(); while (lines.length && lines[lines.length - 1].blank) lines.pop(); if (lines.length === 1) Object.assign(lines[0], { sl: /^[ \u00a0]/.test(edge), sr: /[ \u00a0]$/.test(edge) }); return lines;
}
// The most common value among the words: the other page's ordinary size and font, which our own takes the place of.
const pstMost = (lines, k) => { const o = {}; lines.forEach(l => (l.runs || []).forEach(r => { if (!r.raw) o[r[k] || ''] = (o[r[k] || ''] || 0) + r.t.length; })); return Object.keys(o).sort((a, b) => o[b] - o[a])[0] || ''; };
/* `how`: 'doc' a contract or other document, 'inc' the list of what is included, 'mail' an email. `more`: there are words in the box already, so nothing becomes its title. Gives back HTML for the editor. */
function pasteHtml(html, how, more) {
  const L = pasteLines(html), T = L.filter(l => !l.blank); if (!T.length) return ''; const base = Number(pstMost(T, 'z')) || 0, font = pstMost(T, 'f'), doc = how !== 'mail', text = l => l.runs.map(r => r.t).join(''), ranks = [...new Set(T.map(l => l.k).filter(k => /^h[1-6]$/.test(k)))].sort(), tags = ranks.length, titled = tags && T[0].k === ranks[0] && T.filter(l => l.k === ranks[0]).length === 1 && (T.length > 2 || ranks[0] === 'h1') && !more ? 2 : 3, rel = z => (base && z ? z / base : 1);
  T.forEach((l, i) => { const t = text(l), s = l.runs.filter(r => r.t.trim()).map(r => rel(r.z)), lo = s.length ? Math.min(...s) : 1, hi = s.length ? Math.max(...s) : 1; l.short = t.length < 130;
    if (l.k === 'h6' && hi <= 0.9) l.small = 1; else if (/^h[1-6]$/.test(l.k)) l.h = Math.min(4, ranks.indexOf(l.k) + titled); else if (l.k !== 'li' && l.short && lo >= 1.5) l.h = more || tags || T.slice(0, i).some(x => x.h === 2) ? 3 : 2; else if (l.k !== 'li' && l.short && lo >= 1.18) l.h = 3; else if (l.k === 'p' && hi <= 0.86) l.small = 1;
    if (/_{3,}/.test(t)) l.runs.forEach(r => { r.u = 0; r.c = r.f = ''; r.z = 0; }); });   // a line to write on: the marks would get in the way of turning it into a blank
  const inl = l => { const head = !!l.h && doc, all = l.runs.filter(r => r.t.trim() && !r.raw).every(r => r.b); return esc(l.pre || '') + l.runs.map(r => { if (r.btn) return doc ? esc(r.t) : /^(https?:\/\/|mailto:|\{\{)[^\s"<>]*$/i.test(r.btn[2]) ? mailBtn(esc(r.btn[0]), r.btn[1], esc(r.btn[2]), r.btn[3]) : esc(r.btn[0]); if (r.img) return doc ? '' : `<img src="${esc(r.img[0])}" alt="${esc(r.img[1])}"${r.img[2] >= 20 && r.img[2] < 2000 ? ` width="${r.img[2]}"` : ''} style="max-width:100%;height:auto;border:0">`; if (r.raw) return r.t;
      const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(r.t.replace(/\u00a0/g, ' ')); let t = esc(m[2]); if (!t) return m[1] + m[3]; if (r.a) t = `<a href="${esc(r.a)}">${t}</a>`; if (r.u) t = `<u>${t}</u>`; if (r.i) t = `<i>${t}</i>`; if (r.b && !(head && all)) t = `<b>${t}</b>`;
      if (how !== 'inc') { const q = rel(r.z), z = !head && !l.small && r.z && (q >= 1.15 || q <= 0.86) ? Math.max(9, Math.min(48, Math.round(q * 15))) : 0, f = r.f && r.f !== font ? r.f : ''; if (z || f || r.c) t = `<font${f ? ` face="${f}"` : ''}${r.c ? ` color="${r.c}"` : ''}><span${z ? ` data-fs="${z}" style="font-size:${z}px"` : ''}>${t}</span></font>`; }
      return m[1] + t + m[3]; }).join(''); };
  if (T.length === 1 && T[0].k === 'p' && !T[0].al && !T[0].h) return (T[0].sl ? '&nbsp;' : '') + inl(T[0]) + (T[0].sr ? '&nbsp;' : '');   // a few words: they join the line they are pasted into
  const out = []; if (doc) { let ul = []; const flush = () => { if (ul.length) out.push('<ul>' + ul.join('') + '</ul>'); ul = []; }; T.forEach(l => { const al = l.al && how !== 'inc' ? ` style="text-align:${l.al}"` : '', h = inl(l); if (!h.trim()) return; if (l.k === 'li') return ul.push(`<li${al}>${h}</li>`); flush(); const tag = l.h ? 'h' + (how === 'inc' ? 3 : l.h) : l.small && how === 'doc' ? 'h6' : 'p'; out.push(`<${tag}${al}>${h}</${tag}>`); }); flush(); return out.join(''); }
  const spaced = L.some(l => l.blank); let prev = null;   // empty lines between paragraphs: the writer's own spacing is used as it is
  L.forEach(l => { if (l.blank) { out.push('<div><br></div>'); prev = null; return; } if (!spaced && prev && (l.gap || prev.gap || l.h || ((l.k === 'li' || l.k === 'num') !== (prev.k === 'li' || prev.k === 'num')))) out.push('<div><br></div>'); let h = inl(l); if (l.h && !/^<b>[\s\S]*<\/b>$/.test(h)) h = `<b>${h.replace(/<\/?b>/g, '')}</b>`; if (l.k === 'li') h = '• ' + h; if (!h.trim()) return; const al = /^(center|right)$/.test(l.al) ? l.al : ''; out.push(`<div${al ? ` align="${al}" style="text-align:${al}"` : ''}>${h}</div>`); prev = l; }); return out.join('');
}
document.addEventListener('paste', e => { const ed = e.target.closest && e.target.closest('.rt-ed'); if (!ed) return; const box = ed.closest('.rt'), cb = e.clipboardData || window.clipboardData, name = (box.querySelector('.rt-src') || {}).name; e.preventDefault(); let h = ''; try { h = pasteHtml(cb.getData('text/html'), box.dataset.doc ? (name === 'inc[]' || name === 'desc' ? 'inc' : 'doc') : 'mail', !!ed.textContent.trim()); } catch (x) { h = ''; }
  if (!h) { document.execCommand('insertText', false, cb.getData('text/plain')); return rtSync(box); } rtPaste(box, mfHtml(h)); });
// Put in where the cursor is, in a way Undo can take back.
function rtPaste(box, h) { const ed = box.querySelector('.rt-ed'), blocks = /^<(p|h\d|ul|div)\b/.test(h), empty = !ed.textContent.trim() && !ed.querySelector('img,.mf,.mbtn'); ed.focus(); document.execCommand('styleWithCSS', false, false);
  if (empty && blocks) { const s = window.getSelection(), r = document.createRange(); r.selectNodeContents(ed.querySelector('.body') || ed); s.removeAllRanges(); s.addRange(r); }
  else if (empty && box.dataset.doc) h = `<p>${h}</p>`;
  document.execCommand('insertHTML', false, h); rtSync(box); }
document.addEventListener('change', async e => {
  if (!e.target.classList || !e.target.classList.contains('rt-file')) return; const box = e.target.closest('.rt'), file = e.target.files[0]; e.target.value = ''; if (!file) return;
  try { const url = await mailUpload(file); rtRange(box); document.execCommand('insertHTML', false, `<img src="${esc(url)}" alt="" width="320">`); rtSync(box); } catch (err) { toast(err.message || 'That image could not be added.', 'bad'); }
});

// Each table cell remembers its column's heading, so a phone (which stacks a row's values) can say what a number is.
function labelTables() { document.querySelectorAll('#content table.tbl').forEach(t => { const heads = [...t.querySelectorAll('thead th')].map(h => h.textContent.trim()); t.querySelectorAll('tbody tr').forEach(r => [...r.children].forEach((td, i) => { if (heads[i]) td.dataset.th = heads[i]; })); }); }
const renderBase = render; render = function () { const r = renderBase.apply(this, arguments); try { labelTables(); } catch (e) { } return r; };

/* ---------- search: everything in the CRM ----------
   People and projects first, then what was said (emails, texts, notes), then documents, tasks, stages and pages. */
// What each lead and contact can be found by, put together once and used while somebody types.
let HAY = { at: 0 };
function hayNow() {
  if (HAY.p === S.projects && HAY.c === S.contacts && HAY.n === S.projects.length + '|' + S.contacts.length && Date.now() - HAY.at < 5000) return HAY;
  const cf = typeof czFields === 'function' ? czFields().map(f => f.id) : [], low = l => l.filter(Boolean).join(' ').toLowerCase(), used = new Set(S.projects.map(p => p.contactId));
  HAY = { at: Date.now(), p: S.projects, c: S.contacts, n: S.projects.length + '|' + S.contacts.length, leads: S.projects.map(p => { const c = contactOf(p); return low([p.name, p.venue, p.city, p.source, p.referrer, p.notes, c.name, c.partnerName, c.email, c.phone].concat(cf.map(k => cfVal(p, k)))); }), people: S.contacts.map(c => (used.has(c.id) ? '' : low([c.name, c.partnerName, c.email, c.phone]))) };
  return HAY;
}
function searchAll(q) {
  const H = hayNow(), firstN = (list, hay, n) => { const l = []; for (let i = 0; i < list.length && l.length < n; i++) if (hay[i] && hay[i].includes(q)) l.push(list[i]); return l; };
  const has = (...xs) => xs.filter(Boolean).join(' ').toLowerCase().includes(q), out = [], cut = (t, n = 70) => { t = String(t || '').replace(/\s+/g, ' ').trim(); const i = t.toLowerCase().indexOf(q); return i > 30 ? '…' + t.slice(i - 20, i - 20 + n) : t.slice(0, n); };
  const add = (kind, title, sub, to, tab) => out.push(`<button data-act="go" data-to="${to}"${tab ? ` data-tab="${tab}"` : ''}><span><b>${esc(title)}</b><br><span class="small muted">${esc(sub || '')}</span></span><span class="small muted nowrap">${kind}</span></button>`);
  const who = p => { const c = contactOf(p) || {}, n = String(c.name ? coupleName(c) : '').trim(); return n && !String(p.name || '').toLowerCase().includes(n.toLowerCase()) && !String(p.name || '').toLowerCase().includes(String(c.name).toLowerCase()) ? n : ''; };   // the person, when the lead is named after a business
  const pn = id => { const p = proj(id); return p ? p.name + (who(p) ? ' (' + who(p) + ')' : '') : ''; }, lim = (list, n) => list.slice(0, n);
  firstN(S.projects, H.leads, 6).forEach(p => add(p.status === 'lost' ? 'Lost' : p.bookedAt ? 'Client' : 'Lead', projLabel(p), [who(p), stage(p.stage).name, p.venue, contactOf(p).email].filter(Boolean).join(' · '), 'project-' + p.id));
  firstN(S.contacts, H.people, 3).forEach(c => add('Contact', c.name, c.email, 'contacts'));
  lim(S.messages.filter(m => proj(m.projectId) && has(m.subject, m.body)).sort((a, b) => String(b.ts).localeCompare(String(a.ts))), 4).forEach(m => add('Email', m.subject || '(no subject)', pn(m.projectId) + ' · ' + cut(m.body), 'project-' + m.projectId, 'emails'));
  lim((S.texts || []).filter(t => proj(t.projectId) && has(t.body)).sort((a, b) => String(b.ts).localeCompare(String(a.ts))), 3).forEach(t => add('Text', cut(t.body, 50), pn(t.projectId), 'project-' + t.projectId, 'texts'));
  lim(S.tasks.filter(t => !t.hidden && has(t.title, t.notes)), 3).forEach(t => add(t.done ? 'Task, done' : 'Task', t.title, pn(t.projectId), t.projectId && proj(t.projectId) ? 'project-' + t.projectId : 'tasks', t.projectId ? 'tasks' : ''));
  lim(S.invoices.filter(i => proj(i.projectId) && has(i.number, i.title)), 3).forEach(i => add('Invoice', i.number + (i.title ? ' · ' + i.title : ''), pn(i.projectId), 'project-' + i.projectId, 'files'));
  lim(S.contracts.filter(c => proj(c.projectId) && has(c.title)), 3).forEach(c => add('Contract', c.title, pn(c.projectId), 'project-' + c.projectId, 'files'));
  lim(S.proposals.filter(x => proj(x.projectId) && has(x.title)), 2).forEach(x => add('Proposal', x.title, pn(x.projectId), 'project-' + x.projectId, 'files'));
  lim(S.projects.filter(p => (p.activity || []).some(a => a.kind === 'note' && has(a.text))), 2).forEach(p => add('Note', p.name, cut(p.activity.find(a => a.kind === 'note' && has(a.text)).text), 'project-' + p.id));
  lim((typeof stagesShown === 'function' ? stagesShown() : stagesOn()).filter(st => has(st.name)), 2).forEach(st => add('Stage', st.name, activeProjects().filter(p => p.stage === st.id).length + ' in this stage', 'pipeline'));
  navNow().forEach(sec => sec[2].forEach(([r, l]) => { if (has(l) && out.length < 16) add('Page', l, sec[1], r); }));
  return out.slice(0, 16).join('');
}
/* ---------- the + button: the things people start most ---------- */
const QUICK = [['lead.new', 'New lead', 'Add someone who got in touch'], ['quick.task', 'New task', 'Something to remember'], ['do.pick', 'New proposal', 'Pick the client, then build it', '', 'proposal'], ['do.pick', 'Send a contract', 'Pick the client, then the contract', '', 'contract'], ['do.pick', 'New invoice', 'Pick the client, then the amount', '', 'invoice'], ['quick.go', 'Book a call', 'Open your scheduler', 'scheduler'], ['calls.rec', 'Record a call', 'Video, transcript and notes in one place'], ['quick.claude', 'Ask your AI', 'Have ChatGPT, Claude or another do it for you']];
ACT['quick.open'] = () => openModal('What do you want to add?', `<div class="quick" id="quick">${QUICK.map(q => `<button type="button" class="quick-b" data-act="${q[0]}"${q[3] ? ` data-to="${q[3]}"` : ''}${q[4] ? ` data-kind="${q[4]}"` : ''}><b>${q[1]}</b><span class="small muted">${q[2]}</span></button>`).join('')}</div>`, { noFocus: true });
ACT['quick.go'] = d => { closeModal(); go(d.to); };
ACT['quick.task'] = () => openModal('New task', `<form data-form="quick.task"><div class="fgrid">${fld('What needs doing', 'title', '', { req: 1, full: 1 })}${fld('Due', 'due', today(), { type: 'date' })}</div>${foot('Add task')}</form>`);
FORM['quick.task'] = v => { if (!String(v.title || '').trim()) return toast('Type the task.', 'bad'); addTask({ title: String(v.title).trim(), due: v.due || '', who: typeof taskWhoNew === 'function' ? taskWhoNew('') : '' }); closeModal(); toast('Task added'); commit(); };
/* The studio's own AI does the work, through the connection on the Integrations page. There is no AI inside the CRM: a button here opens the assistant they
   use with the request already typed, so nobody pays for an API. Which one is their choice (settings.meta.ai), and no button names one until they have picked.
   ask: the start of an address that takes the request. Without it the request is copied and the assistant opened, ready to paste. */
const AIS = {
  chatgpt: { name: 'ChatGPT', ask: 'https://chatgpt.com/?q=', home: 'https://chatgpt.com/' },
  claude: { name: 'Claude', ask: 'https://claude.ai/new?q=', home: 'https://claude.ai/new' },
  gemini: { name: 'Gemini', home: 'https://gemini.google.com/app' },
  grok: { name: 'Grok', ask: 'https://grok.com/?q=', home: 'https://grok.com/' },
  muse: { name: 'Muse', home: '' },
  other: { name: 'Another', home: '' }
};
// The one they picked, else the only one that is connected.
const aiKey = () => { const m = ((S.settings || {}).meta || {}).ai; if (AIS[m]) return m; const l = typeof ME === 'object' && ME && ME.claude && ME.claude.list || [], k = [...new Set(l.map(x => Object.keys(AIS).find(y => AIS[y].name === x.app)).filter(Boolean))]; return k.length === 1 ? k[0] : ''; };
const aiName = (cap) => { const k = aiKey(); return k && k !== 'other' ? AIS[k].name : cap ? 'Your AI' : 'your AI'; };
const aiUrl = t => { const x = AIS[aiKey()] || {}; return x.ask ? x.ask + encodeURIComponent(t) : ''; };
/* The Claude app on this computer instead of a browser tab. It is chosen per computer, since the app has to be installed there. If the app does not
   come up, the same request is offered in the browser. */
const claudeApp = () => { try { return localStorage.getItem('elevate-claude') === 'app'; } catch (e) { return false; } };
const claudeAppBox = () => (aiKey() !== 'claude' || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ? '' : `<label class="check" style="margin:12px 0 0"><input type="checkbox" data-chg="claude.app" id="claude-app" ${claudeApp() ? 'checked' : ''}><span>Open the Claude app on this computer, not the browser</span></label>`);
CHG['claude.app'] = on => { try { if (on) localStorage.setItem('elevate-claude', 'app'); else localStorage.removeItem('elevate-claude'); } catch (e) { return toast('This browser does not keep that choice.', 'bad'); } toast(on ? 'Requests open in the Claude app' : 'Requests open in the browser'); };
function aiOpen(q) {
  const k = aiKey(), x = AIS[k]; if (!x) return toast('Pick the AI you use first.', 'bad');
  if (!x.ask) { const done = () => { if (x.home) window.open(x.home, '_blank', 'noopener'); toast(x.home ? `Copied. Paste it into ${x.name}.` : 'Copied. Paste it into your AI.'); }; try { navigator.clipboard.writeText(q).then(done, () => toast('Select the words and copy them.', 'bad')); } catch (e) { toast('Select the words and copy them.', 'bad'); } return; }
  if (k !== 'claude' || !claudeApp()) return window.open(aiUrl(q), '_blank', 'noopener'); let left = false; const gone = () => { left = true; }; window.addEventListener('blur', gone, { once: true }); document.addEventListener('visibilitychange', gone, { once: true });
  const a = document.createElement('a'); a.href = 'claude://claude.ai/new?q=' + encodeURIComponent(String(q).slice(0, 13000)); a.dataset.app = '1'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => { window.removeEventListener('blur', gone); document.removeEventListener('visibilitychange', gone); if (!left && document.hasFocus()) openModal('Did the Claude app open?', `<p>If nothing happened, the app may not be installed on this computer.</p><div class="modal-foot"><button class="btn" data-act="modal.close">It opened</button><a class="btn primary" href="${esc(aiUrl(q))}" target="_blank" rel="noopener" data-web="1">Open it in the browser</a></div>`, { noFocus: true }); }, 2500);
}
ACT['ai.go'] = d => aiOpen(d.q);
// Which assistant they use. Shown wherever a request can be sent to one.
const aiPick = back => `<div class="ai-pick" role="group" aria-label="Which AI do you use?"><b class="small">Which AI do you use?</b><div class="row" style="gap:6px;margin-top:6px">${Object.keys(AIS).map(k => `<button type="button" class="btn sm ${aiKey() === k ? 'primary' : ''}" data-act="ai.pick" data-k="${k}" data-back="${back || ''}" aria-pressed="${aiKey() === k}">${AIS[k].name}</button>`).join('')}</div></div>`;
ACT['ai.pick'] = d => { if (!AIS[d.k]) return; S.settings.meta.ai = d.k; commit(); if (d.back === 'site') ACT['site.claude'](); else if (d.back) ACT['claude.ask']({ topic: d.back }); };
const aiBtnSay = () => { const x = AIS[aiKey()]; return !x ? 'Send it' : x.ask ? 'Open in ' + x.name : x.home ? 'Copy and open ' + x.name : 'Copy it'; };
const aiAsks = l => `<div class="sb-asks">${l.map(t => `<button type="button" class="sb-ask" data-act="ai.go" data-q="${esc(t)}"><span>${esc(t)}</span><b>${esc(aiBtnSay())}</b></button>`).join('')}</div>`;
const CLAUDE_ASKS = {
  any: ['Look at my pipeline in Elevate and tell me who I should follow up with today, and draft each message.', 'Go through my leads in Elevate and write a personal reply to everyone who has not had one.', 'Summarize this month in my Elevate CRM: new leads, calls, bookings and what is overdue.', 'Add a task in Elevate for each client whose contract is still unsigned.'],
  website: ['Add a page for my albums and prints to my Elevate website, in the same style as the rest of my site.', 'Rewrite my Elevate website home page in my own voice. Ask me five questions first.', 'Change the layout of the reviews on my Elevate website so one large review shows at a time.', 'Build me a completely custom website in Elevate from scratch. Ask me what I want first.'],
  proposal: ['Make a proposal template in Elevate that matches my website. Ask me for my website address and my packages first.', 'Write a proposal in Elevate for my newest lead using my packages, and show it to me before anything is sent.'],
  contract: ['Create a contract template in Elevate from the contract I paste in next. Keep my wording exactly.', 'Read my contract template in Elevate and tell me what is unclear or missing. Do not change it.'],
  email: ['Rewrite my email templates in Elevate so they sound like me. Ask me for three emails I have written first.', 'Make a workflow in Elevate that follows up three times with leads who have not replied.'],
  gallery: ['Write the delivery email for my newest gallery in Elevate, warm and short, and show it to me first.']
};
const claudeAsk = (topic, label) => `<button type="button" class="btn sm claude-b" data-act="claude.ask" data-topic="${topic}">${label || 'Ask ' + esc(aiName())}</button>`;
ACT['claude.ask'] = d => { const list = CLAUDE_ASKS[d.topic] || [], asks = list.length ? list : CLAUDE_ASKS.any, k = aiKey();
  openModal('Ask ' + aiName(), `${aiPick(d.topic || 'any')}<p style="margin-top:12px">${k ? 'Pick a request, or type your own. It does the work inside Elevate.' : 'Elevate works with the AI you already have. Pick yours, then choose a request.'}</p><p class="small muted" style="margin:6px 0 12px">First time? Connect it once on the <a href="#connections" data-act="go" data-to="connections">Integrations</a> page.</p>${aiAsks(asks)}<form data-form="claude.own" class="row" style="gap:8px;flex-wrap:nowrap"><input class="inp" name="q" placeholder="Or type what you want done" aria-label="Your own request" style="flex:1;min-width:0"><button class="btn primary">${esc(aiBtnSay())}</button></form>${claudeAppBox()}`, { noFocus: true }); };
const claudeCard = (topic, text) => `<div class="card claude-card" style="margin-top:14px"><div class="row between"><div class="grow"><b>Do it with ${esc(aiName())}</b><div class="small muted">${esc(text)}</div></div>${claudeAsk(topic)}</div></div>`;
ACT['quick.claude'] = () => ACT['claude.ask']({ topic: 'any' });
FORM['claude.own'] = v => { const q = String(v.q || '').trim(); if (!q) return toast('Type what you want done.', 'bad'); aiOpen(q + ' (in my Elevate CRM)'); };
