// Mutable in-memory store for admin features: alert rules, checklist items,
// users, audit log, reminders. Actions from admin pages mutate this store and
// append audit-log entries. A real backend will own this state.

import { mockUsers, mockAuditLog, mockColleges } from './data';
import { REQUIRED_DOCUMENTS } from '../constants';

function pad(n, w = 3) {
  return String(n).padStart(w, '0');
}

export const adminStore = {
  alertRules: [
    {
      id: 'RULE-001',
      name: 'Remind 7 days before deadline',
      trigger: 'Deadline approaching',
      offsetDays: 7,
      enabled: true,
      channels: { inApp: true, email: false },
    },
    {
      id: 'RULE-002',
      name: 'Escalate when overdue by 3 days',
      trigger: 'Overdue escalation',
      offsetDays: 3,
      enabled: true,
      channels: { inApp: true, email: true },
    },
    {
      id: 'RULE-003',
      name: 'Notify college on status change',
      trigger: 'Status change',
      offsetDays: null,
      enabled: false,
      channels: { inApp: true, email: true },
    },
    {
      id: 'RULE-004',
      name: 'Weekly compliance digest',
      trigger: 'Weekly digest',
      offsetDays: null,
      enabled: true,
      channels: { inApp: false, email: true },
    },
  ],

  checklist: REQUIRED_DOCUMENTS.map((doc, i) => ({
    id: `CHK-${pad(i + 1)}`,
    name: doc,
    mandatory: i < 4,
    applicationType: 'New Approval',
    requiredFields: i === 0 ? ['Owner name', 'Survey number', 'Area'] : ['Institution name', 'Issue date', 'Signature'],
  })),

  users: mockUsers.map((u) => ({ ...u })),

  auditLog: mockAuditLog.map((l) => ({ ...l })),

  remindersSent: [],

  addAudit(entry, actor, role) {
    this.auditLog.unshift({
      id: `LOG-${pad(this.auditLog.length + 1)}`,
      user: actor,
      role: role || 'admin',
      ...entry,
      createdAt: new Date().toISOString(),
    });
  },

  addReminder(collegeId, actor, role, message, channels = ['in_app']) {
    const college = mockColleges.find((c) => c.id === collegeId);
    const record = {
      id: `REM-${pad(this.remindersSent.length + 1)}`,
      collegeId,
      collegeName: college ? college.name : collegeId,
      message,
      channels: [...channels],
      sentBy: actor,
      sentAt: new Date().toISOString(),
    };
    this.remindersSent.push(record);
    this.addAudit({ action: 'Sent reminder', target: collegeId }, actor, role);
    return record;
  },
};
