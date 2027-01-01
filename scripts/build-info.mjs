// Used by build.mjs (every build) and check.mjs (the health check). No dependencies.
import fs from 'node:fs';
import path from 'node:path';
// How this copy was put online, so Status can say how updates reach it. A copy made with the one-click button lives on
// GitHub and is built by Cloudflare; Cloudflare's import cannot copy the update job (.github/workflows), so that copy
// starts without it and the owner adds it with one button. Only the owner and repository names are kept, never the
// address they came from (it can hold a sign-in token).
const SOURCE_REPO = 'peytonbh716/elevate-studio';
// Reads a settings file that may have comments and trailing commas.
export function readJsonc(t) {
  let out = '', i = 0, inStr = false;
  while (i < t.length) { const c = t[i], n = t[i + 1]; if (inStr) { out += c; if (c === '\\') { out += n; i += 2; continue; } if (c === '"') inStr = false; i++; continue; } if (c === '"') { inStr = true; out += c; i++; continue; } if (c === '/' && n === '/') { while (i < t.length && t[i] !== '\n') i++; continue; } if (c === '/' && n === '*') { i = t.indexOf('*/', i + 2); i = i < 0 ? t.length : i + 2; continue; } out += c; i++; }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
}
/* Switching on photo storage for a copy that lives on GitHub: this copy's own settings file, word for word, with one line added.
   The owner commits it as wrangler.json, which Cloudflare's tool reads before wrangler.jsonc. Nothing else in it may differ (the
   database above all), so it is read back and compared, and left out if anything is not exactly as expected. */
export function withStorage(text) {
  try {
    const was = readJsonc(text); if (was.r2_buckets) return ''; const end = text.lastIndexOf('}'); if (end < 0) return '';
    const head = text.slice(0, end).replace(/\s*$/, ''), out = head + (/,$/.test(head) ? '' : ',') + '\n  // Galleries: the photos and films you deliver are kept here, in your own Cloudflare storage.\n  "r2_buckets": [{ "binding": "GALLERY", "bucket_name": "elevate-galleries" }]\n}\n', now = readJsonc(out);
    if (!Array.isArray(now.r2_buckets) || now.r2_buckets.length !== 1) return ''; delete now.r2_buckets; return JSON.stringify(now) === JSON.stringify(was) && out.length < 7000 ? out : '';
  } catch (e) { return ''; }
}
/* The same for Cloudflare's AI (it turns calls into text): one line added, everything else word for word, checked the same way. */
export function withAi(text) {
  try {
    const was = readJsonc(text); if (was.ai) return ''; const end = text.lastIndexOf('}'); if (end < 0) return '';
    const head = text.slice(0, end).replace(/\s*$/, ''), out = head + (/,$/.test(head) ? '' : ',') + "\n  // Calls: turns recordings into text and writes the notes, with Cloudflare's own AI on your account.\n  \"ai\": { \"binding\": \"AI\" }\n}\n", now = readJsonc(out);
    if (!now.ai || now.ai.binding !== 'AI') return ''; delete now.ai; return JSON.stringify(now) === JSON.stringify(was) && out.length < 7000 ? out : '';
  } catch (e) { return ''; }
}
export function buildInfo(dir, env = {}) {
  const out = { ci: !!env.WORKERS_CI, repo: '', branch: 'main', auto: fs.existsSync(path.join(dir, '.github/workflows/update-elevate.yml')), early: fs.existsSync(path.join(dir, 'early-updates.txt')), flow: '' };
  // The project's name on Cloudflare, so Status can open the page that lists its earlier versions.
  try { const f = ['wrangler.json', 'wrangler.jsonc'].find(x => fs.existsSync(path.join(dir, x))), n = String(readJsonc(fs.readFileSync(path.join(dir, f), 'utf8')).name || ''); out.name = /^[a-z0-9][a-z0-9_-]{0,62}$/i.test(n) ? n : ''; } catch (e) { out.name = ''; }
  try { out.flow = fs.readFileSync(path.join(dir, 'scripts/update-elevate.yml'), 'utf8'); } catch (e) { /* no spare copy: Status shows the steps without the button */ }
  if (!out.ci) return out;
  try {
    const cfg = fs.readFileSync(path.join(dir, '.git/config'), 'utf8'), m = /\[remote "origin"\][^\[]*?url\s*=\s*\S*github\.com[:\/]([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\s*$/m.exec(cfg);
    if (m && (m[1] + '/' + m[2]).toLowerCase() !== SOURCE_REPO) out.repo = m[1] + '/' + m[2];
  } catch (e) { /* not a GitHub copy */ }
  const own = ['wrangler.json', 'wrangler.jsonc'].find(f => fs.existsSync(path.join(dir, f))); if (own) { out.cfg = own; try { const t = fs.readFileSync(path.join(dir, own), 'utf8'), st = withStorage(t); out.store = st ? withAi(st) || st : ''; out.ai = withAi(t); } catch (e) { out.store = ''; out.ai = ''; } }
  const b = String(env.WORKERS_CI_BRANCH || ''); if (/^[A-Za-z0-9._\/-]{1,80}$/.test(b) && !b.includes('..')) out.branch = b;
  return out;
}
