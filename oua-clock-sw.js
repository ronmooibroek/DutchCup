// OUA time-clock controller service worker.
// Scope is narrowed to ./oua-clock.html at registration, so it never
// touches the DutchCup pages. Strategy:
//   - Page loads: network-first, so a deployed fix always wins;
//     the cached copy is only an offline fallback.
//   - Icons/manifest: cache-first with background refresh.
//   - Everything cross-origin (Firebase, MQTT) is left alone.
const CACHE = 'oua-clock-v1';
const SHELL = [
  './oua-clock.html',
  './oua-clock-manifest.webmanifest',
  './oua-clock-icon-192.png',
  './oua-clock-icon-512.png',
  './oua-clock-icon-maskable-512.png',
  './oua-clock-apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('oua-clock-') && k !== CACHE)
            .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Firebase/MQTT: network only

  if (req.mode === 'navigate' || url.pathname.endsWith('oua-clock.html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put('./oua-clock.html', copy));
          return res;
        })
        .catch(() => caches.match('./oua-clock.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
