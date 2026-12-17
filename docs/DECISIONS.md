# Design decisions and review notes

## Architecture

```
Browser ──► nginx (serves React build, proxies /api) ──► FastAPI ──► PostgreSQL
                                                            ├──► private resume folder (volume)
                                                            ├──► ReportLab (certificate PDFs)
                                                            └──► optional LLM API (AI bonus)
```

Inside FastAPI: **routers** (`app/api/v1`) handle HTTP and permissions, **schemas** validate input,
**services** hold reusable logic (file storage, audit, PDF, AI, IDs), and **models** map tables.
Routers stay thin, so most rules can be read and tested in one place.

**Why FastAPI:** request validation through Pydantic types, automatic OpenAPI/Swagger docs (a required
deliverable), dependency injection that makes role checks one line per route, and good performance.

**Why one origin (nginx proxy):** the auth cookie is httpOnly and `SameSite=Lax`. Serving the SPA and
API from one origin avoids third-party-cookie problems and keeps CORS strict.

## How statuses and relationships are represented

- `applications.status` is a PostgreSQL enum (`pending`, `shortlisted`, `rejected`, `selected`),
  default `pending`.
- Every change inserts a `status_history` row (old, new, who, when) and an `audit_logs` row.
- Remarks, certificates, the resume record and history all reference `applications.id` with
  `ON DELETE CASCADE`. Users are deactivated rather than deleted.

## How HR is kept out of Admin functions

`require_admin` is a FastAPI dependency on every Admin route (`/admin/users*`, `/admin/audit-logs`).
It loads the user **from the database** on every request and checks `role == admin`, otherwise **403**.
Tests call each Admin route as HR and expect 403. Hiding menu items in React is only for usability.

## Two HR users updating the same application at once

**Optimistic locking.** Each application has a `version` number. The UI sends the version it
loaded; the server runs one atomic statement:

```sql
UPDATE applications SET status = :new, version = version + 1
WHERE id = :id AND version = :loaded_version
RETURNING id;
```

If no row comes back, someone else changed it first, so the API returns **409 VERSION_CONFLICT**.
The UI then reloads the record and shows a message. Neither change is silently lost.
`test_concurrent_updates_only_one_wins` fires two requests in parallel and asserts one 200 and one 409.

Why not pessimistic locking (`SELECT … FOR UPDATE`): HR users view a page for minutes before clicking.
Holding row locks that long would block others. Conflicts are rare, so detecting them is cheaper.

## Why ReportLab for certificate PDFs

The first version rendered the HTML template to PDF with WeasyPrint. WeasyPrint needs the
GTK/Pango system libraries, which are hard to install on Windows; on a Windows laptop the import
failed with `cannot load library 'libgobject-2.0-0'`. ReportLab is pure Python and installs with
`pip` everywhere, so the PDF is now drawn with ReportLab. The HTML preview still uses the Jinja2
template, and both show the same fields and DEMO markings. Trade-off: the layout is defined twice
(HTML and ReportLab), so a change to one must be copied to the other.

## Uploads

See SECURITY.md. Summary: extension + content type + streaming size limit + magic bytes + a real
PDF parse, random filename, private folder, auth-only streaming endpoint, every access audited.

## Edge cases handled

- Duplicate pending application with the same email (case-insensitive) within 30 days → 409.
- Reference/certificate ID collision → DB unique constraint + retry (IDs use a 32-character
  alphabet without 0/O/1/I).
- Saved resume but failed DB insert → file is deleted.
- Setting the same status again → 400 `NO_CHANGE`.
- Certificate issue date in the future → 422.
- Admin deactivating or demoting themselves → 400.
- Deactivated user with a valid token → 401 on the next request.
- Phone numbers with spaces or dashes are normalised (`+91 98765-43210` → `+919876543210`).
- Duplicate skills are removed case-insensitively.
- Path traversal in uploaded file names (`../../etc/passwd.pdf`) is neutralised.

## Scaling if volume grew a lot

1. **Stateless API** behind a load balancer; run several Uvicorn/Gunicorn workers and instances.
   Rate-limit counters move to Redis.
2. **Resumes to object storage** (S3/GCS with server-side encryption); serve them through short-lived
   signed URLs after the permission check.
3. **Background jobs** (Celery/RQ/Arq) for PDF generation, AI summaries and virus scanning, so
   requests stay fast.
4. **Database:** the indexes on status, qualification, email and created_at already exist. Add a
   GIN/trigram index for search, or move search to Postgres full-text search or OpenSearch. Use
   keyset pagination instead of OFFSET for deep pages, and a read replica for analytics.
5. **Analytics:** cache the summary for ~30 s, or keep counter tables / materialised views
   refreshed on status change.
6. **Audit log:** partition `audit_logs` by month.

## Example small live change: add an "On Hold" status

1. Model: add `on_hold = "on_hold"` to `ApplicationStatus` in `app/models/__init__.py`.
2. Migration: `alembic revision -m "add on_hold status"` containing
   `op.execute("ALTER TYPE application_status ADD VALUE 'on_hold'")`, then `alembic upgrade head`.
3. Schemas pick up the enum automatically; analytics loops over the enum, so the count appears.
4. Frontend: add `"on_hold"` to the `Status` type in `src/api/types.ts`, and an entry in
   `STATUS_LABELS`, `STATUS_ORDER`, `STATUS_STYLES`, `STATUS_COLORS` in `src/lib/labels.ts`.
   Buttons, filters, badges and charts read from those maps.
5. Test: add a case in `tests/test_dashboard.py` for changing to `on_hold`.

## Limitations

- No candidate accounts (by design for the brief). Candidates track progress with reference ID + email.
- No email notifications.
- The local AI provider is keyword matching. It finds only skills on its list and does not
  understand context.
- Rate limiting is per-process memory; CSRF relies on SameSite cookies (see SECURITY.md).
