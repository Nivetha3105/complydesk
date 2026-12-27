const CACHE = 'complydesk-v3';
const SHELL_CACHE = `${CACHE}-shell`;
const OFFLINE_URL = '/offline';

const SHELL_ASSETS = ['/', '/offline'];
const OFFLINE_HTML = `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#F4A300"><title>Offline · ComplyDesk</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#FAF7F2;color:#14213D;font:16px system-ui,sans-serif;text-align:center"><main style="padding:24px"><h1>You are offline</h1><p>Reconnect to load live data. Previously viewed applications, deficiencies and notifications may be available on this device.</p><a href="/" style="display:inline-block;padding:12px 16px;background:#F4A300;color:#14213D;border-radius:8px">Try again</a></main></body></html>`;
const invalidatedScopes = new Set();

// Endpoints whose last successful responses are cached read-only for offline
// viewing. Auth tokens and error responses are never cached.
const DATA_PATTERNS = [
  /^\/api\/applications(?:\/|$)/,
  /^\/api\/deficiencies(?:\/|$)/,
  /^\/api\/notifications(?:\/|$)/,
];

self.addEventListener('install', (event) => {
  self.isUpdate = Boolean(self.registration.active);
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
          keys.filter((key) => key.startsWith('complydesk-') && !key.startsWith(CACHE)).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
      .then(() => self.isUpdate
        ? self.clients.matchAll({ type: 'window' }).then((clients) => {
            clients.forEach((client) => client.postMessage({ type: 'SW_UPDATED' }));
          })
        : undefined
      )
  );
});

self.addEventListener('message', (event) => {
  // Called on logout so nothing is served to or kept for another user.
  if (event.data && event.data.type === 'CLEAR_CACHES') {
    if (event.data.scope) invalidatedScopes.add(event.data.scope);
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(keys.filter((key) => key.startsWith('complydesk-')).map((key) => caches.delete(key)))
      )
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
          if (res.ok) {
            event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.put(request, res.clone())));
          }
          return res;
        })
        .catch(async () =>
          (await caches.match(request)) ||
          (await caches.match(OFFLINE_URL)) ||
          new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
        )
    );
    return;
  }

  // Only selected same-origin API reads are eligible for offline caching.
  const isData = DATA_PATTERNS.some((p) => p.test(url.pathname));

  if (isData) {
    const scope = request.headers.get('X-ComplyDesk-Cache-Scope');
    const safeScope = scope && /^[A-Za-z0-9_-]{1,128}$/.test(scope) ? scope : null;
    const cacheName = safeScope ? `${CACHE}-data-${safeScope}` : null;
    const cacheKey = new Request(request.url, { method: 'GET' });

    // Network-first with cache fallback (read-only offline support).
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (safeScope && !invalidatedScopes.has(safeScope) && response.ok && (response.headers.get('content-type') || '').includes('application/json')) {
            event.waitUntil(
              caches.open(cacheName).then((cache) => cache.put(cacheKey, response.clone()))
            );
          }
          return response;
        } catch {
          const cached = safeScope
            ? await (await caches.open(cacheName)).match(cacheKey)
            : null;
          return cached || new Response(
            JSON.stringify({ ok: false, error: 'You are offline and this data is not cached.' }),
            { status: 503, headers: { 'Content-Type': 'application/json' } }
          );
        }
      })()
    );
  }
});
