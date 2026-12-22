'use strict';
/* Scheduler: event types, weekly hours, and the booking screen clients use.
   The same booking screen runs in three places: the studio's own preview, the client portal and the public booking page. */
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ET_KINDS = [['one', 'One client at a time'], ['group', 'Group: several people share each time'], ['mini', 'Mini sessions: back-to-back times on dates you pick']];
const ET_PRESETS = [
  ['call', 'Discovery call', 'A 30 minute video call with a new lead.', { kind: 'one', duration: 30, buffer: 15, location: 'Video call', desc: 'A relaxed chat about your day and whether we are a fit.' }],
  ['engagement', 'Engagement session', '90 minutes on location.', { kind: 'one', duration: 90, buffer: 60, step: 60, location: 'On location', projType: 'Engagement', desc: 'A relaxed session at a spot that means something to you.' }],
  ['proposal', 'Proposal session', 'One hour, planned around the surprise.', { kind: 'one', duration: 60, buffer: 60, step: 60, location: 'On location', projType: 'Proposal', desc: 'We plan the spot and the timing together so the moment stays a surprise.' }],
  ['boudoir', 'Boudoir session', 'Two hours in the studio.', { kind: 'one', duration: 120, buffer: 60, step: 60, location: 'Studio', projType: 'Boudoir', desc: 'A private, unhurried session.' }],
  ['portrait', 'Portrait or family session', 'One hour on location.', { kind: 'one', duration: 60, buffer: 30, step: 60, location: 'On location', projType: 'Portrait', desc: '' }],
  ['mini', 'Mini sessions', 'Short back-to-back sessions on the dates you pick.', { kind: 'mini', duration: 20, buffer: 10, location: 'On location', projType: 'Mini session', desc: 'A short session with a handful of edited photos.', dates: [] }],
  ['group', 'Group session or workshop', 'Several people book the same time, up to a limit.', { kind: 'group', duration: 120, buffer: 30, step: 60, capacity: 10, location: 'Studio', projType: 'Other', desc: '' }],
  ['blank', 'Start from blank', 'Set everything yourself.', {}]
];
// The same list for a business that is not weddings: calls and sessions, no shoots.
const ET_PRESETS_OTHER = [
  ['call', 'Intro call', 'A 30 minute video call with a new lead.', { kind: 'one', duration: 30, buffer: 15, location: 'Video call', desc: 'A short call about where you are, where you want to be, and whether we can help.' }],
  ['strategy', 'Strategy call', '45 minutes to map out a plan.', { kind: 'one', duration: 45, buffer: 15, location: 'Video call', desc: 'We look at where you are now and lay out the next steps.' }],
  ['kickoff', 'Kickoff call', 'An hour with a new client.', { kind: 'one', duration: 60, buffer: 15, location: 'Video call', desc: 'We set the plan and the first steps together.' }],
  ['coaching', 'Coaching session', 'A regular one-to-one session.', { kind: 'one', duration: 60, buffer: 15, location: 'Video call', desc: '' }],
  ['group', 'Group call or workshop', 'Several people book the same time, up to a limit.', { kind: 'group', duration: 90, buffer: 30, step: 60, capacity: 20, location: 'Video call', desc: '' }],
  ['blank', 'Start from blank', 'Set everything yourself.', {}]
];
/* Weekly hours, one line per day, with as many breaks as the day needs (school pickup, lunch, a shoot).
   Saved as open windows: 10:00 to 16:00 with a break from 14:30 to 15:45 is kept as two windows. p is the prefix of the field names. */
const wkBreak = (p, i, a, b) => `<div class="row nowrap wk-brk"><span class="wk-bl">Break</span><input class="inp" type="time" name="${p}bs${i}[]" value="${a}" aria-label="${DOW[i]} break start"><input class="inp" type="time" name="${p}be${i}[]" value="${b}" aria-label="${DOW[i]} break end"><button type="button" class="btn sm ghost wk-x" data-act="wk.del" aria-label="Remove this break">✕</button></div>`;
const wkRows = (p, ids, days) => `<div class="stack tight wk" data-p="${p}">${DOW.map((n, i) => {
  const ws = ((days || {})[i] || []).slice().sort((a, b) => a.start.localeCompare(b.start)), on = ws.length > 0;
  return `<div class="wk-day" data-i="${i}"><div class="row nowrap wk-row"><label class="check wk-n"><input type="checkbox" name="${p}on${i}" id="${ids}on${i}" value="1" ${on ? 'checked' : ''}><span>${n}</span></label><input class="inp wk-s" type="time" name="${p}s${i}" id="${ids}s${i}" value="${on ? ws[0].start : '10:00'}" aria-label="${n} start"><input class="inp wk-e" type="time" name="${p}e${i}" id="${ids}e${i}" value="${on ? ws[ws.length - 1].end : '16:00'}" aria-label="${n} end"><button type="button" class="btn sm ghost wk-add" data-act="wk.add" data-i="${i}" id="${ids}add${i}" aria-label="Add a break on ${n}">+ Break</button></div>${ws.slice(1).map((w, k) => wkBreak(p, i, ws[k].end, w.start)).join('')}</div>`; }).join('')}
  <div class="row"><button type="button" class="btn sm ghost" data-act="wk.copy" id="${ids}copy">Use the first ticked day's times on every ticked day</button></div></div>`;
ACT['wk.add'] = (d, el) => {
  const day = el.closest('.wk-day'), p = el.closest('.wk').dataset.p, i = Number(d.i), box = day.querySelector('input[type=checkbox]'), t = day.querySelectorAll('.wk-row input[type=time]'), all = day.querySelectorAll('.wk-brk'); if (all.length >= 6) return toast('A day can have up to six breaks.', 'bad');
  box.checked = true; const from = all.length ? hm(all[all.length - 1].querySelectorAll('input')[1].value || t[0].value || '10:00') : hm(t[0].value || '10:00'), to = hm(t[1].value || '16:00'), mid = Math.round((from + to) / 2 / 30) * 30, a = Math.max(from + 15, Math.min(mid, to - 30)), b = Math.min(a + 60, to - 15);
  day.insertAdjacentHTML('beforeend', wkBreak(p, i, hmStr(Math.max(0, a)), hmStr(Math.max(a + 5, b)))); const f = day.lastElementChild.querySelector('input'); if (f) f.focus();
};
ACT['wk.del'] = (d, el) => el.closest('.wk-brk').remove();
ACT['wk.copy'] = (d, el) => {
  const wk = el.closest('.wk'), p = wk.dataset.p, days = Array.from(wk.querySelectorAll('.wk-day')), on = days.filter(x => x.querySelector('input[type=checkbox]').checked); if (on.length < 2) return toast('Tick at least two days first.', 'bad');
  const t = Array.from(on[0].querySelectorAll('.wk-row input[type=time]')).map(x => x.value), br = Array.from(on[0].querySelectorAll('.wk-brk')).map(x => Array.from(x.querySelectorAll('input')).map(y => y.value));
  on.slice(1).forEach(x => { x.querySelectorAll('.wk-row input[type=time]').forEach((y, k) => { y.value = t[k]; }); x.querySelectorAll('.wk-brk').forEach(y => y.remove()); br.forEach(b => x.insertAdjacentHTML('beforeend', wkBreak(p, Number(x.dataset.i), b[0], b[1]))); });
  toast('Copied to every ticked day. Save to keep it.');
};
// Reads the lines back. Returns { days } or { error }, so a break outside the day's hours is said out loud and never dropped.
function wkRead(v, p) {
  const days = {}; for (let i = 0; i < 7; i++) {
    if (!v[p + 'on' + i]) continue; const s = v[p + 's' + i], e = v[p + 'e' + i]; if (!s || !e || s >= e) return { error: `${DOW[i]}: the end time has to be after the start time.` };
    const bs = [].concat(v[p + 'bs' + i] || []), be = [].concat(v[p + 'be' + i] || []), br = bs.map((x, k) => [x, be[k]]).filter(x => x[0] || x[1]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))); let at = s; const out = [];
    for (const [a, b] of br) { if (!a || !b || a >= b) return { error: `${DOW[i]}: a break needs an end time after its start time.` }; if (a < s || b > e) return { error: `${DOW[i]}: a break has to be inside that day's hours.` }; if (a < at) return { error: `${DOW[i]}: two breaks overlap.` }; if (a > at) out.push({ start: at, end: a }); at = b; }
    if (at < e) out.push({ start: at, end: e }); if (out.length) days[i] = out;
  } return { days };
}
const etPresets = () => ((S.settings.studio || {}).kind === 'other' ? ET_PRESETS_OTHER : ET_PRESETS);
const etBlank = () => ({ id: '', name: '', slug: '', kind: 'one', duration: 30, buffer: 15, step: 30, location: 'Video call', desc: '', capacity: 6, price: '', invoice: false, projType: '', dates: [], questions: [], secret: false, off: false, redirect: '' });
const etMoney = t => (Number(t.price) > 0 ? money(Number(t.price)) : '');
const etSummary = t => [`${t.duration} min`, t.meet ? 'Google Meet' : t.zoom ? 'Zoom' : t.location, hostsOf(t).length > 1 ? `${hostsOf(t).length} hosts, shared out` : hostsOf(t)[0] !== HOST_ME ? 'Host: ' + hostName(hostsOf(t)[0]) : '', t.kind === 'group' ? `Group, up to ${typeCap(t)} per time` : t.kind === 'mini' ? 'Mini sessions' : '', etMoney(t)].filter(Boolean).join(' · ');
const etLink = t => (HOSTED && typeof STUDIO_SLUG === 'string' && STUDIO_SLUG ? PORTAL_BASE + '/book/' + STUDIO_SLUG + (t ? '/' + t.slug : '') : '');
const apptWhen = a => `${fmtD(a.start.slice(0, 10), { weekday: 'long', month: 'short', day: 'numeric' })}, ${hm12(hm(a.start.slice(11)))} to ${hm12(hm(a.end.slice(11)))}`;
// Open days for an event type, soonest first.
function bkDays(t, skipId) {
  if (t.kind === 'mini') return Array.from(new Set((t.dates || []).map(d => d.date))).sort().filter(ds => slotsFor(t, ds, skipId).length);
  const out = []; for (let i = 0; i <= typeMaxDays(t); i++) { const ds = addDays(today(), i); if (slotsFor(t, ds, skipId).length) out.push(ds); } return out;
}

VIEWS.scheduler = () => {
  const av = S.settings.availability, td = today(), types = S.settings.sessionTypes, main = etLink(null), paused = av.hoursSet === false;
  const up = S.appts.filter(a => a.start.slice(0, 10) >= td).sort((a, b) => a.start.localeCompare(b.start));
  const past = S.appts.filter(a => a.status === 'confirmed' && salesAppt(a) && a.start.slice(0, 10) < td).sort((a, b) => b.start.localeCompare(a.start)).slice(0, 12);
  const card = t => {
    const link = etLink(t), open = t.kind === 'mini' ? bkDays(t) : null;
    return `<div class="card et ${t.off ? 'off' : ''}" data-et="${t.id}"><div class="card-head"><h3>${esc(t.name)}</h3><label class="check small"><input type="checkbox" data-chg="et.toggle" data-id="${t.id}" ${t.off ? '' : 'checked'} aria-label="${esc(t.name)} can be booked"><span>${t.off ? 'Off' : paused ? 'On, once your hours are set' : 'On'}</span></label></div>
      <p class="small muted">${esc(etSummary(t))}${t.secret ? ' · Link only' : ''}</p>
      ${open ? `<p class="small ${open.length ? 'muted' : ''}" ${open.length ? '' : 'style="color:var(--warn)"'}>${open.length ? `${open.length} date${open.length === 1 ? '' : 's'} with open times, next ${esc(fmtD(open[0]))}` : 'No open dates. Add a date so clients can book.'}</p>` : ''}
      ${link ? `<p class="small et-link">${esc(link.replace(/^https?:\/\//, ''))}</p>` : ''}
      <div class="row" style="margin-top:10px">${link ? `<button class="btn sm" data-act="copy" data-text="${esc(link)}">Copy link</button><button class="btn sm" data-act="et.share" data-id="${t.id}">Add to website</button>` : ''}<button class="btn sm ghost" data-act="sched.public" data-type="${t.id}">Preview</button><button class="btn sm ghost" data-act="et.edit" data-id="${t.id}">Edit</button></div></div>`;
  };
  return `<div class="page-head"><div><h1>Scheduler</h1><p>Clients pick a time from your open hours. Every event type has its own link you can send or put on your website.</p></div><div class="row"><button class="btn" data-act="sched.public">Preview booking page</button><button class="btn primary" data-act="et.new">+ New event type</button></div></div>
  ${paused ? `<div class="note warn" id="hours-first" style="margin-bottom:16px"><b>Set your hours first.</b><span>Your booking links are paused, so nobody can book a time you are not free. Tick the days you take calls under Weekly hours, set the times, and press the button. <button type="button" class="btn sm primary" data-act="sched.toHours">Go to Weekly hours</button></span></div>` : ''}
  ${main ? `<div class="card et-main"><div class="grow"><b>Your booking page</b><div class="small muted">Lists every event type that is on. <a href="${esc(main)}" target="_blank" rel="noopener">${esc(main.replace(/^https?:\/\//, ''))}</a></div></div><button class="btn sm" data-act="copy" data-text="${esc(main)}">Copy link</button><button class="btn sm" data-act="et.share" data-id="">Add to website</button></div>` : `<div class="note" style="margin-bottom:16px">Links and website code for each event type appear here once the CRM is on your own Cloudflare account. Use Preview to see what clients see.</div>`}
  <h2 class="sec-title">Event types</h2>
  <div class="grid g3 et-grid">${types.map(card).join('')}<button class="card et et-add" data-act="et.new"><b>+ New event type</b><span class="small muted">Calls, engagement and boudoir sessions, mini sessions, group sessions</span></button></div>
  <div class="grid g-main" style="margin-top:18px"><div class="stack">
    <div class="card"><div class="card-head"><h2>Upcoming</h2></div>${up.length ? `<div class="list">${up.map(a => `<div class="item"><div class="grow"><b>${esc(a.title)}</b> with ${esc(a.name)}${a.ext ? ` <span class="tag">${esc(a.ext)}</span>` : ''}${a.host ? ` <span class="tag">Host: ${esc(a.host)}</span>` : ''}${a.zoomId ? ' <span class="tag">Zoom</span>' : a.meet ? ' <span class="tag">Google Meet</span>' : ''}<div class="small muted">${esc(apptWhen(a))}${a.zoomNote ? ' · ' + esc(a.zoomNote) : ''}${a.location && !/^https?:/i.test(a.location) ? ' · ' + esc(a.location) : ''}${a.price ? ' · ' + money(a.price) : ''}</div>${(a.answers || []).length ? `<div class="small muted">${a.answers.map(x => `${esc(x.q)}: ${esc(x.a)}`).join(' · ')}</div>` : ''}</div>${statusPill(a.status)}${a.status === 'confirmed' ? `<a class="btn sm" href="${esc(gcalLink(`${a.title}: ${a.name}`, a.start, a.end, a.notes, a.location))}" target="_blank" rel="noopener">Add to Google Calendar</a>${a.ext ? (a.links && /^https:/i.test(a.links.move || '') ? `<a class="btn sm ghost" href="${esc(a.links.move)}" target="_blank" rel="noopener">Move in ${esc(a.ext)}</a>` : '') : `<button class="btn sm ghost" data-act="appt.move" data-id="${a.id}">Move</button>`}<button class="btn sm ghost" data-act="appt.cancel" data-id="${a.id}">Cancel</button>` : ''}</div>`).join('')}</div>` : empty('No upcoming bookings', 'Use Preview to book a test one.')}</div>
    ${past.length ? `<div class="card"><div class="card-head"><h2>Past calls: did they show up?</h2></div><p class="small muted" style="margin-bottom:8px">Marking these gives you your show-up rate and your close rate from calls.</p><div class="list">${past.map(a => `<div class="item"><div class="grow"><b>${esc(a.title)}</b> with ${esc(a.name)}<div class="small muted">${esc(fmtD(a.start.slice(0, 10)))}</div></div>${a.recording ? `<a class="btn sm" href="${esc(a.recording.url)}" target="_blank" rel="noopener">Recording</a>` : `<button class="btn sm ghost" data-act="appt.rec" data-id="${a.id}">Add recording</button>`}<div class="seg"><button class="${a.outcome === 'showed' ? 'on' : ''}" data-act="appt.outcome" data-id="${a.id}" data-v="showed">Showed up</button><button class="${a.outcome === 'noshow' ? 'on' : ''}" data-act="appt.outcome" data-id="${a.id}" data-v="noshow">No-show</button></div></div>`).join('')}</div></div>` : ''}
  </div><div class="card${paused ? ' hours-need' : ''}" id="hours-card" style="align-self:start"><div class="card-head"><h2>Weekly hours</h2>${paused ? pill('Not saved yet', 'warn') : ''}</div>
    <form data-form="avail.save" class="stack tight">${wkRows('', 'av-', av.days)}
      <div class="fgrid" style="margin-top:8px">${fld('Minimum notice, hours', 'minNoticeHrs', av.minNoticeHrs, { type: 'number', attrs: 'min="0"' })}${fld('Book up to this many days ahead', 'maxDays', av.maxDays, { type: 'number', attrs: 'min="1"' })}${sel('Remind clients by email', 'remindHrs', [[0, 'Off'], [1, '1 hour before'], [2, '2 hours before'], [24, '1 day before'], [48, '2 days before']], av.remindHrs == null ? 24 : av.remindHrs, { full: true })}</div>
      ${chk('Block days when I have an event booked', 'blockEventDays', av.blockEventDays)}${chk('Let clients book a call from their portal', 'portalBook', av.portalBook)}<div class="row" style="margin-top:8px"><button class="btn primary">${paused ? 'Save hours and turn on booking' : 'Save hours'}</button></div></form>
    <div class="note" style="margin-top:12px">Need time out in the middle of a day, like school pickup? Press + Break on that day. Open times leave out anything already booked here${HOSTED ? ' and anything on the calendar you connect below' : ''}. Mini sessions use their own dates instead of these hours.</div>${gcalCard()}${videoCard()}${hostsCard()}</div></div>`;
};
/* ---------- hosts: who takes the bookings ---------- */
const hostHours = h => (h.own && h.days ? DOW.map((n, i) => (h.days[i] || [])[0] ? n.slice(0, 3) : '').filter(Boolean).join(', ') || 'No hours set' : 'Same hours as mine');
const cmpOn = () => !!(HOSTED && typeof ME === 'object' && ME && ME.config && ME.config.composio);
const hostMeet = id => (id === HOST_ME ? !!S.settings.availability.meetOn : !!((S.settings.hosts || []).find(h => h.id === id) || {}).meetOn);
const hostGcal = id => (id === HOST_ME ? !!S.settings.availability.gcalOn : !!((S.settings.hosts || []).find(h => h.id === id) || {}).gcalOn);
const hostZoom = id => (id === HOST_ME ? !!S.settings.availability.zoomOn : !!((S.settings.hosts || []).find(h => h.id === id) || {}).zoomOn);
function hostsCard() {
  const list = S.settings.hosts || [], av = S.settings.availability, cmp = cmpOn(), own = !HOSTED || (typeof ME === 'object' && ME && ME.user && ME.user.role === 'owner');
  const zoomBit = id => (hostZoom(id) ? ' <span class="tag">Zoom connected</span>' : '') + (hostMeet(id) ? ' <span class="tag">Google Meet connected</span>' : '') + (hostGcal(id) ? ' <span class="tag">Google Calendar connected</span>' : ''), zoomBtn = id => (id !== HOST_ME && cmp && own ? (hostZoom(id) ? '' : `<button class="btn sm" data-act="host.zoom" data-id="${esc(id)}">Connect Zoom</button>`) + (hostMeet(id) ? '' : `<button class="btn sm" data-act="host.zoom" data-app="meet" data-id="${esc(id)}">Connect Google Meet</button>`) + (hostGcal(id) ? '' : `<button class="btn sm" data-act="host.zoom" data-app="gcal" data-id="${esc(id)}">Connect Google Calendar</button>`) : '');
  // The simple way to give every call a video link: paste your own Zoom or Google Meet link once. It is offered first, to whoever has none.
  const linkOf = id => (id === HOST_ME ? av.link : (list.find(h => h.id === id) || {}).link) || '', linkBtn = id => (id !== HOST_ME && !/^https:/i.test(linkOf(id)) && !hostZoom(id) && !hostMeet(id) && own ? `<button class="btn sm" data-act="host.edit" data-id="${esc(id)}" data-focus="link">Add a video link</button>` : '');
  const row = (id, name, line, tags) => `<div class="item" data-host="${esc(id)}"><div class="grow"><b>${esc(name)}</b>${tags}<div class="small muted">${esc(line)}</div></div>${linkBtn(id)}${zoomBtn(id)}<button class="btn sm ghost" data-act="host.edit" data-id="${esc(id)}">Edit</button></div>`;
  if (cmp && own) hostZoomCheck();
  return `<div class="card-head" style="margin-top:18px"><h2>Hosts</h2><button class="btn sm" data-act="host.edit" data-id="">+ Add a host</button></div>
    <p class="small muted" style="margin-bottom:8px">People who take bookings. Choose who hosts each event type when you edit it. With more than one host, a time is open when any of them is free, and bookings are shared out evenly.</p>
    <div class="list">${row(HOST_ME, hostName(HOST_ME) + ' (you)', 'The weekly hours above' + (/^https:/i.test(av.link || '') ? ' · Own meeting link' : ''), zoomBit(HOST_ME))}${list.map(h => row(h.id, h.name, hostHours(h) + (h.cal ? ' · Calendar connected' : '') + (h.calNote && /^Could not/.test(h.calNote) ? ' · ' + h.calNote : ''), zoomBit(h.id) + (/^https:/i.test(h.link || '') ? ' <span class="tag">Own link</span>' : ''))).join('')}</div>
    <p class="small muted" style="margin-top:10px" id="host-link-help">Each host can have their own video link: press Edit.</p>`;
}
/* Google Calendar, both ways: busy times there close times here, and a booking made here shows up there. */
function gcalCard() {
  const own = typeof ME === 'object' && ME && ME.user && ME.user.role === 'owner', cmp = cmpOn(), av = S.settings.availability, ics = HOSTED && ME.calendar && ME.calendar.connected; if (!HOSTED || !own) return '';
  const row = (k, t, d, b) => `<div class="item" data-gcal="${k}"><div class="grow"><b>${t}</b><div class="small muted">${d}</div></div>${b}</div>`;
  return `<div id="gcal-card"><div class="card-head" style="margin-top:18px"><h2>Google Calendar</h2>${hostGcal(HOST_ME) ? pill('Both ways', 'good') : ics ? pill('Busy times', 'good') : pill('Not connected', 'warn')}</div><p class="small muted" style="margin-bottom:8px">When you are busy in Google, clients cannot book that time here.</p><div class="list">
    ${hostGcal(HOST_ME) ? row('on', 'Connected, both ways', (av.gcalNote ? esc(av.gcalNote) : 'Bookings go into your Google Calendar within a few minutes, and move or disappear when they do here. Busy times are read every 10 minutes.'), `<button class="btn sm" data-act="gcal.now" id="gcal-now">Check now</button><button class="btn sm ghost" data-act="host.zoomOff" data-app="gcal" data-id="${HOST_ME}">Disconnect</button>`)
    : row('both', 'Connect both ways', cmp ? 'Sign in to Google once. Busy times there close times here, and every booking is added to your Google Calendar with the client\'s name, the time and the place.' : 'Bookings go into Google by themselves too. Needs a free account with Composio, the service that keeps your sign-in. You set it up once.', cmp ? `<button class="btn sm primary" data-act="host.zoom" data-app="gcal" data-id="${HOST_ME}" id="gcal-on">Connect Google Calendar</button>` : '<button class="btn sm primary" data-act="gcal.open" id="gcal-set">Set it up</button>')
      + row('ics', 'Only block my busy times', ics ? 'On. Your busy times are read every 10 minutes.' : 'No account needed. Works with Google, Apple and Outlook: paste your calendar\'s private address.', ics ? `<button class="btn sm ghost" data-act="set.open" data-s="calendar">Change</button>` : `<button class="btn sm" data-act="set.open" data-s="calendar">Paste the address</button>`)}</div></div>`;
}
// The one window that connects Google Calendar. Every page that mentions Google Calendar opens this, so there is only one place to learn.
const gcalMine = () => HOSTED && typeof ME === 'object' && ME && ME.user && ME.user.role === 'owner';
const gcalBtn = () => (gcalMine() && !hostGcal(HOST_ME) ? '<button class="btn" data-act="gcal.open" id="cal-gcal">Connect Google Calendar</button>' : '');
var GCAL_WANT = false;
ACT['gcal.open'] = () => { if (!gcalMine()) return go('scheduler'); const on = hostGcal(HOST_ME); GCAL_WANT = !on && !cmpOn();
  openModal('Google Calendar', `<div id="gcal-win" class="stack">${on ? '<p><b>Connected, both ways.</b> Busy times in Google close times here, and bookings show up in Google.</p><div class="row"><button class="btn" data-act="gcal.now">Check now</button></div>'
    : cmpOn() ? `<p>Sign in to Google once. After that, busy times in Google close times here, and every booking here shows up in Google. Move or cancel a booking and Google changes too.</p><div class="row"><button class="btn primary" data-act="host.zoom" data-app="gcal" data-id="${HOST_ME}" id="gcal-go">Sign in to Google</button></div>`
    : `<p>Busy times in Google will close times here, and every booking here will show up in Google.</p><p class="small muted">You need a free account with Composio first. It is the service that keeps your Google sign-in safe. You do this once, and it also covers Google Meet and Zoom links.</p>${hostedConnect('composio')}<p class="small muted">As soon as the key is in, this window asks you to sign in to Google.</p>`}
    ${on ? '' : '<details><summary class="small">Skip the account and only block my busy times</summary><p class="small" style="margin:8px 0">Works with Google, Apple and Outlook. Bookings do not go into your calendar by themselves this way.</p><button class="btn sm" data-act="set.open" data-s="calendar">Paste my calendar address</button></details>'}</div>`, { noFocus: true }); };
ACT['gcal.now'] = async (d, el) => { if (el) { el.disabled = true; el.textContent = 'Checking…'; } try { await api('POST', '/api/gcal/now'); await flushNow(); toast('Up to date'); } catch (e) { toast(e.message, 'bad'); } render(); };
/* The video link on every online call, in one place: your own link pasted once, or a new Google Meet or Zoom for each booking. */
const videoTypes = () => S.settings.sessionTypes.filter(t => (t.kind || 'one') === 'one' && (onlineType(t) || t.zoom || t.meet));
const videoNow = () => { const l = videoTypes(); return l.length && l.every(t => t.meet) ? 'meet' : l.length && l.every(t => t.zoom && !t.meet) ? 'zoom' : l.some(t => t.meet || t.zoom) ? 'mix' : 'own'; };
function videoCard() {
  const av = S.settings.availability, link = /^https:/i.test(av.link || '') ? av.link : '', cmp = cmpOn(), own = !HOSTED || (typeof ME === 'object' && ME && ME.user && ME.user.role === 'owner'), now = videoNow(); if (!own) return '';
  const auto = (k, n, on) => `<div class="item" data-video="${k}"><div class="grow"><b>A new ${n} for each booking</b><div class="small muted">${on ? (now === k ? `On. Every online call gets its own ${n} link in the confirmation, the reminder and your calendar.` : `Your ${k === 'meet' ? 'Google' : 'Zoom'} account is connected.`) : cmp ? `Sign in to your ${k === 'meet' ? 'Google' : 'Zoom'} account once.` : 'Needs a free account with Composio, the service that keeps your sign-in. You set it up once.'}</div></div>${on ? (now === k ? `${pill('On', 'good')}<button class="btn sm ghost" data-act="video.use" data-v="own">Turn off</button>` : `<button class="btn sm primary" data-act="video.use" data-v="${k}">Use this</button>`) : cmp ? `<button class="btn sm" data-act="host.zoom" data-app="${k}" data-id="${HOST_ME}">Connect ${k === 'meet' ? 'Google Meet' : 'Zoom'}</button>` : '<button class="btn sm" data-act="go" data-to="connections">Set it up</button>'}</div>`;
  return `<div id="video-card"><div class="card-head" style="margin-top:18px"><h2>Video link for calls</h2></div><p class="small muted" style="margin-bottom:8px">Pick one. Clients get the link as soon as they book.</p>
    <div class="list"><div class="item" data-video="own"><div class="grow"><b>My own link, the same for every call</b><div class="small muted">Your Google Meet or Zoom link. ${link ? '' : 'For Google Meet: open meet.google.com, press New meeting, then "Create a meeting for later", and copy the link.'}</div><form data-form="video.link" class="row nowrap" style="margin-top:8px"><input class="inp grow" name="link" id="video-link" value="${esc(link)}" placeholder="https://meet.google.com/…" aria-label="Your meeting link"><button class="btn sm ${link ? '' : 'primary'}">Save</button></form></div>${link && now === 'own' ? pill('On', 'good') : ''}</div>
    ${HOSTED ? auto('meet', 'Google Meet', hostMeet(HOST_ME)) + auto('zoom', 'Zoom meeting', hostZoom(HOST_ME)) : ''}</div></div>`;
}
FORM['video.link'] = v => { const link = String(v.link || '').trim(), full = link && !/^https?:\/\//i.test(link) ? 'https://' + link : link; if (full && !/^https:\/\/[^\s.]+\.\S+$/.test(full)) return toast('Paste the whole link. It starts with https://', 'bad'); S.settings.availability.link = full; toast(full ? 'Saved. Every online call now carries this link.' : 'Link removed'); commit(); };
ACT['video.use'] = d => { const l = videoTypes(); if (d.v !== 'own' && !l.length) return toast('Make an event type that is a video call first.', 'bad'); l.forEach(t => { t.meet = d.v === 'meet'; t.zoom = d.v === 'zoom'; }); toast(d.v === 'own' ? 'Off. Calls use your own link again.' : `On for ${l.length} event type${l.length === 1 ? '' : 's'}`); commit(); };
/* Zoom and Google Meet, through Composio. Each host signs in to their own Zoom once, so any number of Zoom accounts can be used. */
let hostZoomAt = 0;
function hostZoomCheck(force) {
  if (typeof api !== 'function' || (!force && Date.now() - hostZoomAt < 60000)) return Promise.resolve(); hostZoomAt = Date.now();
  const sig = () => JSON.stringify([S.settings.availability.zoomOn, S.settings.availability.meetOn, S.settings.availability.gcalOn, (S.settings.hosts || []).map(h => [h.zoomOn, h.meetOn, h.gcalOn])]), was = sig();
  return api('GET', '/api/hosts/zoom').then(() => (typeof flushNow === 'function' ? flushNow() : null)).then(() => { if (sig() !== was && V.route === 'scheduler' && !document.querySelector('.modal.open, .modal-bg.open')) render(); }).catch(() => { });
}
ACT['host.zoom'] = async d => {
  const name = d.id === HOST_ME ? 'you' : hostName(d.id), cal = d.app === 'gcal', meet = d.app === 'meet', app = cal ? 'Google Calendar' : meet ? 'Google Meet' : 'Zoom', acct = cal || meet ? 'Google' : 'Zoom'; hostApp = d.id === HOST_ME ? (cal ? 'gcal' : meet ? 'meet' : 'zoom') : '';
  try { const r = await api('POST', '/api/hosts/' + encodeURIComponent(d.id) + '/zoom' + (d.app === 'meet' || cal ? '?app=' + d.app : ''));
    openModal('Connect ' + app, `<div class="stack"><p>${d.id === HOST_ME ? cal ? 'Sign in to the Google account whose calendar you use. Elevate reads when you are busy, never what the events are called, and adds your bookings.' : `Sign in to your ${acct} account. Bookings with you then get their own ${app} link.` : `${esc(name)} signs in to their own ${acct} account. If they are not at this computer, send them the link.`}</p>
      <div class="row"><a class="btn primary" href="${esc(r.to)}" target="_blank" rel="noopener" id="zm-open">Open the ${acct} sign-in</a>${d.id === HOST_ME ? '' : `<button type="button" class="btn" data-act="copy" data-text="${esc(r.to)}">Copy link to send</button>`}</div>
      <p class="small muted">When the sign-in is finished, press Done.</p><div class="modal-foot"><button type="button" class="btn primary" data-act="host.zoomDone">Done</button></div></div>`, { noFocus: true });
  } catch (e) { toast(e.message || 'That did not work. Try again.', 'bad'); }
};
let hostApp = '';
// Signed in, and calls had no link of their own yet: use it for every online call right away. That is why they connected it.
ACT['host.zoomDone'] = () => { closeModal(); hostZoomCheck(true).then(() => { const a = hostApp; hostApp = ''; if (a === 'gcal') { if (hostGcal(HOST_ME)) { toast('Google Calendar is connected'); ACT['gcal.now']({}); } else { toast('Google Calendar is not connected yet. Finish the sign-in, then press Connect again.', 'bad'); render(); } return; } if (a && (a === 'meet' ? hostMeet : hostZoom)(HOST_ME) && videoNow() === 'own') return ACT['video.use']({ v: a }); render(); }); };
ACT['host.zoomOff'] = d => { closeModal(); api('DELETE', '/api/hosts/' + encodeURIComponent(d.id) + '/zoom' + (d.app === 'meet' || d.app === 'gcal' ? '?app=' + d.app : '')).then(() => (typeof flushNow === 'function' ? flushNow() : null)).then(() => { toast(d.app === 'gcal' ? 'Google Calendar disconnected' : d.app === 'meet' ? 'Google Meet disconnected' : 'Zoom disconnected'); render(); }).catch(e => toast(e.message, 'bad')); };
let HOSTED_ED = null;
ACT['host.edit'] = d => {
  const me = d.id === HOST_ME, h = me ? { id: HOST_ME, name: hostName(HOST_ME), link: S.settings.availability.link || '' } : Object.assign({ id: '', name: '', email: '', own: false, days: {}, zoom: '', link: '' }, clone((S.settings.hosts || []).find(x => x.id === d.id) || {}));
  HOSTED_ED = h; const days = h.days || {};
  openModal(me ? 'Your meeting link' : h.id ? 'Edit host' : 'Add a host', `<form data-form="host.save" class="stack"><input type="hidden" name="id" value="${esc(h.id)}">
    ${me ? '' : `<div class="fgrid">${fld('Name', 'name', h.name, { req: 1, id: 'h-name' })}${fld('Email', 'email', h.email, { type: 'email', id: 'h-email', help: 'They get an email when someone books, moves or cancels with them.' })}</div>`}
    ${me ? '' : `${chk('This host has their own hours', 'own', h.own, { id: 'h-own', attrs: 'data-chg="host.own"' })}<div id="h-days" class="stack tight" ${h.own ? '' : 'hidden'}>${wkRows('', 'h-', days)}</div>`}
    ${fld(me ? 'Your own meeting link' : 'Their own meeting link', 'link', h.link, { id: 'h-link', attrs: 'placeholder="https://"', help: 'A Zoom personal room or a Google Meet link. It goes in the confirmation and reminders for every online call, unless a new Google Meet or Zoom is made for the booking.' })}
    ${me || !HOSTED ? '' : fld('Their calendar, to block times they are busy', 'ics', '', { id: 'h-ics', type: 'password', attrs: `autocomplete="off" placeholder="${h.cal ? 'Connected. Paste a new address to replace it' : 'Their calendar\'s private iCal address (https://…)'}"`, help: 'Google Calendar: Settings, their calendar, "Secret address in iCal format". Read every 10 minutes.' + (h.calNote ? ' Last read: ' + h.calNote + '.' : '') })}
    ${foot('Save', !me && h.id ? `<button type="button" class="btn danger" data-act="host.del" data-id="${esc(h.id)}">Remove</button>${h.cal ? `<button type="button" class="btn" data-act="host.calOff" data-id="${esc(h.id)}">Disconnect calendar</button>` : ''}${h.zoomOn && cmpOn() ? `<button type="button" class="btn" data-act="host.zoomOff" data-id="${esc(h.id)}">Disconnect Zoom</button>` : ''}${h.gcalOn && cmpOn() ? `<button type="button" class="btn" data-act="host.zoomOff" data-app="gcal" data-id="${esc(h.id)}">Disconnect Google Calendar</button>` : ''}${h.meetOn && cmpOn() ? `<button type="button" class="btn" data-act="host.zoomOff" data-app="meet" data-id="${esc(h.id)}">Disconnect Google Meet</button>` : ''}` : '')}</form>`, { wide: !me });
};
CHG['host.own'] = (on) => { const el = document.getElementById('h-days'); if (el) el.hidden = !on; };
const hostCalSave = (id, ics) => (HOSTED && typeof api === 'function' ? Promise.resolve(typeof flushNow === 'function' ? flushNow() : null).then(() => api('POST', '/api/hosts/' + encodeURIComponent(id) + '/calendar', { ics })).then(() => { if (typeof flush === 'function') flush(); toast(ics ? 'Calendar connected' : 'Calendar disconnected'); }).catch(e => toast(e.message || 'That calendar could not be read.', 'bad')) : null);
FORM['host.save'] = v => {
  const link = String(v.link || '').trim(); if (link && !/^https:\/\/\S+$/.test(link)) return toast('The meeting link must start with https://', 'bad');
  if (v.id === HOST_ME) { S.settings.availability.link = link; closeModal(); toast('Saved'); return commit(); }
  const name = String(v.name || '').trim(); if (name.length < 2) return toast('Type the host\'s name.', 'bad');
  const wk = v.own ? wkRead(v, '') : null; if (wk && wk.error) return toast(wk.error, 'bad');
  const list = (S.settings.hosts = S.settings.hosts || []); let h = list.find(x => x.id === v.id); if (!h) { if (list.length >= 20) return toast('That is the most hosts a studio can have.', 'bad'); h = { id: uid('h'), external: [] }; list.push(h); }
  Object.assign(h, { name: name.slice(0, 80), email: String(v.email || '').trim().slice(0, 200), own: !!v.own, days: wk ? wk.days : h.days || {}, link });
  closeModal(); toast('Host saved'); commit(); const ics = String(v.ics || '').trim(); if (ics) hostCalSave(h.id, ics);
};
ACT['host.calOff'] = d => { closeModal(); hostCalSave(d.id, ''); };
ACT['host.del'] = d => { const h = (S.settings.hosts || []).find(x => x.id === d.id), n = S.appts.filter(a => a.hostId === d.id && a.status === 'confirmed' && a.start.slice(0, 10) >= today()).length; confirmModal('Remove this host', `${h ? esc(h.name) : 'This host'} stops taking new bookings.${n ? ` Their ${n} upcoming booking${n === 1 ? '' : 's'} stay${n === 1 ? 's' : ''} on the calendar.` : ''}`, 'host.del2', { id: d.id }); };
ACT['host.del2'] = d => { if (cmpOn() && typeof api === 'function') [hostZoom(d.id) && '', hostMeet(d.id) && '?app=meet'].forEach(x => { if (x !== false) api('DELETE', '/api/hosts/' + encodeURIComponent(d.id) + '/zoom' + x).catch(() => { }); });   // their Zoom sign-in is no longer needed
  S.settings.hosts = (S.settings.hosts || []).filter(x => x.id !== d.id); S.settings.sessionTypes.forEach(t => { if (t.hosts) t.hosts = t.hosts.filter(x => x !== d.id); }); closeModal(); toast('Host removed'); commit(); };
FORM['avail.save'] = v => { const av = S.settings.availability; const wk = wkRead(v, ''); if (wk.error) return toast(wk.error, 'bad'); av.days = wk.days; av.minNoticeHrs = Number(v.minNoticeHrs) || 0; av.maxDays = Number(v.maxDays) || 30; av.remindHrs = Number(v.remindHrs) || 0; av.blockEventDays = !!v.blockEventDays; av.portalBook = !!v.portalBook; const first = av.hoursSet === false; delete av.hoursSet; toast(first ? 'Hours saved. Your booking links are on.' : 'Hours saved'); commit(); };
ACT['sched.toHours'] = () => { const el = document.getElementById('hours-card'); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); const f = el.querySelector('input'); if (f) f.focus({ preventScroll: true }); } };

/* ---------- event type editor ---------- */
let ET = null;
ACT['et.new'] = () => openModal('New event type', `<p class="muted" style="margin-bottom:10px">Pick a starting point. You can change everything after.</p><div class="grid g2 et-presets">${etPresets().map(([k, n, hint]) => `<button class="pkg" data-act="et.preset" data-k="${k}"><b>${esc(n)}</b><div class="small muted">${esc(hint)}</div></button>`).join('')}</div>`, { wide: true });
ACT['et.preset'] = d => { const pr = etPresets().find(x => x[0] === d.k) || etPresets()[etPresets().length - 1]; ET = Object.assign(etBlank(), clone(pr[3]), { name: d.k === 'blank' ? '' : pr[1] }); etModal(); };
ACT['et.edit'] = d => { const t = S.settings.sessionTypes.find(x => x.id === d.id); if (!t) return ACT['et.new'](); ET = Object.assign(etBlank(), clone(t)); etModal(); };
function etModal() {
  const t = ET, av0 = S.settings.availability || {}, mini = t.kind === 'mini', group = t.kind === 'group', rows = (t.dates || []).concat(mini && !(t.dates || []).length ? [{ date: '', start: '10:00', end: '14:00' }] : []);
  openModal(t.id ? 'Edit event type' : 'New event type', `<form data-form="et.save" id="et-form"><input type="hidden" name="id" value="${esc(t.id)}"><div class="fgrid">
    ${fld('Name', 'name', t.name, { req: 1 })}${sel('How it is booked', 'kind', (S.settings.studio || {}).kind === 'other' && t.kind !== 'mini' ? ET_KINDS.filter(x => x[0] !== 'mini') : ET_KINDS, t.kind, { attrs: 'data-chg="et.kind"' })}
    ${fld('Length, minutes', 'duration', t.duration, { type: 'number', attrs: 'min="5" max="720" step="5"', req: 1 })}
    ${group ? fld('People per time', 'capacity', t.capacity || 6, { type: 'number', attrs: 'min="2" max="500"' }) : ''}
    ${fld('Where', 'location', t.location)}
    ${area('Description shown to clients', 'desc', t.desc, { h: 60 })}</div>
    ${mini ? `<h4 style="margin:14px 0 6px">Dates</h4><p class="small muted" style="margin-bottom:8px">Clients can book back-to-back ${esc(t.duration)} minute times between the start and end on each date.</p><div class="stack tight" id="et-dates">${rows.map((r, i) => `<div class="row nowrap et-date"><input class="inp" type="date" name="ddate[]" id="et-d${i}" value="${esc(r.date)}" aria-label="Date ${i + 1}"><input class="inp" type="time" name="dstart[]" id="et-ds${i}" value="${esc(r.start)}" aria-label="Start ${i + 1}"><input class="inp" type="time" name="dend[]" id="et-de${i}" value="${esc(r.end)}" aria-label="End ${i + 1}"><button type="button" class="btn sm ghost" data-act="et.rmdate" data-i="${i}" aria-label="Remove date ${i + 1}">Remove</button></div>`).join('')}</div><div class="row" style="margin:8px 0 4px"><button type="button" class="btn sm" data-act="et.adddate">+ Add a date</button></div>` : ''}
    <details class="more-fields" style="margin-top:14px" ${t.id && (Number(t.price) || t.invoice || (t.questions || []).length || t.projType || t.zoom || t.meet || t.plain || t.noLead || t.ownHours || t.bufferSide || Number(t.maxPerDay) || Number(t.maxDays) || (t.minNoticeHrs !== '' && t.minNoticeHrs != null)) ? 'open' : ''}><summary>Timing, price and questions</summary><div class="fgrid">${fld(mini ? 'Gap between sessions, minutes' : 'Free time around it, minutes', 'buffer', t.buffer, { type: 'number', attrs: 'min="0" max="240" step="5"' })}${mini ? '' : sel('Keep that time free', 'bufferSide', [['', 'Before and after'], ['before', 'Before it only'], ['after', 'After it only']], t.bufferSide || '')}${mini ? '' : sel('A time can start every', 'step', [[15, '15 minutes'], [30, '30 minutes'], [60, '60 minutes']], t.step || 30)}${mini ? '' : fld('Minimum notice, hours', 'minNoticeHrs', t.minNoticeHrs == null ? '' : t.minNoticeHrs, { type: 'number', attrs: `min="0" max="720" placeholder="Same as my main hours: ${Number(av0.minNoticeHrs) || 0}"` }) + fld('Book up to this many days ahead', 'maxDays', t.maxDays || '', { type: 'number', attrs: `min="1" max="730" placeholder="Same as my main hours: ${Number(av0.maxDays) || 30}"` }) + (group ? '' : fld('Most of these in one day', 'maxPerDay', t.maxPerDay || '', { type: 'number', attrs: 'min="1" max="50" placeholder="No limit"' }))}${fld('Price shown to clients', 'price', t.price || '', { type: 'number', attrs: 'min="0" step="0.01" placeholder="Leave empty if it is free"' })}
${sel('Someone new who books', 'projType', [['-', 'Is put on the calendar only, not added as a lead']].concat(projTypes().filter(x => x !== 'Wedding').map(x => [x, `Becomes a new project: ${x}`])), t.noLead ? '-' : t.projType, { blank: 'Becomes a new lead', full: true })}</div>
    <div class="stack tight" style="margin-top:12px" id="et-sales">${chk('This is a sales call. Booking it moves the lead to your call stage and starts workflows set to begin when a call is booked.', 'sales', !t.plain)}<p class="small muted">Untick it for calls with people who are already clients, like coaching calls. The booking goes on their record with a confirmation email, and nothing else happens. Someone you already have is never made into a new lead, whichever you choose.</p></div>
    ${mini ? '' : `<div class="stack tight" style="margin-top:12px" id="et-hours">${chk('This event has its own weekly hours', 'ownHours', t.ownHours, { attrs: 'data-chg="et.kind"' })}${t.ownHours ? wkRows('d_', 'et-', t.days) + '<p class="small muted">It can only be booked in these hours, whatever your main weekly hours say.</p>' : '<p class="small muted">It follows your main weekly hours.</p>'}</div>`}
    ${!mini && !group ? `<div class="stack tight" style="margin-top:12px" id="et-hosts">${(S.settings.hosts || []).length ? `<h4 style="margin:0 0 2px">Who hosts this</h4>${hostList().map(h => chk(esc(h.name) + (h.id === HOST_ME ? ' (you)' : ''), 'hosts[]', hostsOf(t).includes(h.id), { id: 'host-' + h.id, value: h.id })).join('')}<p class="small muted">With more than one, the booking goes to whoever is free and has had the fewest.</p>` : '<p class="small muted" id="et-nohosts">You take every booking for now. Add a host under Hosts on the Scheduler page, and a list appears here to choose who takes this event.</p>'}
      ${sel('Video link for each booking', 'video', [['', 'My own meeting link, or none'], ['meet', 'A new Google Meet'], ['zoom', 'A new Zoom meeting']], t.meet ? 'meet' : t.zoom ? 'zoom' : '', { full: true })}${HOSTED && !hostList().some(h => hostZoom(h.id) || hostMeet(h.id)) ? '<p class="small muted">A new Google Meet or Zoom needs a connected account. Connect it on this page, under Video link for calls.</p>' : ''}</div>` : ''}
    <div class="stack tight" style="margin-top:12px">${chk('Send an invoice for the price when someone books', 'invoice', t.invoice)}
    ${area('Extra questions to ask, one per line', 'questions', (t.questions || []).join('\n'), { h: 60, help: 'Name, email and a notes box are always asked.' })}</div></details>
    <div class="stack tight" style="margin-top:12px"><details class="more-fields" ${t.secret || t.redirect ? 'open' : ''}><summary>More options</summary><div class="fgrid" style="margin-top:10px">${fld('Short name used in its link', 'slug', t.slug, { help: 'Letters, numbers and dashes. Leave empty to make one from the name.' })}${fld('After booking, send clients to this web page', 'redirect', t.redirect, { attrs: 'placeholder="https://"' })}</div>
      ${chk('Hide from the main booking page. Only people with its own link can book it.', 'secret', t.secret)}</details></div>
    ${foot('Save', t.id ? `<button type="button" class="btn danger" data-act="et.del" data-id="${esc(t.id)}">Delete</button>` : '')}</form>`, { wide: true });
}
function etRead() {
  const el = document.getElementById('et-form'); if (!el || !ET) return; const v = formVals(el), t = ET, n = (x, d) => (x === '' || x == null || isNaN(Number(x)) ? d : Number(x));
  Object.assign(t, { name: v.name || '', kind: v.kind || 'one', duration: Math.min(720, Math.max(5, n(v.duration, 30))), buffer: Math.min(240, Math.max(0, n(v.buffer, 0))), location: v.location || '', desc: v.desc || '', price: Math.max(0, n(v.price, 0)) || '', projType: v.projType === '-' ? '' : v.projType || '', noLead: v.projType === '-', plain: !v.sales, invoice: !!v.invoice, secret: !!v.secret,
    bufferSide: v.bufferSide === 'before' || v.bufferSide === 'after' ? v.bufferSide : '', minNoticeHrs: v.minNoticeHrs === '' || v.minNoticeHrs == null ? '' : Math.min(720, Math.max(0, n(v.minNoticeHrs, 0))), maxDays: Math.min(730, Math.max(0, n(v.maxDays, 0))) || '', maxPerDay: Math.min(50, Math.max(0, n(v.maxPerDay, 0))) || '',
    questions: String(v.questions || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 8), slug: slugOf(v.slug), redirect: /^https?:\/\//i.test(v.redirect || '') ? v.redirect.trim() : '' });
  if (t.kind === 'one') { t.zoom = v.video === 'zoom'; t.meet = v.video === 'meet'; if (document.getElementById('et-hosts') && (S.settings.hosts || []).length) t.hosts = [].concat(v.hosts || []).filter(id => hostById(id)); } else { t.zoom = false; t.meet = false; t.hosts = []; }
  if (document.getElementById('et-hours')) { const had = t.ownHours; t.ownHours = !!v.ownHours; if (t.ownHours && had && document.getElementById('et-on0')) { const wk = wkRead(v, 'd_'); t.wkErr = wk.error || ''; if (!wk.error) t.days = wk.days; } else if (t.ownHours && !t.days) t.days = clone(S.settings.availability.days || {}); }
  if (v.step != null) t.step = n(v.step, 30); if (v.capacity != null) t.capacity = Math.min(500, Math.max(2, n(v.capacity, 6)));
  if (v.ddate) t.dates = [].concat(v.ddate).map((d, i) => ({ date: d, start: [].concat(v.dstart)[i] || '', end: [].concat(v.dend)[i] || '' }));
}
CHG['et.kind'] = () => { etRead(); etModal(); };
ACT['et.adddate'] = () => { etRead(); const last = ET.dates[ET.dates.length - 1]; ET.dates.push({ date: last && last.date ? addDays(last.date, 7) : '', start: last ? last.start : '10:00', end: last ? last.end : '14:00' }); etModal(); };
ACT['et.rmdate'] = d => { etRead(); ET.dates.splice(Number(d.i), 1); etModal(); };
FORM['et.save'] = v => {
  etRead(); const t = ET; if (v.redirect && !t.redirect) return toast('The web page must start with https://', 'bad');
  t.dates = t.kind === 'mini' ? t.dates.filter(d => /^\d{4}-\d\d-\d\d$/.test(d.date) && d.start && d.end && d.start < d.end).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).slice(0, 60) : [];
  if (t.kind === 'mini' && !t.dates.length) return toast('Add at least one date with a start and an end time.', 'bad');
  if (t.kind === 'one' && (S.settings.hosts || []).length && !(t.hosts || []).length) return toast('Choose at least one host.', 'bad');
  if (t.kind !== 'mini' && t.ownHours && t.wkErr) return toast(t.wkErr, 'bad'); delete t.wkErr;
  if (t.kind !== 'mini' && t.ownHours && !Object.keys(t.days || {}).length) return toast('Tick at least one day for this event, or untick its own weekly hours.', 'bad');
  if (t.kind === 'mini') { delete t.ownHours; delete t.days; }
  let cur = S.settings.sessionTypes.find(x => x.id === t.id); if (!cur) { cur = { id: uid('st') }; S.settings.sessionTypes.push(cur); }
  Object.assign(cur, t, { id: cur.id }); cur.slug = typeSlug(t.slug || t.name, cur.id); ET = null; closeModal(); toast('Event type saved'); commit();
};
ACT['et.del'] = d => { S.settings.sessionTypes = S.settings.sessionTypes.filter(t => t.id !== d.id); ET = null; closeModal(); commit(); };
CHG['et.toggle'] = (on, d) => { const t = S.settings.sessionTypes.find(x => x.id === d.id); if (t) { t.off = !on; commit(); } };
ACT['et.share'] = d => { const t = S.settings.sessionTypes.find(x => x.id === d.id) || null; openModal(t ? `Add "${t.name}" to your website` : 'Add your booking page to your website', typeof hostedBookShare === 'function' ? hostedBookShare(t) : '<p class="muted">Links and website code appear once the CRM is on your own Cloudflare account.</p>', { wide: true }); };
ACT['appt.cancel'] = d => { cancelAppt(S.appts.find(x => x.id === d.id)); toast('Booking cancelled'); commit(); };
ACT['appt.move'] = d => { const a = S.appts.find(x => x.id === d.id); if (!a) return; Object.assign(BK, { type: a.typeId, date: null, month: '', pid: '', only: true, move: a.id, done: null }); openBooking(); };

/* ---------- the booking screen ---------- */
const BK = { type: null, date: null, month: '', pid: '', only: false, move: null, done: null, pre: {}, track: {} };
// A studio in one time zone, a client in another: show the client's own clock time next to each start time.
function bkTheirTime(dateStr, mins) {
  try {
    const tz = S.settings.studio.tz, mine = Intl.DateTimeFormat().resolvedOptions().timeZone; if (!tz || !mine || tz === mine) return '';
    const [y, m, d] = dateStr.split('-').map(Number), guess = Date.UTC(y, m - 1, d, 0, mins), f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
    const off = ms => { const p = {}; f.formatToParts(new Date(ms)).forEach(x => p[x.type] = Number(x.value)); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms; };
    const at = new Date(guess - off(guess - off(guess))), same = ymd(at) === dateStr;
    return at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + (same ? '' : ' ' + at.toLocaleDateString([], { weekday: 'short' })) + ' your time';
  } catch (e) { return ''; }
}
function bkCalendar(t, days) {
  const set = new Set(days), first = days[0] || today(), month = BK.month || (BK.date || first).slice(0, 7), [y, m] = month.split('-').map(Number);
  const start = new Date(y, m - 1, 1), lead = start.getDay(), count = new Date(y, m, 0).getDate(), prev = ymd(new Date(y, m - 2, 1)).slice(0, 7), next = ymd(new Date(y, m, 1)).slice(0, 7);
  const cells = []; for (let i = 0; i < lead; i++) cells.push('<span></span>');
  for (let d = 1; d <= count; d++) { const ds = `${month}-${pad(d)}`; cells.push(set.has(ds) ? `<button type="button" class="${BK.date === ds ? 'on sel' : 'on'}" data-act="bk.date" data-d="${ds}" aria-label="${esc(fmtLong(ds))}"${BK.date === ds ? ' aria-pressed="true"' : ''}>${d}</button>` : `<span class="${ds === today() ? 'today' : ''}">${d}</span>`); }
  return `<div class="bk-cal"><div class="bk-cal-head"><button type="button" class="btn sm ghost" data-act="bk.month" data-m="${prev}" ${month <= today().slice(0, 7) ? 'disabled' : ''} aria-label="Earlier month">‹</button><b>${esc(start.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))}</b><button type="button" class="btn sm ghost" data-act="bk.month" data-m="${next}" ${days.some(ds => ds.slice(0, 7) > month) ? '' : 'disabled'} aria-label="Later month">›</button></div>
    <div class="bk-cal-grid">${DOW.map(n => `<i>${n.slice(0, 2)}</i>`).join('')}${cells.join('')}</div></div>`;
}
function bookingBody() {
  if (BK.done) return bookedBody();
  const types = (BK.only ? typesOpen() : typesListed()), t = S.settings.sessionTypes.find(x => x.id === BK.type && (!x.off || BK.move));
  if (!t) return types.length ? `<p class="muted" style="margin-bottom:10px">Choose what you would like to book.</p><div class="stack">${types.map(x => `<button class="pkg" data-act="bk.type" data-id="${x.id}"><div class="row between nowrap"><b>${esc(x.name)}</b>${etMoney(x) ? `<span class="price">${etMoney(x)}</span>` : ''}</div><div class="small muted">${esc(x.duration)} minutes · ${esc(x.location)}${x.kind === 'group' ? ' · Group' : ''}</div>${x.desc ? `<div class="small" style="margin-top:4px">${esc(x.desc)}</div>` : ''}</button>`).join('')}</div>` : empty('Nothing to book right now', 'Check back soon.');
  const days = bkDays(t, BK.move), slots = BK.date ? slotsFor(t, BK.date, BK.move) : [], who = BK.pid && proj(BK.pid) ? contactOf(proj(BK.pid)) : null, tz = S.settings.studio.tz || '';
  return `<div class="bk"><div class="bk-what"><div class="row between nowrap"><div><b>${esc(t.name)}</b><div class="small muted">${esc(etSummary(t))}</div></div>${BK.only ? '' : '<button class="btn sm ghost" data-act="bk.type" data-id="">Change</button>'}</div>${t.desc ? `<p class="small" style="margin-top:6px">${esc(t.desc)}</p>` : ''}</div>
    ${days.length ? `<div class="bk-pick"><div><h4>${BK.move ? 'Pick a new day' : 'Pick a day'}</h4>${bkCalendar(t, days)}</div>
    <div class="bk-times">${BK.date ? `<h4>${esc(fmtD(BK.date, { weekday: 'long', month: 'long', day: 'numeric' }))}</h4><form data-form="bk.confirm" class="stack" style="margin-top:6px"><div class="slots" role="radiogroup" aria-label="Start time">${slots.map((m, i) => { const left = typeCap(t) > 1 ? slotLeft(t, BK.date, m) : 0, theirs = bkTheirTime(BK.date, m); return `<label class="slot"><input type="radio" name="slot" value="${m}" ${i === 0 ? 'checked' : ''} id="bk-s${m}"><span><b>${hm12(m)}</b>${left ? `<small>${left} spot${left === 1 ? '' : 's'} left</small>` : ''}${theirs ? `<small>${esc(theirs)}</small>` : ''}</span></label>`; }).join('') || '<span class="muted">That day just filled up. Pick another.</span>'}</div>
      ${tz ? `<p class="small muted" id="bk-tz">Times are shown in ${esc(tz.replace(/_/g, ' ').replace(/^.*\//, ''))} time${bkTheirTime(BK.date, 720) ? ', with your own time beside each one' : ''}.</p>` : ''}
      ${BK.move ? '' : `<div class="fgrid">${fld('Your name', 'name', who ? who.name : BK.pre.name || '', { req: 1 })}${fld('Email', 'email', who ? who.email : BK.pre.email || '', { type: 'email', req: 1 })}${(t.questions || []).map((q, i) => fld(q, 'q' + i, '', { full: true })).join('')}${area('Anything we should know?', 'notes', '', { h: 54 })}</div>`}
      <div>${slots.length ? `<button class="btn primary">${BK.move ? 'Move my booking' : 'Confirm booking'}</button>` : ''}</div></form>` : '<p class="muted small bk-hint">Pick a day to see open times.</p>'}</div></div>` : `<div class="note">${t.kind === 'mini' ? 'Every time is taken. Check back in case one opens up.' : 'No open times right now. Check back soon.'}</div>`}</div>`;
}
function bookedBody() {
  const d = BK.done, t = d.type, day = d.start.slice(0, 10), m = hm(d.start.slice(11));
  return `<div class="stack bk-done"><p><b>${esc(t.name)}</b><br>${esc(fmtLong(day))} at ${hm12(m)}${bkTheirTime(day, m) ? ` (${esc(bkTheirTime(day, m))})` : ''}<br>${esc(t.location || '')}${etMoney(t) ? '<br>' + etMoney(t) : ''}</p>
    <div class="row"><a class="btn" href="${esc(gcalLink(`${t.name} with ${S.settings.studio.name}`, d.start, d.end, '', t.location))}" target="_blank" rel="noopener">Add to Google Calendar</a><button class="btn primary" data-act="modal.close">Done</button></div></div>`;
}
function openBooking() { openModal(BK.done ? (BK.done.moved ? 'Your booking was moved' : 'You are booked') : BK.move ? 'Move a booking' : `Book with ${S.settings.studio.name}`, bookingBody(), { wide: true, noFocus: true }); }
ACT['sched.public'] = d => { Object.assign(BK, { type: d.type || null, date: null, month: '', pid: d.pid || '', only: !!d.type, move: null, done: null }); openBooking(); };
ACT['bk.type'] = d => { BK.type = d.id || null; BK.date = null; BK.month = ''; openBooking(); };
ACT['bk.month'] = d => { BK.month = d.m; BK.date = null; openBooking(); };
ACT['bk.date'] = d => { BK.date = d.d; BK.month = d.d.slice(0, 7); openBooking(); };
FORM['bk.confirm'] = v => {
  const t = S.settings.sessionTypes.find(x => x.id === BK.type), slot = Number(v.slot); if (!t || v.slot == null) return;
  if (BK.move) { const a = S.appts.find(x => x.id === BK.move); moveAppt(a, BK.date, slot); BK.done = { type: t, start: a.start, end: a.end, moved: true }; }
  else { const a = bookAppt(t, BK.date, slot, { name: v.name, email: v.email, notes: v.notes, projectId: BK.pid, answers: (t.questions || []).map((q, i) => v['q' + i] || ''), tracking: BK.track }); BK.done = { type: t, start: a.start, end: a.end }; }
  openBooking(); commit();
};
