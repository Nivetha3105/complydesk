const titleCase = (value) => (value ? value.charAt(0).toUpperCase() + value.slice(1).toLowerCase() : value);

export function mapUser(user) {
  if (!user) return null;
  return {
    ...user,
    institution: user.institution_name || user.institution || '',
    lastLogin: user.last_login || user.lastLogin || null,
  };
}

export function mapApplication(application) {
  if (!application) return null;
  return {
    ...application,
    collegeId: application.institution_id,
    collegeName: application.college_name,
    course: application.type,
    intake: application.academic_year,
    submittedAt: application.submitted_at,
    updatedAt: application.updated_at,
    deadline: application.deadline_at,
    reviewer: application.reviewer_name || application.reviewer_id || null,
    assignedTo: application.reviewer_name || application.reviewer_id || null,
    slaDueAt: application.deadline_at,
    risk: titleCase(application.risk),
  };
}

export function mapMockApplication(application) {
  if (!application) return null;
  return mapApplication({
    ...application,
    type: application.course,
    academic_year: application.academicYear || application.intake,
    submitted_at: application.submittedAt,
    updated_at: application.updatedAt,
    deadline_at: application.deadline,
    college_name: application.collegeName,
  });
}

export function mapMockApplicationDetail(application) {
  if (!application) return null;
  return { ...application, application: mapMockApplication(application) };
}

export function mapDeficiency(deficiency) {
  if (!deficiency) return null;
  return {
    ...deficiency,
    applicationId: deficiency.application_id,
    applicationRef: deficiency.application_id
      ? `${deficiency.application_id} · ${deficiency.college_name || ''}`.trim()
      : '',
    deadline: deficiency.due_date,
    description: deficiency.remarks || '',
    raisedBy: deficiency.raised_by_name || deficiency.raised_by_id || '',
  };
}

export function mapMockDeficiency(deficiency) {
  if (!deficiency) return null;
  return mapDeficiency({
    ...deficiency,
    application_id: deficiency.applicationId,
    due_date: deficiency.deadline,
    remarks: deficiency.description,
  });
}

export function mapDocument(document) {
  if (!document) return null;
  return {
    ...document,
    applicationId: document.application_id,
    documentType: document.document_type,
    fileName: document.file_name,
    fileUrl: document.file_url,
    uploadedAt: document.uploaded_at,
  };
}

export function mapFinding(finding) {
  if (!finding) return null;
  const extracted = finding.extracted_fields || finding.extractedFields || {};
  return {
    ...finding,
    applicationId: finding.application_id,
    documentId: finding.document_id,
    documentType: finding.document_type,
    confidence: finding.confidence_score,
    extractedFields: {
      name: extracted.name ?? null,
      date: extracted.date ?? null,
      signaturePresent: extracted.signature_present ?? extracted.signaturePresent ?? null,
    },
    matchedFields: finding.matched_fields || [],
    missingFields: finding.missing_fields || [],
    accepted: finding.reviewer_decision === 'accepted',
    overridden: finding.reviewer_decision === 'overridden',
    overrideReason: finding.override_reason || null,
    reviewedAt: finding.reviewed_at,
  };
}

export function mapFindingDecisionPayload(decision, reason) {
  return {
    decision,
    override_reason: decision === 'overridden' ? reason : undefined,
  };
}

export function mapDeficiencyPayload(payload) {
  return {
    title: payload.title,
    document_name: payload.documentName || payload.linkedDocument || 'Supporting Document',
    due_date: payload.due_date || payload.deadline,
    remarks: payload.remarks || payload.description || '',
    document_id: payload.document_id || payload.documentId || null,
  };
}

export function mapQueryPayload(message) {
  return { message };
}

export function mapReviewerNotePayload(note) {
  return { note };
}

export function mapRejectPayload(reason) {
  return { reason };
}

export function mapQuery(query) {
  if (!query) return null;
  return {
    ...query,
    applicationId: query.application_id,
    deficiencyId: query.deficiency_id,
    senderId: query.sender_id,
    senderName: query.sender_name,
    senderRole: query.sender_role,
    createdAt: query.created_at,
  };
}

export function mapMockQuery(query) {
  if (!query) return null;
  return mapQuery({
    ...query,
    application_id: query.applicationId,
    deficiency_id: query.deficiencyId,
    sender_id: query.senderId,
    sender_name: query.senderName,
    sender_role: query.senderRole,
    created_at: query.createdAt,
  });
}

export function mapNotification(notification) {
  if (!notification) return null;
  return {
    ...notification,
    body: notification.message,
    createdAt: notification.created_at,
    applicationId: notification.application_id,
    deficiencyId: notification.deficiency_id,
  };
}

export function mapMockNotification(notification) {
  if (!notification) return null;
  return mapNotification({
    ...notification,
    message: notification.body,
    created_at: notification.createdAt,
    application_id: notification.applicationId,
    deficiency_id: notification.deficiencyId,
  });
}

export function mapReviewerNote(note) {
  if (!note) return null;
  return {
    ...note,
    applicationId: note.application_id,
    reviewerId: note.reviewer_id,
    reviewerName: note.reviewer_name,
    createdAt: note.created_at,
    updatedAt: note.updated_at,
  };
}

export function mapAuditLog(entry) {
  if (!entry) return null;
  const actionLabels = {
    'application.approved': 'Approved application',
    'application.rejected': 'Rejected application',
    'query.created': 'Raised query',
    'document.uploaded': 'Uploaded document',
    'deficiency.created': 'Added deficiency',
    'alert_rule.updated': 'Changed alert rule',
    'auth.login': 'Logged in',
    'admin.reminder_sent': 'Sent reminder',
    'checklist_rule.updated': 'Updated checklist',
  };
  return {
    ...entry,
    user: entry.user_name || entry.user_id,
    role: entry.user_role,
    action: actionLabels[entry.action] || entry.action,
    target: entry.target_id,
    createdAt: entry.created_at,
  };
}

export function mapAuditActionFilter(action) {
  const actionCodes = {
    'Approved application': 'application.approved',
    'Rejected application': 'application.rejected',
    'Raised query': 'query.created',
    'Uploaded document': 'document.uploaded',
    'Added deficiency': 'deficiency.created',
    'Changed alert rule': 'alert_rule.updated',
    'Logged in': 'auth.login',
    'Sent reminder': 'admin.reminder_sent',
    'Updated checklist': 'checklist_rule.updated',
  };
  return actionCodes[action] || action;
}

export function mapInstitution(row) {
  if (!row) return null;
  return {
    ...row,
    id: row.institution_id,
    name: row.institution_name,
    risk: titleCase(row.risk_level),
    applicationsCount: row.applications_count,
    openDeficiencies: row.open_deficiencies,
    overdueDeficiencies: row.overdue_deficiencies,
    lastActivity: row.last_activity || null,
  };
}

export function mapAdminUser(user) {
  if (!user) return null;
  return {
    ...mapUser(user),
    status: user.is_active ? 'Active' : 'Inactive',
  };
}

export function mapAlertRule(rule) {
  if (!rule) return null;
  const channels = Array.isArray(rule.channels) ? rule.channels : [];
  const triggers = {
    deadline_upcoming: 'Deadline approaching',
    overdue: 'Overdue escalation',
    escalation: 'Status change',
  };
  return {
    ...rule,
    trigger: triggers[rule.trigger_type] || rule.trigger_type,
    offsetDays: rule.days_before_due,
    enabled: rule.is_active,
    channels: { inApp: channels.includes('in_app'), email: channels.includes('email') },
  };
}

export function mapAlertRulePayload(rule) {
  const triggers = {
    'Deadline approaching': 'deadline_upcoming',
    'Overdue escalation': 'overdue',
    'Status change': 'escalation',
  };
  const channels = Array.isArray(rule.channels)
    ? rule.channels
    : [rule.channels?.inApp && 'in_app', rule.channels?.email && 'email'].filter(Boolean);
  return {
    name: rule.name,
    trigger_type: rule.trigger_type || triggers[rule.trigger] || rule.trigger,
    days_before_due: rule.days_before_due ?? rule.offsetDays ?? null,
    channels,
    target_role: rule.target_role || 'college',
    is_active: rule.is_active ?? rule.enabled ?? true,
  };
}

export function mapChecklistRule(rule) {
  if (!rule) return null;
  return {
    ...rule,
    name: rule.document_type,
    applicationType: rule.application_type,
    mandatory: rule.is_required,
    requiredFields: rule.required_fields || [],
    validityDays: rule.validity_days,
  };
}

export function mapChecklistPayload(rule) {
  return {
    application_type: rule.application_type || rule.applicationType,
    document_type: rule.document_type || rule.name,
    is_required: rule.is_required ?? rule.mandatory ?? true,
    required_fields: rule.required_fields || rule.requiredFields || [],
    validity_days: rule.validity_days ?? rule.validityDays ?? null,
    is_active: rule.is_active ?? rule.enabled ?? true,
  };
}

export function mapChecklistUpdatePayload(rule) {
  return {
    is_required: rule.is_required ?? rule.mandatory ?? true,
    required_fields: rule.required_fields || rule.requiredFields || [],
    validity_days: rule.validity_days ?? rule.validityDays ?? null,
  };
}

export function mapAdminUserUpdatePayload(patch) {
  const payload = {};
  if (patch.name !== undefined) payload.name = patch.name;
  if (patch.role !== undefined) payload.role = patch.role;
  if (patch.phone !== undefined) payload.phone = patch.phone;
  if (patch.is_active !== undefined || patch.status !== undefined) {
    payload.is_active = patch.is_active ?? patch.status === 'Active';
  }
  return payload;
}

export function mapProfilePayload(patch) {
  return { name: patch.name, phone: patch.phone || '' };
}

export function mapPasswordPayload(passwords) {
  return { current_password: passwords.current, new_password: passwords.next };
}

export function mapProfile(user) {
  return mapUser(user);
}

export function mapNotificationPreferences(preferences = {}) {
  const types = preferences.types || {};
  return {
    inApp: Boolean(preferences.in_app),
    email: Boolean(preferences.email),
    deadlines: Boolean(types.Deadline),
    queries: Boolean(types.Query),
    status: Boolean(types.Status),
  };
}

export function mapNotificationPreferencesPayload(preferences) {
  return {
    in_app: Boolean(preferences.inApp ?? preferences.in_app),
    email: Boolean(preferences.email),
    types: {
      Deadline: Boolean(preferences.deadlines ?? preferences.types?.Deadline),
      Query: Boolean(preferences.queries ?? preferences.types?.Query),
      Status: Boolean(preferences.status ?? preferences.types?.Status),
    },
  };
}

export function mapApplicationDetail(detail, reviewerNotes = []) {
  const application = mapApplication(detail.application);
  const statusHistory = detail.status_history || [];
  return {
    ...application,
    application,
    deficiencies: (detail.deficiencies || []).map(mapDeficiency),
    documents: (detail.documents || []).map(mapDocument),
    findings: (detail.findings || []).map(mapFinding),
    queries: (detail.queries || []).map(mapQuery),
    reviewerNotes: reviewerNotes.map((note) => mapReviewerNote(note).note).join('\n'),
    activity: statusHistory.map((entry) => ({
      id: entry.id,
      at: entry.created_at,
      actor: entry.changed_by_name || entry.changed_by_id || 'System',
      action: 'Status changed',
      detail: [entry.from_status, entry.to_status].filter(Boolean).join(' → '),
    })),
  };
}

export function mapCollegeDashboard(applications, deficiencies, notifications) {
  const activeStatuses = new Set(['Submitted', 'AI Validation', 'Under Review', 'Query Raised']);
  const now = Date.now();
  const week = now + 7 * 24 * 60 * 60 * 1000;
  const dueApplications = applications
    .filter((application) => {
      const deadline = new Date(application.deadline).getTime();
      return Number.isFinite(deadline) && deadline >= now && deadline <= week;
    })
    .sort((left, right) => new Date(left.deadline) - new Date(right.deadline));
  return {
    stats: {
      activeApplications: applications.filter((application) => activeStatuses.has(application.status)).length,
      openDeficiencies: deficiencies.filter((deficiency) => deficiency.status === 'Open').length,
      dueThisWeek: dueApplications.length,
      approved: applications.filter((application) => application.status === 'Approved').length,
    },
    deadlines: dueApplications.slice(0, 5).map((application) => ({
      id: application.id,
      label: application.id,
      sub: application.collegeName,
      deadline: application.deadline,
    })),
    notifications: notifications.slice(0, 5),
  };
}

export function mapReviewerQueue(applications) {
  return applications.map((application) => {
    const mapped = mapApplication(application);
    return {
      ...mapped,
      priority: mapped.risk || 'Low',
      assignedTo: application.reviewer_id || null,
    };
  });
}

export function mapReviewerStats(applications, reviewerId) {
  const queue = mapReviewerQueue(applications);
  const assigned = queue.filter((application) => application.reviewer_id === reviewerId);
  const nextApplication = assigned[0] || queue.find((application) => !application.reviewer_id);
  return {
    assignedToMe: assigned.length,
    nearSlaBreach: 0,
    reviewedThisWeek: 0,
    averageReviewTimeDays: 0,
    nearSlaItems: [],
    reviewsPerDay: [],
    nextReview: nextApplication
      ? { id: nextApplication.id, collegeName: nextApplication.collegeName }
      : null,
  };
}

export function mapAdminDashboard(stats, institutions) {
  const statuses = stats.applications_by_status || {};
  const deficiencyStatuses = stats.deficiencies_by_status || {};
  const decided = (statuses.Approved || 0) + (statuses.Rejected || 0);
  const mappedInstitutions = institutions.map(mapInstitution);
  const heatmap = {};
  mappedInstitutions.forEach((institution) => {
    const state = institution.state;
    if (!heatmap[state]) heatmap[state] = { Low: 0, Medium: 0, High: 0 };
    if (heatmap[state][institution.risk] !== undefined) heatmap[state][institution.risk] += 1;
  });
  return {
    kpis: {
      totalApplications: stats.applications_total || 0,
      pendingReview: ['Submitted', 'AI Validation', 'Under Review', 'Query Raised']
        .reduce((sum, status) => sum + (statuses[status] || 0), 0),
      openDeficiencies: (deficiencyStatuses.Open || 0) + (deficiencyStatuses['Fix Submitted'] || 0),
      overdueDeficiencies: stats.overdue_deficiencies || 0,
      approvalRate: decided ? Math.round(((statuses.Approved || 0) / decided) * 100) : 0,
    },
    trend: [],
    statusDistribution: Object.entries(statuses).map(([status, count]) => ({ status, count })),
    deficiencyByCategory: [],
    heatmap,
    topOverdue: mappedInstitutions
      .slice()
      .sort((left, right) => right.overdueDeficiencies - left.overdueDeficiencies)
      .slice(0, 5),
  };
}

export function mapReportRow(row) {
  const mapped = Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase()), value])
  );
  return {
    ...mapped,
    id: row.application_id || row.deficiency_id || row.id,
    applicationId: row.application_id,
    collegeName: row.institution_name,
    course: row.type,
    submittedAt: row.submitted_at,
    deadline: row.deadline_at || row.due_date,
  };
}

export function mapPagedResponse(response, mapper) {
  return (response.items || []).map(mapper);
}