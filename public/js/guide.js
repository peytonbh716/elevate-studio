'use strict';
/* Choosing inside a shared pricing guide: the running total, and sending the choice. No login, nothing stored on the device. */
(function () {
  var f = document.querySelector('form[data-guide]'), m = document.querySelector('meta[name="guide-stamp"]'); if (!f || !m) return;
  var tot = f.querySelector('[data-total]'), say = f.querySelector('.dg-m'), go = f.querySelector('.dg-go'), box = f.querySelector('.dg-t');
  function sum() { if (!tot) return; var n = 0, adj = 0; f.querySelectorAll('input:checked').forEach(function (i) { n += Number(i.dataset.n) || 0; adj += Number(i.dataset.adj) || 0; }); var u = box.dataset.whole ? 1 : 100; n = Math.round(n * (1 + adj / 100) * u) / u; tot.textContent = box.dataset.cur + n.toLocaleString(undefined, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  f.addEventListener('change', sum); sum();
  function bad(t) { say.textContent = t; say.hidden = false; say.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  f.addEventListener('submit', function (e) {
    e.preventDefault(); say.hidden = true; var d = new FormData(f), b = { stamp: m.content, addonIds: d.getAll('addonIds') }; ['packageId', 'planId', 'name', 'partner', 'email', 'phone', 'date', 'notes', 'website_url'].forEach(function (k) { b[k] = String(d.get(k) || '').trim(); });
    if (!b.packageId) return bad('Choose one of the collections first.'); if (b.name.length < 2) return bad('Type your name.'); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email)) return bad('Type your email address.');
    var done = function () { f.innerHTML = '<div class="dg-done" role="status"><h3>Thank you. Your choice is in.</h3><p>You will hear back with a proposal to look over.</p></div>'; f.scrollIntoView({ block: 'center' }); }; if (m.content === 'preview') return done(); go.disabled = true;
    fetch('/api/public/guide/' + encodeURIComponent(location.pathname.split('/')[2]), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || ''); done(); }); }).catch(function (x) { go.disabled = false; bad(x.message || 'That did not send. Try again.'); });
  });
})();
