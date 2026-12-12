import { reviewStore } from '../mock/reviewStore';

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
    await wait();
    try {
      const name = actorName(user);
      const queue = reviewStore.getQueue();
      const mine = queue.filter((q) => q.assignedTo === name);
      const now = Date.now();
      const nearSla = mine
        .filter((a) => new Date(a.slaDueAt).getTime() - now < 3 * 86400000)
        .sort((a, b) => new Date(a.slaDueAt) - new Date(b.slaDueAt))
        .map((a) => ({ id: a.id, collegeName: a.collegeName, slaDueAt: a.slaDueAt, risk: a.risk }));
      const reviewsPerDay = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, i) => ({
        day,
        reviews: [4, 6, 3, 7, 5, 2, 1][i],
      }));
      return ok({
        assignedToMe: mine.length,
        nearSlaBreach: nearSla.length,
        reviewedThisWeek: 14,
        averageReviewTimeDays: 3,
        nearSlaItems: nearSla,
        reviewsPerDay,
        nextReview: mine[0] ? { id: mine[0].id, collegeName: mine[0].collegeName } : null,
      });
    } catch (e) {
      return fail(e.message);
    }
  },

  async getReviewQueue(user, filters = {}) {
    await wait();
    try {
      const name = actorName(user);
      let rows = reviewStore.getQueue();
      const { status, state, risk, assignment, search } = filters;
      if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
      if (state && state !== 'all') rows = rows.filter((r) => r.state === state);
      if (risk && risk !== 'all') rows = rows.filter((r) => r.risk === risk);
      if (assignment === 'mine') rows = rows.filter((r) => r.assignedTo === name);
      if (assignment === 'unassigned') rows = rows.filter((r) => !r.assignedTo);
      if (search) {
        const s = search.toLowerCase();
        rows = rows.filter(
          (r) =>
            r.id.toLowerCase().includes(s) ||
            r.collegeName.toLowerCase().includes(s) ||
            (r.state || '').toLowerCase().includes(s)
        );
      }
      return ok(rows);
    } catch (e) {
      return fail(e.message);
    }
  },

  async assignToMe(user, ids) {
    await wait(300);
    try {
      const updated = reviewStore.assignToMe(ids, actorName(user));
      return ok({ updated });
    } catch (e) {
      return fail(e.message);
    }
  },

  async getApplicationForReview(user, id) {
    await wait();
    try {
      return ok(reviewStore.getApplication(id));
    } catch (e) {
      return fail(e.message);
    }
  },

  async acceptFinding(user, findingId) {
    await wait(250);
    try {
      return ok(reviewStore.acceptFinding(findingId, actorName(user)));
    } catch (e) {
      return fail(e.message);
    }
  },

  async overrideFinding(user, findingId, reason, newResult) {
    await wait(250);
    try {
      return ok(reviewStore.overrideFinding(findingId, reason, newResult, actorName(user)));
    } catch (e) {
      return fail(e.message);
    }
  },

  async addDeficiency(user, applicationId, payload) {
    await wait(350);
    try {
      return ok(reviewStore.addDeficiency(applicationId, payload, actorName(user)));
    } catch (e) {
      return fail(e.message);
    }
  },

  async raiseQuery(user, applicationId, message) {
    await wait(300);
    try {
      return ok(reviewStore.raiseQuery(applicationId, message, actorName(user)));
    } catch (e) {
      return fail(e.message);
    }
  },

  async saveReviewerNotes(user, applicationId, notes) {
    await wait(250);
    try {
      return ok(reviewStore.saveNotes(applicationId, notes, actorName(user)));
    } catch (e) {
      return fail(e.message);
    }
  },

  async approveApplication(user, applicationId) {
    await wait(400);
    try {
      return ok(reviewStore.decide(applicationId, 'approve', '', actorName(user)));
    } catch (e) {
      return fail(e.message);
    }
  },

  async rejectApplication(user, applicationId, reason) {
    await wait(400);
    try {
      return ok(reviewStore.decide(applicationId, 'reject', reason, actorName(user)));
    } catch (e) {
      return fail(e.message);
    }
  },
};
