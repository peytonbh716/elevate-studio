'use strict';
/* The vendor page for one project (/v/<code>): the date, the place, the timeline and a message board. It runs nothing the studio
   typed as code, and the server sends no prices, payments, contracts or client contact details (vendorSlice in src/ctx-extra.js). */
(function () {
  var tok = location.pathname.split('/').filter(Boolean)[1] || '', root = document.getElementById('vn-main');
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var when = function (ts) { try { return new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } };
  var t12 = function (t) { var m = /^(\d{1,2}):(\d{2})/.exec(t || ''); if (!m) return esc(t || ''); var h = Number(m[1]); return ((h + 11) % 12 + 1) + ':' + m[2] + (h < 12 ? ' AM' : ' PM'); };
  function draw(d) {
    document.title = d.title + ' · ' + d.studio;
    var tl = d.timeline.slice().sort(function (a, b) { return String(a.time).localeCompare(String(b.time)); });
    root.innerHTML = '<p class="small muted">' + esc(d.studio) + '</p><h1 style="font-size:26px;margin:2px 0 6px">' + esc(d.title) + '</h1><p>' + esc([d.date, d.venue].filter(Boolean).join(' · ')) + '</p>' +
      '<h2 style="font-size:18px;margin:22px 0 8px">Timeline</h2>' + (tl.length ? tl.map(function (r) { return '<div class="tl"><time>' + t12(r.time) + '</time><div><b>' + esc(r.title) + '</b>' + (r.notes ? '<div class="small muted">' + esc(r.notes) + '</div>' : '') + '</div></div>'; }).join('') : '<p class="small muted">Not added yet.</p>') +
      '<h2 style="font-size:18px;margin:22px 0 8px">Vendors</h2>' + (d.vendors.length ? '<div class="list">' + d.vendors.map(function (v) { return '<div class="item"><div class="grow"><b>' + esc(v.name) + '</b><div class="small muted">' + esc(v.role) + '</div></div></div>'; }).join('') + '</div>' : '<p class="small muted">Not added yet.</p>') +
      '<h2 style="font-size:18px;margin:22px 0 8px">Messages</h2><div class="tx-list">' + (d.notes.length ? d.notes.map(function (n) { return '<div class="tx ' + (n.by === 'vendor' ? 'out' : 'in') + '"><div class="tx-b">' + esc(n.text) + '</div><small>' + esc(n.from) + ' · ' + esc(when(n.ts)) + '</small></div>'; }).join('') : '<p class="small muted">No messages yet.</p>') + '</div>' +
      '<form id="vn-form" class="stack" style="margin-top:14px"><label class="field"><span>Your name and company</span><input id="vn-name" required maxlength="80"></label><label class="field"><span>Message</span><textarea id="vn-text" required maxlength="2000" style="min-height:70px"></textarea></label><p id="vn-error" class="small" style="color:var(--bad)" role="alert"></p><div><button class="btn primary" id="vn-send">Post message</button></div></form>';
    try { document.getElementById('vn-name').value = localStorage.getItem('vn-name') || ''; } catch (e) { }
    document.getElementById('vn-form').addEventListener('submit', function (e) {
      e.preventDefault(); var b = document.getElementById('vn-send'), name = document.getElementById('vn-name').value; b.disabled = true;
      fetch('/api/public/vendor/' + encodeURIComponent(tok) + '/note', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name, text: document.getElementById('vn-text').value }) }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }).then(function (x) {
        if (!x.ok) { b.disabled = false; document.getElementById('vn-error').textContent = x.j.error || 'That did not work. Try again.'; return; } try { localStorage.setItem('vn-name', name); } catch (e) { } load();
      }).catch(function () { b.disabled = false; document.getElementById('vn-error').textContent = 'Could not reach the server. Try again.'; });
    });
  }
  function load() { fetch('/api/public/vendor/' + encodeURIComponent(tok)).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { if (d) draw(d); else root.innerHTML = '<h1 style="font-size:22px">This link is not valid</h1><p class="small muted">Ask the studio for a new one.</p>'; }).catch(function () { root.innerHTML = '<p class="small muted">Could not reach the server. Try again.</p>'; }); }
  load();
})();
