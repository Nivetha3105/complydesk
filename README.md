# ComplyDesk — AICTE Approval Workflow (demo prototype)

All data is fictional. Frontend-only demo; a Flask backend will replace the mock layer later.

## Environment

- `NEXT_PUBLIC_USE_MOCK=true` — serve data from the built-in mock layer (default).
- `NEXT_PUBLIC_USE_MOCK=false` + `NEXT_PUBLIC_API_URL=https://...` — call the real backend, sending `Authorization: Bearer <jwt>` from localStorage `complydesk_token`.
