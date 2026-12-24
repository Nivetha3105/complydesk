import { mockNotifications, mockApplications } from '../mock/data';
import {
  mapApplication,
  mapNotification,
  mapNotificationPreferences,
  mapNotificationPreferencesPayload,
  mapPagedResponse,
  mapPasswordPayload,
  mapProfile,
  mapProfilePayload,
} from './mappers';
import { apiRequest, apiResult, queryString, USE_MOCK } from './transport';

const wait = (ms = 400) => new Promise((resolve) => setTimeout(resolve, ms));

const ok = (data) => ({ ok: true, data });
const fail = (error) => ({ ok: false, error });

const accountState = {
  notifications: mockNotifications.map((notification) => ({ ...notification })),
  profile: {
    name: 'Demo User',
    email: 'demo@complydesk.test',
    phone: '+91 98765 43210',
    institution: 'Sunrise Institute of Technology',
    lastLogin: new Date(Date.now() - 26 * 3600000).toISOString(),
  },
  prefs: { inApp: true, email: false, deadlines: true, queries: true, status: false },
};

async function getRealNotifications() {
  const response = await apiRequest(`/api/notifications${queryString({ page: 1, page_size: 100 })}`);
  return mapPagedResponse(response, mapNotification);
}

export const accountApi = {
  async getProfile() {
    if (!USE_MOCK) return apiResult(() => null, async () => mapProfile(await apiRequest('/api/profile')));
    await wait();
    return ok({ ...accountState.profile });
  },

  async updateProfile(user, patch) {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => mapProfile((await apiRequest('/api/profile', {
          method: 'PATCH',
          body: mapProfilePayload(patch),
        })))
      );
    }
    await wait(300);
    if (patch.name !== undefined && patch.name.trim().length < 3) return fail('Name must be at least 3 characters.');
    if (patch.phone && !/^[+\d][\d\s-]{6,}$/.test(patch.phone.trim())) return fail('Enter a valid phone number.');
    Object.assign(accountState.profile, patch);
    return ok({ ...accountState.profile });
  },

  async changePassword(user, passwords) {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => apiRequest('/api/profile/change-password', {
          method: 'POST',
          body: mapPasswordPayload(passwords),
        })
      );
    }
    await wait(400);
    const { current, next } = passwords;
    if (!current || !next) return fail('Both fields are required.');
    if (next.length < 8) return fail('New password must be at least 8 characters.');
    if (current === next) return fail('New password must differ from the current one.');
    if (/^(?:password|12345678|complydesk)/i.test(next)) return fail('That password is too common.');
    return ok({ changed: true });
  },

  async getNotificationPrefs() {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => mapNotificationPreferences((await apiRequest('/api/profile')).notification_preferences)
      );
    }
    await wait();
    return ok({ ...accountState.prefs });
  },

  async saveNotificationPrefs(user, preferences) {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => mapNotificationPreferences(await apiRequest('/api/profile/notification-preferences', {
          method: 'PUT',
          body: mapNotificationPreferencesPayload(preferences),
        }))
      );
    }
    await wait(300);
    accountState.prefs = { ...accountState.prefs, ...preferences };
    return ok({ ...accountState.prefs });
  },

  async getNotifications() {
    if (!USE_MOCK) return apiResult(() => null, getRealNotifications);
    await wait(300);
    return ok(accountState.notifications.map((notification) => ({ ...notification })));
  },

  async markNotificationRead(user, id) {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => {
          const response = await apiRequest(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
          return { ...response, read: true };
        }
      );
    }
    await wait(150);
    const notification = accountState.notifications.find((item) => item.id === id);
    if (!notification) return fail('Notification not found');
    notification.read = true;
    return ok({ ...notification });
  },

  async markAllNotificationsRead() {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => {
          await apiRequest('/api/notifications/mark-all-read', { method: 'POST' });
          return getRealNotifications();
        }
      );
    }
    await wait(250);
    accountState.notifications.forEach((notification) => {
      notification.read = true;
    });
    return ok(accountState.notifications.map((notification) => ({ ...notification })));
  },

  async globalSearch(user, query) {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => {
          if (!query?.trim()) return [];
          const response = await apiRequest(`/api/search${queryString({ q: query.trim() })}`);
          return (response.applications || []).map((application) => {
            const mapped = mapApplication(application);
            return { id: mapped.id, collegeName: mapped.collegeName, status: mapped.status };
          });
        }
      );
    }
    await wait(200);
    const term = (query || '').trim().toLowerCase();
    if (!term) return ok([]);
    return ok(mockApplications
      .filter((application) => application.id.toLowerCase().includes(term) || application.collegeName.toLowerCase().includes(term))
      .slice(0, 8)
      .map((application) => ({ id: application.id, collegeName: application.collegeName, status: application.status })));
  },
};