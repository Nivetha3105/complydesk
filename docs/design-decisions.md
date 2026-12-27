# Design decisions

## Application status state machine

Backend status transitions are centralized in `transition_application_status`; handlers cannot skip validation and write an arbitrary next status. The statuses are `Draft`, `Submitted`, `AI Validation`, `Under Review`, `Query Raised`, `Approved`, and `Rejected`.

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Submitted
    Submitted --> AI_Validation
    Submitted --> Under_Review
    AI_Validation --> Under_Review
    AI_Validation --> Query_Raised
    Under_Review --> Query_Raised
    Under_Review --> Approved
    Under_Review --> Rejected
    Query_Raised --> Under_Review
    Query_Raised --> Approved
    Query_Raised --> Rejected
    Approved --> [*]
    Rejected --> [*]
```

`Approved` and `Rejected` are terminal. A rejection requires a reason. Every accepted transition records a status-history entry and audit event. Deficiency statuses are `Open`, `Fix Submitted`, `Closed`, and `Overdue`; the scheduler marks overdue open items and the workflow endpoints handle fix submission/resolution.

## Idempotent alerts

Scheduled deadline reminders and overdue escalations are recorded in `sent_alerts` before an in-app notification is created. The database unique constraint on `(alert_rule_id, deficiency_id, recipient_user_id)` is the final guard against duplicates, including concurrent scheduler runs. The current APScheduler runs in-process and is suitable only for one backend instance.

## Rules decide; AI explains

Configured deterministic checks decide whether a document result is `Found`, `Missing`, or `Mismatch`. An optional LLM receives the result and rule facts only and may write a human-readable explanation; it cannot change the result or confidence. When no LLM key is configured or the explanation service is unavailable, the application uses a rule-based template. The product does not claim to detect forgery, fraud, or authenticity.

## Backend RBAC

The Flask API is the security boundary. Authentication, role checks, and ownership checks must be enforced in backend routes/services on every protected request. Frontend guards and hidden controls are presentation only; they are not authorization.

## Mock/real API switch

All frontend calls go through `lib/api`. `NEXT_PUBLIC_USE_MOCK` selects fake in-memory/demo behavior or real HTTP API requests; unset defaults to mock, and `false` selects the Flask API. `NEXT_PUBLIC_API_URL` configures the backend origin. This keeps the UI usable without a backend while preserving a single API boundary, but mock features may exist without a corresponding endpoint. See [API_CONTRACT.md](../API_CONTRACT.md) for the real implemented surface.

## What to change at scale

- **PostgreSQL:** use a managed PostgreSQL deployment for concurrent production traffic, backups, and operational tooling. SQLite remains useful for local development.
- **Celery:** move deadline processing and email delivery into dedicated workers with a broker, retries, and scheduled task ownership rather than starting APScheduler in each web process.
- **Object storage:** store uploads in private S3-compatible object storage with short-lived authorized downloads, lifecycle policies, malware scanning, and encryption rather than local container volumes.
- **WebSockets:** publish application status, query, and notification changes over authenticated WebSockets (or a managed push service) instead of relying on polling.

Scaling also requires reviewing indexes/query plans, rate limits, audit retention, secret management, observability, and deployment security.
