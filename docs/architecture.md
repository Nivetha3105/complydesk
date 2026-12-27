# Architecture

## Components

```mermaid
flowchart LR
    Browser["Browser / Next.js UI"]
    ApiClient["lib/api client"]
    Flask["Flask API<br/>authentication, RBAC, validation"]
    Database[("SQLite or PostgreSQL")]
    Scheduler["APScheduler<br/>deadline and overdue jobs"]
    Rules["Document rules<br/>deterministic result"]
    Explainer["Optional LLM explainer<br/>text only"]
    Uploads[("Local upload storage")]

    Browser --> ApiClient
    ApiClient -->|"HTTP / JSON or multipart"| Flask
    Flask --> Database
    Flask --> Rules
    Rules -->|"result + facts"| Explainer
    Flask --> Uploads
    Scheduler -->|"read and update"| Database
    Scheduler -->|"notifications + audit events"| Database
```

The frontend selects mock or real behavior in the shared `lib/api` layer using `NEXT_PUBLIC_USE_MOCK`. The browser never connects directly to the database. In real mode, Flask is the authorization boundary: route handlers enforce roles and resource ownership even when the UI hides unavailable actions.

## Request and scheduled-job flow

```mermaid
sequenceDiagram
    actor User
    participant UI as Next.js UI
    participant Client as lib/api client
    participant API as Flask API
    participant DB as SQLite / PostgreSQL
    participant Job as APScheduler

    User->>UI: Submit an application action
    UI->>Client: Call shared API method
    Client->>API: HTTP request + JWT
    API->>API: Authenticate, authorize role and ownership
    API->>DB: Validate state and persist domain changes
    DB-->>API: Saved records
    API-->>Client: JSON success or structured error
    Client-->>UI: Result
    UI-->>User: Update screen and show feedback

    loop At configured intervals
        Job->>DB: Find overdue / upcoming deficiencies
        Job->>DB: Record idempotent alert and notification
    end
```

Application status changes pass through the canonical backend state machine and are recorded in `application_status_history` and `audit_log`. The rules engine decides document-check outcomes (`Found`, `Missing`, or `Mismatch`); any optional LLM receives those rule facts only to write an explanation. Without an LLM key, the API uses a template explanation.

## Runtime and persistence

- Local development can run Next.js and Flask separately, with SQLite and files under `backend/`.
- Docker Compose runs the Flask API and persistent named volumes; PostgreSQL is opt-in with the `postgres` profile.
- The Docker image installs Poppler and Tesseract for the optional extraction/OCR paths.
- The current APScheduler is in-process. The container uses one Gunicorn worker so one app instance does not start multiple copies of the scheduled jobs.

See [database.md](database.md) for the implemented schema and [../API_CONTRACT.md](../API_CONTRACT.md) for endpoint request/response details.
