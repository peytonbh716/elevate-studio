// Connects your own domain to the CRM and its website. Run it in this folder:   npm run domain yourstudio.com
// The domain has to be in the same Cloudflare account already (bought there, or moved there). It adds the domain, with
// and without "www", to wrangler.jsonc. Then deploy, and Cloudflare sets up the address and its certificate.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), file = path.join(here, 'wrangler.jsonc'), host = String(process.argv[2] || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(host)) { console.error('Use: npm run domain yourstudio.com'); process.exit(1); }
let text = fs.readFileSync(file, 'utf8'); const want = [host, 'www.' + host].map(h => `{ "pattern": "${h}", "custom_domain": true }`);
if (text.includes(`"pattern": "${host}"`)) { console.log(host + ' is already connected in wrangler.jsonc.'); process.exit(0); }
const m = /^(\s*)"routes"\s*:\s*\[([^\]]*)\]\s*,?\s*$/m.exec(text);
if (m) text = text.replace(m[0], `${m[1]}"routes": [${[m[2].trim().replace(/,\s*$/, ''), ...want].filter(Boolean).join(', ')}],`);
else { const at = text.search(/^\s*"triggers"\s*:/m); if (at < 0) { console.error('wrangler.jsonc has no "triggers" line to put the domain above. Add this by hand:\n  "routes": [' + want.join(', ') + '],'); process.exit(1); }
  const start = text.lastIndexOf('\n', at) + 1, before = text.slice(0, start), c = before.match(/(\n\s*\/\/[^\n]*)+\n$/), cutAt = c ? start - c[0].length + 1 : start;
  text = text.slice(0, cutAt) + `  // Your own domain. Cloudflare sets up the address and its certificate when you deploy.\n  "routes": [${want.join(', ')}],\n` + text.slice(cutAt); }
fs.writeFileSync(file, text);
console.log(`Added ${host} and www.${host}.\n\nNext: npm run check, then npx wrangler deploy. The first time can take a few minutes before the address answers.\nIn the CRM, open Setup, then Website, then "Your own domain", and make sure ${host} is saved there too.`);
