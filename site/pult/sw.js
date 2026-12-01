// Staff alerts on the counter phones (docs/staff-notifications.md). Only push and notification taps; no caching.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let a = {};
  try { a = e.data ? e.data.json() : {}; } catch (err) { a = { title: 'Bros Cafe', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(Promise.all([
    self.registration.showNotification(a.title || 'Bros Cafe', { body: a.body || '', tag: a.id ? `alert-${a.id}` : undefined, icon: '/logo192.png', badge: '/logo192.png', data: { url: a.url || '/pult/' } }),
    self.clients.matchAll({ type: 'window' }).then((cs) => cs.forEach((c) => c.postMessage({ type: 'staff-alert' }))), // an open /pult/ refreshes its list
  ]));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/pult/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const open = cs.find((c) => c.url === url) || cs[0];
    // navigate() works only on pages this worker controls (/pult/); anything else opens fresh
    if (open) return open.focus().then((c) => (c.url === url ? c : c.navigate(url))).catch(() => self.clients.openWindow(url));
    return self.clients.openWindow(url);
  }));
});
