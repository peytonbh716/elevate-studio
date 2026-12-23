// Reads a calendar file (.ics) and returns busy blocks between two dates, as wall-clock times in the studio's time zone.
// DateZ is the studio-zoned Date from zdate.js.
// all: also the entries marked free, each one with its name and place, for the owner's own calendar page.
export function parseIcs(text, from, to, DateZ, all) {
  const Date = DateZ || globalThis.Date;
  const pad = n => String(n).padStart(2, '0');
  const local = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  function zoned(c, tz) {
    const guess = Date.UTC(c.y, c.mo - 1, c.d, c.h, c.mi, 0);
    try {
      const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const p = Object.fromEntries(f.formatToParts(new Date(guess)).map(x => [x.type, x.value]));
      return new Date(guess - (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - guess));
    } catch (e) { return new Date(c.y, c.mo - 1, c.d, c.h, c.mi, 0); }
  }
  function comps(prop) {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/.exec(prop.val || ''); if (!m) return null;
    return { y: +m[1], mo: +m[2], d: +m[3], h: +(m[4] || 0), mi: +(m[5] || 0), kind: !m[4] ? 'date' : m[7] ? 'utc' : prop.tz ? 'tz' : 'float', tz: prop.tz };
  }
  const toDate = c => c.kind === 'utc' ? new Date(Date.UTC(c.y, c.mo - 1, c.d, c.h, c.mi)) : c.kind === 'tz' ? zoned(c, c.tz) : new Date(c.y, c.mo - 1, c.d, c.h, c.mi);
  const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const lines = String(text).replace(/\r?\n[ \t]/g, '').split(/\r?\n/), out = []; let ev = null, cur = null, inner = '';
  const words = v => String(v || '').replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').replace(/\s+/g, ' ').trim();
  const push = (s, e, allDay) => { if (e > from && s < to && out.length < 2000) out.push(all ? { start: local(s), end: local(e), allDay, title: words(cur.SUMMARY).slice(0, 120), where: words(cur.LOCATION).slice(0, 160), free: cur.TRANSP === 'TRANSPARENT' } : { start: local(s), end: local(e), allDay }); };
  const finish = e => {
    cur = e; if (!e.DTSTART || e.STATUS === 'CANCELLED' || (e.TRANSP === 'TRANSPARENT' && !all) || /@weddingstudiocrm$/.test(e.UID || '')) return;
    const c = comps(e.DTSTART); if (!c) return;
    const start = toDate(c), endC = e.DTEND && comps(e.DTEND), allDay = c.kind === 'date';
    const dur = endC ? Math.max(0, toDate(endC) - start) : allDay ? 864e5 : 36e5;
    if (!e.RRULE) return push(start, new Date(start.getTime() + dur), allDay);
    const r = Object.fromEntries(e.RRULE.split(';').map(x => x.split('='))), every = Math.max(1, +r.INTERVAL || 1), count = +r.COUNT || Infinity;
    const until = r.UNTIL ? toDate(comps({ val: r.UNTIL }) || c) : null, by = r.BYDAY ? r.BYDAY.split(',').map(x => DAYS.indexOf(x.slice(-2))).filter(x => x >= 0) : null;
    const ex = new Set((e.EXDATE || []).map(x => x.slice(0, 8)));
    let n = 0; const base = Date.UTC(c.y, c.mo - 1, c.d), baseDow = new Date(base).getUTCDay();
    const at = dayMs => { const d = new Date(dayMs); return toDate(Object.assign({}, c, { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate() })); };
    const emit = dayMs => { const d = new Date(dayMs), key = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`, s = at(dayMs); if (until && s > until) return false; n++; if (!ex.has(key)) push(s, new Date(s.getTime() + dur), allDay); return n < count && s < to; };
    if (r.FREQ === 'DAILY' || r.FREQ === 'WEEKLY') {
      const set = r.FREQ === 'WEEKLY' ? (by && by.length ? by : [baseDow]) : null, weekStart = base - baseDow * 864e5;
      for (let i = 0; i < 4000; i++) {
        const day = base + i * 864e5, dow = new Date(day).getUTCDay();
        if (r.FREQ === 'DAILY' ? i % every !== 0 : (!set.includes(dow) || Math.floor((day - weekStart) / 6048e5) % every !== 0)) continue;
        if (!emit(day)) break;
      }
    } else if (r.FREQ === 'MONTHLY' || r.FREQ === 'YEARLY') {
      for (let i = 0; i < 600; i++) {
        const months = (r.FREQ === 'YEARLY' ? 12 : 1) * every * i, y = c.y + Math.floor((c.mo - 1 + months) / 12), mo = (c.mo - 1 + months) % 12;
        if (new Date(Date.UTC(y, mo + 1, 0)).getUTCDate() < c.d) continue;
        if (!emit(Date.UTC(y, mo, c.d))) break;
      }
    } else push(start, new Date(start.getTime() + dur), allDay);
  };
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = {}; inner = ''; }
    else if (ev && /^BEGIN:/.test(line)) inner = line.slice(6);
    else if (inner) { if (line === 'END:' + inner) inner = ''; }
    else if (line === 'END:VEVENT') { if (ev) finish(ev); ev = null; }
    else if (ev) {
      const i = line.indexOf(':'); if (i < 0) continue;
      const [name, ...params] = line.slice(0, i).split(';'), val = line.slice(i + 1).trim(), P = {}; params.forEach(p => { const j = p.indexOf('='); if (j > 0) P[p.slice(0, j).toUpperCase()] = p.slice(j + 1).replace(/^"|"$/g, ''); });
      const N = name.toUpperCase();
      if (N === 'DTSTART' || N === 'DTEND') ev[N] = { val, tz: P.TZID };
      else if (N === 'EXDATE') (ev.EXDATE = ev.EXDATE || []).push(...val.split(','));
      else if (['RRULE', 'TRANSP', 'STATUS', 'UID', 'SUMMARY', 'LOCATION'].includes(N)) ev[N] = val;
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}
