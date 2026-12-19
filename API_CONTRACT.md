# ComplyDesk API Contract

This reference documents the Flask routes currently registered under `/api`, based on `backend/app/routes/`, schemas, serializers, and shared response helpers. It describes the implemented backend, not the mock API. Endpoints not listed here do not currently exist.

## Transport and responses

- Base path: `/api` (append to the backend origin).
- Authenticated requests: `Authorization: Bearer <JWT>`. Login and registration are public.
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
| `POST /api/applications/{app_id}/submit` | `college` | `{ "reason?" }` | `{ "application", "history_entry" }`; transitions through the status machine. |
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

Document objects include `id`, `application_id`, `document_type`, `file_name`, `file_url`, `mime_type`, `size_bytes`, and `uploaded_at`. Finalized applications cannot receive uploads. Uploading a file does not run AI validation in the current backend.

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
| `GET /api/reviewer/queue` | `reviewer`, `admin` | Optional `status`, `risk`, `assigned_to_me` (`true`/`1`), `search`, `sort`, `page`, `page_size`. Default statuses exclude Draft and finalized applications. | Paginated `{items: [application], pagination}`. |
| `POST /api/reviewer/applications/{app_id}/assign` | `reviewer`, `admin` | `{ "reviewer_id?" }`; omitted/null assigns to caller. | `{ "application": <application> }`; Submitted or AI Validation transitions to Under Review. |
| `POST /api/reviewer/findings/{finding_id}/decision` | `reviewer`, `admin` | `{ "decision": "accepted"|"overridden", "override_reason?" }`; override reason must be at least 10 characters when decision is `overridden`. | `{ "finding": <finding> }`. |
| `POST /api/reviewer/applications/{app_id}/deficiencies` | `reviewer`, `admin` | `{ "title", "document_name", "due_date", "remarks?", "document_id?" }` | `201` `{ "deficiency": <deficiency> }`; status starts `Open`. |
| `POST /api/reviewer/applications/{app_id}/query` | `reviewer`, `admin` | `{ "message", "deficiency_id?" }` | `201` `{ "query", "application" }`. |
| `POST /api/reviewer/applications/{app_id}/approve` | `reviewer`, `admin` | `{ "reason?" }` (empty JSON body is accepted) | `{ "application", "history_entry" }`. |
| `POST /api/reviewer/applications/{app_id}/reject` | `reviewer`, `admin` | `{ "reason" }` (required, minimum 3 characters in schema) | `{ "application", "history_entry" }`. |
| `GET /api/reviewer/applications/{app_id}/notes` | `reviewer`, `admin` | None | `{ "items": [reviewer note] }`. |
| `POST /api/reviewer/applications/{app_id}/notes` | `reviewer`, `admin` | `{ "note" }` | `201` `{ "note": <reviewer note> }`. |
| `PATCH /api/reviewer/notes/{note_id}` | `reviewer`, `admin` | `{ "note" }` | `{ "note": <reviewer note> }`; reviewers can update only their own notes. |

Finding objects contain `id`, `application_id`, `document_id`, `document_type`, `result`, `confidence_score`, `explanation`, `matched_fields`, `missing_fields`, `reviewer_decision`, `override_reason`, `reviewed_by_id`, and `reviewed_at`. No endpoint currently creates AI findings or runs validation.

## Admin

| Method and URL | Roles | Request and query | Success |
| --- | --- | --- | --- |
| `GET /api/admin/stats` | `admin` | None | Aggregate counts: institution/application/deficiency totals, status counts, overdue deficiencies, active users/rules, and unread notifications. |
| `GET /api/admin/risk-heatmap` | `admin` | None | `{ "items": [...] }` grouped by state. |
| `GET /api/admin/compliance` | `admin` | Optional `state`, `risk_level`, `search`, `sort`, `page`, `page_size`. | `{ "items": [...], "pagination": {...} }`; rows include institution identity, risk, application/deficiency counts, and compliance score. |
| `POST /api/admin/reminders` | `admin` | `{ "message", "institution_id?", "application_id?", "deficiency_id?" }`; message is required (3-1000 chars). | `{ "sent_count", "recipient_ids" }`. |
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

Alert-rule fields are `id`, `name`, `trigger_type`, `days_before_due`, `channels`, `target_role`, `is_active`, `created_at`, and `updated_at`. Checklist fields are `id`, `application_type`, `document_type`, `is_required`, `required_fields`, `validity_days`, `is_active`, and timestamps. Admin user creation, test-alert, and date-range report filtering are not implemented.

## Frontend compatibility audit

The frontend API modules currently expose mock methods in `lib/api/client.js`, `reviewer.js`, `admin.js`, and `account.js`. A route marked “equivalent only” below is not a compatible endpoint without adapting the URL, method, parameters, payload, or response mapping.

| Frontend call or assumed route | Backend status |
| --- | --- |
| `POST /api/login` | No route. Equivalent: `POST /api/auth/login`. |
| `GET /api/dashboard` | No unified dashboard route. Admin counts are `GET /api/admin/stats`; reviewer dashboard stats are absent. |
| `GET /api/applications`, `GET /api/applications/{id}`, `GET /api/deficiencies`, `GET /api/notifications` | Routes exist; pagination and snake_case backend fields differ from mock shapes. |
| `GET /api/colleges` | No route. `GET /api/admin/compliance` returns paginated institution compliance rows, not the mock colleges shape. |
| `GET /api/ai-findings?applicationId=...` | No route. Findings are embedded only in `GET /api/applications/{id}`; no standalone findings endpoint exists. |
| `GET /api/users` | No route at this URL. Admin equivalent: `GET /api/admin/users` (paginated). |
| `GET /api/audit-log` | No route at this URL. Admin equivalent: `GET /api/admin/audit-logs` (filters and paginated response differ). |
| Reviewer stats call | No backend reviewer stats endpoint. |
| Reviewer queue | `GET /api/reviewer/queue` exists; supports `assigned_to_me`, not the mock `assignment`/`state` filters. Response is paginated. |
| Reviewer bulk assign (`ids`) | No bulk route. `POST /api/reviewer/applications/{app_id}/assign` assigns one application and accepts `reviewer_id`, not `ids`. |
| Reviewer application workspace route | No `/api/reviewer/applications/{id}` GET route. Use `GET /api/applications/{id}`; fields and response wrapper differ from the mock workspace. |
| Reviewer accept/override finding routes | No separate accept/override URLs. Use `POST /api/reviewer/findings/{id}/decision` with `decision` and optional `override_reason`. |
| Reviewer deficiency action | Route exists at `/api/reviewer/applications/{id}/deficiencies`; backend expects `document_name`, `due_date`, and backend field names. |
| Reviewer query action | Reviewer route is `/api/reviewer/applications/{id}/query` (singular). Shared `/api/applications/{id}/queries` also exists for all roles. Neither accepts attachments. |
| Reviewer notes | Routes exist, but the backend uses a note object and `{ "note" }`, not a notes string. |
| Admin dashboard, monitor | No routes at the mock URLs. Equivalents are `/api/admin/stats` and `/api/admin/compliance`; response and query shapes differ. |
| Admin reminder to a college | No `/api/admin/colleges/{id}/reminder`. Use `POST /api/admin/reminders` with a message and optional institution/application/deficiency identifier. |
| Alert test | No test-alert route. Alert-rule create/update/delete/list routes exist under `/api/admin/alert-rules`. |
| Checklist calls | No `/api/admin/checklist` route. CRUD exists under `/api/admin/checklists`, with different names and response shapes. |
| Admin create user | No create-user endpoint. Listing and patching exist under `/api/admin/users`. |
| Admin reports | `GET /api/admin/reports` exists; backend uses `report_type`, `format`, and `state`, with no `from`/`to` parameters. |
| Account/profile and notification preference calls | Backend equivalents exist under `/api/profile`; payload fields and preference naming differ in places. |
| Mark notification read / all read | Routes exist at `PATCH /api/notifications/{id}/read` and `POST /api/notifications/mark-all-read`. |
| Global application search | `GET /api/search?q=...` exists and returns `{ "applications": [...] }`, not the mock's simplified result list. |
| AI validation (`POST /api/applications/{id}/validate`) | No route. The validation package is not currently wired to the API. |
