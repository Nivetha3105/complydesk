import { adminStore } from '../mock/adminStore';
import {
  mockColleges,
  mockApplications,
  mockDeficiencies,
  mockApplicationTrend,
  mockDeficiencyByCategory,
} from '../mock/data';
import {
  mapApplication,
  mapAdminDashboard,
  mapAdminUser,
  mapAdminUserUpdatePayload,
  mapAlertRule,
  mapAlertRulePayload,
  mapAuditActionFilter,
  mapAuditLog,
  mapChecklistPayload,
  mapChecklistRule,
  mapChecklistUpdatePayload,
  mapDeficiency,
  mapInstitution,
  mapPagedResponse,
  mapReportRow,
} from './mappers';
import { apiRequest, apiResult, queryString, USE_MOCK } from './transport';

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
  return items.filter((item) => new Date(item[field]).getTime() >= cutoff);
}

async function getChecklistRows() {
  const response = await apiRequest(`/api/admin/checklists${queryString({ page: 1, page_size: 100 })}`);
  return mapPagedResponse(response, mapChecklistRule);
}

export const adminApi = {
  async getAdminDashboard(user, range = 'all') {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => {
          const [stats, compliance] = await Promise.all([
            apiRequest('/api/admin/stats'),
            apiRequest(`/api/admin/compliance${queryString({ page: 1, page_size: 100 })}`),
          ]);
          return mapAdminDashboard(stats, compliance.items || []);
        }
      );
    }
    await wait();
    try {
      const apps = filterByRange(mockApplications, range, 'submittedAt');
      const defs = filterByRange(mockDeficiencies, range, 'deadline');
      const pending = apps.filter((item) =>
        ['Submitted', 'AI Validation', 'Under Review', 'Query Raised'].includes(item.status)
      ).length;
      const approved = apps.filter((item) => item.status === 'Approved').length;
      const decided = apps.filter((item) => ['Approved', 'Rejected'].includes(item.status)).length;
      const openDefs = defs.filter((item) => item.status === 'Open' || item.status === 'Overdue');
      const statusDistribution = Object.entries(
        apps.reduce((accumulator, item) => {
          accumulator[item.status] = (accumulator[item.status] || 0) + 1;
          return accumulator;
        }, {})
      ).map(([status, count]) => ({ status, count }));

      const heat = {};
      for (const college of mockColleges) {
        heat[college.state] = heat[college.state] || { Low: 0, Medium: 0, High: 0 };
        heat[college.state][college.risk] += 1;
      }

      const trend = range === 'all'
        ? mockApplicationTrend
        : mockApplicationTrend.slice(-Math.max(1, Math.round((RANGES[range] || 30) / 30)));

      return ok({
        kpis: {
          totalApplications: apps.length,
          pendingReview: pending,
          openDeficiencies: openDefs.length,
          overdueDeficiencies: defs.filter((item) => item.status === 'Overdue').length,
          approvalRate: decided ? Math.round((approved / decided) * 100) : 0,
        },
        trend: trend.map((item) => ({ ...item })),
        statusDistribution,
        deficiencyByCategory: mockDeficiencyByCategory.map((item) => ({ ...item })),
        heatmap: heat,
        topOverdue: mockColleges
          .slice()
          .sort((left, right) => right.overdueDeficiencies - left.overdueDeficiencies)
          .slice(0, 5)
          .map((college) => ({ ...college })),
      });
    } catch (error) {
      return fail(error.message);
    }
  },

  async getComplianceMonitor(user, filters = {}) {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => {
          const response = await apiRequest(`/api/admin/compliance${queryString({
            search: filters.search,
            state: filters.state === 'all' ? undefined : filters.state,
            risk_level: filters.risk === 'all' ? undefined : filters.risk?.toLowerCase(),
            page: 1,
            page_size: 100,
          })}`);
          return mapPagedResponse(response, mapInstitution);
        }
      );
    }
    await wait();
    try {
      let rows = mockColleges.map((college) => ({ ...college }));
      const { state, risk, search } = filters;
      if (state && state !== 'all') rows = rows.filter((row) => row.state === state);
      if (risk && risk !== 'all') rows = rows.filter((row) => row.risk === risk);
      if (search) {
        const term = search.toLowerCase();
        rows = rows.filter((row) => row.name.toLowerCase().includes(term) || row.state.toLowerCase().includes(term) || row.id.toLowerCase().includes(term));
      }
      rows.sort((left, right) => right.overdueDeficiencies - left.overdueDeficiencies);
      return ok(rows);
    } catch (error) {
      return fail(error.message);
    }
  },

  async getCollegeDetails(user, institutionId) {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => {
          const response = await apiRequest(
            `/api/admin/institutions/${encodeURIComponent(institutionId)}`
          );
          return {
            applications: (response.applications || []).map(mapApplication),
            deficiencies: (response.deficiencies || []).map(mapDeficiency),
            timeline: (response.timeline || []).map((event) => ({
              ...event,
              fromStatus: event.from_status,
              toStatus: event.to_status,
              changedByName: event.changed_by_name,
              createdAt: event.created_at,
            })),
          };
        }
      );
    }
    await wait();
    try {
      const applications = mockApplications
        .filter((application) => application.collegeId === institutionId)
        .sort((left, right) => new Date(right.updatedAt) - new Date(left.updatedAt));
      const deficiencies = mockDeficiencies
        .filter((deficiency) => deficiency.collegeId === institutionId)
        .sort((left, right) => new Date(right.deadline) - new Date(left.deadline));
      const timeline = applications
        .map((application) => ({
          id: application.id,
          application_id: application.id,
          toStatus: application.status,
          createdAt: application.updatedAt,
        }))
        .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
        .slice(0, 8);
      return ok({
        applications: applications.slice(0, 10),
        deficiencies: deficiencies.slice(0, 10),
        timeline,
      });
    } catch (error) {
      return fail(error.message);
    }
  },

  async sendReminder(
    user,
    collegeIds,
    message = 'Please review your outstanding compliance requirements.',
    channels = ['in_app']
  ) {
    const ids = Array.isArray(collegeIds) ? collegeIds : [collegeIds];
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => apiRequest('/api/admin/reminders', {
          method: 'POST',
          body: { institution_ids: ids, message, channels },
        })
      );
    }
    await wait(300);
    try {
      const currentActor = actor(user);
      const records = ids.map((collegeId) => {
        const college = mockColleges.find((item) => item.id === collegeId);
        const deficiency = mockDeficiencies
          .filter((item) => item.collegeId === collegeId && ['Open', 'Overdue'].includes(item.status))
          .sort((left, right) => new Date(left.deadline) - new Date(right.deadline))[0];
        const daysLeft = deficiency
          ? String(Math.floor((new Date(deficiency.deadline).getTime() - Date.now()) / 86400000))
          : 'N/A';
        const renderedMessage = message
          .split('{college}').join(college?.name || collegeId)
          .split('{deadline}').join(deficiency ? new Date(deficiency.deadline).toLocaleDateString('en-IN') : 'Not available')
          .split('{days_left}').join(daysLeft);
        return adminStore.addReminder(collegeId, currentActor.name, currentActor.role, renderedMessage, channels);
      });
      return ok({ sent_count: records.length, recipient_ids: records.map((record) => record.collegeId) });
    } catch (error) {
      return fail(error.message);
    }
  },

  async getAlertRules(user) {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => mapPagedResponse(
          await apiRequest(`/api/admin/alert-rules${queryString({ page: 1, page_size: 100 })}`),
          mapAlertRule
        )
      );
    }
    await wait();
    return ok(adminStore.alertRules.map((rule) => ({ ...rule, channels: { ...rule.channels } })));
  },

  async saveAlertRule(user, rule) {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => {
          const body = mapAlertRulePayload(rule);
          if (!['deadline_upcoming', 'overdue', 'escalation'].includes(body.trigger_type)) {
            throw new Error(`The backend does not support the "${rule.trigger}" alert trigger.`);
          }
          const path = rule.id
            ? `/api/admin/alert-rules/${encodeURIComponent(rule.id)}`
            : '/api/admin/alert-rules';
          await apiRequest(path, { method: rule.id ? 'PATCH' : 'POST', body });
          return mapPagedResponse(
            await apiRequest(`/api/admin/alert-rules${queryString({ page: 1, page_size: 100 })}`),
            mapAlertRule
          );
        }
      );
    }
    await wait(300);
    try {
      const currentActor = actor(user);
      const index = adminStore.alertRules.findIndex((item) => item.id === rule.id);
      if (index >= 0) {
        adminStore.alertRules[index] = { ...adminStore.alertRules[index], ...rule };
        adminStore.addAudit({ action: 'Updated alert rule', target: rule.id }, currentActor.name, currentActor.role);
      } else {
        const created = { id: `RULE-${String(adminStore.alertRules.length + 1).padStart(3, '0')}`, ...rule };
        adminStore.alertRules.push(created);
        adminStore.addAudit({ action: 'Created alert rule', target: created.id }, currentActor.name, currentActor.role);
      }
      return ok(adminStore.alertRules.map((item) => ({ ...item, channels: { ...item.channels } })));
    } catch (error) {
      return fail(error.message);
    }
  },

  async sendTestAlert(user, ruleId) {
    if (!USE_MOCK) return fail('The backend does not provide a test-alert endpoint.');
    await wait(250);
    try {
      const currentActor = actor(user);
      adminStore.addAudit({ action: 'Sent test alert', target: ruleId }, currentActor.name, currentActor.role);
      return ok({ sent: true });
    } catch (error) {
      return fail(error.message);
    }
  },

  async getChecklist(user) {
    if (!USE_MOCK) return apiResult(() => null, getChecklistRows);
    await wait();
    return ok(adminStore.checklist.map((item) => ({ ...item, requiredFields: [...item.requiredFields] })));
  },

  async saveChecklist(user, items) {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => {
          const existingResponse = await apiRequest(`/api/admin/checklists${queryString({ page: 1, page_size: 100 })}`);
          const existing = existingResponse.items || [];
          const existingIds = new Set(existing.map((item) => item.id));
          const requestedIds = new Set(items.map((item) => item.id));
          const operations = items.map((item) => {
            const isExisting = existingIds.has(item.id);
            return apiRequest(
              isExisting ? `/api/admin/checklists/${encodeURIComponent(item.id)}` : '/api/admin/checklists',
              {
                method: isExisting ? 'PATCH' : 'POST',
                body: isExisting ? mapChecklistUpdatePayload(item) : mapChecklistPayload(item),
              }
            );
          });
          existing
            .filter((item) => !requestedIds.has(item.id))
            .forEach((item) => operations.push(apiRequest(`/api/admin/checklists/${encodeURIComponent(item.id)}`, { method: 'DELETE' })));
          await Promise.all(operations);
          return getChecklistRows();
        }
      );
    }
    await wait(300);
    try {
      const currentActor = actor(user);
      adminStore.checklist = items.map((item) => ({ ...item, requiredFields: [...item.requiredFields] }));
      adminStore.addAudit({ action: 'Updated checklist', target: `${items.length} documents` }, currentActor.name, currentActor.role);
      return ok(adminStore.checklist.map((item) => ({ ...item, requiredFields: [...item.requiredFields] })));
    } catch (error) {
      return fail(error.message);
    }
  },

  async getUsers(user) {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => mapPagedResponse(
          await apiRequest(`/api/admin/users${queryString({ page: 1, page_size: 100 })}`),
          mapAdminUser
        )
      );
    }
    await wait();
    return ok(adminStore.users.map((item) => ({ ...item })));
  },

  async updateUser(user, userId, patch) {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => mapAdminUser((await apiRequest(`/api/admin/users/${encodeURIComponent(userId)}`, {
          method: 'PATCH',
          body: mapAdminUserUpdatePayload(patch),
        })).user)
      );
    }
    await wait(300);
    try {
      const currentActor = actor(user);
      const target = adminStore.users.find((item) => item.id === userId);
      if (!target) return fail('User not found');
      Object.assign(target, patch);
      adminStore.addAudit(
        { action: patch.role ? `Changed role to ${patch.role}` : patch.status ? `Set status ${patch.status}` : 'Updated user', target: userId },
        currentActor.name,
        currentActor.role
      );
      return ok({ ...target });
    } catch (error) {
      return fail(error.message);
    }
  },

  async createUser(user, payload) {
    if (!USE_MOCK) return fail('The backend does not provide an admin user-creation endpoint.');
    await wait(350);
    try {
      const currentActor = actor(user);
      if (!payload.name || !payload.email || !payload.role) return fail('Name, email and role are required');
      if (adminStore.users.some((item) => item.email === payload.email)) return fail('A user with this email already exists');
      const created = {
        id: `USR-${String(adminStore.users.length + 1).padStart(3, '0')}`,
        status: 'Active',
        lastLogin: null,
        ...payload,
      };
      adminStore.users.push(created);
      adminStore.addAudit({ action: 'Added user', target: created.id }, currentActor.name, currentActor.role);
      return ok({ ...created });
    } catch (error) {
      return fail(error.message);
    }
  },

  async getAuditLog(user, filters = {}) {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => {
          const action = filters.action && filters.action !== 'all' ? mapAuditActionFilter(filters.action) : undefined;
          let rows = mapPagedResponse(
            await apiRequest(`/api/admin/audit-logs${queryString({ action, page: 1, page_size: 100 })}`),
            mapAuditLog
          );
          if (filters.user && filters.user !== 'all') rows = rows.filter((row) => row.user === filters.user);
          if (filters.from) rows = rows.filter((row) => new Date(row.createdAt) >= new Date(filters.from));
          if (filters.to) rows = rows.filter((row) => new Date(row.createdAt) <= new Date(`${filters.to}T23:59:59`));
          return rows;
        }
      );
    }
    await wait();
    try {
      let rows = adminStore.auditLog.map((item) => ({ ...item }));
      const { user: userName, action, from, to } = filters;
      if (userName && userName !== 'all') rows = rows.filter((row) => row.user === userName);
      if (action && action !== 'all') rows = rows.filter((row) => row.action === action);
      if (from) rows = rows.filter((row) => new Date(row.createdAt) >= new Date(from));
      if (to) rows = rows.filter((row) => new Date(row.createdAt) <= new Date(`${to}T23:59:59`));
      return ok(rows);
    } catch (error) {
      return fail(error.message);
    }
  },

  async getReports(user, { type = 'applications', from, to } = {}) {
    if (!USE_MOCK) {
      return apiResult(
        () => null,
        async () => {
          const response = await apiRequest(`/api/admin/reports${queryString({ report_type: type, format: 'json' })}`);
          let rows = (response.rows || []).map(mapReportRow);
          if (from) rows = rows.filter((row) => new Date(row.submittedAt || row.deadline) >= new Date(from));
          if (to) rows = rows.filter((row) => new Date(row.submittedAt || row.deadline) <= new Date(`${to}T23:59:59`));
          return rows;
        }
      );
    }
    await wait();
    try {
      let rows;
      if (type === 'deficiencies') {
        rows = mockDeficiencies.map((item) => ({
          id: item.id,
          applicationId: item.applicationId,
          title: item.title,
          severity: item.severity,
          status: item.status,
          deadline: item.deadline,
        }));
      } else {
        rows = mockApplications.map((item) => ({
          id: item.id,
          collegeName: item.collegeName,
          state: item.state,
          course: item.course,
          intake: item.intake,
          status: item.status,
          submittedAt: item.submittedAt,
          deadline: item.deadline,
        }));
      }
      if (from) rows = rows.filter((row) => new Date(row.submittedAt || row.deadline) >= new Date(from));
      if (to) rows = rows.filter((row) => new Date(row.submittedAt || row.deadline) <= new Date(`${to}T23:59:59`));
      return ok(rows);
    } catch (error) {
      return fail(error.message);
    }
  },
};