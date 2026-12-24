import { mockApi } from '../mock/mockApi';
import {
  mapAdminUser,
  mapApplication,
  mapApplicationDetail,
  mapAuditLog,
  mapCollegeDashboard,
  mapDeficiency,
  mapFinding,
  mapInstitution,
  mapNotification,
  mapPagedResponse,
  mapUser,
} from './mappers';
import { apiRequest, apiResult, queryString, USE_MOCK } from './transport';

export { USE_MOCK };

const FIRST_PAGE = { page: 1, page_size: 100 };

function errorResult(error) {
  return {
    ok: false,
    error: error.message || 'Something went wrong',
    status: error.status,
    code: error.code,
  };
}

export const api = {
  async login(email, password, roleHint) {
    if (USE_MOCK) {
      const result = await mockApi.login(email, password);
      if (result.ok && roleHint) result.user.role = roleHint;
      return result;
    }
    try {
      const response = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      return { ok: true, user: mapUser(response.user), token: response.token };
    } catch (error) {
      return errorResult(error);
    }
  },

  async getCurrentUser() {
    if (USE_MOCK) return { ok: true, data: null };
    return apiResult(
      async () => ({ ok: true, data: null }),
      async () => mapUser((await apiRequest('/api/auth/me')).user)
    );
  },

  getDashboard(role) {
    return apiResult(
      () => mockApi.getDashboard(role),
      async () => {
        if (role !== 'college') throw new Error('This dashboard is not available for the selected role.');
        const [applicationsResponse, deficienciesResponse, notificationsResponse] = await Promise.all([
          apiRequest(`/api/applications${queryString(FIRST_PAGE)}`),
          apiRequest(`/api/deficiencies${queryString(FIRST_PAGE)}`),
          apiRequest(`/api/notifications${queryString(FIRST_PAGE)}`),
        ]);
        return mapCollegeDashboard(
          mapPagedResponse(applicationsResponse, mapApplication),
          mapPagedResponse(deficienciesResponse, mapDeficiency),
          mapPagedResponse(notificationsResponse, mapNotification)
        );
      }
    );
  },

  getApplications() {
    return apiResult(
      () => mockApi.getApplications(),
      async () => mapPagedResponse(
        await apiRequest(`/api/applications${queryString(FIRST_PAGE)}`),
        mapApplication
      )
    );
  },

  getApplication(id) {
    return apiResult(
      () => mockApi.getApplication(id),
      async () => mapApplicationDetail(await apiRequest(`/api/applications/${encodeURIComponent(id)}`))
    );
  },

  getDeficiencies() {
    return apiResult(
      () => mockApi.getDeficiencies(),
      async () => mapPagedResponse(
        await apiRequest(`/api/deficiencies${queryString(FIRST_PAGE)}`),
        mapDeficiency
      )
    );
  },

  getNotifications() {
    return apiResult(
      () => mockApi.getNotifications(),
      async () => mapPagedResponse(
        await apiRequest(`/api/notifications${queryString(FIRST_PAGE)}`),
        mapNotification
      )
    );
  },

  getColleges() {
    return apiResult(
      () => mockApi.getColleges(),
      async () => mapPagedResponse(
        await apiRequest(`/api/admin/compliance${queryString(FIRST_PAGE)}`),
        mapInstitution
      )
    );
  },

  getAiFindings(applicationId) {
    return apiResult(
      () => mockApi.getAiFindings(applicationId),
      async () => {
        if (!applicationId) throw new Error('The backend only exposes findings on an application detail.');
        const detail = await apiRequest(`/api/applications/${encodeURIComponent(applicationId)}`);
        return (detail.findings || []).map(mapFinding);
      }
    );
  },

  getUsers() {
    return apiResult(
      () => mockApi.getUsers(),
      async () => mapPagedResponse(
        await apiRequest(`/api/admin/users${queryString(FIRST_PAGE)}`),
        mapAdminUser
      )
    );
  },

  getAuditLog(filters = {}) {
    return apiResult(
      () => mockApi.getAuditLog(),
      async () => {
        const response = await apiRequest(`/api/admin/audit-logs${queryString({
          action: filters.action === 'all' ? undefined : filters.action,
          search: filters.search,
          ...FIRST_PAGE,
        })}`);
        return mapPagedResponse(response, mapAuditLog);
      }
    );
  },

  getGlobalSearch(query) {
    return apiResult(
      () => mockApi.getApplications(),
      async () => {
        if (!query?.trim()) return [];
        const response = await apiRequest(`/api/search${queryString({ q: query.trim() })}`);
        return (response.applications || []).map(mapApplication);
      }
    );
  },
};

export { reviewerApi } from './reviewer';
export { adminApi } from './admin';
export { accountApi } from './account';