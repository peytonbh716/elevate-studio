'use strict';
/* The page a new team member opens from their invite. They choose their own password; the owner never sees it. */
(function () {
  var t = new URLSearchParams(location.search).get('t') || '', $ = function (id) { return document.getElementById(id); };
  var say = function (m) { $('join-sub').textContent = m; };
  if (!t) return say('This link is missing its code. Ask for a new invite.');
  history.replaceState(null, '', '/join');   // keep the code out of the address bar and the history
  fetch('/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CRM': '1' }, body: JSON.stringify({ t: t, check: true }) }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }).then(function (x) {
    if (!x.ok) return say(x.j.error || 'This invite is no longer valid. Ask for a new one.');
    say('You have been invited to ' + x.j.studio + '.'); $('j-name').value = x.j.name || ''; $('j-email').value = x.j.email; $('join-form').classList.remove('hide'); $('j-password').focus();
  }).catch(function () { say('Could not reach the server. Try again.'); });
  $('join-form').addEventListener('submit', function (e) {
    e.preventDefault(); var b = $('join-submit'); b.disabled = true; $('join-error').textContent = '';
    fetch('/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CRM': '1' }, credentials: 'same-origin', body: JSON.stringify({ t: t, name: $('j-name').value, password: $('j-password').value }) }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }).then(function (x) {
      if (!x.ok) { b.disabled = false; $('join-error').textContent = x.j.error || 'That did not work. Try again.'; return; } location.href = '/app';
    }).catch(function () { b.disabled = false; $('join-error').textContent = 'Could not reach the server. Try again.'; });
  });
})();
