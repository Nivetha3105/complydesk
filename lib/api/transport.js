export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== 'false';

const API_URL = process.env.NEXT_PUBLIC_API_URL || '';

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
  const requestHeaders = { ...authHeaders(), ...headers };
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });

  if (responseType === 'blob' && response.ok) return response.blob();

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