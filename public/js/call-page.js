'use strict';
/* A shared call: the recording, and the transcript when the studio included it. The link opens this one call and nothing else. */
(function () {
  var root = document.getElementById('call-pub'), token = decodeURIComponent(location.pathname.split('/')[2] || ''), url = '/api/public/call/' + encodeURIComponent(token);
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var clock = function (s) { s = Math.max(0, Math.round(s)); var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = function (n) { return String(n).padStart(2, '0'); }; return (h ? h + ':' + p(m) : m) + ':' + p(s % 60); };
  fetch(url).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j; }); }).then(function (c) {
    document.title = c.title; root.textContent = ''; root.append(el('p', 'small muted', c.studio), el('h1', '', c.title), el('p', 'small muted', new Date(c.at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) + (c.secs ? ' · ' + clock(c.secs) : '')));
    var v = null, start = Number((/^#t=(\d{1,6})$/.exec(location.hash) || [])[1]) || 0;
    if (c.media === 'file') { v = el(/^audio/.test(c.type) ? 'audio' : 'video'); v.controls = true; v.playsInline = true; v.preload = 'metadata'; v.src = url + '/file' + (start ? '#t=' + start : ''); root.append(v); }
    else if (c.media === 'link' && /^https:\/\//.test(c.url)) { var a = el('a', 'btn primary', 'Watch the recording'); a.href = c.url; a.rel = 'noopener noreferrer'; root.append(a); }
    if (!c.lines.length) return; var box = el('div', 'card'); box.append(el('h2', '', 'Transcript')); var list = el('div', 'tr-list open'); box.append(list); root.append(box);
    var rows = c.lines.map(function (l) { var r = el('div', 'tr'), t = el('button', 'tr-t', clock(l[0])), w = el('div'); t.type = 'button'; t.addEventListener('click', function () { if (v) { v.currentTime = l[0]; v.play().catch(function () { }); } }); if (l[1]) { w.append(el('b', '', l[1]), ' '); } w.append(el('span', '', l[2])); r.append(t, w); list.append(r); return r; });
    if (v) { var now = -1; v.addEventListener('timeupdate', function () { var k = -1; for (var i = 0; i < c.lines.length && c.lines[i][0] <= v.currentTime + 0.3; i++) k = i; if (k === now) return; if (rows[now]) rows[now].classList.remove('on'); now = k; if (rows[k]) rows[k].classList.add('on'); }); }
  }).catch(function (e) { root.textContent = ''; root.append(el('h1', '', 'This call is not available'), el('p', 'muted', e.message || 'The link may have been turned off.')); });
})();
