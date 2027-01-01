/* Paste on any website.
   A form:              <script src="https://YOUR-CRM/embed.js" data-form="FORM_TOKEN"></script>
   The booking page:    <script src="https://YOUR-CRM/embed.js" data-booking="STUDIO" data-type="EVENT-TYPE"></script>   (data-type is optional)
   A "book a time" button that opens it:  add data-button="Book a call" to the booking line.
   Without data-form it only remembers ad tracking (utm_source and so on), so put that version on every page:
   <script src="https://YOUR-CRM/embed.js"></script> */
(function () {
  var s = document.currentScript; if (!s) return;
  var base = new URL(s.src).origin, KEEP = /^(utm_|gclid$|fbclid$|msclkid$|ttclid$|gbraid$|wbraid$)/;
  // Remember where this visitor came from, so the form still knows after they click through a few pages.
  var here = new URLSearchParams(location.search), found = {}, any = false, saved = {};
  here.forEach(function (v, k) { if (KEEP.test(k)) { found[k] = String(v).slice(0, 500); any = true; } });
  try { if (any) localStorage.setItem('crm_ad_tracking', JSON.stringify(found)); else saved = JSON.parse(localStorage.getItem('crm_ad_tracking') || '{}') || {}; } catch (e) { saved = {}; }
  /* What Meta needs to match an ad click: its own two cookies on this website, and when the visitor arrived from the ad. Handed to the form or the
     booking page in the frame, which cannot see them by itself. Nothing for a browser that asks not to be followed. */
  var clickAt = 0; try { var ck = found.fbclid || saved.fbclid || '', had = JSON.parse(localStorage.getItem('crm_ad_click') || '{}') || {}; if (ck) { clickAt = had.c === ck ? Number(had.t) || 0 : 0; if (!clickAt) { clickAt = Date.now(); localStorage.setItem('crm_ad_click', JSON.stringify({ c: ck, t: clickAt })); } } } catch (e) { clickAt = found.fbclid ? Date.now() : 0; }
  var cookie = function (n) { try { var m = new RegExp('(?:^|; )' + n + '=([^;]+)').exec(document.cookie); return m ? decodeURIComponent(m[1]).slice(0, 520) : ''; } catch (e) { return ''; } };
  var webNow = function () { return navigator.globalPrivacyControl ? { gpc: 1 } : { fbp: cookie('_fbp'), fbc: cookie('_fbc'), click: found.fbclid || saved.fbclid || '', clk: clickAt, url: location.href.split('#')[0].slice(0, 500) }; }, webSaid = '';
  var tellWeb = function (frame, any) { var w = webNow(), j = JSON.stringify(w); if (j === webSaid) return; webSaid = j; try { frame.contentWindow.postMessage({ crmWeb: w }, any ? '*' : base); } catch (e) { /* the frame is gone */ } };
  // A step got shorter and its top is now above the window: bring it back.
  // The times of a day opened under the calendar: bring them up a little when they start low on the screen, so the day stays in sight above them.
  var toTimes = function (el, at) { setTimeout(function () { var h = window.innerHeight, y = el.getBoundingClientRect().top + at, calm = false; try { calm = matchMedia('(prefers-reduced-motion:reduce)').matches; } catch (x) { /* older browsers */ } if (y > h * 0.62) window.scrollBy({ top: Math.round(y - h * 0.42), behavior: calm ? 'auto' : 'smooth' }); }, 60); };
  var toTop = function (el) { var go = function () { var r = el.getBoundingClientRect(); if (r.top < 0) window.scrollTo({ top: Math.max(0, r.top + window.pageYOffset - 70), behavior: 'auto' }); }; go(); setTimeout(go, 60); };   // at once, before a shorter step shows what is below it
  var token = s.getAttribute('data-form'), studio = s.getAttribute('data-booking'); if (!token && !studio) return;
  var q = new URLSearchParams(); q.set('embed', '1');
  Object.keys(saved).forEach(function (k) { if (KEEP.test(k)) q.set(k, String(saved[k]).slice(0, 500)); });
  here.forEach(function (v, k) { if (k !== 'embed' && k.charAt(0) !== '_') q.set(k, String(v).slice(0, 500)); });
  q.set('_page', location.href.split('#')[0].slice(0, 500)); if (document.referrer) q.set('_ref', document.referrer.slice(0, 500));
  // The color of the website where this stands, so a see-through calendar can pick words that read on it.
  var behind = function (el) { try { for (; el && el.nodeType === 1; el = el.parentElement) { var m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?/.exec(getComputedStyle(el).backgroundColor); if (m && (m[4] === undefined || Number(m[4]) > 0.6)) return [m[1], m[2], m[3]].map(function (n) { return ('0' + Number(n).toString(16)).slice(-2); }).join(''); if (/url\(/.test(getComputedStyle(el).backgroundImage)) return ''; } } catch (e) { return ''; } return 'ffffff'; };
  if (studio) {
    var type = s.getAttribute('data-type') || '', label = s.getAttribute('data-button');
    var bh = label ? 'ffffff' : behind(s.parentNode); if (bh) q.set('_bg', bh);
    var b = document.createElement('iframe');
    b.src = base + '/book/' + encodeURIComponent(studio) + (type ? '/' + encodeURIComponent(type) : '') + '?' + q.toString(); b.title = s.getAttribute('data-title') || 'Book a time';
    b.style.cssText = 'width:100%;border:0;min-height:560px;display:block;background:transparent;color-scheme:light;opacity:0;transition:opacity .25s'; b.setAttribute('allowtransparency', 'true');
    // Nothing shows until it is drawn, so a see-through calendar never flashes a dark or white block first.
    var seen = function () { b.style.opacity = '1'; }; setTimeout(seen, 6000); var card = null, x = null;
    var box = null;
    if (label) {   // a button on the page; the booking screen opens over it
      var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'crm-book-button'; btn.textContent = label;
      btn.style.cssText = s.getAttribute('data-style') || 'font:600 16px/1 system-ui,sans-serif;padding:14px 22px;border-radius:999px;border:0;background:#111;color:#fff;cursor:pointer';
      s.parentNode.insertBefore(btn, s);
      var shut = function () { if (box) { box.remove(); box = null; document.removeEventListener('keydown', onKey); btn.focus(); } }, onKey = function (e) { if (e.key === 'Escape') shut(); };
      btn.addEventListener('click', function () {
        if (box) return; box = document.createElement('div'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', b.title);
        box.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.55);display:flex;align-items:flex-start;justify-content:center;padding:4vh 12px;overflow:auto';
        card = document.createElement('div'); card.style.cssText = 'position:relative;width:100%;max-width:760px;background:#fff;border-radius:16px;padding:44px 10px 10px;box-shadow:0 20px 60px rgba(0,0,0,.35)';
        x = document.createElement('button'); x.type = 'button'; x.textContent = 'Close'; x.style.cssText = 'position:absolute;top:8px;right:10px;font:600 14px system-ui,sans-serif;padding:8px 12px;border:0;border-radius:8px;background:#eee;color:#111;cursor:pointer';
        x.addEventListener('click', shut); var onBack = false; box.addEventListener('pointerdown', function (e) { onBack = e.target === box; }); box.addEventListener('click', function (e) { if (e.target === box && onBack) shut(); }); document.addEventListener('keydown', onKey);
        card.appendChild(x); card.appendChild(b); box.appendChild(card); document.body.appendChild(box); x.focus();
      });
    } else { b.loading = 'lazy'; s.parentNode.insertBefore(b, s); }
    window.addEventListener('message', function (e) {
      if (e.source !== b.contentWindow || !e.data) return; var d = e.data; tellWeb(b);
      if (typeof d.crmBookHeight === 'number') { b.style.minHeight = '0'; b.style.height = Math.min(6000, Math.max(120, d.crmBookHeight)) + 'px'; seen(); }
      if (d.crmBookLook && card) { var hx = /^#[0-9a-f]{6}$/i, lk = d.crmBookLook; if (hx.test(lk.bg) && hx.test(lk.text)) { card.style.background = lk.bg; x.style.color = lk.text; x.style.background = 'rgba(128,128,128,.18)'; } }
      if (d.crmBookStep) toTop(b); if (typeof d.crmBookAt === 'number') toTimes(b, d.crmBookAt);
      if (d.crmBooked) { try { window.dispatchEvent(new CustomEvent('crmbooking:booked', { detail: { type: type } })); } catch (x) { /* older browsers */ } }
      if (typeof d.crmBookRedirect === 'string' && /^https?:\/\//i.test(d.crmBookRedirect)) location.href = d.crmBookRedirect;
    });
    return;
  }
  var full = s.getAttribute('data-full') === '1';   // the form's own page (/q/...): the form fills the window
  if (full) q.delete('embed');
  var f = document.createElement('iframe');
  f.src = base + '/f/' + encodeURIComponent(token) + '?' + q.toString(); f.title = s.getAttribute('data-title') || 'Form'; f.loading = 'eager';   // ready before it is scrolled to or its popup is opened
  f.style.cssText = full ? 'position:fixed;inset:0;width:100%;height:100%;border:0;display:block' : 'width:100%;border:0;min-height:320px;display:block;background:transparent'; f.setAttribute('allowtransparency', 'true');
  s.parentNode.insertBefore(f, s);
  /* A calendar step. The form asks for it; this script draws the calendar next to the form, because a calendar cannot run
     inside the form's locked box. Which calendar comes from the CRM, never from the form's own page. */
  var cal = null, calBox = null, calKind = '', calCfg = null;
  /* The calendar is fetched while they are still answering, out of sight, so it is there the moment the form is sent. Not for Calendly, which counts every visit. */
  var asked = false, early = null, earlyAt = 0, calUrl = function (bk, who) { var h = new URLSearchParams(); if (who && who.name) h.set('name', who.name); if (who && who.email) h.set('email', who.email); var e = new URLSearchParams(q.toString()); e.set('embed', '1'); if (bk.show !== 'over' && !full) { var bh = behind(f.parentNode); if (bh) e.set('_bg', bh); } return base + '/book/' + encodeURIComponent(bk.slug) + (bk.type ? '/' + encodeURIComponent(bk.type) : '') + '?' + e.toString() + '#' + h.toString(); };
  var fetchEarly = function () { if (early || calBox || !calCfg || calCfg.with !== 'elevate' || !calCfg.slug || false) return; if (calCfg.show === 'over' || full) { early = true; return showCal(calCfg, { back: calCfg.when === 'gate' }, true); } early = document.createElement('iframe'); early.src = calUrl(calCfg, null); early.style.colorScheme = 'light'; early.title = 'Pick a time'; early.setAttribute('aria-hidden', 'true'); early.tabIndex = -1; early.setAttribute('allowtransparency', 'true'); early.style.cssText = 'color-scheme:light;position:absolute;left:-10000px;top:0;width:' + Math.max(280, Math.round(f.getBoundingClientRect().width || 360)) + 'px;height:700px;border:0;visibility:hidden'; var hold = document.createElement('div'); hold.style.cssText = 'width:100%'; hold.appendChild(early); early.hold = hold; f.parentNode.insertBefore(hold, f.nextSibling); earlyAt = 700; };
  var answer = function (ok) { if (calBox) { calBox.remove(); calBox = null; cal = null; } f.style.display = 'block'; try { f.contentWindow.postMessage({ crmFormBooked: !!ok }, '*'); } catch (x) { /* the form is gone */ } };
  /* A form can have a calendar for everyone and one for each of its endings. The one most likely to be needed is fetched ahead; when an ending asks for
     another, the one waiting is thrown away. */
  var cals = {}, calFrom = function (j) { var fm = j.form || {}; cals = fm.cals || {}; calCfg = fm.booking || cals[Object.keys(cals)[0]] || {}; }, calFor = function (end) { var c = end && cals[end]; if (!c) return calCfg; if (c.with === calCfg.with && c.slug === calCfg.slug && c.type === calCfg.type && c.url === calCfg.url && c.show === calCfg.show) return calCfg;
    if (kept) { kept.box.remove(); kept = null; } if (early && early.hold) early.hold.remove(); early = null; return c; };
  var barOf = null;   // the bar of that window, which takes the calendar's own colors
  var kept = null;   // the window over the page, built ahead of time and still hidden
  var tellWho = function (who) { var go = function () { try { cal.contentWindow.postMessage({ crmBookWho: { name: who.name || '', email: who.email || '' } }, base); } catch (z) { /* it closed */ } }; go(); cal.addEventListener('load', go); setTimeout(go, 1500); };
  var showCal = function (bk, who, hide) {
    if (kept && !hide) { calBox = kept.box; cal = kept.cal; calKind = 'elevate'; kept.show(); kept = null; early = null; return tellWho(who); }
    var u = '';
    if (bk.with === 'calendly' && /^https:\/\/calendly\.com\/[\w\-.\/?=&%]{1,200}$/.test(bk.url || '')) {
      var c = new URL(bk.url); c.searchParams.set('embed_domain', location.hostname || 'localhost'); c.searchParams.set('embed_type', 'Inline'); c.searchParams.set('hide_gdpr_banner', '1');
      if (who.name) c.searchParams.set('name', who.name); if (who.email) c.searchParams.set('email', who.email); u = c.toString(); calKind = 'calendly';
    } else if (bk.with === 'elevate' && bk.slug) {
      u = calUrl(bk, who); calKind = 'elevate';
    }
    if (!u) return answer(true);   // no calendar to show: carry on without one
    /* Two ways to show it: in place of the form, or in a window over it. The form's own page always uses the window, over the form's own background,
       so it never looks like another page. Closing the window without a time leaves a button to open it again. */
    var over = full || bk.show === 'over', btnCss = 'font:600 14px system-ui,sans-serif;padding:9px 14px;border:1px solid #c9cedb;border-radius:999px;background:#fff;color:#111;cursor:pointer';
    calBox = document.createElement('div'); calBox.className = 'crm-form-calendar' + (over ? ' over' : '');
    var ready = !over && calKind === 'elevate' && early && early.hold ? early : null; cal = ready || document.createElement('iframe'); if (!ready) cal.src = u; cal.title = 'Pick a time';
    if (over) {
      calBox.setAttribute('role', 'dialog'); calBox.setAttribute('aria-modal', 'true'); calBox.setAttribute('aria-label', 'Pick a time');
      calBox.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(10,12,20,.5);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:max(12px,3vh) 12px;box-sizing:border-box';
      var card = document.createElement('div'); card.style.cssText = 'width:100%;max-width:1020px;height:min(860px,94vh);background:#fff;border-radius:16px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 24px 70px rgba(0,0,0,.35)';
      var bar = document.createElement('div'); bar.style.cssText = 'flex:none;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px 12px 20px;font:600 16px system-ui,sans-serif;color:#111;border-bottom:1px solid #e6e8ef'; var ti = document.createElement('span'); ti.textContent = 'Last step: pick a time'; bar.appendChild(ti);
      var x = document.createElement('button'); x.type = 'button'; x.textContent = who.back ? 'Back to the questions' : 'Close'; x.style.cssText = btnCss;
      var shut = function () { document.removeEventListener('keydown', esc); if (who.back) return answer(false); if (calBox) { calBox.remove(); calBox = null; cal = null; } }, esc = function (k) { if (k.key === 'Escape' && calBox) shut(); };
      x.addEventListener('click', shut); document.addEventListener('keydown', esc); bar.appendChild(x); card.appendChild(bar); barOf = { bar: bar, x: x, card: card };
      cal.style.cssText = 'flex:1;width:100%;min-height:0;border:0;display:block;background:' + (calKind === 'calendly' ? '#fff' : 'transparent'); card.appendChild(cal); calBox.appendChild(card); document.body.appendChild(calBox);
      if (hide) { kept = { box: calBox, cal: cal, show: function () { this.box.style.visibility = 'visible'; this.box.style.pointerEvents = ''; document.addEventListener('keydown', esc); try { x.focus({ preventScroll: true }); } catch (z) { /* older browsers */ } } }; document.removeEventListener('keydown', esc); calBox.style.visibility = 'hidden'; calBox.style.pointerEvents = 'none'; early = { contentWindow: cal.contentWindow }; calBox = null; cal = null; return; }
      try { x.focus({ preventScroll: true }); } catch (z) { /* older browsers */ }
      return;
    }
    calBox.style.cssText = 'width:100%';
    var bb = null; if (who.back) { bb = document.createElement('button'); bb.type = 'button'; bb.textContent = 'Back to the questions'; bb.style.cssText = 'display:block;margin:0 0 8px;' + btnCss; bb.addEventListener('click', function () { answer(false); }); if (!ready) calBox.appendChild(bb); }
    cal.style.cssText = 'width:100%;border:0;display:block;color-scheme:light;' + (calKind === 'calendly' ? 'min-height:700px;' : '') + 'height:' + (calKind === 'calendly' ? '1000px' : '560px') + ';background:transparent';
    if (ready) {   // already loaded: it is shown where it stands (moving a frame would load it again) and told who this is
      calBox = early.hold; calBox.className = 'crm-form-calendar'; early = null; cal.removeAttribute('aria-hidden'); cal.removeAttribute('tabindex'); cal.style.position = 'static'; cal.style.visibility = 'visible'; cal.style.height = earlyAt + 'px'; if (bb) calBox.insertBefore(bb, cal);
      tellWho(who);
    } else { calBox.appendChild(cal); f.parentNode.insertBefore(calBox, f.nextSibling); }
    f.style.display = 'none';
    // The questions may have been long: bring the top of the calendar into view, where the form was.
    try { var r = calBox.getBoundingClientRect(); if (r.top < 0 || r.top > window.innerHeight * 0.6) window.scrollTo({ top: Math.max(0, r.top + window.pageYOffset - 90), behavior: 'smooth' }); } catch (z) { /* older browsers */ }
  };
  window.addEventListener('message', function (e) {
    if (e.origin === base && e.data && e.data.crmBookLook && barOf && (e.source === (cal || early || {}).contentWindow)) { var lk = e.data.crmBookLook, hx = /^#[0-9a-f]{6}$/i; if (hx.test(lk.bg) && hx.test(lk.text)) { barOf.card.style.background = lk.bg; barOf.bar.style.color = lk.text; barOf.bar.style.borderBottomColor = 'rgba(128,128,128,.35)'; barOf.x.style.background = 'transparent'; barOf.x.style.color = lk.text; barOf.x.style.borderColor = lk.text; } }
    if (early && e.source === early.contentWindow && e.origin === base && e.data) { tellWeb(early); if (typeof e.data.crmBookHeight === 'number') earlyAt = Math.min(6000, Math.max(300, e.data.crmBookHeight)); return; }
    if (!cal || e.source !== cal.contentWindow || !e.data) return; var d = e.data; if (calKind === 'elevate' && e.origin === base) { webSaid = ''; tellWeb(cal); }
    if (calKind === 'calendly') {
      if (e.origin !== 'https://calendly.com') return;
      if (!calBox.classList.contains('over') && d.event === 'calendly.page_height' && d.payload && parseInt(d.payload.height, 10) > 0) cal.style.height = Math.min(4000, Math.max(500, parseInt(d.payload.height, 10))) + 'px';
      if (d.event === 'calendly.event_scheduled') answer(true);
    } else {
      if (e.origin !== base) return;
      if (!calBox.classList.contains('over') && typeof d.crmBookHeight === 'number') cal.style.height = Math.min(6000, Math.max(300, d.crmBookHeight)) + 'px';
      if (d.crmBookStep && !calBox.classList.contains('over')) toTop(calBox); if (typeof d.crmBookAt === 'number' && !calBox.classList.contains('over')) toTimes(cal, d.crmBookAt);
      if (d.crmBooked) setTimeout(function () { answer(true); }, 900);
    }
  });
  /* Counts a visit or a lead in the studio's own Google Analytics and Meta Pixel, by asking for a tiny picture. Their code never runs here.
     On a website that already has the Google tag or Meta Pixel, the lead is given to those instead. */
  function count(t, what, page, ref, click) {
    if (!t || navigator.globalPrivacyControl) return; var e = encodeURIComponent, now = Date.now(), id = '', pic = function (u) { (new Image()).src = u; };
    try { id = localStorage.getItem('v_id') || ''; if (!id) { id = Math.floor(Math.random() * 2e9) + '.' + Math.floor(now / 1000); localStorage.setItem('v_id', id); } } catch (x) { id = Math.floor(Math.random() * 2e9) + '.' + Math.floor(now / 1000); }
    if (t.meta && (what === 'visit' || t.metaLead)) pic('https://www.facebook.com/tr/?id=' + e(t.meta) + '&ev=' + (what === 'visit' ? 'PageView' : 'Lead') + '&dl=' + e(page) + '&rl=' + e(ref || '') + '&if=false&ts=' + now + (click ? '&fbc=' + e('fb.1.' + now + '.' + click) : '') + '&noscript=1');
    if (t.ga) pic('https://www.google-analytics.com/g/collect?v=2&tid=' + e(t.ga) + '&cid=' + e(id) + '&sid=' + Math.floor(now / 18e5) + '&sct=1&seg=1&_s=1&en=' + (what === 'visit' ? 'page_view' : 'generate_lead') + '&dl=' + e(page) + '&dr=' + e(ref || '') + '&dt=' + e(document.title));
  }
  // Messages are trusted only when they come from this exact frame.
  window.addEventListener('message', function (e) {
    if (e.source !== f.contentWindow || !e.data) return; var d = e.data; tellWeb(f, true);   // the form runs in a locked box with no address of its own, so the message goes to that frame and no address can be named
    // Sent often enough that a cookie set a moment after the page opened is not missed.
    if (typeof d.crmFormHeight === 'number' && !full) f.style.height = Math.min(6000, Math.max(200, d.crmFormHeight)) + 'px';
    // A long question answered on a phone leaves the next, shorter one above the screen: bring its top back.
    if (d.crmFormStep && !full) setTimeout(function () { var r = f.getBoundingClientRect(); if (r.top < 0) window.scrollTo({ top: Math.max(0, r.top + window.pageYOffset - 90), behavior: window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, 120);
    if ((d.crmFormStep || d.crmFormTouch) && !asked && !calBox) { asked = true; fetch(base + '/api/public/form/' + encodeURIComponent(token)).then(function (r) { return r.json(); }).then(function (j) { if (!calCfg) calFrom(j); if (calCfg.when !== 'middle') fetchEarly(); }).catch(function () { asked = false; }); }
    if (d.crmFormHello) { try { f.contentWindow.postMessage({ crmFormHost: 1 }, '*'); } catch (x) { /* the form is gone */ } }
    if (d.crmFormCalendar && !cal) {
      var who = { name: String(d.crmFormCalendar.name || '').slice(0, 120), email: String(d.crmFormCalendar.email || '').slice(0, 200), back: !!d.crmFormCalendar.back };
      var at = String(d.crmFormCalendar.end || ''); if (calCfg) return showCal(calFor(at), who);
      fetch(base + '/api/public/form/' + encodeURIComponent(token)).then(function (r) { return r.json(); }).then(function (j) { calFrom(j); showCal(calFor(at), who); }).catch(function () { answer(true); });
    }
    if (d.crmFormSeen && full) count(d.crmFormSeen, 'visit', location.href.split('#')[0], document.referrer, here.get('fbclid'));
    if (d.crmFormSubmitted && d.crmFormTags) { var t = { ga: d.crmFormTags.ga, meta: d.crmFormTags.meta, metaLead: d.crmFormTags.metaLead };
      try { if (typeof window.fbq === 'function') { if (t.metaLead) window.fbq('track', 'Lead'); t.meta = ''; } if (typeof window.gtag === 'function') { window.gtag('event', 'generate_lead', { form: token }); t.ga = ''; } if (Array.isArray(window.dataLayer)) window.dataLayer.push({ event: 'elevate_form_sent', form: token }); } catch (x) { /* their tag failed; the lead is saved */ }
      count(t, 'lead', location.href.split('#')[0], document.referrer, here.get('fbclid') || saved.fbclid); }
    if (d.crmFormSubmitted) { try { window.dispatchEvent(new CustomEvent('crmform:submitted', { detail: { form: token } })); } catch (x) { /* older browsers */ } }
    if (typeof d.crmFormRedirect === 'string' && /^https?:\/\//i.test(d.crmFormRedirect)) location.href = d.crmFormRedirect;
  });
})();
