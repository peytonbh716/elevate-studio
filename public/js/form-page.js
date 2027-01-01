'use strict';
/* The public form page: a share link, or the frame that embed.js puts on a studio's website.
   The server sends this page in a locked box (no cookies, no access to the CRM), because a form may carry the studio's own code. */
(function () {
  var KEY = decodeURIComponent(location.pathname.split('/')[2] || ''), qs = new URLSearchParams(location.search), embed = qs.get('embed') === '1';
  var url = '/api/public/form/' + encodeURIComponent(KEY), root = document.getElementById('content'), framed = window.parent !== window;
  var say = function (msg) { if (framed) try { window.parent.postMessage(msg, '*'); } catch (e) { /* the page around the form is not listening */ } };
  // Report the form's own height so the frame on the studio's website fits it exactly.
  var tell = function () { var b = root.querySelector('.cf-box'); if (embed && b) say({ crmFormHeight: b.offsetHeight + 24 }); };
  var fail = function (title, text) { root.innerHTML = '<div class="cf-loading"><b>' + cfEsc(title) + '</b><br>' + cfEsc(text || '') + '</div>'; };
  async function call(method, body, more, stay) {
    // The server puts the form in the page itself, so there is usually nothing to wait for.
    var here = method === 'GET' && document.getElementById('cf-data'); if (here) { here.remove(); try { return JSON.parse(here.textContent); } catch (e) { /* ask for it instead */ } }
    var r = await fetch(url + (more ? '/more' : ''), { keepalive: !!stay, method: method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw Object.assign(new Error(j.error || 'That did not work. Try again.'), { status: r.status });
    return j;
  }
  function leave(to) {
    // On a studio's website the page around the form does the redirect; embed.js listens for this.
    if (framed) { say({ crmFormRedirect: to }); setTimeout(function () { try { window.top.location.href = to; } catch (e) { location.href = to; } }, 700); }
    else location.href = to;
  }
  /* Counts a visit or a lead in the studio's own Google Analytics and Meta Pixel, by asking for a tiny picture. Their code never runs here. */
  function count(t, what, page, ref, click) {
    if (!t || navigator.globalPrivacyControl) return; var e = encodeURIComponent, now = Date.now(), id = '', pic = function (u) { (new Image()).src = u; };
    try { id = localStorage.getItem('v_id') || ''; if (!id) { id = Math.floor(Math.random() * 2e9) + '.' + Math.floor(now / 1000); localStorage.setItem('v_id', id); } } catch (x) { id = Math.floor(Math.random() * 2e9) + '.' + Math.floor(now / 1000); }
    if (t.meta && (what === 'visit' || t.metaLead)) pic('https://www.facebook.com/tr/?id=' + e(t.meta) + '&ev=' + (what === 'visit' ? 'PageView' : 'Lead') + '&dl=' + e(page) + '&rl=' + e(ref || '') + '&if=false&ts=' + now + (click ? '&fbc=' + e('fb.1.' + now + '.' + click) : '') + '&noscript=1');
    if (t.ga) pic('https://www.google-analytics.com/g/collect?v=2&tid=' + e(t.ga) + '&cid=' + e(id) + '&sid=' + Math.floor(now / 18e5) + '&sct=1&seg=1&_s=1&en=' + (what === 'visit' ? 'page_view' : 'generate_lead') + '&dl=' + e(page) + '&dr=' + e(ref || '') + '&dt=' + e(document.title));
  }
  // A calendar step is drawn by the page around this one (embed.js), because a calendar cannot run inside the locked box.
  // web: what the website around this form knows about the ad click (embed.js). Opened by its own link, the form looks for itself.
  var hosted = false, waiting = null, web = null, gpc = !!navigator.globalPrivacyControl, landed = Date.now();
  var webOwn = function () { var c = function (n) { try { var m = new RegExp('(?:^|; )' + n + '=([^;]+)').exec(document.cookie); return m ? decodeURIComponent(m[1]).slice(0, 520) : ''; } catch (e) { return ''; } }; return gpc ? { gpc: 1 } : web || { fbp: c('_fbp'), fbc: c('_fbc'), click: qs.get('fbclid') || '', clk: qs.get('fbclid') ? landed : 0, url: (qs.get('_page') || location.href).split('#')[0].slice(0, 500) }; };
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent || !e.data) return; var d = e.data;
    if (d.crmFormHost) hosted = true; if (d.crmWeb && typeof d.crmWeb === 'object') web = d.crmWeb;
    if (typeof d.crmFormBooked === 'boolean' && waiting) { var w = waiting; waiting = null; w(d.crmFormBooked); }
  });
  /* Results for the studio: this page tells the server that the form was opened, that someone started it, and which questions got
     an answer. Only those counts are sent, never an answer, and each is sent once per visit. */
  var seen = {}, queue = [], timer = 0;
  var send = function (last) { if (!queue.length) return; var body = JSON.stringify({ ev: queue.splice(0) }); try { fetch(url + '/seen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true }).catch(function () { }); } catch (e) { /* counting never gets in the way of the form */ } };
  var mark = function (k) { if (seen[k]) return; seen[k] = 1; queue.push(k); clearTimeout(timer); timer = setTimeout(send, 1500); };
  var touched = function (e) { var el = (e.composedPath && e.composedPath()[0]) || e.target; if (!el || !el.name || String(el.name).indexOf('a_') !== 0) return; var has = el.type === 'checkbox' || el.type === 'radio' ? el.checked : String(el.value || '').trim() !== ''; if (!seen.start) say({ crmFormTouch: 1 }); mark('start'); if (has) mark('q:' + String(el.name).slice(2)); };
  root.addEventListener('input', touched, true); root.addEventListener('change', touched, true);
  window.addEventListener('pagehide', function () { send(true); });
  // The window with the calendar was closed without a time: this opens it again.
  var askCal = null; root.addEventListener('click', function (e) { if (askCal && e.target.closest && e.target.closest('[data-cal-open]')) { e.preventDefault(); askCal(); } });
  call('GET').then(function (r) {
    var form = r.form; document.title = form.name + ' · ' + r.studio;
    var cals = form.cals || {}, bk = form.booking && form.booking.when ? form.booking : Object.keys(cals).map(function (k) { return cals[k]; })[0] || null;
    // Opened by its own link, a form with a calendar step moves to the page that can show both.
    if (bk && !framed) { location.replace('/q/' + encodeURIComponent(KEY) + location.search); return; }
    if (bk) say({ crmFormHello: 1 });
    // On a website the form loads before it is needed (below the fold, or in a popup that is still closed). It counts as opened once it can be seen.
    var shown = function () { mark('view'); if (r.tags) { if (framed) say({ crmFormSeen: r.tags }); else count(r.tags, 'visit', location.href.split('#')[0], document.referrer, qs.get('fbclid')); } setTimeout(tell, 0); };
    if (framed && window.IntersectionObserver) { var eye = new IntersectionObserver(function (es) { if (es.some(function (x) { return x.isIntersecting; })) { eye.disconnect(); shown(); } }); eye.observe(root); } else shown();
    if (embed) document.documentElement.style.background = 'transparent';
    cfMount(root, form, {
      look: r.look, embed: embed, params: cfParams(location.search, { page: location.href, ref: document.referrer }), onDraw: function () { tell(); setTimeout(tell, 300); setTimeout(tell, 1500); },
      onStep: function () { say({ crmFormStep: 1 }); },
      onSubmit: function (answers, hp, x) { return call('POST', { stamp: r.stamp || '', web: webOwn(), answers: answers, website_url: hp, part: !!(x && x.part), peek: !!(x && x.peek), files: (x && x.files) || [], resume: (x && x.resume) || '' }, !!(x && x.part && x.resume), !!(x && x.leaving)); },
      // Files go up as soon as they are chosen, in pieces. The form then says which ones are its own.
      onFile: function (file, fl, say) { return cfSendFile(url, async function () { var q = await fetch(url + '/file', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stamp: r.stamp || '', field: fl.id, name: file.name, size: file.size }) }), j = await q.json().catch(function () { return {}; }); if (!q.ok) throw new Error(j.error || 'That file did not go through. Try again.'); return j; }, file, say); },
      onUnfile: function (x) { if (x.id) fetch(url + '/file/' + encodeURIComponent(x.id) + '/off?k=' + encodeURIComponent(x.k), { method: 'POST' }).catch(function () { }); },
      // Without the page around it answering (the form was put in a frame by hand), the calendar step is skipped.
      onCalendar: !bk ? null : function (answers, opt) {
        if (!hosted) return Promise.resolve(true);
        return new Promise(function (done) { waiting = done; askCal = function () { say({ crmFormCalendar: { name: String(answers[bk.nameId] || '').slice(0, 120), email: String(answers[bk.emailId] || '').slice(0, 200), back: !!(opt && opt.back), end: (opt && opt.end) || '' } }); }; askCal(); });
      },
      onSaved: function (answers) {
        say({ crmFormSubmitted: KEY, crmFormTags: r.tags || null }); if (r.tags && !framed) count(r.tags, 'lead', location.href.split('#')[0], document.referrer, qs.get('fbclid'));
        try { document.dispatchEvent(new CustomEvent('crm:form-submitted', { detail: { form: form.name, answers: answers } })); } catch (e) { /* the studio's own code failed; the lead is already saved */ }
      },
      // A rule's own message stays up for 4 seconds, long enough to read, before they are sent on.
      onDone: function (answers, res) { send(true); var to = cfUrl(res.ending ? res.redirect : res.redirect || form.redirect); if (!to) return; if (res.note) setTimeout(function () { leave(to); }, 4000); else leave(to); },
      // The form ended early for these answers: nothing was sent. A rule may send them to another page.
      onEnd: function (answers, end) { if (end && cfUrl(end.url)) leave(cfUrl(end.url)); }
    });
    // The studio's own code, if any. It runs after the form is on the page.
    if (form.code) { try { document.body.appendChild(document.createRange().createContextualFragment(String(form.code))); } catch (e) { console.error('Custom code failed', e); } }
    try { document.dispatchEvent(new CustomEvent('crm:form-ready', { detail: { form: form.name } })); } catch (e) { /* as above */ }
    window.addEventListener('resize', tell); if (window.ResizeObserver) new ResizeObserver(tell).observe(root);
  }).catch(function (e) { fail(e.status === 404 ? 'This form is not available' : 'Something went wrong', e.message); });
})();
