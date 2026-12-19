// Moves the key that locks your saved passwords and connection keys out of the database and into Cloudflare's own
// secret store. Run it once, after the CRM is online:   npm run lock-keys
// The key is made on this computer, sent straight to Cloudflare, and never shown or written to a file.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
const WIN = process.platform === 'win32';
const wr = (args, input) => spawnSync('npx', ['wrangler', ...args], { input, encoding: 'utf8', shell: WIN, stdio: ['pipe', 'pipe', 'pipe'] });

// --auto is how a one-click install runs this, straight after the first deploy. In that mode it never stops the deploy:
// if Cloudflare will not let the installer set a secret, the CRM keeps its key in the database and says so under Setup, Status.
const AUTO = process.argv.includes('--auto');
const stop = (msg, code) => { if (AUTO) { console.log('Key not moved this time (the CRM still works, and its key stays in the database): ' + String(msg).split('\n')[0]); process.exit(0); } console.error(msg); process.exit(code); };
const list = wr(AUTO ? ['secret', 'list', '--format', 'json'] : ['secret', 'list']);
if (list.status !== 0) stop('Could not ask Cloudflare which secrets exist. Put the CRM online first (npx wrangler deploy), then run this again.\n\n' + (list.stderr || list.stdout || '').trim().split('\n').slice(-4).join('\n'), 1);
// A key must never be replaced: a new one cannot open what the old one locked. So with --auto, a new key is made only when
// Cloudflare's answer is a list this script can read in full and APP_SECRET is not on it. Anything else: do nothing.
if (AUTO) { let names = null; try { const j = JSON.parse(list.stdout.slice(list.stdout.indexOf('['))); if (Array.isArray(j) && j.every(x => x && typeof x.name === 'string')) names = j.map(x => x.name); } catch (e) { /* not a list */ } if (!names) stop('could not read the list of secrets', 0); if (names.includes('APP_SECRET')) { console.log('The key is already kept outside the database. Nothing was changed.'); process.exit(0); } }
if (/APP_SECRET/.test(list.stdout)) {
  console.log('Already done: APP_SECRET is set for this CRM. Nothing was changed.\n\nDo not replace it. A new key cannot open what the old key locked, and every saved connection (Stripe, Gmail and so on) would have to be entered again.');
  process.exit(0);
}
const put = wr(['secret', 'put', 'APP_SECRET'], crypto.randomBytes(48).toString('base64url') + '\n');
if (put.status !== 0) stop('Cloudflare did not accept the new secret:\n\n' + (put.stderr || put.stdout || '').trim().split('\n').slice(-6).join('\n'), 1);
console.log('Done. Open the CRM, go to Setup, then Status. Under Security it should now say the key is kept outside the database.\nSaved connections keep working: they were re-locked with the new key the moment the CRM next started.');
