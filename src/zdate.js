// Cloudflare runs everything on UTC. A studio's "today", reminders and booking slots must follow the studio's own
// time zone, so the shared app logic gets this Date instead: the same moments in time, but every "local" reading
// (getHours, new Date(y, m, d), toLocaleDateString ...) is in the zone named by zone.tz.
const Real = Date;
const fmts = new Map(), cache = new Map();
function offset(tz, ms) {                       // local time minus UTC, in ms, at this moment
  const hour = Math.floor(ms / 36e5), key = tz + hour; let v = cache.get(key);
  if (v === undefined) {
    let f = fmts.get(tz);
    if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); fmts.set(tz, f); }
    const p = {}; for (const x of f.formatToParts(new Real(hour * 36e5))) p[x.type] = +x.value;
    v = Real.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - hour * 36e5;
    if (cache.size > 5000) cache.clear(); cache.set(key, v);
  }
  return v;
}
export function validZone(tz) { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch (e) { return false; } }
export function makeZonedDate(zone) {
  const off = ms => offset(zone.tz, ms);
  const wall = d => new Real(d.getTime() + off(d.getTime()));                    // a Date whose UTC fields read as local fields
  const fromWall = w => { let t = w - off(w); t = w - off(t); if (t + off(t) !== w) t = w - off(t - 216e5); return t; };   // wall-clock ms -> real ms (a time skipped by daylight saving moves forward, like a normal Date)
  const LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
  class ZDate extends Real {
    constructor(...a) {
      if (a.length === 0) super();
      else if (a.length === 1) {
        if (typeof a[0] === 'string' && LOCAL.test(a[0])) super(fromWall(Real.parse(a[0] + 'Z')));
        else super(a[0] instanceof Real ? a[0].getTime() : a[0]);
      } else super(fromWall(Real.UTC(a[0], a[1], a[2] === undefined ? 1 : a[2], a[3] || 0, a[4] || 0, a[5] || 0, a[6] || 0)));
    }
    getFullYear() { return wall(this).getUTCFullYear(); } getMonth() { return wall(this).getUTCMonth(); } getDate() { return wall(this).getUTCDate(); }
    getDay() { return wall(this).getUTCDay(); } getHours() { return wall(this).getUTCHours(); } getMinutes() { return wall(this).getUTCMinutes(); }
    getSeconds() { return wall(this).getUTCSeconds(); } getMilliseconds() { return wall(this).getUTCMilliseconds(); }
    getTimezoneOffset() { return -off(this.getTime()) / 6e4; }
    _set(fn, args) { const w = wall(this); w[fn](...args); return this.setTime(fromWall(w.getTime())); }
    setFullYear(...a) { return this._set('setUTCFullYear', a); } setMonth(...a) { return this._set('setUTCMonth', a); } setDate(...a) { return this._set('setUTCDate', a); }
    setHours(...a) { return this._set('setUTCHours', a); } setMinutes(...a) { return this._set('setUTCMinutes', a); } setSeconds(...a) { return this._set('setUTCSeconds', a); } setMilliseconds(...a) { return this._set('setUTCMilliseconds', a); }
    toLocaleDateString(l, o) { return super.toLocaleDateString(l, Object.assign({ timeZone: zone.tz }, o)); }
    toLocaleTimeString(l, o) { return super.toLocaleTimeString(l, Object.assign({ timeZone: zone.tz }, o)); }
    toLocaleString(l, o) { return super.toLocaleString(l, Object.assign({ timeZone: zone.tz }, o)); }
  }
  return ZDate;
}
