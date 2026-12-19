'use strict';
(function () {
  // After logging in, an owner who came from Claude's connect page goes back to it. Nothing else is accepted here.
  var next = new URLSearchParams(location.search).get('next'), home = next && /^\/connect\?[^\s]{1,3000}$/.test(next) ? next : '/app';
  var mode = 'login', form = document.getElementById('auth-form'), err = document.getElementById('auth-error'), btn = document.getElementById('auth-submit');
  function setMode(m) {
    mode = m; document.querySelectorAll('#auth-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.mode === m); });
    document.querySelectorAll('.signup-only').forEach(function (el) { el.classList.toggle('hide', m !== 'signup'); });
    document.getElementById('a-password').autocomplete = m === 'signup' ? 'new-password' : 'current-password';
    btn.textContent = m === 'signup' ? 'Create my studio' : 'Log in'; err.textContent = '';
  }
  document.getElementById('auth-tabs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setMode(b.dataset.mode); });
  fetch('/api/signup-open').then(function (r) { return r.json(); }).then(function (j) { if (j.open) { document.getElementById('tab-signup').classList.remove('hide'); if (j.first || location.hash === '#signup') setMode('signup'); } }).catch(function () { });
  var ticket = '';
  function send(url, body) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CRM': '1' }, credentials: 'same-origin', body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); });
  }
  function fail(text) { err.textContent = text || 'That did not work. Try again.'; btn.disabled = false; }
  // 2-step sign-in: the password was right, now ask for the code from their phone.
  function askCode(t) {
    ticket = t; document.querySelectorAll('.pw-only, #auth-tabs').forEach(function (el) { el.classList.add('hide'); });
    document.querySelector('.code-only').classList.remove('hide'); form.email.required = false; form.password.required = false;
    btn.textContent = 'Log in'; btn.disabled = false; form.code.required = true; form.code.focus();
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault(); err.textContent = ''; btn.disabled = true;
    if (ticket) {
      send('/api/login/code', { ticket: ticket, code: form.code.value })
        .then(function (r) { if (r.ok) location.href = home; else if (/Log in again/.test(r.j.error || '')) { location.reload(); } else { form.code.value = ''; fail(r.j.error); } })
        .catch(function () { fail('The server could not be reached. Check your connection.'); });
      return;
    }
    var body = { email: form.email.value, password: form.password.value }; if (mode === 'signup') { body.studio = form.studio.value; body.name = form.name.value; try { body.tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { body.tz = ''; } }
    send('/api/' + mode, body)
      .then(function (r) { if (r.ok && r.j.need === 'code') askCode(r.j.ticket); else if (r.ok) location.href = home; else fail(r.j.error); })
      .catch(function () { fail('The server could not be reached. Check your connection.'); });
  });
})();
