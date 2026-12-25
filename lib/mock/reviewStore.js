// In-memory mutable store for the mock backend. Mutations from reviewer
// actions (assign, accept/override findings, deficiencies, queries,
// approve/reject, notes) update this store so the UI reflects them and an
// activity timeline entry is recorded. A real backend will own this state.

import {
  APPLICATION_STATUS,
  DOCUMENT_CHECK_RESULT,
  DEFICIENCY_STATUS,
  REQUIRED_DOCUMENTS,
} from '../constants';
import {
  mockApplications,
  mockDeficiencies,
  mockAiFindings,
  mockColleges,
} from './data';

const store = {
  applications: mockApplications.map((a) => ({
    ...a,
    reviewerNotes: '',
    activity: [
      { id: `${a.id}-A0`, at: a.submittedAt, actor: 'System', action: 'Application created', detail: a.status },
    ],
    slaDueAt: new Date(new Date(a.deadline).getTime() - 5 * 86400000).toISOString(),
    documents: REQUIRED_DOCUMENTS.map((docType, i) => ({
      id: `${a.id}-DOC-${i + 1}`,
      documentType: docType,
      fileName: `${docType.replace(/\s+/g, '_').toLowerCase()}_scan.pdf`,
      pages: 3 + ((i * 2) % 5),
    })),
  })),
  findings: mockAiFindings.map((f) => ({
    ...f,
    accepted: false,
    overridden: false,
  })),
  deficiencies: mockDeficiencies.map((d) => ({ ...d })),
  queries: [],
  queue: mockApplications.map((a, i) => ({
    applicationId: a.id,
    assignedTo: a.reviewer,
    // mixed priorities: derive from risk + a rotating index for variety
    priority: (['High', 'Medium', 'Low'][i % 3]),
  })),
};

function findApplication(id) {
  const app = store.applications.find((a) => a.id === id);
  if (!app) throw new Error(`Application ${id} not found`);
  return app;
}

export function logActivity(app, actor, action, detail = '') {
  app.activity.push({
    id: `${app.id}-A${app.activity.length}`,
    at: new Date().toISOString(),
    actor,
    action,
    detail,
  });
}

export const reviewStore = {
  getApplication(id) {
    const app = findApplication(id);
    return {
      ...app,
      findings: store.findings.filter((f) => f.applicationId === id),
      deficiencies: store.deficiencies.filter((d) => d.applicationId === id),
    };
  },

  getQueue() {
    return store.queue.map((q) => {
      const app = store.applications.find((a) => a.id === q.applicationId);
      return { ...app, assignedTo: q.assignedTo, priority: q.priority };
    });
  },

  assignToMe(ids, reviewerName) {
    const updated = [];
    for (const id of ids) {
      const q = store.queue.find((x) => x.applicationId === id);
      if (q) {
        q.assignedTo = reviewerName;
        const app = findApplication(id);
        if (app.status === APPLICATION_STATUS.SUBMITTED) {
          app.status = APPLICATION_STATUS.UNDER_REVIEW;
        }
        logActivity(app, reviewerName, 'Assigned to reviewer', reviewerName);
        updated.push(id);
      }
    }
    return updated;
  },

  acceptFinding(findingId, reviewerName) {
    const f = store.findings.find((x) => x.id === findingId);
    if (!f) throw new Error('Finding not found');
    f.accepted = true;
    f.overridden = false;
    const app = findApplication(f.applicationId);
    logActivity(app, reviewerName, 'Accepted AI finding', `${f.documentType}: ${f.result}`);
    return { ...f };
  },

  overrideFinding(findingId, reason, newResult, reviewerName) {
    const f = store.findings.find((x) => x.id === findingId);
    if (!f) throw new Error('Finding not found');
    if (!reason || reason.trim().length < 10) throw new Error('A reason of at least 10 characters is required to override');
    f.accepted = false;
    f.overridden = true;
    f.result = newResult;
    f.overrideReason = reason.trim();
    const app = findApplication(f.applicationId);
    logActivity(app, reviewerName, 'Overrode AI finding', `${f.documentType} → ${newResult}`);
    return { ...f };
  },

  addDeficiency(applicationId, payload, reviewerName) {
    const app = findApplication(applicationId);
    const id = `DEF-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const record = {
      id,
      applicationId,
      applicationRef: `${app.id} · ${app.collegeName}`,
      collegeId: app.collegeId,
      title: payload.title,
      severity: payload.severity,
      status: DEFICIENCY_STATUS.OPEN,
      deadline: payload.deadline,
      description: payload.description,
      linkedDocument: payload.linkedDocument || null,
      raisedBy: reviewerName,
    };
    store.deficiencies.push(record);
    logActivity(app, reviewerName, 'Added deficiency', `${payload.title} (${payload.severity})`);
    return { ...record };
  },

  raiseQuery(applicationId, message, reviewerName) {
    const app = findApplication(applicationId);
    logActivity(app, reviewerName, 'Raised query', message.slice(0, 80));
    const query = {
      id: `QRY-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      applicationId,
      senderName: reviewerName,
      senderRole: 'reviewer',
      message,
      isResolved: false,
      createdAt: new Date().toISOString(),
    };
    store.queries.push(query);
    return query;
  },

  listQueries() {
    return store.queries;
  },

  saveNotes(applicationId, notes, reviewerName) {
    const app = findApplication(applicationId);
    app.reviewerNotes = notes;
    logActivity(app, reviewerName, 'Saved notes', '');
    return { ...app };
  },

  decide(applicationId, decision, reason, reviewerName) {
    const app = findApplication(applicationId);
    app.status = decision === 'approve' ? APPLICATION_STATUS.APPROVED : APPLICATION_STATUS.REJECTED;
    if (reason) app.decisionReason = reason;
    logActivity(app, reviewerName, decision === 'approve' ? 'Approved application' : 'Rejected application', reason || '');
    return { ...app };
  },

  getOpenDeficiencyCount(applicationId) {
    return store.deficiencies.filter(
      (d) => d.applicationId === applicationId && d.status !== DEFICIENCY_STATUS.CLOSED
    ).length;
  },

  getUnreviewedFindingCount(applicationId) {
    return store.findings.filter(
      (f) => f.applicationId === applicationId && !f.accepted && !f.overridden
    ).length;
  },
};
