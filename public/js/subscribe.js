'use strict';
/* The sign-up page for a studio's email list (/subscribe/<studio>) and the unsubscribe page (/unsubscribe/<code>), where someone can also keep only
   the topics they want, and the page that confirms a sign-up (/confirm/<code>). No login, no cookies. */
(function () {
  var parts = location.pathname.split('/').filter(Boolean), mode = parts[0], key = parts[1] || '', $ = function (id) { return document.getElementById(id); };
  var post = function (url, body) { return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }); };
  var done = function (title, text) { $('sub-title').textContent = title; $('sub-text').textContent = text; $('sub-form').classList.add('hide'); $('unsub-btn').classList.add('hide'); $('topics').classList.add('hide'); };
  var dress = function (look) { if (!look) return; var de = document.documentElement, lf = $('look-fonts'), href = 'https://fonts.googleapis.com/css2?' + look.fonts + '&display=swap'; if (look.theme) de.setAttribute('data-theme', look.theme); else de.removeAttribute('data-theme'); if (look.dark) de.setAttribute('data-mode', 'dark'); else de.removeAttribute('data-mode'); if (lf && /^[\w=:;,@.+&-]+$/.test(look.fonts) && lf.getAttribute('href') !== href) lf.setAttribute('href', href); };
  if (mode === 'confirm') {
    document.title = 'Confirm your email'; $('sub-title').textContent = 'One moment'; post('/api/public/confirm/' + encodeURIComponent(key)).then(function (x) { if (x.ok) done('You are on the list', 'Thank you. You will hear from ' + x.j.studio + ' soon.'); else done('This link is not valid', 'Sign up again to get a new one.'); }).catch(function () { done('Could not reach the server', 'Open the link again in a minute.'); });
    return;
  }
  if (mode === 'unsubscribe') {
    document.title = 'Unsubscribe'; $('sub-title').textContent = 'Unsubscribe'; $('sub-text').textContent = 'Press the button to stop these emails.'; $('unsub-btn').classList.remove('hide');
    var prefs = '/api/public/prefs/' + encodeURIComponent(key), mail = (/[?&]m=([\w-]{16})/.exec(location.search) || [])[1] || '', say = function (j) { done('You are unsubscribed', j.email + ' will get no more emails from ' + j.studio + '.'); $('why').classList.remove('hide'); };
    fetch(prefs).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j) return done('This link is not valid', 'Check that you opened the whole link.'); dress(j.look); if (!j.on) return say(j); if (!j.topics.length) return;
      $('sub-title').textContent = 'Your emails from ' + j.studio; $('sub-text').textContent = 'Keep only what you want, or stop them all.'; $('unsub-btn').textContent = 'Unsubscribe from everything'; $('unsub-btn').classList.remove('primary');
      j.topics.forEach(function (t) { var l = document.createElement('label'), i = document.createElement('input'), s = document.createElement('span'); l.className = 'check'; i.type = 'checkbox'; i.value = t.t; i.checked = t.on; s.textContent = t.t; l.appendChild(i); l.appendChild(s); $('topic-list').appendChild(l); }); $('topics').classList.remove('hide');
    }).catch(function () { });
    $('topics').addEventListener('submit', function (e) { e.preventDefault(); var l = [].slice.call(document.querySelectorAll('#topic-list input:checked')).map(function (i) { return i.value; }); $('topics-save').disabled = true; post(prefs, { topics: l }).then(function (x) { $('topics-save').disabled = false; $('sub-text').textContent = x.ok ? 'Saved. You can close this page.' : 'That did not work. Try again.'; }).catch(function () { $('topics-save').disabled = false; $('sub-text').textContent = 'Could not reach the server. Try again.'; }); });
    $('unsub-btn').addEventListener('click', function () { $('unsub-btn').disabled = true; post('/api/public/unsubscribe/' + encodeURIComponent(key) + (mail ? '?m=' + mail : '')).then(function (x) { if (x.ok) say(x.j); else done('This link is not valid', 'It may already have been used.'); }).catch(function () { $('unsub-btn').disabled = false; $('sub-text').textContent = 'Could not reach the server. Try again.'; }); });
    $('why').addEventListener('change', function (e) { if (e.target.name === 'why') post(prefs, { why: e.target.value }).catch(function () { }); });
    $('back-btn').addEventListener('click', function () { post(prefs, { back: true }).then(function (x) { if (!x.ok) return; $('why').classList.add('hide'); done('You are back on the list', x.j.email + ' will keep getting emails from ' + x.j.studio + '.'); }).catch(function () { }); });
    return;
  }
  fetch('/api/public/subscribe/' + encodeURIComponent(key)).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
    if (!j) return done('This page was not found', 'Check the link and try again.');
    document.title = 'Join the ' + j.studio + ' list'; $('sub-title').textContent = j.studio; $('sub-text').textContent = 'Sign up to get emails from ' + String(j.studio).replace(/\.+$/, '') + '.';
    dress(j.look); $('sub-form').classList.remove('hide');
  });
  $('sub-form').addEventListener('submit', function (e) {
    e.preventDefault(); $('sub-submit').disabled = true; $('sub-error').textContent = '';
    post('/api/public/subscribe/' + encodeURIComponent(key), { name: $('s-name').value, email: $('s-email').value, website: $('s-website').value }).then(function (x) {
      if (x.ok) done(x.j.ask ? 'One more step' : 'You are on the list', x.j.ask ? 'Open the email we just sent you and press the button in it.' : 'Thank you. Watch your inbox.'); else { $('sub-submit').disabled = false; $('sub-error').textContent = x.j.error || 'That did not work. Try again.'; }
    }).catch(function () { $('sub-submit').disabled = false; $('sub-error').textContent = 'Could not reach the server. Try again.'; });
  });
})();
