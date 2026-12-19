// A very small web framework for Cloudflare Workers. It gives routes the familiar (req, res, next) shape,
// so the route code in worker.js reads the same as an ordinary Node server.
import { Buffer } from 'node:buffer';

export class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

const TYPES = { text: 'text/plain; charset=utf-8', html: 'text/html; charset=utf-8', json: 'application/json; charset=utf-8' };

// '/cal/:studio/:token.ics' or '/api/v1/:kind(a|b)' -> a pattern that captures the named parts
function compile(pattern) {
  let src = '', i = 0;
  while (i < pattern.length) {
    const c = pattern[i];
    if (c === ':') {
      let j = i + 1; while (j < pattern.length && /\w/.test(pattern[j])) j++;
      const name = pattern.slice(i + 1, j); let inner = '[^/]+?';
      if (pattern[j] === '(') { const end = pattern.indexOf(')', j); inner = pattern.slice(j + 1, end); j = end + 1; }
      src += `(?<${name}>${inner})`; i = j;
    } else { src += /[.*+?^${}()|[\]\\]/.test(c) ? '\\' + c : c; i++; }
  }
  return new RegExp('^' + src + '/?$');
}

async function readBody(request, limit) {
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > limit) throw Object.assign(new Error('Too large'), { type: 'entity.too.large' });
  const buf = Buffer.from(await request.arrayBuffer());
  if (buf.length > limit) throw Object.assign(new Error('Too large'), { type: 'entity.too.large' });
  return buf;
}
// Keeps the request body exactly as sent (needed to check a payment provider's signature).
export const raw = (opt = {}) => async (req, res, next) => { try { req.body = await readBody(req.raw, opt.limit || 1e6); next(); } catch (e) { next(e); } };
// Reads a JSON body into req.body. Anything else leaves req.body empty.
export const json = (opt = {}) => async (req, res, next) => {
  if (req.body !== undefined || req.method === 'GET' || req.method === 'DELETE' && !req.get('content-length')) return next();
  if (!/json/i.test(req.get('content-type') || '')) { req.body = {}; return next(); }
  try {
    const text = (await readBody(req.raw, opt.limit || 1e5)).toString('utf8');
    try { req.body = text ? JSON.parse(text) : {}; } catch (e) { throw Object.assign(new Error('That request could not be read.'), { type: 'entity.parse.failed' }); }
    next();
  } catch (e) { next(e); }
};

export function createApp() {
  const layers = [];
  const add = (method, path, handlers) => layers.push({ method, match: path ? compile(path) : null, handlers });
  return {
    use: (...h) => add(null, null, h),
    get: (p, ...h) => add('GET', p, h),
    post: (p, ...h) => add('POST', p, h),
    delete: (p, ...h) => add('DELETE', p, h),
    handle(request, env) {
      return new Promise(resolve => {
        const url = new URL(request.url), headers = {}; request.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
        const method = request.method === 'HEAD' ? 'GET' : request.method;
        const req = { method, path: url.pathname, url: url.pathname + url.search, query: Object.fromEntries(url.searchParams), params: {}, headers, raw: request,
          get: n => headers[String(n).toLowerCase()], ip: headers['cf-connecting-ip'] || '0.0.0.0', protocol: url.protocol.replace(':', ''), secure: url.protocol === 'https:', origin: url.origin, body: undefined };
        const out = new Headers(); let status = 200, done = false;
        const finish = (body, type) => { if (done) return; done = true; if (type && !out.has('content-type')) out.set('content-type', type); resolve(new Response(request.method === 'HEAD' ? null : body, { status, headers: out })); };
        const cookie = (name, value, o = {}) => {
          let c = `${name}=${value}; Path=${o.path || '/'}`;
          if (o.maxAge != null) c += `; Max-Age=${Math.floor(o.maxAge / 1000)}`;
          if (o.httpOnly) c += '; HttpOnly'; if (o.secure) c += '; Secure';
          if (o.sameSite) c += '; SameSite=' + o.sameSite[0].toUpperCase() + o.sameSite.slice(1);
          out.append('set-cookie', c);
        };
        const res = {
          status(n) { status = n; return res; },
          set(a, b) { if (typeof a === 'object') for (const [k, v] of Object.entries(a)) out.set(k, v); else out.set(a, b); return res; },
          type(t) { out.set('content-type', TYPES[t] || t); return res; },
          json(o) { finish(JSON.stringify(o), TYPES.json); },
          sendRaw(text) { finish(text, TYPES.json); },                       // JSON that is already text
          send(s) { finish(s, TYPES.html); },
          sendBytes(bytes, type) { finish(bytes, type || 'application/octet-stream'); },
          redirect(to) { status = 302; out.set('location', to); finish(null); },
          cookie(name, value, o) { cookie(name, value, o); return res; },
          clearCookie(name, o = {}) { cookie(name, '', Object.assign({}, o, { maxAge: 0 })); return res; },
          // Sends one of the files in public/ (served through Cloudflare's static file store).
          async sendFile(file) {
            const a = await env.ASSETS.fetch(new Request(new URL(file, url.origin)));
            if (a.status !== 200) { status = 404; return finish('Page not found.', TYPES.text); }
            finish(a.body, a.headers.get('content-type') || TYPES.html);
          }
        };
        let li = 0, hi = 0, cur = null;
        const call = (h, err) => { try { const r = err ? h(err, req, res, next) : h(req, res, next); if (r && typeof r.then === 'function') r.catch(next); } catch (e) { next(e); } };
        function next(err) {
          if (done) return;
          for (;;) {
            if (cur && hi < cur.handlers.length) { const h = cur.handlers[hi++]; if (err ? h.length !== 4 : h.length === 4) continue; return call(h, err); }
            if (li >= layers.length) { status = err ? 500 : 404; return finish(JSON.stringify({ error: err ? 'Something went wrong on the server. Try again.' : 'Not found.' }), TYPES.json); }
            const L = layers[li++]; cur = null;
            if (L.method && L.method !== method) continue;
            if (L.match) { const m = L.match.exec(url.pathname); if (!m) continue; req.params = {}; for (const [k, v] of Object.entries(m.groups || {})) { try { req.params[k] = decodeURIComponent(v); } catch (e) { req.params[k] = v; } } }
            cur = L; hi = 0;
          }
        }
        next();
      });
    }
  };
}
