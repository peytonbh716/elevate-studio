'use strict';
/* The page an owner sees when Claude or another assistant asks to connect. It only shows the question; the server checks the login and the request. */
(function () {
  var ask = Object.fromEntries(new URLSearchParams(location.search)), $ = function (id) { return document.getElementById(id); }, busy = false;
  function post(path, body) {
    return fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CRM': '1' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); });
  }
  var app = 'The assistant', host = '';
  function show() { var m = mode(), each = function (sel, hide) { [].forEach.call(document.querySelectorAll(sel), function (e) { e.classList.toggle('hide', hide); }); }; each('.ask-full', m === 'read'); each('.ask-all', m !== 'all'); each('.ask-std', m === 'all'); }
  function mode() { var r = document.querySelector('input[name="ask-mode"]:checked'); return r && (r.value === 'read' || r.value === 'full') ? r.value : 'all'; }
  function fail(text) { $('ask-title').textContent = app + ' was not connected'; $('ask-body').classList.add('hide'); $('ask-error').textContent = text; }
  function answer(allow) {
    if (busy) return;
    if (allow && host && !$('ask-trust').checked) { $('ask-error').textContent = 'Tick the box to say you started this yourself, then press Allow.'; return; }
    busy = true; post('/api/oauth/approve', Object.assign({}, ask, { allow: allow, mode: mode(), trust: host && $('ask-trust').checked ? host : undefined })).then(function (r) { if (r.ok && r.j.to) location.href = r.j.to; else { busy = false; fail(r.j.error || 'Something went wrong. Try connecting again from the assistant.'); } }, function () { busy = false; fail('No connection. Try again.'); });
  }
  post('/api/oauth/check', ask).then(function (r) {
    if (r.status === 401) { location.href = '/login?next=' + encodeURIComponent(location.pathname + location.search); return; }
    if (!r.ok) return fail(r.status === 403 ? 'Only the account owner can connect an assistant.' : r.j.error || 'Try connecting again from the assistant.');
    app = r.j.app || 'The assistant'; [].forEach.call(document.querySelectorAll('.ask-app'), function (e) { e.textContent = r.j.known ? app : 'This assistant'; });
    if (!r.j.known) { host = r.j.to; $('ask-host').textContent = host; $('ask-warn').classList.remove('hide'); }
    [].forEach.call(document.querySelectorAll('input[name="ask-mode"]'), function (e) { e.addEventListener('change', show); }); show();
    $('ask-title').textContent = 'Connect ' + (r.j.known ? app : host) + '?'; $('ask-studio').textContent = r.j.studio; $('ask-email').textContent = r.j.email; $('ask-to').textContent = r.j.to; $('ask-body').classList.remove('hide');
    $('ask-yes').addEventListener('click', function () { answer(true); }); $('ask-no').addEventListener('click', function () { answer(false); });
  }, function () { fail('No connection. Try again.'); });
})();
