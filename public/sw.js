const CACHE = 'complydesk-v2';
const SHELL_CACHE = `${CACHE}-shell`;
const DATA_CACHE = `${CACHE}-data`;
const OFFLINE_URL = '/offline';

const SHELL_ASSETS = ['/', '/offline'];

// Endpoints whose last successful responses are cached read-only for offline
// viewing. Auth tokens and error responses are never cached.
const DATA_PATTERNS = [
  /\/api\/dashboard/,
  /\/api\/applications/,
  /\/api\/deficiencies/,
  /\/api\/notifications/,
  /\/api\/colleges/,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => !k.startsWith(CACHE)).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
      .then(() =>
        self.clients.matchAll({ type: 'window' }).then((clients) => {
          clients.forEach((client) => client.postMessage({ type: 'SW_UPDATED' }));
        })
      )
  );
});

self.addEventListener('message', (event) => {
  // Called on logout so nothing is served to or kept for another user.
  if (event.data && event.data.type === 'CLEAR_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET') return;

  // Navigations: network-first, fall back to cache then offline page.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          caches.open(SHELL_CACHE).then((cache) => cache.put(request, res.clone()));
          return res;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match(OFFLINE_URL))
        )
    );
    return;
  }

  // Mock API runs through the Next.js origin; treat matching paths as data.
  const isData = DATA_PATTERNS.some((p) => p.test(url.pathname));

  if (isData) {
    // Network-first with cache fallback (read-only offline support).
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            caches.open(DATA_CACHE).then((cache) => cache.put(request, res.clone()));
          }
          return res;
        })
        .catch(() =>
          caches.match(request).then((cached) => {
            if (cached) return cached;
            return new Response(
              JSON.stringify({ ok: false, error: 'You are offline and this data is not cached.' }),
              { status: 503, headers: { 'Content-Type': 'application/json' } }
            );
          })
        )
    );
  }
});
