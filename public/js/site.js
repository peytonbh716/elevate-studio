'use strict';
/* Motion for a studio's website: sections rise in as they are reached, the opening photo drifts with the scroll, the menu
   tucks away on the way down, and a photo opens large. Nothing here reads a login, and nothing a studio typed runs here. */
(function () {
  /* Counts the visit in the studio's own Google Analytics and Meta Pixel, when they typed an ID. This page may not ask outside
     addresses for anything, so a small hidden frame in the same locked box as pasted code does it (embed/_count in src/site.js). */
  { var box = document.body.dataset.count; if (box && !document.documentElement.hasAttribute('data-preview') && !navigator.globalPrivacyControl) { var id = '', now = Date.now(); try { id = localStorage.getItem('v_id') || ''; if (!id) { id = Math.floor(Math.random() * 2e9) + '.' + Math.floor(now / 1000); localStorage.setItem('v_id', id); } } catch (x) { id = Math.floor(Math.random() * 2e9) + '.' + Math.floor(now / 1000); }
    var fr = document.createElement('iframe'), qp = new URLSearchParams({ u: location.href.split('#')[0], r: document.referrer, t: document.title, id: id, c: new URLSearchParams(location.search).get('fbclid') || '' }); fr.src = box + '?' + qp.toString(); fr.title = ''; fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1; fr.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden'; document.body.appendChild(fr); } }
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, doc = document.documentElement, nav = document.getElementById('nav'), menu = document.getElementById('menu');
  doc.classList.add('js'); requestAnimationFrame(function () { doc.classList.add('ready'); });
  var els = [].slice.call(document.querySelectorAll('[data-in],[data-an]'));
  if (calm || !('IntersectionObserver' in window)) els.forEach(function (e) { e.classList.add('in'); });
  else { var io = new IntersectionObserver(function (list) { list.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }); }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }); els.forEach(function (e, i) { if (e.dataset.an) e.style.setProperty('--ad', (e.dataset.ad || 0) + 's'); else e.style.setProperty('--i', i % 4); io.observe(e); }); }
  var pars = [].slice.call(document.querySelectorAll('.free-par')); pars.forEach(function (p) { p.style.transform = 'scale(1.35)'; });
  var drift = document.querySelector('[data-drift]'), last = 0, tick = false;
  window.addEventListener('scroll', function () { if (tick) return; tick = true; requestAnimationFrame(function () { var y = window.scrollY; tick = false;
    if (drift && !calm && y < window.innerHeight * 1.2) drift.style.transform = 'translate3d(0,' + Math.round(y * 0.18) + 'px,0) scale(' + (1 + y / 9000).toFixed(4) + ')';
    pars.forEach(function (p) { var r = p.parentNode.getBoundingClientRect(); if (!calm && r.bottom > 0 && r.top < innerHeight) p.style.transform = 'translate3d(0,' + Math.round(-r.top * 0.35) + 'px,0) scale(1.35)'; });
    if (!nav) return; nav.classList.toggle('solid', y > 40); nav.classList.toggle('away', y > last && y > 400 && !nav.classList.contains('open')); last = y; }); }, { passive: true });
  if (menu && nav) menu.addEventListener('click', function () { var on = nav.classList.toggle('open'); menu.setAttribute('aria-expanded', on); menu.textContent = on ? 'Close' : 'Menu'; });
  if (menu && nav) nav.addEventListener('click', function (e) { if (e.target.closest('nav a')) { nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); menu.textContent = 'Menu'; } });
  var lb = document.getElementById('lightbox'), shots = [].slice.call(document.querySelectorAll('.shot')), at = -1, from = null;
  function open(i) { if (i < 0 || i >= shots.length) return; at = i; lb.querySelector('img').src = shots[i].dataset.full; if (lb.hidden) { from = document.activeElement; lb.hidden = false; document.body.style.overflow = 'hidden'; document.getElementById('lb-x').focus(); } }
  function shut() { lb.hidden = true; document.body.style.overflow = ''; at = -1; if (from) from.focus(); }
  shots.forEach(function (s, i) { s.addEventListener('click', function () { open(i); }); });
  lb.addEventListener('click', function (e) { if (e.target === lb || e.target.id === 'lb-x') shut(); else if (e.target.tagName === 'IMG') open((at + 1) % shots.length); });
  document.addEventListener('keydown', function (e) { if (lb.hidden) return; if (e.key === 'Escape') shut(); if (e.key === 'ArrowRight') open((at + 1) % shots.length); if (e.key === 'ArrowLeft') open((at - 1 + shots.length) % shots.length); });
  // A slideshow on a canvas: arrows, and by itself every few seconds until someone touches it.
  [].slice.call(document.querySelectorAll('.g-slide')).forEach(function (g) { var row = g.querySelector('.g-in'); if (!row || doc.hasAttribute('data-preview')) return;
    function go(d) { var w = row.firstElementChild ? row.firstElementChild.getBoundingClientRect().width : row.clientWidth, end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 4; row.scrollTo({ left: d > 0 && end ? 0 : row.scrollLeft + d * (w + 4), behavior: calm ? 'auto' : 'smooth' }); }
    var p = g.querySelector('.g-prev'), n = g.querySelector('.g-next'), t = 0, secs = Number(g.dataset.auto) || 0; if (p) p.addEventListener('click', function () { clearInterval(t); go(-1); }); if (n) n.addEventListener('click', function () { clearInterval(t); go(1); });
    if (secs && !calm) { t = setInterval(function () { go(1); }, secs * 1000); g.addEventListener('pointerdown', function () { clearInterval(t); }); } });
  // A form is as tall as its questions. When it needs more room than it was given, whatever is under it moves down and the canvas grows.
  if ('ResizeObserver' in window) [].slice.call(document.querySelectorAll('.fe-form')).forEach(function (f) { if (doc.hasAttribute('data-preview')) return; var sec = f.closest('.free'), last = 0; new ResizeObserver(function () { var base = parseFloat(getComputedStyle(f).minHeight) || 0, extra = Math.max(0, Math.round(f.offsetHeight - base)); if (Math.abs(extra - last) < 2) return; last = extra; var foot = f.offsetTop + base - 4; [].slice.call(sec.querySelectorAll('.fe')).forEach(function (e) { if (e !== f && e.offsetTop - (parseFloat(e.style.getPropertyValue('--push')) || 0) >= foot) e.style.setProperty('--push', extra + 'px'); }); sec.style.setProperty('--grow', extra + 'px'); }).observe(f); });
  // A section set to stay hidden opens when a button that points at it is pressed, and stays open.
  var tucks = [].slice.call(document.querySelectorAll('.free[data-tuck]'));
  if (tucks.length) { var show = function (id, move) { var s = tucks.find(function (x) { return x.id === id; }); if (!s) return false; s.classList.add('open'); if (move) { s.tabIndex = -1; s.focus({ preventScroll: true }); s.scrollIntoView({ behavior: calm || Math.abs(s.getBoundingClientRect().top) > innerHeight * 2 ? 'instant' : 'smooth', block: 'start' }); } return true; };
    document.addEventListener('click', function (e) { if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return; var a = e.target.closest && e.target.closest('a[href*="#"]'); if (!a || a.pathname !== location.pathname || a.host !== location.host) return; if (show(a.hash.slice(1), true)) { e.preventDefault(); try { history.replaceState(null, '', a.hash); } catch (x) { /* the address stays as it was */ } } });
    show(location.hash.slice(1), true); window.addEventListener('hashchange', function () { show(location.hash.slice(1), true); }); }
  // On a designed document a long name shrinks until it fits the place it was given.
  var fits = [].slice.call(document.querySelectorAll('[data-fit]')); if (fits.length && !doc.hasAttribute('data-preview')) { var fit = function () { fits.forEach(function (el) { var sp = el.firstElementChild; if (!sp || !el.offsetParent) return; for (var k = 1; k >= 0.3; k -= 0.05) { el.style.setProperty('--fk', k.toFixed(2)); if (sp.offsetHeight <= el.clientHeight + 3 && sp.scrollWidth <= el.clientWidth + 2) break; } }); }; fit(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit); window.addEventListener('resize', fit); }
})();
