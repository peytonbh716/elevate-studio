// Used by build.mjs (every build) and check.mjs (the health check). No dependencies.
import fs from 'node:fs';
import path from 'node:path';
// How this copy was put online, so Status can say how updates reach it. A copy made with the one-click button lives on
// GitHub and is built by Cloudflare; Cloudflare's import cannot copy the update job (.github/workflows), so that copy
// starts without it and the owner adds it with one button. Only the owner and repository names are kept, never the
// address they came from (it can hold a sign-in token).
const SOURCE_REPO = 'peytonbh716/elevate-studio';
export function buildInfo(dir, env = {}) {
  const out = { ci: !!env.WORKERS_CI, repo: '', branch: 'main', auto: fs.existsSync(path.join(dir, '.github/workflows/update-elevate.yml')), flow: '' };
  try { out.flow = fs.readFileSync(path.join(dir, 'scripts/update-elevate.yml'), 'utf8'); } catch (e) { /* no spare copy: Status shows the steps without the button */ }
  if (!out.ci) return out;
  try {
    const cfg = fs.readFileSync(path.join(dir, '.git/config'), 'utf8'), m = /\[remote "origin"\][^\[]*?url\s*=\s*\S*github\.com[:\/]([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\s*$/m.exec(cfg);
    if (m && (m[1] + '/' + m[2]).toLowerCase() !== SOURCE_REPO) out.repo = m[1] + '/' + m[2];
  } catch (e) { /* not a GitHub copy */ }
  const b = String(env.WORKERS_CI_BRANCH || ''); if (/^[A-Za-z0-9._\/-]{1,80}$/.test(b) && !b.includes('..')) out.branch = b;
  return out;
}
