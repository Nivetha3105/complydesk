import { MAX_UPLOAD_MB } from '../constants';
import { collegeStore } from '../mock/collegeStore';
import {
  mapApplication,
  mapApplicationDetail,
  mapDeficiency,
  mapDocument,
  mapFinding,
  mapMockApplication,
  mapMockApplicationDetail,
  mapMockDeficiency,
  mapMockNotification,
  mapMockQuery,
  mapNotification,
  mapQuery,
} from './mappers';
import { apiRequest, apiResult, queryString, USE_MOCK } from './transport';

const wait = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));
const PAGE_SIZE = 10;

function ok(data) {
  return { ok: true, data };
}

function uploadValidationError(file) {
  if (!file) return 'Choose a file to upload.';
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!['pdf', 'png', 'jpg', 'jpeg'].includes(extension)) {
    return 'Unsupported file type. Choose a PDF, PNG, or JPG.';
  }
  if (file.size <= 0) return 'The selected file is empty.';
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return `Files must be no larger than ${MAX_UPLOAD_MB} MB.`;
  return '';
}

function paginate(items, page, pageSize) {
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    pagination: {
      page,
      page_size: pageSize,
      total: items.length,
      total_pages: Math.max(1, Math.ceil(items.length / pageSize)),
    },
  };
}

function mockListApplications(filters) {
  let items = collegeStore.listApplications().slice();
  const term = (filters.search || '').trim().toLowerCase();
  if (term) {
    items = items.filter((item) =>
      [item.id, item.collegeName, item.course, item.status].some((value) =>
        String(value || '').toLowerCase().includes(term)
      )
    );
  }
  if (filters.status && filters.status !== 'All') {
    items = items.filter((item) => item.status === filters.status);
  }
  const field = filters.sort || '-submittedAt';
  const descending = field.startsWith('-');
  const key = descending ? field.slice(1) : field;
  items.sort((left, right) => {
    if (key === 'id') {
      const order = String(left.id).localeCompare(String(right.id));
      return descending ? -order : order;
    }
    const a = new Date(left[key] || 0).getTime();
    const b = new Date(right[key] || 0).getTime();
    return (Number.isNaN(a) ? 0 : a) === (Number.isNaN(b) ? 0 : b)
      ? String(left.id).localeCompare(String(right.id))
      : (Number.isNaN(a) ? 0 : a) < (Number.isNaN(b) ? 0 : b)
        ? (descending ? 1 : -1)
        : (descending ? -1 : 1);
  });
  return items.map(mapMockApplication);
}

export const collegeApi = {
  async getApplications(filters = {}) {
    const page = Number(filters.page) || 1;
    const pageSize = Number(filters.page_size) || PAGE_SIZE;
    return apiResult(
      async () => {
        await wait();
        return ok(paginate(mockListApplications(filters), page, pageSize));
      },
      async () => {
        const response = await apiRequest(`/api/applications${queryString({
          ...filters,
          sort: filters.sort === 'submittedAt' ? 'submitted_at' : filters.sort === '-submittedAt' ? '-submitted_at' : filters.sort,
        })}`);
        return {
          items: (response.items || []).map(mapApplication),
          pagination: response.pagination,
        };
      }
    );
  },

  async getApplication(id) {
    return apiResult(
      async () => {
        await wait();
        return ok(mapMockApplicationDetail(collegeStore.getApplication(id)));
      },
      async () => mapApplicationDetail(await apiRequest(`/api/applications/${encodeURIComponent(id)}`))
    );
  },

  async getFindings(id) {
    return apiResult(
      async () => {
        await wait();
        return ok(collegeStore.getApplication(id).findings.map(mapFinding));
      },
      async () => {
        const response = await apiRequest(`/api/applications/${encodeURIComponent(id)}/findings`);
        return (response.items || []).map(mapFinding);
      }
    );
  },

  async validateApplication(id) {
    return apiResult(
      async () => {
        throw new Error('Document validation is not available in mock mode; no results were generated.');
      },
      async () => {
        const response = await apiRequest(`/api/applications/${encodeURIComponent(id)}/validate`, {
          method: 'POST',
          body: {},
        });
        return {
          application: mapApplication(response.application),
          findings: (response.findings || []).map(mapFinding),
          passed: Boolean(response.passed),
        };
      }
    );
  },

  async saveDraft(id, payload) {
    return apiResult(
      async () => {
        await wait();
        return ok(id ? collegeStore.updateDraft(id, payload) : collegeStore.createApplication(payload));
      },
      async () => {
        const body = {
          type: payload.type,
          academic_year: payload.academic_year,
          deadline_at: payload.deadline_at,
        };
        const response = id
          ? await apiRequest(`/api/applications/${encodeURIComponent(id)}`, { method: 'PATCH', body })
          : await apiRequest('/api/applications', { method: 'POST', body });
        return mapApplication(response.application);
      }
    );
  },

  async withdrawDraft(id) {
    return apiResult(
      async () => {
        await wait();
        return ok(collegeStore.withdrawDraft(id));
      },
      async () => apiRequest(`/api/applications/${encodeURIComponent(id)}`, { method: 'DELETE' })
    );
  },

  async submitApplication(id) {
    return apiResult(
      async () => {
        await wait();
        return ok(mapMockApplication(collegeStore.submitApplication(id)));
      },
      async () => mapApplication((await apiRequest(
        `/api/applications/${encodeURIComponent(id)}/submit`,
        { method: 'POST', body: {} }
      )).application)
    );
  },

  async uploadDocument(applicationId, documentType, file, deficiencyId) {
    const validationError = uploadValidationError(file);
    if (validationError) return { ok: false, error: validationError };
    return apiResult(
      async () => {
        await wait();
        return ok(collegeStore.uploadDocument(applicationId, documentType, file));
      },
      async () => {
        const body = new FormData();
        body.append('file', file);
        body.append('document_type', documentType);
        if (deficiencyId) body.append('deficiency_id', deficiencyId);
        return mapDocument((await apiRequest(`/api/applications/${encodeURIComponent(applicationId)}/documents`, {
          method: 'POST',
          body,
        })).document);
      }
    );
  },

  async getDeficiencies(filters = {}) {
    return apiResult(
      async () => {
        await wait();
        let items = collegeStore.listDeficiencies().slice();
        if (filters.status && filters.status !== 'All') items = items.filter((item) => item.status === filters.status);
        items.sort((a, b) => {
          const overdueA = new Date(a.deadline).getTime() < Date.now() && a.status !== 'Closed';
          const overdueB = new Date(b.deadline).getTime() < Date.now() && b.status !== 'Closed';
          return Number(overdueB) - Number(overdueA) || new Date(a.deadline) - new Date(b.deadline);
        });
        return ok(paginate(items.map(mapMockDeficiency), Number(filters.page) || 1, Number(filters.page_size) || PAGE_SIZE));
      },
      async () => {
        const response = await apiRequest(`/api/deficiencies${queryString({
          ...filters,
          sort: 'due_date',
        })}`);
        const items = (response.items || []).map(mapDeficiency);
        items.sort((a, b) => {
          const overdueA = new Date(a.deadline).getTime() < Date.now() && a.status !== 'Closed';
          const overdueB = new Date(b.deadline).getTime() < Date.now() && b.status !== 'Closed';
          return Number(overdueB) - Number(overdueA) || new Date(a.deadline) - new Date(b.deadline);
        });
        return { items, pagination: response.pagination };
      }
    );
  },

  async submitDeficiencyFix(deficiency, file, note) {
    const validationError = file ? uploadValidationError(file) : '';
    if (validationError) return { ok: false, error: validationError };
    return apiResult(
      async () => {
        await wait();
        const document = file
          ? collegeStore.uploadDocument(deficiency.applicationId, deficiency.documentName || 'Supporting Document', file)
          : null;
        return ok(collegeStore.submitDeficiencyFix(deficiency.id, document, note));
      },
      async () => {
        let documentId;
        if (file) {
          const uploaded = await collegeApi.uploadDocument(
            deficiency.applicationId,
            deficiency.documentName || 'Supporting Document',
            file,
            deficiency.id
          );
          if (!uploaded.ok) throw Object.assign(new Error(uploaded.error), { status: uploaded.status, code: uploaded.code });
          documentId = uploaded.data.id;
        }
        const response = await apiRequest(`/api/deficiencies/${encodeURIComponent(deficiency.id)}/submit-fix`, {
          method: 'POST',
          body: { document_id: documentId, resolution_note: note },
        });
        return mapDeficiency(response.deficiency);
      }
    );
  },

  async getQueries() {
    return apiResult(
      async () => {
        await wait();
        return ok(collegeStore.listQueries().map(mapMockQuery));
      },
      async () => {
        const response = await apiRequest(`/api/queries${queryString({ page: 1, page_size: 100 })}`);
        return (response.items || []).map(mapQuery);
      }
    );
  },

  async createQuery(applicationId, message, attachment) {
    return apiResult(
      async () => {
        await wait();
        return ok(mapMockQuery(collegeStore.createQuery(applicationId, message, attachment)));
      },
      async () => {
        if (attachment) throw new Error('Attachments are not supported by the backend query API yet.');
        return mapQuery((await apiRequest(`/api/applications/${encodeURIComponent(applicationId)}/queries`, {
          method: 'POST',
          body: { message },
        })).query);
      }
    );
  },

  async getNotifications(filters = {}) {
    return apiResult(
      async () => {
        await wait();
        let items = collegeStore.listNotifications().slice();
        if (filters.unreadOnly) items = items.filter((item) => !item.read);
        if (filters.type) items = items.filter((item) => item.type === filters.type);
        items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        return ok(paginate(items.map(mapMockNotification), Number(filters.page) || 1, Number(filters.page_size) || PAGE_SIZE));
      },
      async () => {
        const response = await apiRequest(`/api/notifications${queryString({
          page: filters.page || 1,
          page_size: filters.page_size || PAGE_SIZE,
          type: filters.type,
          unreadOnly: filters.unreadOnly ? 'true' : undefined,
        })}`);
        return { items: (response.items || []).map(mapNotification), pagination: response.pagination };
      }
    );
  },

  async markNotificationRead(id) {
    return apiResult(
      async () => {
        await wait(100);
        return ok(mapMockNotification(collegeStore.markNotificationRead(id)));
      },
      async () => {
        await apiRequest(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
        return { id, read: true };
      }
    );
  },

  async markAllNotificationsRead() {
    return apiResult(
      async () => {
        await wait(100);
        return ok(collegeStore.markAllNotificationsRead().map(mapMockNotification));
      },
      async () => {
        await apiRequest('/api/notifications/mark-all-read', { method: 'POST' });
        const response = await apiRequest(`/api/notifications${queryString({ page: 1, page_size: 100 })}`);
        return (response.items || []).map(mapNotification);
      }
    );
  },

  async downloadDocument(document) {
    if (USE_MOCK) {
      const file = document.file;
      if (!file) return { ok: false, error: 'This sample document has no downloadable file attached.' };
      return { ok: true, data: file };
    }
    return apiResult(
      () => null,
      async () => apiRequest(`/api/documents/${encodeURIComponent(document.id)}/download`, { responseType: 'blob' })
    );
  },

  validationAvailable: !USE_MOCK,
};
