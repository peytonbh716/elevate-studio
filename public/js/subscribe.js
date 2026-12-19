'use strict';
/* The sign-up page for a studio's email list (/subscribe/<studio>) and the unsubscribe page (/unsubscribe/<code>). No login, no cookies. */
(function () {
  var parts = location.pathname.split('/').filter(Boolean), mode = parts[0], key = parts[1] || '', $ = function (id) { return document.getElementById(id); };
  var post = function (url, body) { return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }); };
  var done = function (title, text) { $('sub-title').textContent = title; $('sub-text').textContent = text; $('sub-form').classList.add('hide'); $('unsub-btn').classList.add('hide'); };
  if (mode === 'unsubscribe') {
    document.title = 'Unsubscribe'; $('sub-title').textContent = 'Unsubscribe'; $('sub-text').textContent = 'Press the button to stop these emails.'; $('unsub-btn').classList.remove('hide');
    $('unsub-btn').addEventListener('click', function () { $('unsub-btn').disabled = true; post('/api/public/unsubscribe/' + encodeURIComponent(key)).then(function (x) { if (x.ok) done('You are unsubscribed', x.j.email + ' will get no more emails from ' + x.j.studio + '.'); else done('This link is not valid', 'It may already have been used.'); }).catch(function () { $('unsub-btn').disabled = false; $('sub-text').textContent = 'Could not reach the server. Try again.'; }); });
    return;
  }
  fetch('/api/public/subscribe/' + encodeURIComponent(key)).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
    if (!j) return done('This page was not found', 'Check the link and try again.');
    document.title = 'Join the ' + j.studio + ' list'; $('sub-title').textContent = j.studio; $('sub-text').textContent = 'Sign up to get emails from ' + j.studio + '.'; $('sub-form').classList.remove('hide');
  });
  $('sub-form').addEventListener('submit', function (e) {
    e.preventDefault(); $('sub-submit').disabled = true; $('sub-error').textContent = '';
    post('/api/public/subscribe/' + encodeURIComponent(key), { name: $('s-name').value, email: $('s-email').value, website: $('s-website').value }).then(function (x) {
      if (x.ok) done('You are on the list', 'Thank you. Watch your inbox.'); else { $('sub-submit').disabled = false; $('sub-error').textContent = x.j.error || 'That did not work. Try again.'; }
    }).catch(function () { $('sub-submit').disabled = false; $('sub-error').textContent = 'Could not reach the server. Try again.'; });
  });
})();
