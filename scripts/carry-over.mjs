// Part of updating to a new version. Run it in the NEW folder, pointing at the folder of the version that is online now:
//   node scripts/carry-over.mjs "/path/to/the/old/folder"
// It copies your own settings into this folder so the new version uses the same Cloudflare Worker and the same database:
// the Worker's name, the database, any custom web address, and settings you added. It changes nothing in the old folder.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), old = process.argv[2] ? path.resolve(process.argv[2]) : '';
const stop = m => { console.error(m); process.exit(1); };
if (!old) stop('Use: node scripts/carry-over.mjs "/path/to/the/old/folder"');
if (old === here) stop('That is this folder. Point at the folder of the version that is online now.');
// Reads a config file that may have comments and trailing commas.
function readJsonc(file) {
  const t = fs.readFileSync(file, 'utf8'); let out = '', i = 0, inStr = false;
  while (i < t.length) {
    const c = t[i], n = t[i + 1];
    if (inStr) { out += c; if (c === '\\') { out += n; i += 2; continue; } if (c === '"') inStr = false; i++; continue; }
    if (c === '"') { inStr = true; out += c; i++; continue; }
    if (c === '/' && n === '/') { while (i < t.length && t[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') { i = t.indexOf('*/', i + 2); i = i < 0 ? t.length : i + 2; continue; }
    out += c; i++;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
}
const oldFile = ['wrangler.jsonc', 'wrangler.json'].map(f => path.join(old, f)).find(f => fs.existsSync(f));
if (!oldFile) stop('There is no wrangler.jsonc in ' + old + '. Is that the CRM folder?');
let was; try { was = readJsonc(oldFile); } catch (e) { stop('The old wrangler.jsonc could not be read: ' + e.message); }
const file = path.join(here, 'wrangler.jsonc'); let text = fs.readFileSync(file, 'utf8'); const now = readJsonc(file), did = [];
const setLine = (key, value) => { const re = new RegExp(`^(\\s*)"${key}":.*$`, 'm'), line = `"${key}": ${JSON.stringify(value)},`; if (re.test(text)) text = text.replace(re, (m, sp) => sp + line); else text = text.replace(/\n}\s*$/, `,\n  ${line.slice(0, -1)}\n}\n`).replace(/,(\s*),/g, ',$1'); };
if (was.name && was.name !== now.name) { setLine('name', was.name); did.push('Worker name: ' + was.name); }
if (Array.isArray(was.d1_databases) && was.d1_databases.length) { setLine('d1_databases', was.d1_databases); did.push('database: ' + (was.d1_databases[0].database_name || '') + (was.d1_databases[0].database_id ? ' (' + was.d1_databases[0].database_id + ')' : ' (found by name when you deploy)')); }
// Your own settings win, except the update address, which always comes from the new version.
const vars = Object.assign({}, now.vars, was.vars, { UPDATE_URL: (now.vars || {}).UPDATE_URL || '' });
if (JSON.stringify(vars) !== JSON.stringify(now.vars || {})) { setLine('vars', vars); did.push('settings: ' + Object.keys(was.vars || {}).filter(k => k !== 'UPDATE_URL').join(', ')); }
// Galleries: the photo storage that was switched on in the old folder stays switched on.
if (Array.isArray(was.r2_buckets) && was.r2_buckets.length && JSON.stringify(was.r2_buckets) !== JSON.stringify(now.r2_buckets)) { setLine('r2_buckets', was.r2_buckets); did.push('photo storage for galleries: ' + was.r2_buckets.map(b => b.bucket_name).join(', ')); }
for (const k of ['routes', 'route', 'workers_dev', 'account_id', 'preview_urls']) if (was[k] !== undefined && JSON.stringify(was[k]) !== JSON.stringify(now[k])) { setLine(k, was[k]); did.push(k); }
fs.writeFileSync(file + '.new', text); try { readJsonc(file + '.new'); } catch (e) { fs.unlinkSync(file + '.new'); stop('Could not write a valid wrangler.jsonc: ' + e.message + '\nNothing was changed.'); }
fs.renameSync(file + '.new', file);
for (const f of ['.dev.vars', 'CUSTOM.md']) if (fs.existsSync(path.join(old, f)) && !fs.existsSync(path.join(here, f))) { fs.copyFileSync(path.join(old, f), path.join(here, f)); did.push('copied ' + f); }
console.log(did.length ? 'Carried over from the old folder:\n  - ' + did.join('\n  - ') : 'Nothing needed carrying over: the old folder used the standard settings.');
if (fs.existsSync(path.join(here, 'CUSTOM.md'))) console.log('\nCUSTOM.md lists changes that were made to the old code. Read it and make the same changes in this folder before deploying.');
console.log('\nNext: npm install, then npm run check, then npx wrangler deploy.');
