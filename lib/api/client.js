import { mockApi } from '../mock/mockApi';

export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== 'false';
const API_URL = process.env.NEXT_PUBLIC_API_URL || '';

// Reads the session JWT from localStorage (set by AuthContext at login).
// The real backend is expected at NEXT_PUBLIC_API_URL when USE_MOCK is false.
function authHeaders() {
  if (typeof window === 'undefined') return {};
  const token = window.localStorage.getItem('complydesk_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function realFetch(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(body || `Request failed with status ${res.status}`);
  }
  return res.json();
}

// Real-backend wrapper. `mockFn` receives (...args, user) and `build` maps
// the same args to { path, method, body } for the Flask API.
function makeEndpoint(mockFn, build) {
  return async (...args) => {
    if (USE_MOCK) return mockFn(...args);
    try {
      const user = args.find((a) => a && typeof a === 'object' && a.role);
      const spec = build(...args);
      const res = await realFetch(spec.path, {
        method: spec.method || 'GET',
        body: spec.body ? JSON.stringify(spec.body) : undefined,
      });
      return res;
    } catch (err) {
      return { ok: false, error: err.message || 'Something went wrong' };
    }
  };
}

export const api = {
  login: makeEndpoint((email, password) => mockApi.login(email, password), (email, password) => ({
    path: '/api/login',
    method: 'POST',
    body: { email, password },
  })),
  getDashboard: makeEndpoint((role) => mockApi.getDashboard(role), () => ({ path: '/api/dashboard' })),
  getApplications: makeEndpoint(() => mockApi.getApplications(), () => ({ path: '/api/applications' })),
  getApplication: makeEndpoint((id) => mockApi.getApplication(id), (id) => ({ path: `/api/applications/${id}` })),
  getDeficiencies: makeEndpoint(() => mockApi.getDeficiencies(), () => ({ path: '/api/deficiencies' })),
  getNotifications: makeEndpoint(() => mockApi.getNotifications(), () => ({ path: '/api/notifications' })),
  getColleges: makeEndpoint(() => mockApi.getColleges(), () => ({ path: '/api/colleges' })),
  getAiFindings: makeEndpoint((id) => mockApi.getAiFindings(id), (id) => ({ path: `/api/ai-findings?applicationId=${id}` })),
  getUsers: makeEndpoint(() => mockApi.getUsers(), () => ({ path: '/api/users' })),
  getAuditLog: makeEndpoint(() => mockApi.getAuditLog(), () => ({ path: '/api/audit-log' })),
  getGlobalSearch: makeEndpoint(
    () => mockApi.getApplications(),
    (q) => ({ path: `/api/search?q=${encodeURIComponent(q)}` })
  ),
};

// Re-exports so pages can import everything from '@/lib/api/client'.
export { reviewerApi } from './reviewer';
export { adminApi } from './admin';
export { accountApi } from './account';