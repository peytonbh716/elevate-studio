'use strict';
/* The page for a form that has a calendar step, opened by its own link (/q/<form>). It holds the form in its locked box
   and, when the form asks, the calendar beside it. No login is read here and no code a studio typed runs here: all of
   the work is done by embed.js, the same script a studio pastes into its own website. */
(function () {
  var token = decodeURIComponent(location.pathname.split('/')[2] || ''); if (!token) return;
  var s = document.createElement('script'); s.src = '/embed.js'; s.setAttribute('data-form', token); s.setAttribute('data-full', '1'); s.setAttribute('data-title', 'Form');
  document.body.appendChild(s);
})();
