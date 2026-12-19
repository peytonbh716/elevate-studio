// Switches on galleries (photo and film delivery). Run it once, in this folder:   npm run galleries
// It makes a storage bucket in your own Cloudflare account and connects it to the CRM. Then deploy.
// Cloudflare asks for a card before storage can be used. The first 10 GB each month is free; after that it is about
// 1.5 cents per GB a month, and sending pictures to clients is free.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), file = path.join(here, 'wrangler.jsonc'), BUCKET = 'elevate-galleries';
let text = fs.readFileSync(file, 'utf8');
const run = args => spawnSync('npx', ['wrangler', ...args], { cwd: here, encoding: 'utf8', shell: process.platform === 'win32' });
const made = run(['r2', 'bucket', 'create', BUCKET]), said = (made.stdout || '') + (made.stderr || '');
if (made.status !== 0 && !/already exists|already own/i.test(said)) {
  console.error(said.trim());
  console.error('\nThe storage bucket could not be made. If Cloudflare says R2 is not enabled, open dash.cloudflare.com, choose\n"R2 Object Storage" in the menu, and switch it on (it asks for a card). Then run this again.');
  process.exit(1);
}
console.log(/already/i.test(said) ? 'The storage bucket was already there.' : 'Made the storage bucket "' + BUCKET + '".');
if (/"r2_buckets"\s*:/.test(text)) console.log('The CRM was already connected to it.');
else {
  const line = '  // Galleries: the photos and films you deliver are kept here, in your own Cloudflare storage.\n  "r2_buckets": [{ "binding": "GALLERY", "bucket_name": "' + BUCKET + '" }],\n';
  const at = text.search(/^\s*"triggers"\s*:/m); if (at < 0) { console.error('wrangler.jsonc has no "triggers" line to put the storage setting above. Add this line to it by hand:\n' + line); process.exit(1); }
  const start = text.lastIndexOf('\n', at) + 1, before = text.slice(0, start), comment = before.match(/(\n\s*\/\/[^\n]*)+\n$/), cutAt = comment ? start - comment[0].length + 1 : start;
  text = text.slice(0, cutAt) + line + text.slice(cutAt); fs.writeFileSync(file, text);
  console.log('Connected the CRM to it (one line added to wrangler.jsonc).');
}
console.log('\nNext: npm run check, then npx wrangler deploy. After that, open a project, go to Deliverables, and choose "New gallery".');
