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
  fetch('/api/signup-open').then(function (r) { return r.json(); }).then(function (j) { if (j.inn && mode === 'login' && !location.hash) return location.replace(home);   // already logged in: never ask twice (a phone icon saved from this page opens here)
    if (j.open) { document.getElementById('tab-signup').classList.remove('hide'); if ((j.first || location.hash === '#signup') && mode === 'login') setMode('signup'); } }).catch(function () { });
  var ticket = '', forgot = document.getElementById('auth-forgot'), box = document.getElementById('reset-box'), eye = document.getElementById('pw-show');
  if (eye) eye.addEventListener('click', function () { var on = form.password.type === 'password'; form.password.type = on ? 'text' : 'password'; eye.textContent = on ? 'Hide password' : 'Show password'; eye.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  /* Forgot your password. Three faces of the same form: "forgot" asks for the email and sends a link, "link" is where that link lands
     (a new password and nothing else), and "reset" is the backup way, with a code the owner puts in Cloudflare. */
  var other = document.getElementById('forgot-other'), help = document.getElementById('forgot-help'), why = document.getElementById('reset-why'), token = '';
  var hide = function (el, on) { if (el) el.classList.toggle('hide', on); };
  function face(m) {
    mode = m; var plain = m === 'login', isCode = m === 'reset', isLink = m === 'link';
    hide(box, !(isCode || isLink)); hide(document.getElementById('reset-code-part'), !isCode); hide(help, m !== 'forgot'); hide(other, m !== 'forgot'); hide(document.getElementById('auth-tabs'), !plain); hide(eye, !plain);
    hide(form.password.closest('label'), !plain); form.password.required = plain; hide(form.email.closest('label'), isLink); form.email.required = !isLink; form.reset.required = isCode; form.newpw.required = isCode || isLink;
    btn.textContent = plain ? 'Log in' : m === 'forgot' ? 'Email me a link' : 'Set new password'; hide(btn, false); btn.disabled = false; forgot.textContent = plain ? 'Forgot your password?' : 'Back to log in'; err.textContent = ''; err.style.color = 'var(--bad)'; if (!isCode) why.textContent = '';
  }
  function good(text) { err.style.color = 'var(--ink)'; err.textContent = text; }
  forgot.addEventListener('click', function () { face(mode === 'login' ? 'forgot' : 'login'); });
  other.addEventListener('click', function () { face('reset'); });
  // Arrived from the email. The link's secret part is taken out of the address bar and the history straight away.
  function fromLink() { var m = /^#reset=([\w-]{20,100})$/.exec(location.hash); if (!m) return; token = m[1]; history.replaceState(null, '', '/login'); face('link'); form.newpw.focus(); }
  window.addEventListener('hashchange', fromLink);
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
  /* The account is made. Elevate checks in once and may pass through elevatecrm.co for a moment, to read which link this browser came from, then
     lands on Home. It never waits more than 4 seconds, and any trouble simply opens Home. */
  function settle() {
    var gone = false, open = function (to) { if (gone) return; gone = true; location.href = to || home; }; btn.textContent = 'Opening Elevate…'; setTimeout(open, 4000);
    send('/api/refer/start', {}).then(function (r) { open(r.ok && /^https?:\/\/[^\s]+\/r\/back\?t=[a-f0-9]{48}$/.test(r.j.go || '') ? r.j.go : ''); }).catch(function () { open(); });
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault(); err.textContent = ''; btn.disabled = true;
    if (ticket) {
      send('/api/login/code', { ticket: ticket, code: form.code.value })
        .then(function (r) { if (r.ok) location.href = home; else if (/Log in again/.test(r.j.error || '')) { location.reload(); } else { form.code.value = ''; fail(r.j.error); } })
        .catch(function () { fail('The server could not be reached. Check your connection.'); });
      return;
    }
    if (mode === 'forgot') {
      send('/api/forgot', { email: form.email.value })
        .then(function (r) {
          if (!r.ok) return fail(r.j.error);
          if (!r.j.mail) { face('reset'); why.textContent = 'This Elevate has no email connected, so it cannot send you a link. '; return; }
          hide(btn, true); hide(help, true); good('Check your email. If that address has a login here, a link is on its way. It works for 30 minutes. Look in spam too.');
        }).catch(function () { fail('The server could not be reached. Check your connection.'); });
      return;
    }
    if (mode === 'link') {
      send('/api/forgot/set', { token: token, password: form.newpw.value })
        .then(function (r) {
          if (!r.ok) { if (/Ask for a new one/.test(r.j.error || '')) { form.newpw.value = ''; face('forgot'); } return fail(r.j.error); }
          token = ''; form.newpw.value = ''; form.password.value = ''; face('login'); good('Password changed. Log in with the new one.' + (r.j.twoStep ? ' Have your 2-step code ready.' : ''));
        }).catch(function () { fail('The server could not be reached. Check your connection.'); });
      return;
    }
    if (mode === 'reset') {
      send('/api/reset', { email: form.email.value, code: form.reset.value, password: form.newpw.value })
        .then(function (r) { if (!r.ok) return fail(r.j.error); form.reset.value = ''; form.newpw.value = ''; form.password.value = ''; face('login'); good('Password changed. Log in with the new one. You can now delete RESET_CODE in Cloudflare.'); })
        .catch(function () { fail('The server could not be reached. Check your connection.'); });
      return;
    }
    var body = { email: form.email.value, password: form.password.value }; if (mode === 'signup') { body.studio = form.studio.value; body.name = form.name.value; body.ref = form.ref ? form.ref.value : ''; try { body.tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { body.tz = ''; } }
    send('/api/' + mode, body)
      .then(function (r) { if (r.ok && r.j.need === 'code') askCode(r.j.ticket); else if (r.ok && mode === 'signup') settle(); else if (r.ok) location.href = home; else fail(r.j.error); })
      .catch(function () { fail('The server could not be reached. Check your connection.'); });
  });
  fromLink();
})();
