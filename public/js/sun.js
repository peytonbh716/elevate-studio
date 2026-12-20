'use strict';
/* Sunset and golden hour for a date and a place, worked out here with the standard solar equations. Nothing is sent anywhere.
   sunTimes('2027-08-06', 35.6, -82.55) gives { rise, set } as moments in time (milliseconds), or null where the sun
   does not rise or set that day. Good to within a minute or two, which is all a timeline needs. */
function sunTimes(ymd, lat, lon) {
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || '')); if (!m || !isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  var rad = Math.PI / 180, noonUTC = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12), J = noonUTC / 864e5 + 2440587.5;
  var n = Math.round(J - 2451545.0009 + lon / 360), Js = n + 2451545.0009 - lon / 360;                 // solar noon, first guess
  var M = (357.5291 + 0.98560028 * (Js - 2451545)) % 360, C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  var L = (M + C + 180 + 102.9372) % 360, Jt = Js + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad);   // true solar noon
  var dec = Math.asin(Math.sin(L * rad) * Math.sin(23.4397 * rad));
  var at = function (alt) { var c = (Math.sin(alt * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec)); return c < -1 || c > 1 ? null : Math.acos(c) / rad / 360; };
  var h = at(-0.833), g = at(6); if (h == null) return null;
  var ms = function (jd) { return Math.round((jd - 2440587.5) * 864e5); };
  return { rise: ms(Jt - h), set: ms(Jt + h), golden: g == null ? null : ms(Jt + g) };                    // golden: the sun drops to 6 degrees, when the light turns warm
}
function sunClock(ms, tz, zone) { var o = { hour: 'numeric', minute: '2-digit' }; if (zone) o.timeZoneName = 'short'; try { return new Intl.DateTimeFormat('en-US', Object.assign(o, tz ? { timeZone: tz } : {})).format(new Date(ms)); } catch (e) { return new Intl.DateTimeFormat('en-US', o).format(new Date(ms)); } }
// One plain sentence for a day and place, or '' when it cannot be worked out.
function sunLine(ymd, place) {
  if (!place) return ''; var t = sunTimes(ymd, Number(place.lat), Number(place.lon)); if (!t) return '';
  return 'Sunset ' + sunClock(t.set, place.tz, true) + (t.golden ? '. Golden hour from about ' + sunClock(t.golden, place.tz) : '') + '.';
}
// Two rows to drop into a timeline at the right moments: when the light turns golden, and sunset.
function sunRows(ymd, place) {
  if (!place) return []; var t = sunTimes(ymd, Number(place.lat), Number(place.lon)); if (!t) return [];
  var hm = function (ms) { var o = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }; try { return new Intl.DateTimeFormat('en-GB', Object.assign(o, place.tz ? { timeZone: place.tz } : {})).format(new Date(ms)); } catch (e) { return new Intl.DateTimeFormat('en-GB', o).format(new Date(ms)); } };
  var out = []; if (t.golden) out.push({ id: 'sun-golden', time: hm(t.golden), title: 'Golden hour begins', sun: true }); out.push({ id: 'sun-set', time: hm(t.set), title: 'Sunset', sun: true }); return out;
}
if (typeof module !== 'undefined') module.exports = { sunTimes: sunTimes, sunClock: sunClock, sunLine: sunLine };
