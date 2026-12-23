/* Shows notifications from the CRM on this phone or computer, and opens the right page when one is tapped.
   It also shows the projects someone saved on this device (public/js/notes.js) when there is no internet. It stores nothing itself and
   never touches any other request. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (err) { d = {}; }
  const url = typeof d.url === 'string' && d.url.indexOf('/app') === 0 ? d.url : '/app';
  e.waitUntil(Promise.all([self.registration.showNotification(String(d.title || 'Elevate').slice(0, 120), { body: String(d.body || '').slice(0, 300), icon: '/icon-192.png', badge: '/icon-192.png', data: { url } }), self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l.forEach(c => c.postMessage({ crmPush: true })))]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = (e.notification.data || {}).url || '/app';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(c => new URL(c.url).pathname === '/app');
    if (open) { open.postMessage({ crmOpen: url }); return open.focus(); }
    return self.clients.openWindow(url);
  }));
});
// Only when a page cannot be reached: the saved projects, which are plain pages with no code in them.
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return; const u = new URL(e.request.url); if (u.origin !== self.location.origin) return;
  if (u.pathname === '/offline' || u.pathname.indexOf('/offline/') === 0) return e.respondWith(caches.match(u.pathname).then(r => r || caches.match('/offline')).then(r => r || Response.redirect('/app')));
  if (u.pathname === '/app' || u.pathname === '/') e.respondWith(fetch(e.request).catch(err => caches.match('/offline').then(r => { if (r) return r; throw err; })));
});
