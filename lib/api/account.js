import { mockNotifications, mockApplications } from '../mock/data';

const wait = (ms = 400) => new Promise((resolve) => setTimeout(resolve, ms));

const ok = (data) => ({ ok: true, data });
const fail = (error) => ({ ok: false, error });

// Session-scoped mock state for account features. Resets on reload (in-memory
// only); a real backend will own this state.
const accountState = {
  notifications: mockNotifications.map((n) => ({ ...n })),
  profile: {
    name: 'Demo User',
    email: 'demo@complydesk.test',
    phone: '+91 98765 43210',
    institution: 'Sunrise Institute of Technology',
    lastLogin: new Date(Date.now() - 26 * 3600000).toISOString(),
  },
  prefs: { inApp: true, email: false, deadlines: true, queries: true, status: false },
};

export const accountApi = {
  async getProfile() {
    await wait();
    return ok({ ...accountState.profile });
  },

  async updateProfile(user, patch) {
    await wait(300);
    if (patch.name !== undefined && patch.name.trim().length < 3) {
      return fail('Name must be at least 3 characters.');
    }
    if (patch.phone && !/^[+\d][\d\s-]{6,}$/.test(patch.phone.trim())) {
      return fail('Enter a valid phone number.');
    }
    Object.assign(accountState.profile, patch);
    return ok({ ...accountState.profile });
  },

  async changePassword(user, { current, next }) {
    await wait(400);
    if (!current || !next) return fail('Both fields are required.');
    if (next.length < 8) return fail('New password must be at least 8 characters.');
    if (current === next) return fail('New password must differ from the current one.');
    if (/^(?:password|12345678|complydesk)/i.test(next)) return fail('That password is too common.');
    return ok({ changed: true });
  },

  async getNotificationPrefs() {
    await wait();
    return ok({ ...accountState.prefs });
  },

  async saveNotificationPrefs(user, prefs) {
    await wait(300);
    accountState.prefs = { ...accountState.prefs, ...prefs };
    return ok({ ...accountState.prefs });
  },

  async getNotifications() {
    await wait(300);
    return ok(accountState.notifications.map((n) => ({ ...n })));
  },

  async markNotificationRead(user, id) {
    await wait(150);
    const n = accountState.notifications.find((x) => x.id === id);
    if (!n) return fail('Notification not found');
    n.read = true;
    return ok({ ...n });
  },

  async markAllNotificationsRead(user) {
    await wait(250);
    accountState.notifications.forEach((n) => {
      n.read = true;
    });
    return ok(accountState.notifications.map((n) => ({ ...n })));
  },

  // Global search across applications (id / college name). Used by the
  // command palette. Mock filters the static list; backend does its own query.
  async globalSearch(user, query) {
    await wait(200);
    const q = (query || '').trim().toLowerCase();
    if (!q) return ok([]);
    const apps = mockApplications
      .filter(
        (a) => a.id.toLowerCase().includes(q) || a.collegeName.toLowerCase().includes(q)
      )
      .slice(0, 8)
      .map((a) => ({ id: a.id, collegeName: a.collegeName, status: a.status }));
    return ok(apps);
  },
};
