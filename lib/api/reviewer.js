import { reviewStore } from '../mock/reviewStore';
import {
  mapApplication,
  mapApplicationDetail,
  mapDeficiency,
  mapDeficiencyPayload,
  mapFinding,
  mapFindingDecisionPayload,
  mapPagedResponse,
  mapQuery,
  mapQueryPayload,
  mapRejectPayload,
  mapReviewerNote,
  mapReviewerNotePayload,
  mapReviewerQueue,
  mapReviewerStats,
} from './mappers';
import { apiRequest, apiResult, queryString } from './transport';

const wait = (ms = 450) => new Promise((resolve) => setTimeout(resolve, ms));

function ok(data) {
  return { ok: true, data };
}

function fail(error) {
  return { ok: false, error };
}

function actorName(user) {
  return (user && user.name) || 'Reviewer';
}

export const reviewerApi = {
  async getReviewerStats(user) {
    if (process.env.NEXT_PUBLIC_USE_MOCK !== 'false') {
      await wait();
      try {
        const name = actorName(user);
        const queue = reviewStore.getQueue().filter((item) => item.status !== 'Draft');
        const mine = queue.filter((item) => item.assignedTo === name);
        const nextApplication = mine[0] || queue.find((item) => !item.assignedTo);
        const nearSla = mine
          .filter((item) => new Date(item.slaDueAt).getTime() - Date.now() < 3 * 86400000)
          .sort((left, right) => new Date(left.slaDueAt) - new Date(right.slaDueAt))
          .map((item) => ({ id: item.id, collegeName: item.collegeName, slaDueAt: item.slaDueAt, risk: item.risk }));
        const reviewsPerDay = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, index) => ({
          day,
          reviews: [4, 6, 3, 7, 5, 2, 1][index],
        }));
        return ok({
          assignedToMe: mine.length,
          nearSlaBreach: nearSla.length,
          reviewedThisWeek: 14,
          averageReviewTimeDays: 3,
          nearSlaItems: nearSla,
          reviewsPerDay,
          nextReview: nextApplication
            ? { id: nextApplication.id, collegeName: nextApplication.collegeName }
            : null,
        });
      } catch (error) {
        return fail(error.message);
      }
    }

    return apiResult(
      () => null,
      async () => {
        const assignedResponse = await apiRequest(`/api/reviewer/queue${queryString({
          assigned_to_me: true,
          page: 1,
          page_size: 1,
        })}`);
        const nextResponse = assignedResponse.items?.length
          ? assignedResponse
          : await apiRequest(`/api/reviewer/queue${queryString({
            unassigned: true,
            page: 1,
            page_size: 1,
          })}`);
        const stats = mapReviewerStats(nextResponse.items || [], user?.id);
        stats.assignedToMe = assignedResponse.pagination?.total || 0;
        return stats;
      }
    );
  },

  async getReviewQueue(user, filters = {}) {
    if (process.env.NEXT_PUBLIC_USE_MOCK !== 'false') {
      await wait();
      try {
        const name = actorName(user);
        let rows = reviewStore.getQueue().filter((row) => row.status !== 'Draft');
        const { status, state, risk, assignment, search } = filters;
        if (status && status !== 'all') rows = rows.filter((row) => row.status === status);
        if (state && state !== 'all') rows = rows.filter((row) => row.state === state);
        if (risk && risk !== 'all') rows = rows.filter((row) => row.risk === risk);
        if (assignment === 'mine') rows = rows.filter((row) => row.assignedTo === name);
        if (assignment === 'unassigned') rows = rows.filter((row) => !row.assignedTo);
        if (search) {
          const term = search.toLowerCase();
          rows = rows.filter((row) =>
            row.id.toLowerCase().includes(term) ||
            row.collegeName.toLowerCase().includes(term) ||
            (row.state || '').toLowerCase().includes(term)
          );
        }
        return ok(rows);
      } catch (error) {
        return fail(error.message);
      }
    }

    return apiResult(
      () => null,
      async () => {
        const response = await apiRequest(`/api/reviewer/queue${queryString({
          status: filters.status === 'all' ? undefined : filters.status,
          risk: filters.risk === 'all' ? undefined : filters.risk?.toLowerCase(),
          assigned_to_me: filters.assignment === 'mine' ? true : undefined,
          search: filters.search,
          page: 1,
          page_size: 100,
        })}`);
        let rows = mapReviewerQueue(response.items || []);
        if (filters.state && filters.state !== 'all') rows = rows.filter((row) => row.state === filters.state);
        if (filters.assignment === 'unassigned') rows = rows.filter((row) => !row.reviewer_id);
        return rows;
      }
    );
  },

  async assignToMe(user, ids) {
    if (process.env.NEXT_PUBLIC_USE_MOCK !== 'false') {
      await wait(300);
      try {
        return ok(reviewStore.assignToMe(ids, actorName(user)));
      } catch (error) {
        return fail(error.message);
      }
    }

    return apiResult(
      () => null,
      async () => {
        await Promise.all(ids.map((id) => apiRequest(`/api/reviewer/applications/${encodeURIComponent(id)}/assign`, {
          method: 'POST',
          body: {},
        })));
        return { updated: ids };
      }
    );
  },

  async getApplicationForReview(user, id) {
    if (process.env.NEXT_PUBLIC_USE_MOCK !== 'false') {
      await wait();
      try {
        return ok(reviewStore.getApplication(id));
      } catch (error) {
        return fail(error.message);
      }
    }

    return apiResult(
      () => null,
      async () => {
        const encodedId = encodeURIComponent(id);
        const [detail, notes] = await Promise.all([
          apiRequest(`/api/applications/${encodedId}`),
          apiRequest(`/api/reviewer/applications/${encodedId}/notes`),
        ]);
        return mapApplicationDetail(detail, notes.items || []);
      }
    );
  },

  async validateApplication(id) {
    return apiResult(
      async () => {
        throw new Error('Document validation is not available in mock mode.');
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

  async acceptFinding(user, findingId) {
    await wait(250);
    if (process.env.NEXT_PUBLIC_USE_MOCK !== 'false') {
      try {
        return ok(reviewStore.acceptFinding(findingId, actorName(user)));
      } catch (error) {
        return fail(error.message);
      }
    }
    return apiResult(
      () => null,
      async () => mapFinding((await apiRequest(
        `/api/reviewer/findings/${encodeURIComponent(findingId)}/decision`,
        { method: 'POST', body: mapFindingDecisionPayload('accepted') }
      )).finding)
    );
  },

  async overrideFinding(user, findingId, reason, newResult) {
    await wait(250);
    if (process.env.NEXT_PUBLIC_USE_MOCK !== 'false') {
      try {
        return ok(reviewStore.overrideFinding(findingId, reason, newResult, actorName(user)));
      } catch (error) {
        return fail(error.message);
      }
    }
    return apiResult(
      () => null,
      async () => mapFinding((await apiRequest(
        `/api/reviewer/findings/${encodeURIComponent(findingId)}/decision`,
        { method: 'POST', body: mapFindingDecisionPayload('overridden', reason) }
      )).finding)
    );
  },

  async addDeficiency(user, applicationId, payload) {
    await wait(350);
    if (process.env.NEXT_PUBLIC_USE_MOCK !== 'false') {
      try {
        return ok(reviewStore.addDeficiency(applicationId, payload, actorName(user)));
      } catch (error) {
        return fail(error.message);
      }
    }
    return apiResult(
      () => null,
      async () => mapDeficiency((await apiRequest(
        `/api/reviewer/applications/${encodeURIComponent(applicationId)}/deficiencies`,
        { method: 'POST', body: mapDeficiencyPayload(payload) }
      )).deficiency)
    );
  },

  async raiseQuery(user, applicationId, message) {
    await wait(300);
    if (process.env.NEXT_PUBLIC_USE_MOCK !== 'false') {
      try {
        return ok(reviewStore.raiseQuery(applicationId, message, actorName(user)));
      } catch (error) {
        return fail(error.message);
      }
    }
    return apiResult(
      () => null,
      async () => mapQuery((await apiRequest(
        `/api/reviewer/applications/${encodeURIComponent(applicationId)}/query`,
        { method: 'POST', body: mapQueryPayload(message) }
      )).query)
    );
  },

  async saveReviewerNotes(user, applicationId, notes) {
    await wait(250);
    if (process.env.NEXT_PUBLIC_USE_MOCK !== 'false') {
      try {
        return ok(reviewStore.saveNotes(applicationId, notes, actorName(user)));
      } catch (error) {
        return fail(error.message);
      }
    }
    return apiResult(
      () => null,
      async () => mapReviewerNote((await apiRequest(
        `/api/reviewer/applications/${encodeURIComponent(applicationId)}/notes`,
        { method: 'POST', body: mapReviewerNotePayload(notes) }
      )).note)
    );
  },

  async approveApplication(user, applicationId) {
    await wait(400);
    if (process.env.NEXT_PUBLIC_USE_MOCK !== 'false') {
      try {
        return ok(reviewStore.decide(applicationId, 'approve', '', actorName(user)));
      } catch (error) {
        return fail(error.message);
      }
    }
    return apiResult(
      () => null,
      async () => mapApplication((await apiRequest(
        `/api/reviewer/applications/${encodeURIComponent(applicationId)}/approve`,
        { method: 'POST', body: {} }
      )).application)
    );
  },

  async rejectApplication(user, applicationId, reason) {
    await wait(400);
    if (process.env.NEXT_PUBLIC_USE_MOCK !== 'false') {
      try {
        return ok(reviewStore.decide(applicationId, 'reject', reason, actorName(user)));
      } catch (error) {
        return fail(error.message);
      }
    }
    return apiResult(
      () => null,
      async () => mapApplication((await apiRequest(
        `/api/reviewer/applications/${encodeURIComponent(applicationId)}/reject`,
        { method: 'POST', body: mapRejectPayload(reason) }
      )).application)
    );
  },
};