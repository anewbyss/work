// Service worker: offline app shell + push notifications.
const CACHE = 'tracker-shell-v2';
const SHELL = ['/', '/styles.css', '/triage.js', '/app.js', '/icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
// Network first for the app files so updates arrive; fall back to cache offline. Never cache the API.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('/')))
  );
});

// The server sends an empty push. Fetch the text of the latest notification, then show it.
self.addEventListener('push', (e) => {
  e.waitUntil(
    (async () => {
      let n = { title: 'Work Tracker', body: 'You have a reminder.', tab: 'today' };
      try {
        const r = await fetch('/api/outbox/recent', { credentials: 'same-origin' });
        if (r.ok) {
          const d = await r.json();
          if (d && d.title) n = d;
        }
      } catch (err) {}
      await self.registration.showNotification(n.title, { body: n.body, icon: '/icon-192.png', badge: '/icon-192.png', data: { tab: n.tab || 'today' } });
    })()
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const tab = (e.notification.data && e.notification.data.tab) || 'today';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          c.navigate('/#' + tab).catch(() => {});
          return c.focus();
        }
      }
      return self.clients.openWindow('/#' + tab);
    })
  );
});
