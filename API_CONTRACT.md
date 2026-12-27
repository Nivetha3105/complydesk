# ComplyDesk API Contract

This reference documents the Flask routes currently registered under `/api`, based on `backend/app/routes/`, schemas, serializers, and shared response helpers. It describes the implemented backend, not the mock API. Endpoints not listed here do not currently exist.

## Local deployment and project references

Stage 7 adds a backend Docker image, a Docker Compose backend with an optional PostgreSQL profile, and GitHub Actions checks; these do not change the HTTP API contract. See the root [README](README.md) for exact Windows PowerShell setup commands, [architecture documentation](docs/architecture.md), [database schema](docs/database.md), [design decisions](docs/design-decisions.md), and the [desktop/mobile end-to-end checklist](docs/testing-checklist.md).

## Transport and responses

- Base path: `/api` (append to the backend origin).
- Authenticated requests: `Authorization: Bearer <JWT>`. Login and registration are public.
- Default development CORS origins: `http://localhost:3000`, `http://127.0.0.1:3000`, `http://localhost:5173`, and `http://127.0.0.1:5173`; configure `CORS_ORIGINS` to change them.
- JSON success responses use each endpoint's documented object directly; there is no universal `{ok, data}` wrapper. Document downloads return a file, and CSV reports return `text/csv`.
- JSON error response:

```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": "Validation failed",
  "details": {},
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": {}
  }
}
```

`details` may be `null`. Common statuses are `400` for invalid input or state, `401` for missing/invalid/expired authentication, `403` for forbidden access or inactive accounts, `404` for missing resources, `409` for duplicates, `413` for oversized uploads, and `500`/`503` for server or database failures. Validation errors use code `VALIDATION_ERROR`; error codes are endpoint-specific otherwise.

## Roles and pagination

The exact role values are `college`, `reviewer`, and `admin`. `role_required` enforces authorization on the backend; endpoint roles below are the allowed roles. College-owned application, deficiency, query, notification, and download data are scoped or ownership-checked by the backend where implemented.

Paginated list responses have this shape:

```json
{
  "items": [],
  "pagination": { "page": 1, "page_size": 20, "total": 0, "total_pages": 1 }
}
```

List endpoints accept `page` (default `1`) and `page_size` (default `20`, clamped to `1..100`). Exceptions: notifications and checklists default to `50`; audit logs default to `25`. `page` is clamped to at least `1`; invalid values fall back to defaults. Endpoints that return `items` without a `pagination` object are noted below.

Canonical values defined by the backend are application statuses `Draft`, `Submitted`, `AI Validation`, `Under Review`, `Query Raised`, `Approved`, `Rejected`; deficiency statuses `Open`, `Fix Submitted`, `Closed`, `Overdue`; and document-check results `Found`, `Missing`, `Mismatch`. Risk values are lowercase: `low`, `medium`, `high`.

## Health and authentication

| Method and URL | Roles | Request | Success |
| --- | --- | --- | --- |
| `GET /api/health` | Public | None | `{ "status": "ok", "database": "ok" }`; `503 DB_UNAVAILABLE` if the DB check fails. |
| `POST /api/auth/register` | Public | `{ "institution_name", "contact_person", "state", "email", "password", "phone?" }` | `201` `{ "token", "user" }`. Creates a college account and institution. |
| `POST /api/auth/login` | Public | `{ "email", "password" }` | `{ "token", "user" }`; `401 INVALID_CREDENTIALS`, `403 ACCOUNT_DISABLED`. |
| `GET /api/auth/me` | Any authenticated role | None | `{ "user": <user including notification_preferences> }`. |
| `POST /api/auth/forgot-password` | Public | `{ "email" }` | `{ "ok": true, "email" }`. This only validates/echoes the email; it does not send a reset email. |

## Profile

| Method and URL | Roles | Request | Success |
| --- | --- | --- | --- |
| `GET /api/profile` | Any authenticated role | None | User object including notification preferences. |
| `PATCH /api/profile` | Any authenticated role | `{ "name" (required), "phone?" }` | Updated user object including preferences. |
| `POST /api/profile/change-password` | Any authenticated role | `{ "current_password", "new_password" }` | `{ "ok": true }`. |
| `PUT /api/profile/notification-preferences` | Any authenticated role | `{ "in_app": boolean, "email": boolean, "types": { "Deadline": boolean, "Query": boolean, "Status": boolean } }` | Updated preferences object. |

## Applications

| Method and URL | Roles | Request and query | Success |
| --- | --- | --- | --- |
| `GET /api/applications` | All three roles | Optional `status`, `risk`, `state`, `academic_year`, `search`, `sort`, `page`, `page_size`. Sort fields: `id`, `created_at`, `submitted_at`, `deadline_at`, `status`, `risk`; prefix with `-` for descending. | Paginated `{items: [application], pagination}`. College users see only their institution/application records. |
| `POST /api/applications` | `college` | `{ "type", "academic_year?", "deadline_at?" }` | `201` `{ "application": <application> }`; created with status `Draft`. |
| `PATCH /api/applications/{app_id}` | `college` | Draft-only partial update: `{ "type?", "academic_year?", "deadline_at?" }` | `{ "application": <application> }`; non-Draft returns `400 DRAFT_ONLY`. |
| `DELETE /api/applications/{app_id}` | `college` | None | `{ "ok": true, "id": "..." }`; permanently withdraws an owned Draft only, including its stored uploads; non-Draft returns `400 DRAFT_ONLY`. |
| `POST /api/applications/{app_id}/submit` | `college` | `{ "reason?" }` | `{ "application", "history_entry" }`; transitions through the status machine. |
| `POST /api/applications/{app_id}/validate` | All three roles | Empty JSON object. College ownership is checked; reviewers cannot access Draft applications. | `{ "application", "findings": [...], "passed": boolean }`; runs or re-runs deterministic document rules and upserts findings. Submitted applications move to `AI Validation` through the status machine. Draft validation leaves status unchanged; submitting a Draft with saved findings advances through `Submitted` to `AI Validation`. Finalized applications return `400 APPLICATION_FINALIZED`. |
| `GET /api/applications/{app_id}/findings` | All three roles | None. College ownership is checked; reviewers cannot access Draft applications. | `{ "items": [finding] }`. |
| `GET /api/applications/{app_id}` | All three roles | None | `{ "application", "deficiencies": [], "documents": [], "findings": [], "queries": [], "status_history": [] }`. College ownership is checked. |
| `GET /api/applications/{app_id}/history` | All three roles | None | `{ "items": [status history entry] }`; college ownership is checked. |
| `GET /api/search?q={term}` | All three roles | `q` optional | `{ "applications": [...] }`, limited to 8. College results are scoped. |

Application objects use snake_case fields including `id`, `college_user_id`, `institution_id`, `college_name`, `state`, `type`, `academic_year`, `status`, `risk`, `ai_score`, `submitted_at`, `deadline_at`, `reviewer_id`, `deficiency_count`, `created_at`, and `updated_at`.

## Documents and uploads

Uploads use `multipart/form-data`, not JSON. Allowed extensions and maximum size are configured by the backend. The file field is named `file`.

| Method and URL | Roles | Form fields | Success |
| --- | --- | --- | --- |
| `POST /api/uploads` | All three roles | `application_id` (required), `document_type?`, `deficiency_id?`, `file` (required) | `201` `{ "document": <document> }`. |
| `POST /api/applications/{app_id}/documents` | All three roles | `document_type?`, `deficiency_id?`, `file` (required) | `201` `{ "document": <document> }`. College ownership is checked. |
| `GET /api/documents/{doc_id}/download` | All three roles | None | File attachment. College ownership is checked. |
| `GET /api/uploads/{doc_id}/download` | All three roles | Alias of the preceding download route. | File attachment. |

Document objects include `id`, `application_id`, `document_type`, `file_name`, `file_url`, `mime_type`, `size_bytes`, and `uploaded_at`. Finalized applications cannot receive uploads. Validation extracts selectable PDF text with `pdfplumber`; it attempts OCR for image-only PDFs or images only when `pytesseract` and its runtime dependencies are available. Otherwise the file receives a `Missing` result when no readable text is extracted.

## Deficiencies

| Method and URL | Roles | Request and query | Success |
| --- | --- | --- | --- |
| `GET /api/deficiencies` | All three roles | Optional `application_id`, `status`, `search`, `sort`, `page`, `page_size`. Sort fields: `due_date`, `created_at`, `status`, `id`; prefix with `-` for descending. | Paginated `{items: [deficiency], pagination}`. College results are scoped. |
| `POST /api/deficiencies/{def_id}/submit-fix` | `college` | `{ "document_id?", "resolution_note?" }`; at least one must be non-empty. | `{ "deficiency": <deficiency> }`; status becomes `Fix Submitted`. |
| `POST /api/deficiencies/{def_id}/close` | `reviewer`, `admin` | `{ "resolution_note?" }` | `{ "deficiency": <deficiency> }`; status becomes `Closed`. |

## Queries

| Method and URL | Roles | Request and query | Success |
| --- | --- | --- | --- |
| `GET /api/queries` | All three roles | Optional `application_id`, `is_resolved`, `page`, `page_size`. | Paginated `{items: [query], pagination}`; college results are scoped. |
| `GET /api/applications/{app_id}/queries` | All three roles | None | `{ "items": [query] }` in chronological order; college ownership is checked. |
| `POST /api/applications/{app_id}/queries` | All three roles | `{ "message", "deficiency_id?" }` | `201` `{ "query", "application_status" }`; college ownership is checked. |
| `PATCH /api/queries/{qry_id}/resolve` | `reviewer`, `admin` | None | `{ "query": <query> }`. |

Query objects contain `id`, `application_id`, `deficiency_id`, `sender_id`, `sender_name`, `sender_role`, `message`, `is_resolved`, and `created_at`. The current query API supports text only; attachments are not accepted.

The College query UI displays messages as application threads and posts replies through the application query route. File attachments are available in mock mode only; real-mode attachments are disabled because the backend query API accepts text only.

## Notifications

| Method and URL | Roles | Request and query | Success |
| --- | --- | --- | --- |
| `GET /api/notifications` | Any authenticated role | Optional `type`, `unreadOnly` (`true`, `1`, or `yes`), `search`, `sort`, `page`, `page_size`. | Paginated `{items: [notification], pagination}`; scoped to the caller. |
| `PATCH /api/notifications/{ntf_id}/read` | Any authenticated role | None | `{ "ok": true, "id": "..." }`; only the owner may mark it read. |
| `POST /api/notifications/mark-all-read` | Any authenticated role | None | `{ "ok": true }`; updates only the caller's notifications. |

Notification objects contain `id`, `type`, `title`, `message`, `read`, `target_type`, `application_id`, `deficiency_id`, and `created_at`.

## Reviewer workflow

| Method and URL | Roles | Request and query | Success |
| --- | --- | --- | --- |
| `GET /api/reviewer/queue` | `reviewer`, `admin` | Optional `status`, `risk`, `assigned_to_me` (`true`/`1`), `unassigned` (`true`/`1`), `search`, `sort`, `page`, `page_size`. Default statuses exclude Draft and finalized applications. | Paginated `{items: [application], pagination}`. |
| `POST /api/reviewer/applications/{app_id}/assign` | `reviewer`, `admin` | `{ "reviewer_id?" }`; omitted/null assigns to caller. | `{ "application": <application> }`; Submitted or AI Validation transitions to Under Review. |
| `POST /api/reviewer/findings/{finding_id}/decision` | `reviewer`, `admin` | `{ "decision": "accepted"|"overridden", "override_reason?" }`; override reason must be at least 10 characters when decision is `overridden`. | `{ "finding": <finding> }`. |
| `POST /api/reviewer/applications/{app_id}/deficiencies` | `reviewer`, `admin` | `{ "title", "document_name", "due_date", "remarks?", "document_id?" }` | `201` `{ "deficiency": <deficiency> }`; status starts `Open`. |
| `POST /api/reviewer/applications/{app_id}/query` | `reviewer`, `admin` | `{ "message", "deficiency_id?" }` | `201` `{ "query", "application" }`. |
| `POST /api/reviewer/applications/{app_id}/approve` | `reviewer`, `admin` | `{ "reason?" }` (empty JSON body is accepted) | `{ "application", "history_entry" }`. |
| `POST /api/reviewer/applications/{app_id}/reject` | `reviewer`, `admin` | `{ "reason" }` (required, minimum 3 characters in schema) | `{ "application", "history_entry" }`. |
| `GET /api/reviewer/applications/{app_id}/notes` | `reviewer`, `admin` | None | `{ "items": [reviewer note] }`. |
| `POST /api/reviewer/applications/{app_id}/notes` | `reviewer`, `admin` | `{ "note" }` | `201` `{ "note": <reviewer note> }`. |
| `PATCH /api/reviewer/notes/{note_id}` | `reviewer`, `admin` | `{ "note" }` | `{ "note": <reviewer note> }`; reviewers can update only their own notes. |

Finding objects contain `id`, `application_id`, `document_id`, `document_type`, `result`, `confidence_score`, `explanation`, `matched_fields`, `missing_fields`, `extracted_fields`, `reviewer_decision`, `override_reason`, `reviewed_by_id`, and `reviewed_at`. `result` is `Found`, `Missing`, or `Mismatch`. The rules in `backend/rules/document_rules.json` determine document completeness, name consistency, and date/validity checks; `passed` is true only when every applicable required-document finding is `Found`. `confidence_score` is a deterministic score based on available rule evidence, not a probability or an authenticity assessment. Explanations use a template unless `LLM_API_KEY` is configured; an optional OpenAI-compatible endpoint (`LLM_API_URL`, defaulting to the OpenAI chat-completions URL) receives only rule-result metadata and cannot alter the result or score. These are completeness and consistency checks and do not detect forged documents. Reviewer decisions and override reasons remain attached to persisted findings; changing a finding's result during re-validation clears its now-stale reviewer decision.

## Admin

| Method and URL | Roles | Request and query | Success |
| --- | --- | --- | --- |
| `GET /api/admin/stats` | `admin` | None | Aggregate counts: institution/application/deficiency totals, status counts, overdue deficiencies, active users/rules, and unread notifications. |
| `GET /api/admin/risk-heatmap` | `admin` | None | `{ "items": [...] }` grouped by state. |
| `GET /api/admin/compliance` | `admin` | Optional `state`, `risk_level`, `search`, `sort`, `page`, `page_size`. | `{ "items": [...], "pagination": {...} }`; rows include institution identity, risk, application/deficiency counts, and compliance score. |
| `GET /api/admin/institutions/{institution_id}` | `admin` | None | `{ "applications": [...], "deficiencies": [...], "timeline": [...] }`; returns the latest 10 applications, latest 10 deficiencies, and latest 8 status-history events for the college. |
| `POST /api/admin/reminders` | `admin` | `{ "message", "institution_id?", "institution_ids?", "application_id?", "deficiency_id?", "channels?": ["in_app"|"email"] }`; message is required (3-1000 chars), with one target selector (a deficiency may be paired with its `application_id`). Message placeholders `{college}`, `{deadline}`, and `{days_left}` are rendered per recipient. | `{ "sent_count", "recipient_ids", "email_skipped" }`; when SMTP is not configured, email is skipped and requested in-app notifications still send. Configured SMTP delivery failures return `502 EMAIL_DELIVERY_FAILED`. |
| `POST /api/admin/jobs/run` | `admin` | None | Scheduler job summary. |
| `GET /api/admin/alert-rules` | `admin` | `page`, `page_size` | Paginated `{items: [rule], pagination}`. |
| `POST /api/admin/alert-rules` | `admin` | `{ "name", "trigger_type", "days_before_due?", "channels?", "target_role?", "is_active?" }` | `201` `{ "rule": <rule> }`; duplicate name returns `409 RULE_EXISTS`. |
| `PATCH /api/admin/alert-rules/{rule_id}` | `admin` | Partial alert-rule fields as above. | `{ "rule": <rule> }`. |
| `DELETE /api/admin/alert-rules/{rule_id}` | `admin` | None | `{ "ok": true, "id": "..." }`. |
| `GET /api/admin/checklists` | `admin` | Optional `application_type`, `is_active`, `page`, `page_size` | Paginated `{items: [rule], pagination}`. |
| `POST /api/admin/checklists` | `admin` | `{ "application_type", "document_type", "is_required?", "required_fields?", "validity_days?", "is_active?" }` | `201` `{ "rule": <rule> }`; duplicate pair returns `409 RULE_EXISTS`. |
| `PATCH /api/admin/checklists/{rule_id}` | `admin` | Partial `{ "is_required?", "required_fields?", "validity_days?", "is_active?" }` | `{ "rule": <rule> }`. |
| `DELETE /api/admin/checklists/{rule_id}` | `admin` | None | `{ "ok": true, "id": "..." }`. |
| `GET /api/admin/users` | `admin` | Optional `role`, `is_active`, `search`, `page`, `page_size` | Paginated `{items: [user], pagination}`. |
| `PATCH /api/admin/users/{user_id}` | `admin` | Partial `{ "name?", "role?", "is_active?", "phone?" }` | `{ "user": <user> }`. |
| `GET /api/admin/audit-logs` | `admin` | Optional `action`, `user_role`, `target_type`, `target_id`, `search`, `page`, `page_size` | Paginated `{items: [audit log], pagination}`. |
| `GET /api/admin/reports` | `admin` | Optional `report_type` (`applications`, `deficiencies`, otherwise compliance), `format` (`json` or `csv`), `state` | JSON: `{ "report_type", "generated_at", "total_rows", "rows": [...] }`; CSV returns a downloadable `text/csv` file. |

Alert-rule fields are `id`, `name`, `trigger_type`, `days_before_due`, `channels`, `target_role`, `is_active`, `created_at`, and `updated_at`. Checklist fields are `id`, `application_type`, `document_type`, `is_required`, `required_fields`, `validity_days`, `is_active`, and timestamps. Admin user creation, test-alert, and date-range report filtering are not implemented. Optional SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_USE_TLS`, and `SMTP_FROM_ADDRESS`) are read from the backend environment or `backend/.env`; `backend/.env.example` contains no credentials. If SMTP is unset, email is skipped without discarding requested in-app reminders. Optional validation explanations use `LLM_API_KEY`, `LLM_MODEL`, and `LLM_API_URL`; without a key, explanations use a local template.

The Admin Reports page includes a browser print action and a print stylesheet that hides navigation and controls while printing the complete report, even though the on-screen preview is capped at 50 rows. The Compliance Monitor supports row selection and bulk reminders through `institution_ids`, editable per-recipient templates (`{college}`, `{deadline}`, `{days_left}`), in-app and email channels, and a college-details side drawer with applications, deficiencies, and recent status history. Reviewer application lists, search, details, history, notes, findings, query, deficiency, upload, and download routes exclude Draft applications; querying the queue explicitly with `status=Draft` returns no results. The reviewer dashboard selects the earliest queue item assigned to the current reviewer, falling back to the earliest unassigned queue item when none are assigned.

## Frontend compatibility audit

In real mode, all HTTP requests are made through `lib/api/transport.js`; `lib/api/mappers.js` converts Flask snake_case fields and paginated responses to the existing UI shape. Adapter methods continue to return `{ "ok": true, "data": ... }` or `{ "ok": false, "error", "status", "code" }` so pages do not consume backend response wrappers directly. A `401` clears the stored session and triggers logout; `403` is returned as a permission error without discarding a valid session. On refresh, the frontend validates a stored JWT with `GET /api/auth/me`. Notifications poll every 30 seconds only while the browser tab is visible.

The login page and authenticated shell expose quick/demo role controls only when `NEXT_PUBLIC_USE_MOCK=true`. In real mode they call `POST /api/auth/login` with the submitted credentials, store the returned JWT and backend role, and restore the session through `GET /api/auth/me` after refresh. The backend development CORS configuration includes `http://localhost:3000` and `http://127.0.0.1:3000`.

The College Stage 3 pages provide searchable, sortable, paginated applications (table on desktop and cards on mobile), application details with journey tracking and six tabs, deficiency cards ordered overdue-first with fix uploads, threaded query replies, and filtered notifications with mark-read actions. They use the application, deficiency, query, notification, upload, and download routes listed above. Draft withdrawal deletes only owned Draft applications. The five-step application wizard saves server drafts once the required course and intake fields are present, runs or re-runs real completeness and consistency checks in real mode, and displays persisted findings. In mock mode it states that backend validation is unavailable rather than fabricating findings. Query attachments are mock-only because the real query API is text-only. In mock mode, reviewer-raised queries are persisted in the shared in-memory store and appear in College threads and application details.

Dashboard data is composed in the API layer: the college dashboard uses applications, deficiencies, and notifications; the admin dashboard uses `/api/admin/stats` and `/api/admin/compliance`; reviewer assigned counts are derived from `/api/reviewer/queue`. The backend has no review-throughput or SLA aggregate, so those reviewer metrics and unsupported admin charts are not populated with mock values in real mode. The adapter can only call implemented backend routes; the compatibility gaps below remain explicit.

| Frontend feature or legacy assumed route | Real-mode adapter behavior / backend status |
| --- | --- |
| `POST /api/login` | Adapter calls `POST /api/auth/login`, stores the backend JWT and role, and does not issue a fake token. Quick demo buttons appear only when `NEXT_PUBLIC_USE_MOCK=true`. |
| `GET /api/dashboard` | No unified route. College dashboard is composed from real application, deficiency, and notification lists. Admin uses `/api/admin/stats` plus compliance rows. Reviewer assigned counts use `/api/reviewer/queue`; unsupported metrics remain empty/zero. |
| Applications, deficiencies, notifications | Exact list/detail routes are used; pagination is unwrapped and snake_case fields are mapped for existing UI consumers. |
| `GET /api/colleges` | No route. Adapter uses paginated `GET /api/admin/compliance` and maps institution fields. |
| `GET /api/ai-findings?applicationId=...` | No legacy route. With an application ID, the adapter reads findings from `GET /api/applications/{id}`; standalone retrieval is available at `GET /api/applications/{id}/findings`. The College wizard calls `POST /api/applications/{id}/validate` in real mode and displays persisted findings; mock mode explicitly reports that backend validation is unavailable and does not generate results. |
| `GET /api/users`, `GET /api/audit-log` | Adapters use `/api/admin/users` and `/api/admin/audit-logs`; backend pagination and snake_case fields are mapped. |
| Reviewer stats call | No reviewer aggregate endpoint. Assigned count is derived from the queue; SLA and throughput values are unavailable. |
| Reviewer queue | Uses `GET /api/reviewer/queue`; `assigned_to_me`, unassigned, status, risk, and search are sent to Flask, while state is applied to the returned page. Drafts are excluded server-side even when requested explicitly. “Start next review” requests the first item assigned to the reviewer, then requests the first unassigned item if none are assigned. |
| Reviewer bulk assign (`ids`) | No bulk route. Adapter sends one `POST /api/reviewer/applications/{app_id}/assign` request per selected application. |
| Reviewer application workspace | Reads `GET /api/applications/{id}` and reviewer notes from `GET /api/reviewer/applications/{id}/notes`; response fields are mapped. |
| Reviewer accept/override | Uses `POST /api/reviewer/findings/{id}/decision` with `decision` and optional `override_reason`. The backend schema does not accept a replacement result for an override. |
| Reviewer deficiency action | Uses `/api/reviewer/applications/{id}/deficiencies`; adapter maps the UI's document/deadline/remarks fields. The backend does not persist the UI severity field. |
| Reviewer query and notes | Uses `/api/reviewer/applications/{id}/query` and `/notes`; query attachments are unsupported. Notes are created as separate note records. |
| Admin dashboard and monitor | Uses `/api/admin/stats` and `/api/admin/compliance`; chart data absent from the backend is not fabricated. Compliance activity timestamps are unavailable and shown as such. |
| Admin reminder | Uses `POST /api/admin/reminders` with one `institution_id` or a bulk `institution_ids` list, message template, and selected channels. Email is skipped if SMTP is not configured, while requested in-app reminders are retained; mock mode records the selected channels without external delivery. |
| Alert test | No test-alert route; real mode returns an unsupported-operation error. Alert-rule CRUD uses `/api/admin/alert-rules`. The UI's Weekly digest trigger is unsupported by the backend. |
| Checklist calls | Uses `/api/admin/checklists` CRUD, mapping collection saves to per-rule create/update/delete requests. |
| Admin create user | No create-user endpoint; real mode returns an unsupported-operation error. Listing and patching use `/api/admin/users`. |
| Admin reports | Uses `/api/admin/reports?report_type=...&format=json`; selected dates are filtered client-side because the backend has no date parameters. |
| Account/profile and notification preferences | Uses `/api/profile` and `/api/profile/notification-preferences`; request/response field names are mapped. |
| Mark notification read / all read | Uses `PATCH /api/notifications/{id}/read` and `POST /api/notifications/mark-all-read`. |
| Global application search | Uses `GET /api/search?q=...` and maps `{ "applications": [...] }` to the UI's compact search entries. |
| AI validation (`POST /api/applications/{id}/validate`) | No route. The validation package is not currently wired to the API. |

## Stage 6: responsive and PWA behavior

- Mobile layouts use safe-area insets and dynamic viewport heights. Tables that need multiple columns switch to stacked cards below the medium breakpoint; dialogs and drawers become full-screen sheets on phone widths.
- The API transport and service worker cache only successful JSON `GET` responses from `/api/applications`, `/api/deficiencies`, and `/api/notifications` for read-only offline use. A random per-login cache scope isolates those responses; cache keys omit authorization headers. API errors, login requests/tokens, and writes are never cached.
- Logout clears all ComplyDesk caches. While offline, network-dependent actions (including submit, upload, approve, reject, and notification writes) are disabled and identify the need to reconnect. Uncached API reads return an explicit `503` offline response.
- The PWA manifest provides 192px, 512px, and maskable icons. Chromium's install prompt is supported; iPhone Safari displays the manual Share → Add to Home Screen instructions. Navigation falls back to the cached offline page or a self-contained offline response.
