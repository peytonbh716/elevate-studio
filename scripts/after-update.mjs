// The last step of an update. Checks the CRM that is online:   node scripts/after-update.mjs https://your-crm-address
// It must be running this folder's version, and it must still have your studio in it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), want = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const base = String(process.argv[2] || '').replace(/\/+$/, ''); if (!/^https?:\/\//.test(base)) { console.error('Use: node scripts/after-update.mjs https://your-crm-address'); process.exit(1); }
const get = async p => { const r = await fetch(base + p, { redirect: 'manual' }); return { status: r.status, json: await r.json().catch(() => ({})) }; };
try {
  const h = await get('/healthz'), s = await get('/api/signup-open'); let bad = false;
  if (h.json.version === want) console.log(`  ok  the CRM online is version ${want}`); else { bad = true; console.log(`  PROBLEM  the CRM online is version ${h.json.version || 'unknown (older than 2.1.0)'}, and this folder is ${want}. The deploy did not reach it.`); }
  if (s.json.first === false) console.log('  ok  your studio and its data are there'); else { bad = true; console.log('  PROBLEM  the CRM online has NO studio in it. It is connected to a new, empty database.\n           Do not create a studio. Your data is safe in the old database. Run scripts/carry-over.mjs with the old folder, check the\n           "d1_databases" line in wrangler.jsonc names your original database, and deploy again.'); }
  process.exit(bad ? 1 : 0);
} catch (e) { console.error('Could not reach ' + base + ': ' + e.message); process.exit(1); }
