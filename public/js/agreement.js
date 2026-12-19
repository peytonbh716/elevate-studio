'use strict';
/* The page where a contractor reads and signs an agreement with the studio (/a/<link>). No login is read here and no
   code a studio typed runs here. The server sends this agreement's own text and nothing else (agreementSlice). */
(function () {
  var tok = location.pathname.split('/').filter(Boolean)[1] || '', API = '/api/public/agreement/' + encodeURIComponent(tok), root = document.getElementById('ag-main'), mode = 'typed', strokes = [];
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var when = function (ts) { try { return new Date(ts).toLocaleString([], { year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } };
  var body = function (t) { return String(t).split('\n').map(function (l) { return l.indexOf('# ') === 0 ? '<h3>' + esc(l.slice(2)) + '</h3>' : l.trim() ? '<p>' + esc(l) + '</p>' : ''; }).join(''); };
  var sig = function (s) { return '<div class="sigbox"><h4>' + esc(s.name) + '</h4>' + (s.strokes ? '<svg viewBox="0 0 400 120" style="width:100%;max-width:260px;height:auto" role="img" aria-label="Drawn signature">' + s.strokes.map(function (k) { return '<polyline fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="' + k.map(function (p) { return Number(p[0]) + ',' + Number(p[1]); }).join(' ') + '"/>'; }).join('') + '</svg>' : '<div style="font:italic 24px Georgia,serif">' + esc(s.name) + '</div>') + '<div class="small muted">' + esc(when(s.ts)) + '</div></div>'; };
  function draw(d) {
    document.title = d.title + ' · ' + d.studio;
    var head = '<p class="small muted">' + esc(d.studio) + '</p><h1 style="font-size:26px;margin:2px 0 14px">' + esc(d.title) + '</h1><div class="doc"><div class="body">' + body(d.body) + '</div></div>';
    if (d.sig) { root.innerHTML = head + '<div class="grid g2" style="margin-top:16px">' + sig(d.sig) + (d.studioSig ? sig(d.studioSig) : '') + '</div><div class="note" style="margin-top:14px">Signed on ' + esc(when(d.sig.ts)) + '. Keep this link to see your copy.</div>'; return; }
    root.innerHTML = head + '<form id="ag-form" class="stack" style="margin-top:18px"><div class="seg" style="align-self:flex-start"><button type="button" data-m="typed" class="' + (mode === 'typed' ? 'on' : '') + '">Type it</button><button type="button" data-m="drawn" class="' + (mode === 'drawn' ? 'on' : '') + '">Draw it</button></div>' +
      '<label class="field"><span>Your full legal name</span><input class="inp" id="ag-name" required maxlength="120" autocomplete="name" value="' + esc(d.name) + '"></label>' +
      (mode === 'drawn' ? '<div><canvas id="ag-pad" width="400" height="120" style="width:100%;max-width:400px;aspect-ratio:400/120;border:1px solid var(--line);border-radius:12px;background:var(--surface-2);touch-action:none" aria-label="Draw your signature here"></canvas><div><button type="button" class="btn sm ghost" id="ag-clear">Clear</button></div></div>' : '') +
      '<label class="check"><input type="checkbox" id="ag-agree"><span>I have read this agreement and I sign it electronically.</span></label><div><button class="btn primary">Sign agreement</button></div><p class="small" id="ag-err" role="alert" style="color:var(--bad);min-height:1.3em"></p></form>';
    var f = document.getElementById('ag-form'), pad = document.getElementById('ag-pad');
    f.querySelectorAll('[data-m]').forEach(function (b) { b.addEventListener('click', function () { mode = b.dataset.m; strokes = []; draw(d); }); });
    if (pad) { var g = pad.getContext('2d'), cur = null, pt = function (e) { var r = pad.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * 400 / r.width), Math.round((e.clientY - r.top) * 120 / r.height)]; };
      var paint = function () { g.clearRect(0, 0, 400, 120); g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = getComputedStyle(pad).color; strokes.forEach(function (s) { g.beginPath(); s.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke(); }); };
      pad.addEventListener('pointerdown', function (e) { e.preventDefault(); cur = [pt(e)]; strokes.push(cur); try { pad.setPointerCapture(e.pointerId); } catch (x) { /* older browsers */ } });
      pad.addEventListener('pointermove', function (e) { if (!cur) return; cur.push(pt(e)); paint(); }); ['pointerup', 'pointercancel'].forEach(function (n) { pad.addEventListener(n, function () { cur = null; }); });
      document.getElementById('ag-clear').addEventListener('click', function () { strokes = []; paint(); }); }
    f.addEventListener('submit', function (e) { e.preventDefault(); var err = document.getElementById('ag-err'); err.textContent = '';
      fetch(API + '/sign', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: document.getElementById('ag-name').value, mode: mode, strokes: mode === 'drawn' ? strokes : null, agree: document.getElementById('ag-agree').checked }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'That did not work. Try again.'); }); }).then(load).catch(function (x) { err.textContent = x.message; }); });
  }
  function load() { return fetch(API).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'This link is not valid.'); if (j.look) document.documentElement.setAttribute('data-theme', j.look); draw(j); }); }).catch(function (x) { root.innerHTML = '<h1 style="font-size:24px">This agreement is not available</h1><p class="muted">' + esc(x.message) + '</p>'; }); }
  load();
})();
