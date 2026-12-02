// BuildOS service worker: phone notifications only. No caching, so the app is
// always served fresh.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

self.addEventListener('push', event => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { /* show the generic notice */ }
  event.waitUntil(self.registration.showNotification(data.title || 'BuildOS', {
    body: data.body || 'You have a new message',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag,
    renotify: Boolean(data.tag),
    data: { url: data.url || '/chat' },
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/chat', self.location.origin).href
  event.waitUntil((async () => {
    try {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows) {
        if (!('focus' in client)) continue
        try {
          // navigate first: a stale/background window can reject focus() and
          // would otherwise leave the tap doing nothing.
          const nav = client.url !== url && 'navigate' in client ? await client.navigate(url) : client
          await (nav || client).focus()
          return
        } catch { /* try the next window, then open a new one */ }
      }
    } catch { /* fall through to openWindow */ }
    await self.clients.openWindow(url)
  })())
})
