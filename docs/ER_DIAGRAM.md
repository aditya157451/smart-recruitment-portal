# Database design

PostgreSQL 16. Schema is created by the Alembic migration
`backend/alembic/versions/0001_initial_schema.py`, generated from the models in
`backend/app/models/__init__.py`.

## Entity-relationship diagram

```mermaid
erDiagram
    users ||--o{ status_history : "changed_by"
    users ||--o{ remarks : "author_id"
    users ||--o{ certificates : "issued_by"
    users |o--o{ audit_logs : "user_id (null = public/system)"
    applications ||--o| resumes : "has one"
    applications ||--o{ status_history : "has many"
    applications ||--o{ remarks : "has many"
    applications ||--o{ certificates : "has many"

    users {
        int id PK
        varchar full_name
        varchar email UK
        varchar password_hash "bcrypt"
        enum role "admin | hr"
        bool is_active
        timestamptz created_at
    }
    applications {
        int id PK
        varchar reference_id UK "DRS-2026-XXXXXX"
        varchar full_name
        varchar email "indexed"
        varchar phone
        enum qualification "indexed"
        varchar_array skills
        numeric experience_years "CHECK 0..60"
        text experience_summary
        enum status "pending | shortlisted | rejected | selected"
        int version "optimistic lock"
        timestamptz created_at "indexed"
        timestamptz updated_at
    }
    resumes {
        int id PK
        int application_id FK,UK "ON DELETE CASCADE"
        varchar stored_filename UK "random UUID.pdf"
        varchar original_filename
        bigint size_bytes
        varchar sha256
        timestamptz uploaded_at
    }
    status_history {
        int id PK
        int application_id FK "ON DELETE CASCADE"
        enum old_status
        enum new_status
        int changed_by FK
        timestamptz changed_at
    }
    remarks {
        int id PK
        int application_id FK "ON DELETE CASCADE"
        int author_id FK
        text body
        timestamptz created_at
    }
    certificates {
        int id PK
        varchar certificate_id UK "DEMO-CERT-2026-XXXXXX"
        int application_id FK "ON DELETE CASCADE"
        varchar recipient_name
        enum certificate_type "demo_* only"
        date issue_date
        int issued_by FK
        timestamptz created_at
    }
    audit_logs {
        bigint id PK
        int user_id FK "nullable"
        varchar action "indexed"
        varchar entity_type
        int entity_id
        jsonb details
        varchar ip_address
        timestamptz created_at "indexed"
    }
```

## Tables

| Table | Purpose | Key constraints |
| --- | --- | --- |
| `users` | HR and Admin accounts | `email` unique; `role` is the `user_role` enum |
| `applications` | One candidate submission | `reference_id` unique; `status` enum with default `pending`; `CHECK experience_years BETWEEN 0 AND 60`; indexes on `status`, `qualification`, `email`, `created_at` |
| `resumes` | Metadata for the stored PDF | one per application (`application_id` unique); random `stored_filename` unique; SHA-256 kept for integrity |
| `status_history` | Every status change, who and when | FKs to application and user |
| `remarks` | Internal HR notes | FKs to application and author; never exposed publicly |
| `certificates` | Demo certificates generated | `certificate_id` unique; type limited to demo enum values |
| `audit_logs` | Append-only trail of important actions | composite index `(entity_type, entity_id)`; `details` JSONB |

## Design notes

- **Statuses are a PostgreSQL enum**, so an invalid status cannot be stored even by a buggy
  client or a manual SQL update. Pydantic enforces the same set at the API.
- **Candidate data lives on `applications`** rather than in a separate `candidates` table, because
  the brief has no candidate accounts. The 30-day duplicate rule is enforced by email. A
  `candidates` table would be added if candidates later get logins.
- **Skills are a `varchar[]`**. Search uses `array_to_string(skills) ILIKE`. At larger scale this
  would move to a GIN index or a separate `skills` table.
- **`version` column** supports optimistic locking on status updates (see DECISIONS.md).
- **Cascades:** deleting an application removes its resume record, remarks, history and
  certificates. Users are never hard-deleted; they are deactivated so audit references stay valid.
