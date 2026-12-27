export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== 'false';

const API_URL = process.env.NEXT_PUBLIC_API_URL || '';
const OFFLINE_CACHE_PATH = /^\/api\/(?:applications|deficiencies|notifications)(?:\/|\?|$)/;
const OFFLINE_CACHE_PREFIX = 'complydesk-v3-data-';
const invalidatedCacheScopes = new Set();

if (typeof window !== 'undefined') {
  window.addEventListener('complydesk:invalidate-cache-scope', (event) => {
    if (event.detail) invalidatedCacheScopes.add(event.detail);
  });
}

function offlineCacheHeaders(path) {
  if (typeof window === 'undefined' || !OFFLINE_CACHE_PATH.test(path)) return {};
  const scope = window.localStorage.getItem('complydesk_cache_scope');
  const apiOrigin = new URL(API_URL || window.location.origin, window.location.origin).origin;
  if (!scope || apiOrigin !== window.location.origin) return {};
  return { 'X-ComplyDesk-Cache-Scope': scope };
}

function offlineCacheKey(path) {
  if (typeof window === 'undefined' || !OFFLINE_CACHE_PATH.test(path)) return null;
  const scope = window.localStorage.getItem('complydesk_cache_scope');
  if (!scope || invalidatedCacheScopes.has(scope)) return null;
  return {
    scope,
    cacheName: `${OFFLINE_CACHE_PREFIX}${scope}`,
    request: new Request(new URL(`${API_URL}${path}`, window.location.origin), { method: 'GET' }),
  };
}

async function readOfflineResponse(cacheKey) {
  if (!cacheKey || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(cacheKey.cacheName);
    return await cache.match(cacheKey.request);
  } catch (error) {
    console.error('Could not read cached ComplyDesk data.', error);
    return null;
  }
}

async function storeOfflineResponse(cacheKey, response) {
  if (!cacheKey || !('caches' in window) || invalidatedCacheScopes.has(cacheKey.scope)) return;
  if (window.localStorage.getItem('complydesk_cache_scope') !== cacheKey.scope) return;
  try {
    const cache = await window.caches.open(cacheKey.cacheName);
    await cache.put(cacheKey.request, response);
  } catch (error) {
    console.error('Could not cache ComplyDesk data for offline use.', error);
  }
}

function authHeaders() {
  if (typeof window === 'undefined') return {};
  const token = window.localStorage.getItem('complydesk_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function clearInvalidSession() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem('complydesk_token');
  window.localStorage.removeItem('complydesk_user');
  window.dispatchEvent(new Event('complydesk:unauthorized'));
}

export async function apiRequest(path, { method = 'GET', body, headers = {}, responseType = 'json' } = {}) {
  const requestHeaders = { ...authHeaders(), ...offlineCacheHeaders(path), ...headers };
  const cacheKey = method === 'GET' && responseType === 'json' ? offlineCacheKey(path) : null;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    });
  } catch (error) {
    response = await readOfflineResponse(cacheKey);
    if (!response) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error('You are offline and this data is not cached.');
      }
      throw error;
    }
  }

  if (responseType === 'blob' && response.ok) return response.blob();

  const cacheCopy = response.clone();
  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    if (response.status === 401) clearInvalidSession();
    const message =
      (typeof payload === 'object' && (payload.message || payload.error?.message)) ||
      (typeof payload === 'string' && payload) ||
      `Request failed with status ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    error.code = typeof payload === 'object' ? payload.code || payload.error?.code : undefined;
    throw error;
  }

  if (cacheKey && contentType.includes('application/json')) {
    await storeOfflineResponse(cacheKey, cacheCopy);
  }

  return payload;
}

export async function apiResult(mockCall, realCall) {
  try {
    if (USE_MOCK) return await mockCall();
    return { ok: true, data: await realCall() };
  } catch (error) {
    return {
      ok: false,
      error: error.message || 'Something went wrong',
      status: error.status,
      code: error.code,
    };
  }
}

export function queryString(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
  });
  const encoded = query.toString();
  return encoded ? `?${encoded}` : '';
}