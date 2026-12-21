'use strict';
/* Asks for the studio while the rest of the app is still loading, so the two waits happen side by side instead of one after the other.
   hosted.js picks up the answer (loadState). */
window.__boot = fetch('/api/state', { headers: { 'Content-Type': 'application/json', 'X-CRM': '1' }, credentials: 'same-origin' }).catch(function () { return null; });
