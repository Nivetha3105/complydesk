import { adminStore } from '../mock/adminStore';
import {
  mockColleges,
  mockApplications,
  mockDeficiencies,
  mockApplicationTrend,
  mockDeficiencyByCategory,
} from '../mock/data';

const wait = (ms = 450) => new Promise((resolve) => setTimeout(resolve, ms));

const ok = (data) => ({ ok: true, data });
const fail = (error) => ({ ok: false, error });

function actor(user) {
  return { name: (user && user.name) || 'Admin', role: (user && user.role) || 'admin' };
}

const RANGES = { '7d': 7, '30d': 30, '90d': 90, all: 3650 };

function filterByRange(items, range, field = 'createdAt') {
  const days = RANGES[range] || 3650;
  const cutoff = Date.now() - days * 86400000;
  return items.filter((i) => new Date(i[field]).getTime() >= cutoff);
}

export const adminApi = {
  async getAdminDashboard(user, range = 'all') {
    await wait();
    try {
      const apps = filterByRange(mockApplications, range, 'submittedAt');
      const defs = filterByRange(mockDeficiencies, range, 'deadline');
      const pending = apps.filter((a) =>
        ['Submitted', 'AI Validation', 'Under Review', 'Query Raised'].includes(a.status)
      ).length;
      const approved = apps.filter((a) => a.status === 'Approved').length;
      const decided = apps.filter((a) => ['Approved', 'Rejected'].includes(a.status)).length;
      const openDefs = defs.filter((d) => d.status === 'Open' || d.status === 'Overdue');
      const statusDistribution = Object.entries(
        apps.reduce((acc, a) => {
          acc[a.status] = (acc[a.status] || 0) + 1;
          return acc;
        }, {})
      ).map(([status, count]) => ({ status, count }));

      const heat = {};
      for (const c of mockColleges) {
        heat[c.state] = heat[c.state] || { Low: 0, Medium: 0, High: 0 };
        heat[c.state][c.risk] += 1;
      }

      const trend = range === 'all'
        ? mockApplicationTrend
        : mockApplicationTrend.slice(-Math.max(1, Math.round((RANGES[range] || 30) / 30)));

      return ok({
        kpis: {
          totalApplications: apps.length,
          pendingReview: pending,
          openDeficiencies: openDefs.length,
          overdueDeficiencies: defs.filter((d) => d.status === 'Overdue').length,
          approvalRate: decided ? Math.round((approved / decided) * 100) : 0,
        },
        trend: trend.map((t) => ({ ...t })),
        statusDistribution,
        deficiencyByCategory: mockDeficiencyByCategory.map((d) => ({ ...d })),
        heatmap: heat,
        topOverdue: mockColleges
          .slice()
          .sort((a, b) => b.overdueDeficiencies - a.overdueDeficiencies)
          .slice(0, 5)
          .map((c) => ({ ...c })),
      });
    } catch (e) {
      return fail(e.message);
    }
  },

  async getComplianceMonitor(user, filters = {}) {
    await wait();
    try {
      let rows = mockColleges.map((c) => ({ ...c }));
      const { state, risk, search } = filters;
      if (state && state !== 'all') rows = rows.filter((r) => r.state === state);
      if (risk && risk !== 'all') rows = rows.filter((r) => r.risk === risk);
      if (search) {
        const s = search.toLowerCase();
        rows = rows.filter(
          (r) => r.name.toLowerCase().includes(s) || r.state.toLowerCase().includes(s) || r.id.toLowerCase().includes(s)
        );
      }
      rows.sort((a, b) => b.overdueDeficiencies - a.overdueDeficiencies);
      return ok(rows);
    } catch (e) {
      return fail(e.message);
    }
  },

  async sendReminder(user, collegeId) {
    await wait(300);
    try {
      const a = actor(user);
      const record = adminStore.addReminder(collegeId, a.name, a.role);
      return ok(record);
    } catch (e) {
      return fail(e.message);
    }
  },

  async getAlertRules(user) {
    await wait();
    return ok(adminStore.alertRules.map((r) => ({ ...r, channels: { ...r.channels } })));
  },

  async saveAlertRule(user, rule) {
    await wait(300);
    try {
      const a = actor(user);
      const idx = adminStore.alertRules.findIndex((r) => r.id === rule.id);
      if (idx >= 0) {
        adminStore.alertRules[idx] = { ...adminStore.alertRules[idx], ...rule };
        adminStore.addAudit({ action: 'Updated alert rule', target: rule.id }, a.name, a.role);
      } else {
        const created = {
          id: `RULE-${String(adminStore.alertRules.length + 1).padStart(3, '0')}`,
          ...rule,
        };
        adminStore.alertRules.push(created);
        adminStore.addAudit({ action: 'Created alert rule', target: created.id }, a.name, a.role);
      }
      return ok(adminStore.alertRules.map((r) => ({ ...r, channels: { ...r.channels } })));
    } catch (e) {
      return fail(e.message);
    }
  },

  async sendTestAlert(user, ruleId) {
    await wait(250);
    try {
      const a = actor(user);
      adminStore.addAudit({ action: 'Sent test alert', target: ruleId }, a.name, a.role);
      return ok({ sent: true });
    } catch (e) {
      return fail(e.message);
    }
  },

  async getChecklist(user) {
    await wait();
    return ok(adminStore.checklist.map((c) => ({ ...c, requiredFields: [...c.requiredFields] })));
  },

  async saveChecklist(user, items) {
    await wait(300);
    try {
      const a = actor(user);
      adminStore.checklist = items.map((i) => ({ ...i, requiredFields: [...i.requiredFields] }));
      adminStore.addAudit({ action: 'Updated checklist', target: `${items.length} documents` }, a.name, a.role);
      return ok(adminStore.checklist.map((c) => ({ ...c, requiredFields: [...c.requiredFields] })));
    } catch (e) {
      return fail(e.message);
    }
  },

  async getUsers(user) {
    await wait();
    return ok(adminStore.users.map((u) => ({ ...u })));
  },

  async updateUser(user, userId, patch) {
    await wait(300);
    try {
      const a = actor(user);
      const u = adminStore.users.find((x) => x.id === userId);
      if (!u) return fail('User not found');
      Object.assign(u, patch);
      adminStore.addAudit(
        { action: patch.role ? `Changed role to ${patch.role}` : patch.status ? `Set status ${patch.status}` : 'Updated user', target: userId },
        a.name,
        a.role
      );
      return ok({ ...u });
    } catch (e) {
      return fail(e.message);
    }
  },

  async createUser(user, payload) {
    await wait(350);
    try {
      const a = actor(user);
      if (!payload.name || !payload.email || !payload.role) return fail('Name, email and role are required');
      if (adminStore.users.some((u) => u.email === payload.email)) return fail('A user with this email already exists');
      const created = {
        id: `USR-${String(adminStore.users.length + 1).padStart(3, '0')}`,
        status: 'Active',
        lastLogin: null,
        ...payload,
      };
      adminStore.users.push(created);
      adminStore.addAudit({ action: 'Added user', target: created.id }, a.name, a.role);
      return ok({ ...created });
    } catch (e) {
      return fail(e.message);
    }
  },

  async getAuditLog(user, filters = {}) {
    await wait();
    try {
      let rows = adminStore.auditLog.map((l) => ({ ...l }));
      const { user: userName, action, from, to } = filters;
      if (userName && userName !== 'all') rows = rows.filter((r) => r.user === userName);
      if (action && action !== 'all') rows = rows.filter((r) => r.action === action);
      if (from) rows = rows.filter((r) => new Date(r.createdAt) >= new Date(from));
      if (to) rows = rows.filter((r) => new Date(r.createdAt) <= new Date(`${to}T23:59:59`));
      return ok(rows);
    } catch (e) {
      return fail(e.message);
    }
  },

  async getReports(user, { type = 'applications', from, to } = {}) {
    await wait();
    try {
      let rows;
      if (type === 'deficiencies') {
        rows = mockDeficiencies.map((d) => ({
          id: d.id,
          applicationId: d.applicationId,
          title: d.title,
          severity: d.severity,
          status: d.status,
          deadline: d.deadline,
        }));
      } else {
        rows = mockApplications.map((a) => ({
          id: a.id,
          collegeName: a.collegeName,
          state: a.state,
          course: a.course,
          intake: a.intake,
          status: a.status,
          submittedAt: a.submittedAt,
          deadline: a.deadline,
        }));
      }
      if (from) rows = rows.filter((r) => new Date(r.submittedAt || r.deadline) >= new Date(from));
      if (to) rows = rows.filter((r) => new Date(r.submittedAt || r.deadline) <= new Date(`${to}T23:59:59`));
      return ok(rows);
    } catch (e) {
      return fail(e.message);
    }
  },
};
