'use strict';
(function () {
  // After logging in, an owner who came from Claude's connect page goes back to it. Nothing else is accepted here.
  var next = new URLSearchParams(location.search).get('next'), home = next && /^\/connect\?[^\s]{1,3000}$/.test(next) ? next : '/app';
  var mode = 'login', form = document.getElementById('auth-form'), err = document.getElementById('auth-error'), btn = document.getElementById('auth-submit');
  function setMode(m) {
    mode = m; document.querySelectorAll('#auth-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.mode === m); });
    document.querySelectorAll('.signup-only').forEach(function (el) { el.classList.toggle('hide', m !== 'signup'); });
    document.getElementById('a-password').autocomplete = m === 'signup' ? 'new-password' : 'current-password';
    btn.textContent = m === 'signup' ? 'Create my account' : 'Log in'; err.textContent = '';
    var fg = document.getElementById('auth-forgot'); if (fg) fg.classList.toggle('hide', m === 'signup');   // nothing to have forgotten yet
  }
  document.getElementById('auth-tabs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setMode(b.dataset.mode); });
  fetch('/api/signup-open').then(function (r) { return r.json(); }).then(function (j) { if (j.open) { document.getElementById('tab-signup').classList.remove('hide'); if (j.first || location.hash === '#signup') setMode('signup'); } }).catch(function () { });
  var ticket = '', forgot = document.getElementById('auth-forgot'), box = document.getElementById('reset-box'), eye = document.getElementById('pw-show');
  if (eye) eye.addEventListener('click', function () { var on = form.password.type === 'password'; form.password.type = on ? 'text' : 'password'; eye.textContent = on ? 'Hide password' : 'Show password'; eye.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  // Forgot your password: the same form asks for the reset code from Cloudflare and a new password instead.
  function setReset(on) {
    mode = on ? 'reset' : 'login'; box.classList.toggle('hide', !on); form.password.closest('label').classList.toggle('hide', on); form.password.required = !on; form.reset.required = on; form.newpw.required = on;
    document.getElementById('auth-tabs').classList.toggle('hide', on); if (eye) eye.classList.toggle('hide', on); btn.textContent = on ? 'Set new password' : 'Log in'; forgot.textContent = on ? 'Back to log in' : 'Forgot your password?'; err.textContent = ''; err.style.color = 'var(--bad)';
  }
  forgot.addEventListener('click', function () { setReset(mode !== 'reset'); });
  function send(url, body) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CRM': '1' }, credentials: 'same-origin', body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); });
  }
  function fail(text) { err.style.color = 'var(--bad)'; err.textContent = text || 'That did not work. Try again.'; btn.disabled = false; }
  // 2-step sign-in: the password was right, now ask for the code from their phone.
  function askCode(t) {
    ticket = t; document.querySelectorAll('.pw-only, #auth-tabs').forEach(function (el) { el.classList.add('hide'); });
    document.querySelector('.code-only').classList.remove('hide'); form.email.required = false; form.password.required = false;
    btn.textContent = 'Log in'; btn.disabled = false; form.code.required = true; forgot.classList.add('hide'); form.code.focus();
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault(); err.textContent = ''; btn.disabled = true;
    if (ticket) {
      send('/api/login/code', { ticket: ticket, code: form.code.value })
        .then(function (r) { if (r.ok) location.href = home; else if (/Log in again/.test(r.j.error || '')) { location.reload(); } else { form.code.value = ''; fail(r.j.error); } })
        .catch(function () { fail('The server could not be reached. Check your connection.'); });
      return;
    }
    if (mode === 'reset') {
      send('/api/reset', { email: form.email.value, code: form.reset.value, password: form.newpw.value })
        .then(function (r) { if (!r.ok) return fail(r.j.error); form.reset.value = ''; form.newpw.value = ''; form.password.value = ''; setReset(false); btn.disabled = false; err.style.color = 'var(--ok, #177245)'; err.textContent = 'Password changed. Log in with the new one. You can now delete RESET_CODE in Cloudflare.'; })
        .catch(function () { fail('The server could not be reached. Check your connection.'); });
      return;
    }
    var body = { email: form.email.value, password: form.password.value }; if (mode === 'signup') { body.studio = form.studio.value; body.name = form.name.value; try { body.tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { body.tz = ''; } }
    send('/api/' + mode, body)
      .then(function (r) { if (r.ok && r.j.need === 'code') askCode(r.j.ticket); else if (r.ok) location.href = home; else fail(r.j.error); })
      .catch(function () { fail('The server could not be reached. Check your connection.'); });
  });
})();
