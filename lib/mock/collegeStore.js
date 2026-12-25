import { APPLICATION_STATUS, DEFICIENCY_STATUS, REQUIRED_DOCUMENTS } from '../constants';
import { mockApplications, mockDeficiencies, mockNotifications } from './data';
import { reviewStore } from './reviewStore';

const applications = mockApplications.map((application) => {
  const detail = reviewStore.getApplication(application.id);
  return {
    ...application,
    academicYear: application.intake,
    documents: detail.documents.map((document) => ({ ...document })),
    findings: [],
    deficiencies: detail.deficiencies.map((deficiency) => ({ ...deficiency })),
    queries: [],
    activity: detail.activity.map((entry) => ({ ...entry })),
  };
});

const deficiencies = mockDeficiencies.map((deficiency) => ({ ...deficiency }));
const notifications = mockNotifications.map((notification) => ({ ...notification }));
const queries = [];

function appOrThrow(id) {
  const application = applications.find((item) => item.id === id);
  if (!application) throw new Error('Application not found');
  return application;
}

function deficiencyOrThrow(id) {
  const deficiency = deficiencies.find((item) => item.id === id);
  if (!deficiency) throw new Error('Deficiency not found');
  return deficiency;
}

function logActivity(application, action, detail = '') {
  application.activity.push({
    id: `${application.id}-A${application.activity.length}`,
    at: new Date().toISOString(),
    actor: 'College user',
    action,
    detail,
  });
}

export const collegeStore = {
  listApplications() {
    return applications;
  },

  getApplication(id) {
    const application = appOrThrow(id);
    const reviewerQueries = reviewStore.listQueries().filter((query) => query.applicationId === id);
    return {
      ...application,
      queries: [...reviewerQueries, ...application.queries].sort(
        (left, right) => new Date(left.createdAt) - new Date(right.createdAt)
      ),
    };
  },

  createApplication(payload) {
    const id = `APP-2026-M${Date.now().toString(36).toUpperCase()}`;
    const application = {
      id,
      collegeName: payload.institutionName || 'Demo Institution',
      course: payload.type,
      intake: payload.academic_year,
      academicYear: payload.academic_year,
      status: APPLICATION_STATUS.DRAFT,
      submittedAt: null,
      updatedAt: new Date().toISOString(),
      deadline: payload.deadline_at || null,
      reviewer: null,
      risk: 'Low',
      documents: [],
      findings: [],
      deficiencies: [],
      queries: [],
      activity: [{
        id: `${id}-A0`,
        at: new Date().toISOString(),
        actor: 'College user',
        action: 'Draft created',
        detail: '',
      }],
    };
    applications.unshift(application);
    return application;
  },

  updateDraft(id, payload) {
    const application = appOrThrow(id);
    if (application.status !== APPLICATION_STATUS.DRAFT) throw new Error('Only draft applications can be edited.');
    if (payload.type !== undefined) application.course = payload.type;
    if (payload.academic_year !== undefined) {
      application.academicYear = payload.academic_year;
      application.intake = payload.academic_year;
    }
    if (payload.deadline_at !== undefined) application.deadline = payload.deadline_at;
    application.updatedAt = new Date().toISOString();
    logActivity(application, 'Draft updated');
    return application;
  },

  withdrawDraft(id) {
    const application = appOrThrow(id);
    if (application.status !== APPLICATION_STATUS.DRAFT) throw new Error('Only draft applications can be withdrawn.');
    applications.splice(applications.indexOf(application), 1);
    return { id };
  },

  submitApplication(id) {
    const application = appOrThrow(id);
    if (application.status !== APPLICATION_STATUS.DRAFT) throw new Error('Only draft applications can be submitted.');
    application.status = APPLICATION_STATUS.SUBMITTED;
    application.submittedAt = new Date().toISOString();
    application.updatedAt = application.submittedAt;
    logActivity(application, 'Application submitted');
    return application;
  },

  uploadDocument(applicationId, documentType, file) {
    const application = appOrThrow(applicationId);
    const document = {
      id: `${applicationId}-DOC-${Date.now()}`,
      applicationId,
      documentType: documentType || REQUIRED_DOCUMENTS[0],
      fileName: file.name,
      file,
      sizeBytes: file.size,
      mimeType: file.type,
      uploadedAt: new Date().toISOString(),
    };
    application.documents.push(document);
    application.updatedAt = new Date().toISOString();
    logActivity(application, 'Document uploaded', `${document.documentType}: ${document.fileName}`);
    return document;
  },

  listDeficiencies() {
    return deficiencies;
  },

  submitDeficiencyFix(id, document, note) {
    const deficiency = deficiencyOrThrow(id);
    if (deficiency.status === DEFICIENCY_STATUS.CLOSED) throw new Error('Closed deficiencies cannot receive fixes.');
    if (document) deficiency.linkedDocument = document.fileName;
    deficiency.resolutionNote = note || '';
    deficiency.status = DEFICIENCY_STATUS.FIX_SUBMITTED;
    const application = appOrThrow(deficiency.applicationId);
    const detailDeficiency = application.deficiencies.find((item) => item.id === id);
    if (detailDeficiency) {
      detailDeficiency.linkedDocument = deficiency.linkedDocument;
      detailDeficiency.resolutionNote = deficiency.resolutionNote;
      detailDeficiency.status = deficiency.status;
    }
    logActivity(application, 'Deficiency fix submitted', deficiency.title);
    return deficiency;
  },

  listQueries() {
    return [...reviewStore.listQueries(), ...queries];
  },

  createQuery(applicationId, message, attachment) {
    const application = appOrThrow(applicationId);
    const query = {
      id: `QRY-${Date.now()}`,
      applicationId,
      senderName: 'College user',
      senderRole: 'college',
      message,
      attachmentName: attachment ? attachment.name : null,
      attachmentFile: attachment || null,
      isResolved: false,
      createdAt: new Date().toISOString(),
    };
    queries.push(query);
    application.queries.push(query);
    logActivity(application, 'Replied to query', message.slice(0, 80));
    return query;
  },

  listNotifications() {
    return notifications;
  },

  markNotificationRead(id) {
    const notification = notifications.find((item) => item.id === id);
    if (!notification) throw new Error('Notification not found');
    notification.read = true;
    return notification;
  },

  markAllNotificationsRead() {
    notifications.forEach((notification) => {
      notification.read = true;
    });
    return notifications;
  },
};
