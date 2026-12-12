import {
  mockColleges,
  mockApplications,
  mockDeficiencies,
  mockAiFindings,
  mockNotifications,
  mockUsers,
  mockAuditLog,
  mockApplicationTrend,
  mockReviewerWorkload,
  mockDeficiencyByCategory,
} from './data';

const wait = (ms = 450) => new Promise((resolve) => setTimeout(resolve, ms));

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export const mockApi = {
  async login(email, password) {
    await wait(600);
    return { ok: true, user: { name: 'Demo User', role: 'college', email } };
  },
  async getDashboard(role) {
    await wait();
    return {
      ok: true,
      data: {
        stats: {
          activeApplications: mockApplications.filter(
            (a) => !['Approved', 'Rejected', 'Draft'].includes(a.status)
          ).length,
          openDeficiencies: mockDeficiencies.filter((d) => d.status === 'Open').length,
          dueThisWeek: mockApplications.filter((a) => {
            const days = (new Date(a.deadline) - new Date('2026-04-12')) / 86400000;
            return days >= 0 && days <= 7;
          }).length,
          approved: mockApplications.filter((a) => a.status === 'Approved').length,
        },
        deadlines: mockApplications.slice(0, 4).map((a) => ({
          id: a.id,
          label: a.id,
          sub: a.collegeName,
          deadline: a.deadline,
        })),
        notifications: clone(mockNotifications.slice(0, 5)),
        trend: clone(mockApplicationTrend),
        workload: clone(mockReviewerWorkload),
        statusDistribution: Object.entries(
          mockApplications.reduce((acc, a) => {
            acc[a.status] = (acc[a.status] || 0) + 1;
            return acc;
          }, {})
        ).map(([status, count]) => ({ status, count })),
        deficiencyByCategory: clone(mockDeficiencyByCategory),
        colleges: clone(mockColleges),
        applications: clone(mockApplications),
        deficiencies: clone(mockDeficiencies),
        topOverdue: clone(mockColleges.slice().sort((a, b) => b.overdueDeficiencies - a.overdueDeficiencies).slice(0, 5)),
      },
    };
  },
  async getApplications() {
    await wait();
    return { ok: true, data: clone(mockApplications) };
  },
  async getApplication(id) {
    await wait();
    const app = mockApplications.find((a) => a.id === id);
    if (!app) return { ok: false, error: 'Application not found' };
    return { ok: true, data: clone(app) };
  },
  async getDeficiencies() {
    await wait();
    return { ok: true, data: clone(mockDeficiencies) };
  },
  async getNotifications() {
    await wait();
    return { ok: true, data: clone(mockNotifications) };
  },
  async getColleges() {
    await wait();
    return { ok: true, data: clone(mockColleges) };
  },
  async getAiFindings(applicationId) {
    await wait();
    const findings = applicationId
      ? mockAiFindings.filter((f) => f.applicationId === applicationId)
      : mockAiFindings;
    return { ok: true, data: clone(findings) };
  },
  async getUsers() {
    await wait();
    return { ok: true, data: clone(mockUsers) };
  },
  async getAuditLog() {
    await wait();
    return { ok: true, data: clone(mockAuditLog) };
  },
};
