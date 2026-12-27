# Database schema

This ER diagram documents the SQLAlchemy models currently registered by the Flask application and their actual foreign-key relationships. SQLite is the local default; PostgreSQL is supported by the optional Docker Compose profile.

```mermaid
erDiagram
    INSTITUTIONS {
        string id PK
        string name UK
        string code UK
        string state
        string risk_level
    }
    USERS {
        string id PK
        string email UK
        string role
        string institution_id FK
        boolean is_active
    }
    APPLICATIONS {
        string id PK
        string institution_id FK
        string college_user_id FK
        string reviewer_id FK
        string type
        string status
        string risk
    }
    APPLICATION_STATUS_HISTORY {
        int id PK
        string application_id FK
        string changed_by_id FK
        string from_status
        string to_status
    }
    DOCUMENTS {
        string id PK
        string application_id FK
        string uploaded_by_id FK
        string document_type
        string stored_name
    }
    DOCUMENT_FINDINGS {
        string id PK
        string application_id FK
        string document_id FK
        string reviewed_by_id FK
        string result
    }
    DEFICIENCIES {
        string id PK
        string application_id FK
        string document_id FK
        string raised_by_id FK
        string status
        datetime due_date
    }
    QUERIES {
        string id PK
        string application_id FK
        string deficiency_id FK
        string sender_id FK
        string sender_role
    }
    REVIEWER_NOTES {
        string id PK
        string application_id FK
        string reviewer_id FK
    }
    NOTIFICATIONS {
        string id PK
        string user_id FK
        string application_id FK
        string deficiency_id FK
        boolean is_read
    }
    ALERT_RULES {
        string id PK
        string created_by_id FK
        string trigger_type
        string target_role
        boolean is_active
    }
    SENT_ALERTS {
        int id PK
        string alert_rule_id FK
        string deficiency_id FK
        string recipient_user_id FK
        string channel
    }
    CHECKLIST_RULES {
        string id PK
        string updated_by_id FK
        string application_type
        string document_type
        boolean is_required
    }
    AUDIT_LOG {
        int id PK
        string user_id FK
        string action
        string target_type
        string target_id
    }

    INSTITUTIONS ||--o{ USERS : has
    INSTITUTIONS ||--o{ APPLICATIONS : receives
    USERS ||--o{ APPLICATIONS : submits_as_college
    USERS o|--o{ APPLICATIONS : assigned_reviewer
    APPLICATIONS ||--o{ APPLICATION_STATUS_HISTORY : records
    USERS o|--o{ APPLICATION_STATUS_HISTORY : changes
    APPLICATIONS ||--o{ DOCUMENTS : contains
    USERS o|--o{ DOCUMENTS : uploads
    APPLICATIONS ||--o{ DOCUMENT_FINDINGS : checks
    DOCUMENTS o|--o{ DOCUMENT_FINDINGS : evaluated_as
    USERS o|--o{ DOCUMENT_FINDINGS : reviews
    APPLICATIONS ||--o{ DEFICIENCIES : has
    DOCUMENTS o|--o{ DEFICIENCIES : concerns
    USERS o|--o{ DEFICIENCIES : raises
    APPLICATIONS ||--o{ QUERIES : discusses
    DEFICIENCIES o|--o{ QUERIES : relates_to
    USERS ||--o{ QUERIES : sends
    APPLICATIONS ||--o{ REVIEWER_NOTES : has
    USERS o|--o{ REVIEWER_NOTES : writes
    USERS ||--o{ NOTIFICATIONS : receives
    APPLICATIONS o|--o{ NOTIFICATIONS : references
    DEFICIENCIES o|--o{ NOTIFICATIONS : references
    USERS o|--o{ ALERT_RULES : creates
    ALERT_RULES ||--o{ SENT_ALERTS : dispatches
    DEFICIENCIES ||--o{ SENT_ALERTS : triggers
    USERS ||--o{ SENT_ALERTS : receives
    USERS o|--o{ CHECKLIST_RULES : updates
    USERS o|--o{ AUDIT_LOG : acts
```

The database contains 14 application tables: `institutions`, `users`, `applications`, `application_status_history`, `documents`, `document_findings`, `deficiencies`, `queries`, `reviewer_notes`, `notifications`, `alert_rules`, `sent_alerts`, `checklist_rules`, and `audit_log`. `sent_alerts` has a unique constraint across `(alert_rule_id, deficiency_id, recipient_user_id)` to prevent duplicate alert delivery for the same rule, deficiency, and recipient.

The diagram reflects relational foreign keys, not every ORM convenience relationship. JSON fields (for example notification preferences, checklist fields, and alert channels) are stored on their owning rows rather than in separate tables.
