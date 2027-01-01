// Picks the version everyone outside the test group gets, and prints its commit (nothing when there is nothing to move).
// The rule: the last version of a day (New York time), once it is three days old, unless its number is in steady-skip.txt.
// A day often has several versions, each fixing the one before, so only the last one counts. It never goes backwards.
// WANT=3.39.0 sends that version to everyone now.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1e8 }).trim(), ok = v => /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v);
const verAt = c => { try { const v = String(JSON.parse(git('show', c + ':package.json')).version || ''); return ok(v) ? v : ''; } catch (e) { return ''; } };
export const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
export function pick(list, { now, have = '', want = '', skip = [], days = 3 }) {   // list: newest first, { sha, at, v }
  const day = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); let hit = null;
  if (want) hit = list.find(x => x.v === want) || null;
  else { const last = new Map(); for (const x of list) if (x.v && !last.has(day(x.at))) last.set(day(x.at), x); hit = [...last.values()].find(x => now - Date.parse(x.at) >= days * 864e5 && !skip.includes(x.v)) || null; }
  return hit && (!have || newer(hit.v, have)) ? hit : null;
}
if (process.argv[1] && process.argv[1].endsWith('steady.mjs')) {
  const want = String(process.env.WANT || '').trim(); if (want && !ok(want)) { console.error('That is not a version number: ' + want); process.exit(1); }
  const list = git('log', '--first-parent', '--format=%H %cI', '-n', '300', 'HEAD').split('\n').filter(Boolean).map(l => { const [sha, at] = l.split(' '); return { sha, at, v: verAt(sha) }; });
  let skip = []; try { skip = fs.readFileSync(new URL('./steady-skip.txt', import.meta.url), 'utf8').split('\n').map(l => l.replace(/#.*/, '').trim()).filter(ok); } catch (e) { /* nothing to skip */ }
  let have = ''; try { git('fetch', 'origin', 'steady'); have = verAt('FETCH_HEAD'); } catch (e) { /* the first time there is no such branch */ }
  const hit = pick(list, { now: Number(process.env.NOW) || Date.now(), have, want, skip }); console.error(hit ? `Steady: ${have || 'none'} to ${hit.v}` : `Steady stays at ${have || 'none'}`); if (want && !hit) { console.error('That version was not found, or steady already has it.'); process.exit(want === have ? 0 : 1); } if (hit) console.log(hit.sha);
}
