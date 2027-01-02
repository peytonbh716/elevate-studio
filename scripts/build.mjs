// Bundles the app logic that the browser and the server share into one module the server can load.
// Runs by itself before every `wrangler dev` and `wrangler deploy`. No dependencies.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildInfo } from './build-info.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const SOURCES = ['public/js/core.js', 'public/js/engine.js', 'public/js/auto.js', 'public/js/sun.js', 'public/js/seed.js', 'src/ctx-extra.js'];

// Every `api.call('...')` in the server names a small piece of shared logic to run. Cloudflare does not allow
// code to be built from text while running, so each one is collected here and compiled ahead of time.
function collect(src, file) {
  const found = new Set(); let i = 0;
  while ((i = src.indexOf('api.call(', i)) !== -1) {
    let j = i + 9; while (/\s/.test(src[j])) j++;
    const q = src[j]; if (q !== "'" && q !== '"' && q !== '`') throw new Error(`${file}: api.call needs its first argument written as plain text in quotes (near "${src.slice(i, i + 60)}")`);
    let k = j + 1, text = '';
    for (; src[k] !== q; k++) {
      if (k >= src.length) throw new Error(`${file}: unfinished text in api.call`);
      if (src[k] === '\\') { const n = src[++k]; text += n === 'n' ? '\n' : n === 't' ? '\t' : n; continue; }
      if (q === '`' && src[k] === '$' && src[k + 1] === '{') throw new Error(`${file}: api.call text cannot contain \${...} (near "${src.slice(i, i + 60)}")`);
      text += src[k];
    }
    let m = k + 1; while (/\s/.test(src[m])) m++;
    if (src[m] !== ',' && src[m] !== ')') throw new Error(`${file}: api.call text must be one piece, not joined with + (near "${src.slice(i, i + 60)}")`);
    found.add(text); i = k;
  }
  return found;
}
const exprs = [...new Set(['src/worker.js', 'src/listmail.js'].flatMap(f => [...collect(read(f), f)]))].sort();
// The rules for which question comes next and what a form works out are written once, in forms.js, and the server gets the same ones.
const LOGIC = /\/\* form-logic:start[\s\S]*?\/\* form-logic:end \*\//.exec(read('public/js/forms.js'))[0];
const body = SOURCES.map(f => `/* ===== ${f} ===== */\n${f === 'src/ctx-extra.js' ? LOGIC + '\n' : ''}${read(f)}`).join('\n');
const VERSION = JSON.parse(read('package.json')).version;
const BUILD = buildInfo(root, process.env);
const MARKUP = /\/\* email-markup:start \*\/([\s\S]*?)\/\* email-markup:end \*\//.exec(read('public/js/core.js'))[1].replace(/^function (emailHtml|emailPlain)\(/gm, 'export function $1(');
// The rules for the addresses of a website's pages, on their own, for site.js.
const PATHS = /\/\* site-paths:start \*\/([\s\S]*?)\/\* site-paths:end \*\//.exec(read('public/js/core.js'))[1].replace(/^(const|function) /gm, 'export $1 ');
const out = `// GENERATED FILE. Do not edit. Change public/js/core.js, engine.js, seed.js or src/ctx-extra.js instead,
// then run "npm run build" (wrangler does this for you before dev and deploy).
export const VERSION = ${JSON.stringify(VERSION)};
// How this copy was put online (see buildInfo in scripts/build.mjs). Status reads it to say how updates arrive.
export const BUILD = ${JSON.stringify(BUILD)};
// The email markup from core.js, on its own, for sendOne in worker.js.
${MARKUP}
${PATHS}
export function makeEngine(__G) {
  const { Date, console, crypto, TextEncoder, URLSearchParams, setTimeout, clearTimeout } = __G;
  const window = undefined, document = undefined, navigator = undefined, localStorage = undefined, location = undefined, fetch = undefined, self = undefined, process = undefined;
  const __h = __G.h;
${body}
  var PORTAL_BASE = __h.base, STUDIO_SLUG = __h.slug, STUDIO_ID = __h.id; var mkToken = () => __h.mk(); save = () => {}; var toast = () => {};
  const __X = {
${exprs.map(e => `    ${JSON.stringify(e)}: function (a) { return (${e}); }`).join(',\n')}
  };
  return {
    run(expr, args) {
      const f = __X[expr]; if (!f) throw new Error('Unknown server operation. Run "npm run build" after changing src/worker.js: ' + expr.slice(0, 80));
      const out = JSON.stringify(f(JSON.parse(JSON.stringify(args === undefined ? null : args))));
      return out === undefined ? null : JSON.parse(out);
    },
    load: serverLoad, pending: serverPending, dump: serverDump, parts: serverParts, patch: applyPatch
  };
}
`;
const target = path.join(root, 'src/engine.gen.js');
if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== out) fs.writeFileSync(target, out);   // only touch the file when it changed
console.log(`Built src/engine.gen.js, version ${VERSION} (${exprs.length} server operations, ${Math.round(out.length / 1024)} KB)`);
// Shown in Cloudflare's build log, for whoever reads it. Status in the CRM shows the same thing with a button.
if (BUILD.ci && BUILD.repo && !BUILD.auto) console.log(`Automatic updates are off for this copy. Turn them on in the CRM: Setup, then Status. (Or add .github/workflows/update-elevate.yml to ${BUILD.repo} with the contents of scripts/update-elevate.yml.)`);
