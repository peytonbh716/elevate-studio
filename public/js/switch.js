'use strict';
/* Moving to Elevate from another CRM, start to finish, and the sign-up screen that asks what Elevate is for.
   The promise of this file: nothing here ever sends, charges or asks a client for anything. Someone who is still paying in the old CRM stays there
   (p.away, engine.js) until the owner moves them, one at a time, and someone who signed there (p.signedIn) is never asked to sign again. */

/* ---------- what do you want Elevate for? ----------
   Unticking hides pages from the menu. It never deletes or locks anything: the page still opens from search, and one press shows it all again.
   What was hidden here is remembered in custom.pickHid, so ticking it again only undoes this screen, never a page hidden by hand. */
const PICKS = [
  ['galleries', 'Galleries', 'Deliver photos and films, and sell prints.', ['delivery', 'store', 'sales'], 'delivery'],
  ['editing', 'Editing', 'An editing board and a planner for deadlines.', ['production', 'editplan'], 'delivery'],
  ['team', 'A team', 'Second shooters, editors, shared files and pay.', ['crew', 's:hub'], ''],
  ['website', 'My website', 'Build your site and blog here.', ['s:website'], ''],
  ['social', 'Social posts', 'Make and plan posts.', ['social'], ''],
  ['texting', 'Texts and Instagram', 'Answer them next to your emails.', ['texts', 'instagram'], ''],
  ['list', 'An email list', 'Newsletters to past leads and clients.', ['list'], ''],
  ['calls', 'Recorded calls', 'Record sales calls and get notes.', ['calls'], ''],
  ['ads', 'Ads', 'See what your ads bring in.', ['ads'], ''],
  ['workflows', 'Automatic emails', 'Follow-ups and reminders that send by themselves.', ['workflows'], '']
];
const PICK_ICON = {
  galleries: 'M3 6.5A2.5 2.5 0 015.5 4h13A2.5 2.5 0 0121 6.5v11a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 17.5zM3.5 17l5-5.5 4 4 3-3 5 5M15.5 8.6h.01',
  editing: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4M4 12h16',
  team: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c0-3.6 3-5.5 6.5-5.5s6.5 1.9 6.5 5.5M16 4.4a3.5 3.5 0 010 6.2M18 14.9c2.2.7 3.5 2.4 3.5 5.1',
  website: 'M3 6a2 2 0 012-2h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2zM3 9h18M6 6.5h.01M8.5 6.5h.01M7 13h5M7 16h8',
  social: 'M12 20s-8-4.6-8-10.4A4.4 4.4 0 0112 7a4.4 4.4 0 018 2.6C20 15.4 12 20 12 20z',
  texting: 'M4 5.5h16v11H10l-5 4v-4H4zM8 11h.01M12 11h.01M16 11h.01',
  list: 'M3 6h18v12H3zM3.5 6.5L12 13l8.5-6.5',
  calls: 'M3 7h11v10H3zM14 11l7-4v10l-7-4',
  ads: 'M4 20V13M10 20V8M16 20v-9M4 8l6-4 6 3 5-4',
  workflows: 'M13 3L5 13.5h6L10 21l9-11h-6.5z'
};
const pickHas = x => x[3].some(k => (/^s:/.test(k) ? NAV.some(g => g[0] === k.slice(2)) : NAV.some(g => g[2].some(y => y[0] === k))));
const pickHid = () => Object.keys(czGet().pickHid || {});
const pickLink = () => (pickHid().length ? '<button type="button" class="nav-edit" data-act="pick.open" id="nav-pick">Add features</button>' : '');
const pickOn = x => !x[3].some(k => ((czGet().nav || {}).hidden || {})[k] || (/^s:/.test(k) ? false : ((czGet().nav || {}).hidden || {})['s:' + (NAV.find(g => g[2].some(y => y[0] === k)) || [''])[0]]));
/* on: the keys that stay in the menu; null shows everything. */
function pickApply(on) {
  const c = czEdit(), nav = (c.nav = Object.assign({}, c.nav)), hid = (nav.hidden = Object.assign({}, nav.hidden)), mine = Object.assign({}, c.pickHid), kind = (c.kindHid = Object.assign({}, c.kindHid)); c.shown = Object.assign({}, c.shown);
  PICKS.filter(pickHas).forEach(x => x[3].forEach(k => {
    if (!on || on.includes(x[0])) { if (hid[k]) { delete hid[k]; delete kind['nav:' + k]; } delete mine[k]; if (on && !/^s:/.test(k)) c.shown[k] = true; } else if (!hid[k]) { hid[k] = true; mine[k] = true; } }));
  // A section with none of its pages left goes too, and comes back with the first of them.
  NAV.filter(g => !NAV_LOCK.includes('s:' + g[0])).forEach(g => { const k = 's:' + g[0], none = g[2].every(p => hid[p[0]]); if (none && !hid[k]) { hid[k] = true; mine[k] = true; } else if (!none && mine[k] && !PICKS.some(x => x[3].includes(k) && on && !on.includes(x[0]))) { delete hid[k]; delete mine[k]; } });
  if (Object.keys(mine).length) c.pickHid = mine; else delete c.pickHid; S.settings.meta.picked = true;
}
const FROM = [['honeybook', 'HoneyBook'], ['dubsado', 'Dubsado'], ['sprout', 'Sprout Studio'], ['hats', '17hats'], ['ghl', 'GoHighLevel'], ['other', 'Another one'], ['none', 'I am starting fresh']];
const FS_TICK = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10.8" stroke="currentColor" stroke-width="1.5"/><path d="M7.4 12.4l3.1 3.1 6-6.4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function pickForm(first) {
  const coach = (S.settings.studio || {}).kind === 'other', from = (S.settings.meta || {}).from || '', has = PICKS.filter(pickHas), low = l => ({ other: 'another CRM', none: 'nowhere, I am starting fresh' }[l[0]] || l[1]);
  return `<form data-form="${first ? 'pick.first' : 'pick.save'}" class="pick fs-page">
    <div class="fs-lead"><h2 class="fs-h">What else will you use?</h2><p class="fs-sub">You always get leads, contracts, invoices, a booking calendar and your numbers. ${first ? 'Change the rest any time, under Setup, Customize, Menu.' : 'Untick what you do not use and it leaves your menu. Nothing is deleted or locked.'}</p></div>
    <div class="pick-grid">${has.map(x => `<label class="pick-one"><input type="checkbox" name="on[]" value="${x[0]}" data-chg="pick.n" ${first ? (x[0] === 'workflows' ? 'checked' : '') : pickOn(x) ? 'checked' : ''}><span class="pick-top"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PICK_ICON[x[0]] || ''}"/></svg>${FS_TICK}</span><span class="pick-say"><b>${esc(x[1])}</b><small>${esc(x[0] === 'galleries' && coach ? 'Deliver files to clients.' : x[2])}</small></span></label>`).join('')}</div>
    ${first ? `<label class="pick-from">I’m moving from <span><select name="from" id="pick-crm"><option value="">choose one</option>${FROM.map(x => `<option value="${x[0]}" ${from === x[0] ? 'selected' : ''}>${esc(low(x))}</option>`).join('')}</select></span></label>` : ''}
    <div class="modal-foot"><b class="fs-say" id="pick-n" role="status"></b><button type="button" class="btn fs-quiet" data-act="pick.all" ${first ? 'data-first="1"' : ''} id="pick-all">Show me everything</button><button class="btn primary" id="pick-go">${first ? 'Continue' : 'Save'}</button></div></form>`;
}
const pickCount = () => { const el = document.getElementById('pick-n'), n = document.querySelectorAll('.pick-one input:checked').length; if (el) el.textContent = n ? `${n} extra${n === 1 ? '' : 's'} chosen` : 'Just the essentials'; };
CHG['pick.n'] = () => pickCount();
function welcomePick() { openModal('What do you want Elevate for?', pickForm(true), { noFocus: true, full: true }); pickCount(); }
const pickNext = () => { commit(); if (clubOn() && clubFits() && !S.settings.meta.club) welcomeClub(); else welcomeStart(); };
const pickFrom = v => { const m = S.settings.meta; if (!FROM.some(x => x[0] === v)) return; m.from = v; if (v === 'none') m.impSkip = true; else delete m.impSkip; };
FORM['pick.first'] = v => { pickFrom(v.from); pickApply(v.on || []); pickNext(); };
FORM['pick.save'] = v => { pickApply(v.on || []); closeModal(); toast('Your menu is updated'); commit(); };
ACT['pick.all'] = d => { if (d.first) { const r = document.querySelector('.pick select[name="from"]'); if (r) pickFrom(r.value); } pickApply(null); if (d.first) return pickNext(); closeModal(); toast('Everything is in your menu'); commit(); };
ACT['pick.open'] = () => { openModal('Choose what you use', pickForm(false), { noFocus: true, full: true }); pickCount(); };

/* ---------- where are you coming from: the first screen of an import ----------
   Click paths are drawn as the words on the buttons, checked against each company's own help pages in December 2026. */
const PATHS = {
  honeybook: { need: 'On a computer, as the owner or an admin.', files: [
    ['Projects', ['Reports', 'Download reports', 'Projects', 'Download'], 'Everyone who is active now.'],
    ['Booked projects', ['Reports', 'Download reports', 'Booked Projects per Client', 'Download'], 'What they agreed to pay and still owe. Some plans only.'],
    ['Archived projects', ['Reports', 'Download reports', 'Archived Projects', 'Download'], 'Finished work, so your history comes too.']],
    tpl: 'Open each email template or contract in HoneyBook, select all, copy, and paste it here.', signed: 'Open each signed contract and download the PDF for your records.' },
  dubsado: { need: 'Tick every field Dubsado offers, above all Lead or Job, Project status, Archived, and All invoices paid.', files: [
    ['Projects', ['Projects', 'Export current view', 'Tick the fields', 'Export'], 'Show archived projects too before you export, if you want your history.'],
    ['Contacts', ['Contacts', 'Export'], 'Phone numbers and addresses.']],
    tpl: 'Open each canned email or contract in Dubsado, select all, copy, and paste it here.', signed: 'Open each signed contract and save it as a PDF for your records.' },
  sprout: { need: 'Do this before you cancel. Sprout Studio closes your account the moment you do.', files: [
    ['Contacts', ['Reports', 'Contact Analytics', 'Pick the longest date range', 'Export'], 'Your clients and leads.']],
    tpl: 'Open each email template in Sprout Studio, select all, copy, and paste it here.', signed: 'Open each contract, press Preview, then print it to a PDF.' },
  hats: { need: '', files: [
    ['Contacts', ['Contacts', 'The gear', 'Export Contacts'], 'Do the same on the Leads page for your leads.'],
    ['Client sales', ['Bookkeeping', 'Reports', 'Client Sales', 'Export'], 'Only shows invoices that are paid in full.']],
    tpl: 'Open each email or contract template in 17hats, select all, copy, and paste it here.', signed: 'Open each signed contract and save it as a PDF for your records.' },
  ghl: { need: 'In the sub-account for this business.', files: [
    ['Opportunities', ['Opportunities', 'The three dots', 'Export Opportunities'], 'Your pipeline, with its stages.'],
    ['Contacts', ['Contacts', 'Select all', 'Export'], 'Phone numbers, addresses and tags.']],
    tpl: 'Open each email template in GoHighLevel, copy the words, and paste them here.', signed: 'Open each signed document and download the PDF for your records.' },
  close: { need: 'Close emails you a link to the file.', files: [
    ['Leads', ['Leads, with no filters', 'The three dots, then Export', 'Type: Leads. Format: JSON', 'All fields'], 'Your lead statuses become a pipeline of their own here, and your custom fields come too.']],
    tpl: 'Open each email template in Close, copy the words, and paste them here.', signed: 'Download each signed contract as a PDF for your records.' },
  claude: { need: 'Works with any AI you already use.', files: [
    ['One file from your AI', ['Open your AI', 'Ask it to follow MIGRATE.md from the Elevate page on GitHub', 'Save the file it makes'], 'Leads, clients, payments and templates together.']],
    tpl: 'Open each email or contract, select all, copy, and paste it here.', signed: 'Download each signed contract as a PDF for your records.' },
  other: { need: 'Excel and CSV files both work.', files: [['Clients or projects', ['Look for Export or Download', 'Choose CSV or Excel'], 'Usually on the page that lists your clients.'], ['Payments', ['Look for Payments or Reports', 'Choose CSV or Excel'], 'If it has one.']],
    tpl: 'Open each email or contract, select all, copy, and paste it here.', signed: 'Download each signed contract as a PDF for your records.' }
};
const swIn = () => { const k = (S.settings.meta || {}).from; return k && k !== 'other' && k !== 'none' && IMP_SOURCES[k] ? IMP_SOURCES[k][0] : 'your old CRM'; };
/* The files chosen so far, held until the owner presses Check and continue. SWF.slot has one place for each file the guide asks for,
   SWF.more keeps any others. They stay when the owner comes back from the check screen, and go when another CRM is picked. */
let SWF = { src: '', slot: [], more: [] };
const swAll = () => SWF.slot.filter(Boolean).concat(SWF.more), SW_OK = /\.(csv|tsv|txt|json|xlsx)$/i, SW_TYPES = '.csv,.tsv,.txt,.json,.xlsx';
const SW_FROM = () => FROM.filter(x => x[0] !== 'none').concat([['close', 'Close.com'], ['claude', 'A file made by your AI']]);
const swName = k => ({ other: 'another CRM', claude: 'a file my AI made' }[k] || (SW_FROM().find(x => x[0] === k) || [])[1] || '');
// Which place a file belongs in, by its name. Nothing is put in the archived place unless it says so: archived people never come in as active.
function swPlace(f) {
  const l = (PATHS[SWF.src] || PATHS.other).files.map(x => x[0]), n = f.name.toLowerCase(), old = l.findIndex(t => /archiv/i.test(t)), free = i => i >= 0 && !SWF.slot[i];
  if (/archiv/.test(n)) return free(old) ? old : -1;
  const hit = l.map((t, i) => i).sort((a, b) => l[b].length - l[a].length).find(i => i !== old && n.includes(l[i].toLowerCase().split(' ')[0].slice(0, 5))); if (hit != null) return free(hit) ? hit : -1;
  return /payment|transaction|^leads/.test(n) ? -1 : l.findIndex((t, i) => i !== old && !SWF.slot[i]);
}
function swAdd(files, at) {
  const no = files.filter(f => !SW_OK.test(f.name)), ok = files.filter(f => SW_OK.test(f.name));
  if (no.length) toast(no.length === 1 ? `${no[0].name} is not a spreadsheet, so it was left out.` : `${no.length} files are not spreadsheets, so they were left out.`, 'bad');
  ok.forEach((f, i) => { const same = swAll().some(x => x.name === f.name && x.size === f.size && x.lastModified === f.lastModified); if (same) return toast(`${f.name} is already added.`);
    if (i === 0 && at != null) { SWF.slot[at] = f; return; } if (swAll().length >= 20) return; const to = swPlace(f); if (to >= 0) SWF.slot[to] = f; else SWF.more.push(f); });
  if (ok.length) impRedraw();
}
const swSheet = '<svg class="sw-sheet" viewBox="0 0 74 92" width="58" height="72" fill="none" aria-hidden="true"><path class="p" d="M9 1.5h40l23.5 23.5v58a7.5 7.5 0 01-7.5 7.5H9A7.5 7.5 0 011.5 83V9A7.5 7.5 0 019 1.5z"/><path class="f" d="M49 1.5V18a7 7 0 007 7h16.5"/><rect class="h" x="13" y="38" width="48" height="7" rx="3.5"/><path class="c" d="M15.5 54.5h15M41.5 54.5h17M15.5 65.5h15M41.5 65.5h9M15.5 76.5h10M41.5 76.5h17"/></svg>';
const swPick = k => SW_FROM().map(([c, l]) => `<button type="button" data-act="imp.src" data-src="${c}" ${k === c ? 'class="on" aria-current="true"' : ''}>${esc(l)}</button>`).join('');
function impStart() {
  const k = IMP.src && IMP_SOURCES[IMP.src] ? IMP.src : '', P = PATHS[k]; if (SWF.src !== k) SWF = { src: k, slot: [], more: [] };
  const safe = '<p class="fs-sub" id="sw-safe">Your clients won’t notice a thing. No emails, no receipts, no bills, and nobody signs anything again. You can undo it.</p>';
  if (!k) return openModal('Move to Elevate', `<div class="moveto fs-page"><div class="fs-lead"><h2 class="fs-h">Where are your clients now?</h2>${safe}</div><div class="sw-choose">${swPick('')}</div></div>`, { noFocus: true, full: true });
  const n = swAll().length, len = P.files.length, got = SWF.slot.filter(Boolean).length;
  openModal('Move to Elevate', `<div class="moveto fs-page" id="sw-page">
    <div class="fs-lead"><h2 class="fs-h">I’m moving from <details class="mnu sw-crm" id="sw-crm"><summary aria-label="${esc(swName(k))}. Press to change"><span>${esc(swName(k))}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg></summary><div class="mnu-list">${swPick(k)}</div></details></h2>${safe}</div>
    <section class="sw-files"><div class="sw-files-top"><h3>${len === 1 ? 'Bring one file' : `Bring these ${['', '', 'two', 'three'][len] || len} files`}</h3>${P.need ? `<span>${esc(P.need)}</span>` : ''}</div>
      <div class="sw-cards">${P.files.map((f, i) => { const g = SWF.slot[i]; return `<div class="sw-card${g ? ' on' : ''}" data-slot="${i}"><div class="sw-card-top">${swSheet}<div><h4>${esc(f[0])}</h4><p>${esc(f[2])}</p></div></div>
        <ol>${f[1].map(x => `<li>${esc(x)}</li>`).join('')}</ol>
        ${g ? `<div class="sw-got">${FS_TICK}<span title="${esc(g.name)}">${esc(g.name)}</span><button type="button" class="linkish" data-act="sw.drop" data-i="${i}" aria-label="Remove ${esc(g.name)}">Remove</button></div>` : `<label class="sw-add"><input type="file" data-chg="sw.card" data-i="${i}" accept="${SW_TYPES}" multiple><span>Add this file</span></label>`}</div>`; }).join('')}</div>
      ${SWF.more.length ? `<ul class="sw-more">${SWF.more.map((f, i) => `<li>${FS_TICK}<span>${esc(f.name)}</span><button type="button" class="linkish" data-act="sw.drop" data-m="${i}" aria-label="Remove ${esc(f.name)}">Remove</button></li>`).join('')}</ul>` : ''}</section>
    <div class="modal-foot"><div class="fs-say"><span class="sw-bars" aria-hidden="true">${P.files.map((x, i) => `<i${SWF.slot[i] ? ' class="on"' : ''}></i>`).join('')}</span><b role="status">${SWF.more.length ? `${n} file${n === 1 ? '' : 's'} added` : n ? `${got} of ${len} added` : 'You check it all first'}</b></div>
      <label class="btn fs-quiet sw-all"><input type="file" id="imp-file" data-chg="imp.file" accept="${SW_TYPES}" multiple><span>${len === 1 ? 'Choose a file' : 'Add all at once'}</span></label><button type="button" class="btn primary" data-act="sw.go" id="sw-go" ${n ? '' : 'disabled'}>Check and continue</button></div></div>`, { noFocus: true, full: true });
}
CHG['sw.card'] = (v, d, el) => { const l = [...(el.files || [])]; if (l.length) swAdd(l, l.length === 1 ? Number(d.i) : null); };
ACT['sw.drop'] = d => { if (d.m != null) SWF.more.splice(Number(d.m), 1); else SWF.slot[Number(d.i)] = null; impRedraw(); };
ACT['sw.go'] = async () => {
  const l = swAll(); if (!l.length) return; const old = (PATHS[SWF.src] || PATHS.other).files.findIndex(x => /archiv/i.test(x[0])); SWF.slot.forEach((f, i) => { if (f) f.swArch = i === old; });
  const src = SWF.src; await impMany(l); if (IMP && IMP.step === 1 && IMP.src === src) { IMP = { src, step: 1 }; impDraw(); }   // it could not be read: the files stay here to change
};
// Escape shuts the open list first, and the window only when no list is open.
document.addEventListener('keydown', e => { const d = e.key === 'Escape' && document.getElementById('sw-crm'); if (d && d.open) { e.stopImmediatePropagation(); d.open = false; d.querySelector('summary').focus(); } }, true);
// A file can be dropped on its own card, or anywhere on the screen. Dropping never opens the file in the browser by mistake.
const swOver = e => e.target.closest && e.target.closest('#sw-page'), swLit = c => document.querySelectorAll('.sw-card.over').forEach(x => { if (x !== c) x.classList.remove('over'); });
document.addEventListener('dragover', e => { if (!swOver(e)) return; e.preventDefault(); const c = e.target.closest('.sw-card'); swLit(c); if (c) c.classList.add('over'); });
document.addEventListener('dragleave', e => { if (!e.relatedTarget) swLit(null); });
document.addEventListener('drop', e => { if (!swOver(e)) return; e.preventDefault(); swLit(null); const c = e.target.closest('.sw-card'), l = [...((e.dataTransfer || {}).files || [])]; if (l.length) swAdd(l, c && l.length === 1 ? Number(c.dataset.slot) : null); });
/* Several files at once: people and projects first, then what they paid, then the archived ones, whatever order they were chosen in. */
async function impMany(files) {
  const ok = [], no = [];
  for (const f of files.slice(0, 20)) {
    if (!/\.(csv|tsv|txt|json|xlsx)$/i.test(f.name)) { no.push(f.name); continue; }
    let rank = 1; try { if (f.swArch || /archiv/i.test(f.name)) rank = 4; else if (/\.json$/i.test(f.name)) rank = 0; else { const rows = /\.xlsx$/i.test(f.name) ? await xlsxRows(await f.arrayBuffer()) : csvParse((await f.text()).slice(0, 20000)); let g = { map: {}, mode: 'row' }; rows.slice(0, 6).forEach(r => { const y = impGuess(r); if (Object.keys(y.map).length > Object.keys(g.map).length) g = y; }); const thin = !['stage', 'eventDate', 'projectName', 'total', 'paid', 'value'].some(x => g.map[x] != null); rank = g.mode === 'payment' ? 3 : thin ? 2 : 1; } } catch (e) { rank = 1; }
    ok.push({ f, rank });
  }
  if (no.length) toast(no.length === 1 ? `${no[0]} is not a spreadsheet, so it was left out.` : `${no.length} files are not spreadsheets, so they were left out.`, 'bad');
  if (!ok.length) return; const l = ok.sort((a, b) => a.rank - b.rank).map(x => x.f), src = IMP.src; IMP = { src, step: 1, queue: l.slice(1), total: l.length, at: 1 }; return impOne(l[0]);
}
ACT['imp.next'] = () => { const q = IMP.queue || [], f = q[0]; if (!f) return; IMP = { src: IMP.src, step: 1, queue: q.slice(1), total: IMP.total, at: (IMP.at || 1) + 1 }; impOne(f); };
const impCount = t => (IMP && IMP.total > 1 ? `File ${IMP.at} of ${IMP.total}: ${t.charAt(0).toLowerCase() + t.slice(1)}` : t);
function impWhat(plan) {
  const lines = [], unsure = plan.some(x => x.r.project && x.r.payments.length && !x.r.project.told && !x.r.project.archived && !(x.project && x.project.told));  if (IMP.total > 1 && IMP.fileName) lines.push(`This is <b>${esc(IMP.fileName)}</b>.`);
  if (IMP.archived) lines.push('These are archived, so past clients go to finished work and the rest are marked lost. None come in as active.');
  if (unsure) lines.push(`<b>This file says what people paid, but not what they still owe.</b> Nobody new is marked as paid in full. Elevate asks you about the ones it is not sure of afterwards.`);
  return lines.length ? `<div class="note" id="imp-what" style="margin-bottom:14px"><span>${lines.join(' ')}</span></div>` : '';
}

/* ---------- finish your switch ----------
   One line per client who is still paying in the old CRM. Leaving them there is a finished answer, not a job to do. */
/* p.arch: the old CRM had them archived, so they are finished there. A file of archived clients often gives a price and not what was paid, and nobody
   should be told that a wedding from years ago still owes all of it. p.away stays, so Elevate still never bills or reminds them. */
const swArch = () => S.projects.filter(p => p.imp && p.arch && p.status === 'active' && p.away && impOwed(p) > 0);
const swList = () => S.projects.filter(p => p.imp && p.status === 'active' && p.away && !p.arch).sort((a, b) => !!b.away.unsure - !!a.away.unsure || String(a.eventDate || '9').localeCompare(String(b.eventDate || '9')));
// Brought over before Elevate knew about this, or paid here since: they still owe something and can pay here today.
const swOpen = () => S.projects.filter(p => p.imp && p.status === 'active' && !p.arch && !p.away && !p.moved && !p.books && p.noAuto && impOwed(p) > 0);
ACT['sw2.stay'] = d => { const p = proj(d.id); if (!p) return; p.away = { in: swIn(), at: nowISO() }; if (!p.signedIn && p.bookedAt && !S.contracts.some(c => c.projectId === p.id)) p.signedIn = { in: swIn(), at: '' }; commit(); if (d.back) ACT['sw2.go'](); else toast('They keep paying there. Elevate leaves them alone.'); };
function swRow(p) {
  const owed = impOwed(p), un = p.away.unsure, who = esc(p.name || coupleName(contactOf(p))), day = p.eventDate ? esc(fmtD(p.eventDate)) : '';
  return `<div class="sw-line" data-pid="${p.id}"><div class="sw-who"><b>${who}</b><small>${un ? `${day ? day + '. ' : ''}The file did not say.` : day || `Pays in ${esc(awayIn(p))}`}</small></div>${un ? `<div class="sw-btns"><button type="button" class="btn sw-yes" data-act="sw2.paid" data-id="${p.id}">Paid in full</button><button type="button" class="btn sw-no" data-act="sw2.owes" data-id="${p.id}">Still owes</button></div>` : `<span class="sw-owed">${money(owed)}</span><button type="button" class="btn" data-act="sw2.move" data-id="${p.id}">Move to Elevate</button>`}</div>`;
}
ACT['sw2.go'] = () => {
  const open1 = swOpen(), l = swList(), ask = l.filter(p => p.away.unsure), stay = l.filter(p => !p.away.unsure), at = esc(stay[0] ? awayIn(stay[0]) : l[0] ? awayIn(l[0]) : swIn()), P = PATHS[(S.settings.meta || {}).from] || PATHS.other, mv = cardHas() ? S.projects.filter(p => p.moved && p.status === 'active' && !(p.autopay && p.autopay.on) && cardLater(p).length) : [];
  const any = ask.length + stay.length + open1.length + mv.length, big = ask.length ? (ask.length === 1 ? 'One question left.' : `${ask.length} questions left.`) : S.projects.some(p => p.imp) ? 'You’ve moved in.' : 'Moving to Elevate';
  openModal('Finish your switch', `<div class="moveto fs-page" id="sw-finish">
    <div class="fs-lead"><h2 class="fs-h">${big}</h2><p class="fs-sub">Let current clients finish paying in ${at}. Elevate does not bill, remind or add fees to them, so nobody pays twice.</p></div>
    <div class="fs-two wide-left"><div class="fs-main">
    ${ask.length ? `<section><h3>What do they still owe?</h3><div class="sw-ask">${ask.map(swRow).join('')}</div></section>` : ''}
    ${stay.length ? `<section><h3>Still paying in ${at}</h3><div class="fs-card list">${stay.map(swRow).join('')}</div><p class="small muted">Move someone only if you want to close ${at} sooner.</p></section>` : any ? '' : '<div class="fs-card pad" id="sw-none"><b>Nobody is waiting on a payment in your old CRM.</b></div>'}
    ${swArch().length ? `<p class="small muted" id="sw-arch">${swArch().length === 1 ? 'One archived client is' : swArch().length + ' archived clients are'} not listed, because ${at} has them as finished. If someone does still owe you, open them and press They still owe me.</p>` : ''}
    ${open1.length ? `<section><h3>Can pay in Elevate now</h3><p class="small muted">You brought these over and they still owe money. If they pay in ${at}, say so, and nobody can pay twice.</p><div class="fs-card list">${open1.map(p => `<div class="sw-line"><div class="sw-who"><b>${esc(p.name)}</b></div><span class="sw-owed">${money(impOwed(p))}</span><button type="button" class="btn" data-act="sw2.stay" data-id="${p.id}" data-back="1">They pay in ${at}</button></div>`).join('')}</div></section>` : ''}
    ${mv.length ? `<section><h3>Pay in Elevate now</h3><p class="small muted">You moved these. A saved card means their payments go by themselves.</p><div class="fs-card list">${mv.map(p => `<div class="sw-line"><div class="sw-who"><b>${esc(p.name)}</b><small>${p.cardAsk ? 'Asked ' + esc(fmtD(ymd(new Date(p.cardAsk.at)))) + ', no card yet' : 'No saved card'}</small></div><button type="button" class="btn" data-act="card.ask" data-id="${p.id}">${p.cardAsk ? 'Open the link' : 'Ask for their card'}</button></div>`).join('')}</div></section>` : ''}</div>
    <section class="sw-order"><h3>The safe order</h3><ol><li><button type="button" class="linkish" data-act="start.form">Put your form on your website</button><small>New leads then come to Elevate from today.</small></li><li><button type="button" class="linkish" data-act="tp.open">Paste in your emails and contracts</button></li><li>Save your signed contracts<small>${esc(P.signed)}</small></li><li>Let current clients finish in ${at}</li><li>Cancel ${at} last</li></ol></section></div>
    <div class="modal-foot"><b class="fs-say" role="status">${stay.length ? `${stay.length} still paying in ${at}` : ''}</b><button type="button" class="btn fs-quiet" data-act="imp.open">Import another file</button><button type="button" class="btn primary" data-act="modal.close">Done</button></div></div>`, { noFocus: true, full: true });
};
// The odd archived client who does still owe something goes back on the list with the others.
ACT['sw2.owed'] = d => { const p = proj(d.id); if (!p || !p.arch) return; delete p.arch; commit(); toast('They are under Finish your switch now.'); };
const swProj = d => { const p = proj(d.id || d.pid); return p && p.away ? p : null; };
ACT['sw2.paid'] = d => { const p = swProj(d); if (!p) return; delete p.away; log(p, 'payment', 'Paid in full before the move, marked by the studio'); commit(); ACT['sw2.go'](); };
ACT['sw2.owes'] = d => { const p = swProj(d); if (p) openModal('What do they still owe?', `<form data-form="sw2.owes"><input type="hidden" name="pid" value="${p.id}">${fld('Amount left to pay', 'amount', Math.max(0, r2((Number(p.estValue) || 0) - S.invoices.filter(i => i.projectId === p.id).flatMap(i => i.schedule).filter(x => x.paidAt).reduce((n, x) => n + x.amount, 0))) || '', { type: 'number', req: 1, attrs: 'min="0.01" step="0.01" inputmode="decimal"' })}<p class="small muted" style="margin-top:8px">This only writes it down. They keep paying in ${esc(awayIn(p))}.</p><div class="modal-foot"><button type="button" class="btn" data-act="sw2.go">Back</button><button class="btn primary">Save</button></div></form>`); };
// The invoice an import made for them, or a new one with what they paid nowhere on it.
function swInv(p) { let inv = S.invoices.find(i => i.projectId === p.id && i.imp); if (!inv) { inv = newInvoice(p, { title: 'Balance' }); inv.items = []; inv.schedule = []; inv.imp = p.imp; inv.status = 'sent'; inv.taxRate = 0; } return inv; }
// The unpaid part of an invoice becomes these payments. What was paid is never touched, and the invoice adds up to its payments.
function swSet(inv, parts) {
  const was = invTotals(inv).total, paid = inv.schedule.filter(x => x.paidAt); inv.schedule = paid.concat(parts.map(x => Object.assign({ id: uid('pp'), paidAt: null, method: '' }, x))); inv.custom = true; inv.taxRate = inv.taxRate || 0;
  const want = r2(inv.schedule.reduce((n, x) => n + x.amount, 0)); if (r2(want - was)) { if (inv.items.length === 1 && !inv.taxRate && !inv.discount) { inv.items[0].qty = 1; inv.items[0].price = want; } else inv.items.push({ desc: 'Balance brought over', qty: 1, price: r2((want - was) / (1 + (Number(inv.taxRate) || 0) / 100)) }); }
}
FORM['sw2.owes'] = v => { const p = swProj(v), n = r2(Number(v.amount)); if (!p) return closeModal(); if (!(n > 0)) return toast('Type the amount.', 'bad'); swSet(swInv(p), [{ label: 'Balance', amount: n, due: '' }]); delete p.away.unsure; commit(); ACT['sw2.go'](); };
/* The payments for what is left: all at once, or monthly up to a last day. Cents that do not divide go on the last one. */
function swPlan(v) {
  const n = r2(Number(v.amount)), first = String(v.first || ''), last = String(v.last || ''); if (!(n > 0)) return { error: 'Type the amount left to pay.' }; if (!/^\d{4}-\d\d-\d\d$/.test(first)) return { error: 'Choose the day of the next payment.' }; if (first < today()) return { error: 'The next payment cannot be in the past.' };
  if (v.how !== 'monthly') return { parts: [{ label: 'Final payment', amount: n, due: first }] };
  if (!/^\d{4}-\d\d-\d\d$/.test(last) || last <= first) return { error: 'The last payment has to be after the next one.' };
  const [y, m, d] = first.split('-').map(Number), days = []; for (let i = 0; i < 60; i++) { const at = new Date(y, m - 1 + i, 1), end = new Date(y, m + i, 0).getDate(), s = ymd(new Date(at.getFullYear(), at.getMonth(), Math.min(d, end))); if (s >= last) break; days.push(s); }
  if (days.length > 1 && dayDiff(last, days[days.length - 1]) < 10) days.pop(); days.push(last); const u = curWhole() ? 1 : 100, each = Math.floor(n * u / days.length) / u; if (!(each > 0)) return { error: 'That is too many payments for this amount.' };
  return { parts: days.map((due, i) => ({ label: i === days.length - 1 ? 'Final payment' : `Payment ${i + 1}`, amount: i === days.length - 1 ? r2(n - each * (days.length - 1)) : each, due })) };
}
const swShow = v => { const r = swPlan(v); return r.error ? `<p class="small muted">${esc(r.error)}</p>` : `<div class="list">${r.parts.map(x => `<div class="item"><span class="grow">${esc(x.label)} <span class="small muted">${esc(fmtD(x.due))}</span></span><b class="num">${money(x.amount)}</b></div>`).join('')}</div>`; };
ACT['sw2.move'] = d => {
  const p = swProj(d); if (!p) return; const at = esc(awayIn(p)), fin = p.eventDate && addDays(p.eventDate, -30) > addDays(today(), 7) ? addDays(p.eventDate, -30) : addDays(today(), 30), v = { amount: impOwed(p), how: fin > addDays(today(), 45) ? 'monthly' : 'once', first: fin > addDays(today(), 45) ? addDays(today(), 30) : fin, last: fin };
  openModal(`Move ${first(contactOf(p).name) || "them"} to Elevate`, `<form data-form="sw2.move" id="sw-move"><input type="hidden" name="pid" value="${p.id}">
    <div class="fgrid">${fld('Left to pay', 'amount', v.amount || '', { type: 'number', req: 1, attrs: 'min="0.01" step="0.01" inputmode="decimal" data-chg="sw2.re"' })}${sel('How they pay', 'how', [['once', 'One payment'], ['monthly', 'Every month']], v.how, { attrs: 'data-chg="sw2.re"' })}${fld('Next payment', 'first', v.first, { type: 'date', req: 1, attrs: 'data-chg="sw2.re"' })}<div id="sw-last" ${v.how === 'monthly' ? '' : 'hidden'}>${fld('Last payment', 'last', v.last, { type: 'date', attrs: 'data-chg="sw2.re"', help: p.eventDate ? '30 days before the event, to start with.' : '' })}</div></div>
    <div id="sw-plan" style="margin-top:12px">${swShow(v)}</div>
    <label class="check" style="margin-top:14px"><input type="checkbox" name="off" value="1" id="sw-off"><span><b>I turned off their remaining payments in ${at}</b>, so they are not charged twice.</span></label>
    <label class="check" style="margin-top:10px"><input type="checkbox" name="auto" value="1"><span>Turn on Elevate's automatic emails for them, such as payment reminders, from today.</span></label>
    <p class="small muted" style="margin-top:12px">Nothing is sent to them now. Saved cards cannot be moved between companies, so they type their card once, the next time they pay. Send them their portal link when you are ready.</p>
    <div class="modal-foot"><button type="button" class="btn" data-act="sw2.go">Back</button><button class="btn primary" id="sw-move-go">Move them</button></div></form>`, { noFocus: true });
};
CHG['sw2.re'] = (v, d, el) => { const f = el.closest('form'), x = formVals(f), b = document.getElementById('sw-plan'), l = document.getElementById('sw-last'); if (l) l.hidden = x.how !== 'monthly'; if (b) b.innerHTML = swShow(x); };
FORM['sw2.move'] = v => {
  const p = swProj(v); if (!p) return closeModal(); const r = swPlan(v); if (r.error) return toast(r.error, 'bad'); if (!v.off) return toast(`First turn off their remaining payments in ${awayIn(p)}, then tick the box.`, 'bad');
  const at = awayIn(p); swSet(swInv(p), r.parts); p.moved = { in: at, at: nowISO() }; delete p.away; if (v.auto) { delete p.noAuto; delete p.autoOff; p.autoFrom = nowISO(); }
  log(p, 'payment', `Payments moved here from ${at}: ${r.parts.length} payment${r.parts.length === 1 ? '' : 's'} left`); commit(); toast('Moved. Nothing was sent to them.'); cardHas() && cardLater(p).length ? ACT['card.ask']({ id: p.id }) : swList().length ? ACT['sw2.go']() : closeModal();
};
// On the client's own page: where their money and their contract are.
const awayNote = p => (p.arch && p.away && impOwed(p) > 0 ? `<div class="note" id="arch-note" style="margin-bottom:12px"><span class="grow"><b>Finished in ${esc(awayIn(p))}.</b> The file gave a price of ${money(S.invoices.filter(i => i.projectId === p.id && i.imp).reduce((n, i) => n + invTotals(i).total, 0))} and did not say all of it was paid. Elevate does not bill them.</span><button type="button" class="btn sm" data-act="sw2.owed" data-id="${p.id}">They still owe me</button></div>` : p.away && (p.away.unsure || impOwed(p) > 0) ? `<div class="note" id="away-note" style="margin-bottom:12px"><span class="grow"><b>They are still paying in ${esc(awayIn(p))}.</b> Elevate does not bill or remind them about it.${p.away.unsure ? ' The file did not say what they still owe.' : ''}</span><button type="button" class="btn sm" data-act="${p.away.unsure ? 'sw2.go' : 'sw2.move'}" data-id="${p.id}">${p.away.unsure ? 'Answer' : 'Move to Elevate'}</button></div>` : quietImp(p) && !p.moved && !p.books && p.status === 'active' && impOwed(p) > 0 ? `<div class="note" id="away-ask" style="margin-bottom:12px"><span class="grow">You brought this client over. Do they still pay in ${esc(swIn())}?</span><button type="button" class="btn sm" data-act="sw2.stay" data-id="${p.id}">Yes, leave them there</button></div>` : '');
const signedNote = (p, cs) => (p.signedIn && !(cs || []).length ? `<div class="note" id="signed-note" style="margin-bottom:12px"><span class="grow"><b>Their contract was signed in ${esc(p.signedIn.in)}.</b> They do not need to sign again. Add the signed PDF under Files below to keep it with them.</span><button type="button" class="btn sm ghost" data-act="sw2.unsigned" data-id="${p.id}">They have not signed</button></div>` : '');
ACT['sw2.unsigned'] = d => { const p = proj(d.id); if (p) { delete p.signedIn; commit(); } };
{ const was = ACT['contract.new']; ACT['contract.new'] = d => { const p = proj(d.id); if (!p || !p.signedIn || d.sure || d.tpl || d.pk != null || S.contracts.some(c => c.projectId === p.id)) return was(d); openModal('They already signed a contract', `<p>${esc(coupleName(contactOf(p)))} signed in ${esc(p.signedIn.in)} before you moved. A new contract asks them to sign again. You only need one for something new.</p><div class="modal-foot"><button type="button" class="btn" data-act="contract.new" data-id="${p.id}" data-sure="1">Make a new contract</button><button type="button" class="btn primary" data-act="modal.close">Leave it as it is</button></div>`, { noFocus: true }); }; }

/* ---------- bring your templates ----------
   Words pasted from another CRM. Its blanks ({{client_first_name}}, [Event Date], %name%) become Elevate's own; any it does not know are listed, so
   no client ever reads a raw code. */
const TP_MAP = [
  [/^(client|contact|customer|primary client|project client)?\s*(first\s*name|fname|given name)$/, 'client.firstName'], [/^(client|contact|customer)?\s*(last\s*name|lname|surname)$/, 'client.lastName'],
  [/^(client|contact|customer|primary client)?\s*(full\s*)?names?$|^(client|contact)$/, 'client.name'], [/^(couple|clients|both|couples?) names?$|^couple$/, 'client.names'],
  [/^(partner|spouse|fiance|second client|alt contact|alternate contact|alt)\s*(first\s*name|fname)$/, 'partner.firstName'], [/^(partner|spouse|fiance|second client|alt contact|alternate contact|alt)\s*(full\s*)?(name)?$/, 'partner.name'],
  [/^(client|contact|customer)?\s*e?\s*mail( address)?$/, 'client.email'], [/^(client|contact|customer)?\s*(phone|mobile|cell)( number)?$/, 'client.phone'], [/^(client|contact|customer|billing|mailing)?\s*(full )?address( 1)?$/, 'client.address'],
  [/^(event|wedding|project|session|job|shoot|start|appointment start)\s*(start )?date$|^date of (the )?(event|wedding)$/, 'event.date'], [/^(event|wedding|project|session|job|shoot)?\s*(venue|location)( name)?$/, 'event.venue'],
  [/^(company|business|brand|studio|location)\s*name$|^(company|business|brand|studio)$|^my (company|business)( name)?$/, 'studio.name'], [/^(my|user|owner|your|sender|photographer)\s*(full |first )?name$|^signature$/, 'studio.owner'],
  [/^(company|business|brand|studio|user|my|your)\s*e?\s*mail( address)?$/, 'studio.email'], [/^(company|business|brand|studio|user|my|your)\s*phone( number)?$/, 'studio.phone'],
  [/^(package|collection|service|proposal)\s*(name|title)?$/, 'package.name'], [/^(package|collection)\s*(price|cost|total|amount)$/, 'package.price'],
  [/^(invoice|project|contract|grand|order)?\s*(total|amount|price)( price| amount| cost)?$/, 'invoice.total'], [/^(invoice|remaining|outstanding|project)?\s*(balance|amount due|balance due|remaining)( due)?$/, 'invoice.balance'],
  [/^(next )?(payment|invoice)?\s*due date$/, 'invoice.nextDue'], [/^(next )?payment amount$/, 'invoice.nextAmount'], [/^payment (schedule|plan)$/, 'payment.schedule'],
  [/^(client )?portal( link| url)?$|^project link$/, 'portal.link'], [/^(scheduler?|scheduling|calendar|booking)( link| url)?$/, 'scheduler.link'], [/^(today|todays date|current date|date today|date)$/, 'today']
];
const TP_CODE = /\{\{\{?\s*([^{}\n]{1,70}?)\s*\}?\}\}|\[\[\s*([^\[\]\n]{1,70}?)\s*\]\]|\[\s*([A-Za-z][^\[\]\n]{1,50}?)\s*\](?!\()|%([A-Za-z][A-Za-z_ .]{1,40})%|(?<![{])\{(?!(?:[fsc]:|al:|side\}|mid\}))\s*([A-Za-z][^{}\n]{1,60}?)\s*\}(?![}])/g;
function tpConvert(text) {
  const hit = [], miss = []; const out = String(text || '').replace(TP_CODE, (m, ...g) => {
    const raw = g.slice(0, 5).find(x => x != null); if (raw == null) return m; if (/^\{\{/.test(m) && (SMART_FIELDS.includes(raw) || /^(sign|my|field)\./.test(raw))) return m;   // already one of Elevate's own
    const key = raw.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/['’]s?\b/g, x => (x.length > 1 ? 's' : '')).replace(/[_.\-/|:]+/g, ' ').replace(/\s+/g, ' ').trim(), short = key.replace(/^(client|clients|contact|project|job|lead|event|appointment|user|location|company) (?=(client|clients|contact|project|event|company|user|first|last|name|email|phone)\b)/, ''), f = TP_MAP.find(x => x[0].test(key)) || TP_MAP.find(x => x[0].test(short.replace(/^clients\b/, 'client')));
    if (f) { hit.push([m, f[1]]); return '{{' + f[1] + '}}'; } miss.push(m); return m; });
  return { text: out, hit, miss: [...new Set(miss)] };
}
const tpWords = t => { let s = String(t || ''); if (/<\/?(p|div|br|h\d|li|span|body|td)\b/i.test(s)) { const d = document.createElement('div'); d.innerHTML = s.replace(/<(script|style)[^]*?<\/\1>/gi, '').replace(/<\/(p|div|h\d|li|tr)>/gi, '$&\n\n').replace(/<br\s*\/?>/gi, '$&\n'); s = d.textContent; } return s.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); };
const tpBox = k => rich('Paste it here', 'body', '', { mini: k === 'contract' ? 1 : 0, h: 240, id: 'tp-body', help: 'The formatting comes along when you paste.' });
ACT['tp.open'] = d => { const kind = (d && d.k) || 'email', P = PATHS[(S.settings.meta || {}).from] || PATHS.other;
  openModal('Bring your templates', `<form data-form="tp.read" class="stack"><p class="small muted">${esc(P.tpl)} The codes your old CRM used for names and dates change to Elevate's.</p>${sel('What is it?', 'kind', [['email', 'An email'], ['contract', 'A contract']], kind, { attrs: 'data-chg="tp.kind"' })}${fld('Name', 'name', '', { req: 1, attrs: 'placeholder="Welcome email" maxlength="80"', id: 'tp-name' })}<div id="tp-subj" ${kind === 'email' ? '' : 'hidden'}>${fld('Subject', 'subject', '', { id: 'tp-subject' })}</div><div id="tp-box">${tpBox(kind)}</div><p class="small muted">Have a contract as a PDF or Word file? <button type="button" class="linkish" data-act="tp.file">Choose the file instead</button></p>${foot('Continue')}</form>`, { wide: true }); };
CHG['tp.kind'] = v => { const e = document.getElementById('tp-subj'); if (e) e.hidden = v !== 'email'; const b = document.getElementById('tp-box'), ed = b && b.querySelector('.rt-ed'); if (!ed) return; const h = ed.textContent.trim() ? pasteHtml(ed.innerHTML, v === 'contract' ? 'doc' : 'mail') : ''; b.innerHTML = tpBox(v); if (h) { b.querySelector('.rt-ed').innerHTML = (v === 'contract' ? '<div class="body">' + mfHtml(h) + '</div>' : mfHtml(h)); rtSync(b.querySelector('.rt')); } };
ACT['tp.file'] = () => { closeModal(); V.f = V.f || {}; V.f.tpl = 'contracts'; go('templates'); setTimeout(() => { const e = document.getElementById('tpl-import'); if (e) e.scrollIntoView({ block: 'center' }); }, 150); };
FORM['tp.read'] = v => {
  const words = tpWords(v.body), b = tpConvert(words), s = tpConvert(v.subject); if (words.length < 10) return toast('Paste the words of the template first.', 'bad');
  if (v.kind === 'contract') { if (words.length < 100) return toast('That is too short to be a contract.', 'bad'); if (b.miss.length) toast(`Check these by hand: ${b.miss.slice(0, 4).join(', ')}`); return importModal(v.name, b.text); }
  const miss = [...new Set(b.miss.concat(s.miss))];
  openModal('Check your email', `<form data-form="tp.save" class="stack"><div class="note${miss.length ? ' warn' : ''}" id="tp-found"><span>${miss.length ? `<b>Elevate does not know ${miss.length === 1 ? 'this code' : 'these codes'}:</b> ${esc(miss.join(', '))}. Change ${miss.length === 1 ? 'it' : 'them'} to plain words before you save.` : b.hit.length + s.hit.length ? 'Every code was changed to one of Elevate\'s.' : 'No codes to change.'}</span></div>${fld('Name', 'name', v.name, { req: 1, id: 'tp-name2' })}${fld('Subject', 'subject', s.text || v.name, { req: 1, id: 'tp-subject2' })}${rich('Email', 'body', b.text, { h: 300, id: 'tp-body2' })}<div class="modal-foot"><button type="button" class="btn" data-act="tp.open">Back</button><button class="btn primary">Save this email</button></div></form>`, { wide: true, noFocus: true });
};
FORM['tp.save'] = v => {
  if (!String(v.body || '').trim()) return toast('Write the email first.', 'bad');
  const miss = tpConvert(v.body).miss.concat(tpConvert(v.subject).miss); if (miss.length) return toast(`A client would see this code: ${miss[0]}. Change it to plain words first.`, 'bad');
  let name = String(v.name).trim(), n = 2; while (S.emailTpls.some(t => t.name === name)) name = `${String(v.name).trim()} ${n++}`; S.emailTpls.push({ id: uid('e'), key: '', name, subject: String(v.subject).trim(), body: String(v.body).trim(), own: true });
  commit(); openModal('Saved', `<p>"${esc(name)}" is under Templates. Nothing sends it until you do.</p><div class="modal-foot"><button type="button" class="btn" data-act="tp.open">Bring another</button><button type="button" class="btn primary" data-act="modal.close">Done</button></div>`);
};
