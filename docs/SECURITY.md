# Security note

## Authentication

- HR/Admin passwords are stored as **bcrypt** hashes (cost 12). Plain passwords are never stored or logged.
- `POST /api/v1/auth/login` returns a signed **JWT** (HS256, 60-minute expiry, secret from `JWT_SECRET`).
- The browser receives it as an **httpOnly, SameSite=Lax** cookie (`Secure` when `COOKIE_SECURE=true`).
  JavaScript cannot read it, so an XSS bug cannot steal the session. API clients can use
  `Authorization: Bearer <token>` instead.
- Wrong email and wrong password return the same message, and bcrypt runs either way, so
  timing does not reveal which emails exist.
- Login is **rate-limited** (10 attempts per minute per IP by default). Failed logins are audited.
- Deactivated accounts cannot sign in, and their existing tokens stop working on the next request,
  because each request reloads the user from the database.

## Authorisation (role-based access)

- Two roles: `admin` and `hr`. Every protected route declares a dependency:
  `require_staff` (HR or Admin) or `require_admin` (Admin only), in `app/core/deps.py`.
- The **role is read from the database, not from the token**. A forged or stale role claim has no
  effect (tested in `test_role_claim_in_token_is_not_trusted`).
- Admin-only functions: user management and the audit log. HR calling them gets **403**
  (tested for every Admin route).
- The React app hides Admin menu items from HR and guards routes, but that is only for usability.
  The API is the security boundary.
- An admin cannot deactivate or demote their own account (avoids locking everyone out).

## Upload validation (`app/services/storage.py`)

Every check runs on the server. The browser's `accept=".pdf"` and size check are a convenience only.

1. Extension must be `.pdf`.
2. Declared content type must be `application/pdf`.
3. Size limit (5 MB by default). The file is read in 64 KB chunks and rejected as soon as it passes
   the limit (**413**). nginx also caps request bodies at 6 MB.
4. Content must start with the PDF magic bytes `%PDF-` (**415** otherwise). This catches renamed files.
5. The file must open as a real PDF with at least one page (catches corrupted or fake PDFs).
6. The original filename is reduced to its base name (no `../`) and stored only as metadata.
   On disk the file gets a random UUID name, permissions `0600`, in `UPLOAD_DIR` outside any public folder.
7. If the database insert fails, the saved file is deleted so no orphan files are left.

## Resume access

- No static URL exists for resumes. `GET /admin/applications/{id}/resume` checks the session and role,
  resolves the path with a traversal guard, and streams the file with `Cache-Control: no-store`
  and `X-Content-Type-Options: nosniff`.
- The response filename is generated (`<reference>_resume.pdf`), so a candidate-supplied filename
  never reaches a header.
- Every resume view is written to the audit log.

## Data protection

- Candidates have no accounts. Status lookup requires **both** reference ID and email, and returns
  the same 404 for either mismatch, so reference IDs cannot be probed. It is rate-limited.
- Reference IDs are random (cryptographic RNG), not sequential, so they cannot be guessed.
- API responses never include password hashes, internal file names or file paths.
- Internal remarks are only returned to staff endpoints.
- Input is validated with Pydantic on every endpoint (lengths, formats, enums, ranges).
  SQLAlchemy uses bound parameters, so there is no SQL built from strings.
- React escapes output by default. The certificate template uses Jinja2 autoescaping
  (tested with a name containing `'`).
- CORS only allows the configured frontend origins. In Docker the frontend and API share one origin
  through nginx.
- Security headers: `X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`.
- Secrets come from environment variables. `.env` is git-ignored, and only `.env.example` is committed.
- Only synthetic data is used: seed data is generated with Faker and test emails use `example.com`.

## Audit trail

`audit_logs` records who (user id, or null for public actions), what (`action`), which record,
details (JSON), IP and timestamp for:
application submitted, status changed, remark added, resume viewed, certificate generated/downloaded,
AI summary generated, login success/failure, user created/updated.

Audit rows are added in the **same database transaction** as the change, so a change can't be
saved without its log entry (or the other way round). There is no API to edit or delete them.

## AI module

- Default provider `local`: rule-based, runs on the server, no data leaves the system, no key needed.
- Optional `openai`: sends up to ~12k characters of extracted resume text plus the form fields to the
  OpenAI API. Requires `OPENAI_API_KEY`. Falls back to `local` on any error.
- The output is advisory only. No code path lets it change a status (tested).

## Known limitations / what production would add

- CSRF: protection relies on `SameSite=Lax` cookies plus JSON-only state-changing endpoints. Production
  would add a CSRF token (double-submit cookie).
- Rate limiting is in memory per process. Multiple instances would share counters in Redis.
- No refresh tokens or password reset flow. Sessions expire after 60 minutes.
- Resumes are not virus-scanned. Production would add ClamAV or a cloud scanning service, and
  encrypted object storage (S3 with SSE).
- No data-retention job yet (e.g. delete rejected applications after N months).
