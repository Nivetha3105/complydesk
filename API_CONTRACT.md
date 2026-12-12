# ComplyDesk API Contract

Demo prototype contract for the future Flask backend. While `NEXT_PUBLIC_USE_MOCK=true`,
all data is served by the in-memory mock layer (`lib/mock/`). When `NEXT_PUBLIC_USE_MOCK=false`,
the frontend calls `NEXT_PUBLIC_API_URL` with `Authorization: Bearer <jwt>` on every request.

**Error format (all endpoints):** non-2xx responses use

```json
{ "ok": false, "error": "Human-readable message" }
```

Success responses wrap payloads: `{ "ok": true, "data": ... }` (the mock layer does this; the
backend should return the payload directly with 2xx and the frontend treats it as `data`).

**Allowed roles:** `college`, `reviewer`, `admin`. The backend MUST enforce role permissions —
the frontend only hides UI.

---

## Shared status values

- Application status: `Draft`, `Submitted`, `AI Validation`, `Under Review`, `Query Raised`, `Approved`, `Rejected`
- Deficiency status: `Open`, `Fix Submitted`, `Closed`, `Overdue`
- Deficiency severity: `Low`, `Medium`, `High`, `Critical`
- AI document check result: `Found`, `Missing`, `Mismatch`
- Risk levels: `Low`, `Medium`, `High`
- Required documents: `Land Ownership Proof`, `Building Plan Approval`, `Fire Safety Certificate`, `Faculty List`, `Financial Statement`, `Affidavit`

---

## Auth (public)

### POST /api/login
Request: `{ "email": string, "password": string }`
Response: `{ "token": string, "user": { "name": string, "role": "college|reviewer|admin", "email": string } }`
Errors: 401 invalid credentials.
Roles: public.

### POST /api/register-college
Request: `{ "institution": string, "email": string, "password": string, "state": string, "contactPerson": string }`
Response: `{ "token": string, "user": { ... } }`
Roles: public.

### POST /api/forgot-password (UI only in demo)
Request: `{ "email": string }` → `202 Accepted`
Roles: public.

---

## College endpoints (Phase 1, kept as-is)

### GET /api/dashboard
Roles: college, reviewer, admin. Returns dashboard stats, deadlines, notifications, chart data.

### GET /api/applications
Roles: college. List of the college's applications with `id, collegeId, collegeName, state, course, intake, status, submittedAt, updatedAt, deadline, reviewer, risk`.

### GET /api/applications/:id
Roles: college, reviewer, admin. Single application, 404 if not found.

### GET /api/deficiencies
Roles: college, reviewer, admin.

### GET /api/notifications
Roles: any signed-in role.

### GET /api/colleges
Roles: admin, reviewer.

### GET /api/ai-findings?applicationId=APP-2026-0001
Roles: college, reviewer, admin. Optional `applicationId` filter.

### GET /api/users
Roles: admin.

### GET /api/audit-log
Roles: admin.

---

## Phase 2 — Reviewer endpoints

### GET /api/reviewer/stats
Roles: reviewer.
Response `data`:
```json
{
  "assignedToMe": 0,
  "nearSlaBreach": 0,
  "reviewedThisWeek": 0,
  "averageReviewTimeDays": 0,
  "nearSlaItems": [{ "id": "APP-...", "collegeName": "...", "slaDueAt": "ISO", "risk": "Low|Medium|High" }],
  "reviewsPerDay": [{ "day": "Mon", "reviews": 0 }],
  "nextReview": { "id": "APP-...", "collegeName": "..." } | null
}
```

### GET /api/reviewer/queue?search=&status=&state=&risk=&assignment=all|mine|unassigned
Roles: reviewer.
Response `data`: array of applications (same shape as `/api/applications` rows) plus
`assignedTo: string|null`, `priority: "High"|"Medium"|"Low"`, `slaDueAt: ISO`.

### POST /api/reviewer/assign
Roles: reviewer.
Request: `{ "ids": ["APP-...", ...] }`
Response: `{ "updated": ["APP-...", ...] }`
Effect: sets assignee to the caller; applications in `Submitted` move to `Under Review`.

### GET /api/reviewer/applications/:id
Roles: reviewer.
Response `data`: application + `documents: [{ id, documentType, fileName, pages }]`,
`findings: [{ id, documentType, result, confidence, explanation, extractedFields: { name, date, signaturePresent }, accepted, overridden, overrideReason? }]`,
`deficiencies: [...]`, `reviewerNotes: string`, `activity: [{ id, at, actor, action, detail }]`, `slaDueAt`.

### POST /api/reviewer/findings/:id/accept
Roles: reviewer. Response: updated finding (`accepted: true`).

### POST /api/reviewer/findings/:id/override
Roles: reviewer.
Request: `{ "reason": string (min 10 chars, required), "newResult": "Found|Missing|Mismatch" }`
Errors: 422 when `reason` is shorter than 10 characters.

### POST /api/reviewer/applications/:id/deficiencies
Roles: reviewer.
Request: `{ "title": string, "severity": "Low|Medium|High|Critical", "description": string, "linkedDocument": string|null, "deadline": "YYYY-MM-DD" }`
Response: created deficiency (status starts as `Open`).

### POST /api/reviewer/applications/:id/queries
Roles: reviewer.
Request: `{ "message": string, "attachment": string|null }`
Response: created query record.

### POST /api/reviewer/applications/:id/notes
Roles: reviewer.
Request: `{ "notes": string }` → updated application. Notes are private to reviewers.

### POST /api/reviewer/applications/:id/approve
Roles: reviewer. No body. Response: updated application with `status: "Approved"`.

### POST /api/reviewer/applications/:id/reject
Roles: reviewer.
Request: `{ "reason": string (min 10 chars, required) }`
Response: updated application with `status: "Rejected"`.

**Side effects (all mutation endpoints):** an activity-timeline entry is appended to the
application (`actor`, `action`, `detail`, `at`), and the college receives a notification.

---

## Phase 3 — Admin endpoints

### GET /api/admin/dashboard?range=7d|30d|90d|all
Roles: admin.
Response `data`:
```json
{
  "kpis": { "totalApplications": 0, "pendingReview": 0, "openDeficiencies": 0, "overdueDeficiencies": 0, "approvalRate": 0 },
  "trend": [{ "month": "Jan", "applications": 0 }],
  "statusDistribution": [{ "status": "Under Review", "count": 0 }],
  "deficiencyByCategory": [{ "category": "Fire Safety Certificate", "count": 0 }],
  "heatmap": { "<state>": { "Low": 0, "Medium": 0, "High": 0 } },
  "topOverdue": [{ "id": "CLG-01", "name": "...", "state": "...", "risk": "High", "openDeficiencies": 0, "overdueDeficiencies": 0 }]
}
```

### GET /api/admin/monitor?search=&state=&risk=
Roles: admin. Response `data`: colleges with `id, name, state, risk, openDeficiencies, overdueDeficiencies, lastActivity`, sorted by overdue count descending.

### POST /api/admin/colleges/:id/reminder
Roles: admin. No body. Sends a compliance reminder; writes an audit entry.

### GET /api/admin/alert-rules
Roles: admin. `data`: `[{ id, name, trigger, offsetDays, enabled, channels: { inApp, email } }]`.

### PUT /api/admin/alert-rules/:id  (POST /api/admin/alert-rules to create)
Roles: admin. Request: same shape as above. Errors: 422 when name < 3 chars.

### POST /api/admin/alert-rules/:id/test
Roles: admin. Fires a test alert; writes an audit entry.

### GET /api/admin/checklist / PUT /api/admin/checklist
Roles: admin. Items: `{ id, name, mandatory, applicationType, requiredFields: [string] }`.

### GET /api/admin/users
Roles: admin. `data`: `[{ id, name, email, role, status: "Active"|"Inactive", lastLogin }]`.

### POST /api/admin/users
Roles: admin. Request: `{ name, email, role }`. Errors: 409 duplicate email, 422 missing fields.

### PATCH /api/admin/users/:id
Roles: admin. Request: `{ "role": "college|reviewer|admin" }` and/or `{ "status": "Active"|"Inactive" }`.

### GET /api/admin/audit-log?user=&action=&from=&to=
Roles: admin. `data`: `[{ id, user, role, action, target, createdAt }]` (newest first). Date filters are `YYYY-MM-DD`.

### GET /api/admin/reports?type=applications|deficiencies&from=&to=
Roles: admin. `data`: array of flat rows for preview/CSV export.
