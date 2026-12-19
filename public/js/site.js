'use strict';
/* Motion for a studio's website: sections rise in as they are reached, the opening photo drifts with the scroll, the menu
   tucks away on the way down, and a photo opens large. Nothing here reads a login, and nothing a studio typed runs here. */
(function () {
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, doc = document.documentElement, nav = document.getElementById('nav'), menu = document.getElementById('menu');
  doc.classList.add('js'); requestAnimationFrame(function () { doc.classList.add('ready'); });
  var els = [].slice.call(document.querySelectorAll('[data-in]'));
  if (calm || !('IntersectionObserver' in window)) els.forEach(function (e) { e.classList.add('in'); });
  else { var io = new IntersectionObserver(function (list) { list.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }); }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }); els.forEach(function (e, i) { e.style.setProperty('--i', i % 4); io.observe(e); }); }
  var drift = document.querySelector('[data-drift]'), last = 0, tick = false;
  window.addEventListener('scroll', function () { if (tick) return; tick = true; requestAnimationFrame(function () { var y = window.scrollY; tick = false;
    if (drift && !calm && y < window.innerHeight * 1.2) drift.style.transform = 'translate3d(0,' + Math.round(y * 0.18) + 'px,0) scale(' + (1 + y / 9000).toFixed(4) + ')';
    nav.classList.toggle('solid', y > 40); nav.classList.toggle('away', y > last && y > 400 && !nav.classList.contains('open')); last = y; }); }, { passive: true });
  menu.addEventListener('click', function () { var on = nav.classList.toggle('open'); menu.setAttribute('aria-expanded', on); menu.textContent = on ? 'Close' : 'Menu'; });
  nav.addEventListener('click', function (e) { if (e.target.closest('nav a')) { nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); menu.textContent = 'Menu'; } });
  var lb = document.getElementById('lightbox'), shots = [].slice.call(document.querySelectorAll('.shot')), at = -1, from = null;
  function open(i) { if (i < 0 || i >= shots.length) return; at = i; lb.querySelector('img').src = shots[i].dataset.full; if (lb.hidden) { from = document.activeElement; lb.hidden = false; document.body.style.overflow = 'hidden'; document.getElementById('lb-x').focus(); } }
  function shut() { lb.hidden = true; document.body.style.overflow = ''; at = -1; if (from) from.focus(); }
  shots.forEach(function (s, i) { s.addEventListener('click', function () { open(i); }); });
  lb.addEventListener('click', function (e) { if (e.target === lb || e.target.id === 'lb-x') shut(); else if (e.target.tagName === 'IMG') open((at + 1) % shots.length); });
  document.addEventListener('keydown', function (e) { if (lb.hidden) return; if (e.key === 'Escape') shut(); if (e.key === 'ArrowRight') open((at + 1) % shots.length); if (e.key === 'ArrowLeft') open((at - 1 + shots.length) % shots.length); });
})();
