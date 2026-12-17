# API documentation

Base URL: `http://localhost:8000/api/v1` (or `/api/v1` through the frontend).
Interactive docs: **http://localhost:8000/docs** (Swagger UI) and `/redoc`. Machine-readable spec: `/openapi.json`.

To call protected endpoints in Swagger: run `POST /auth/login`, copy `access_token`, click **Authorize**
and paste it. Browsers use the httpOnly cookie set by login automatically.

## Endpoints

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/applications` | Public (rate-limited) | Submit application + PDF resume (multipart) |
| GET | `/applications/status?ref=&email=` | Public (rate-limited) | Candidate checks own status |
| POST | `/auth/login` | Public (rate-limited) | Sign in; sets cookie, returns token |
| POST | `/auth/logout` | Any | Clears the cookie |
| GET | `/auth/me` | Signed in | Current user |
| GET | `/admin/applications` | HR, Admin | List with `search`, `status`, `qualification`, `min_experience`, `sort` (`newest`/`oldest`/`name`/`experience`), `page`, `page_size` |
| GET | `/admin/applications/{id}` | HR, Admin | Detail with resume info, remarks, status history, certificates |
| PATCH | `/admin/applications/{id}/status` | HR, Admin | Change status. Body needs the `version` you loaded |
| POST | `/admin/applications/{id}/remarks` | HR, Admin | Add internal remark |
| GET | `/admin/applications/{id}/resume[?download=true]` | HR, Admin | Stream resume PDF (audited) |
| POST | `/admin/applications/{id}/ai-summary` | HR, Admin | Advisory AI summary (bonus) |
| GET | `/admin/analytics/summary` | HR, Admin | Totals, by status, by qualification, last 30 days |
| GET | `/admin/certificates[?application_id=]` | HR, Admin | List demo certificates |
| POST | `/admin/certificates` | HR, Admin | Create demo certificate |
| GET | `/admin/certificates/{id}/preview` | HR, Admin | HTML preview |
| GET | `/admin/certificates/{id}/pdf` | HR, Admin | PDF download |
| GET | `/admin/users` | **Admin** | List users |
| POST | `/admin/users` | **Admin** | Create HR/Admin user |
| PATCH | `/admin/users/{id}` | **Admin** | Activate/deactivate or change role |
| GET | `/admin/audit-logs` | **Admin** | Audit trail with `action`, `entity_type`, `entity_id` filters |
| GET | `/health` | Public | Health check |

## Error format

Every error has the same shape:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Some fields are invalid.",
             "details": [ { "field": "phone", "message": "Value error, Enter 10–15 digits, optionally starting with +." } ] } }
```

| Status | Example codes |
| --- | --- |
| 400 | `NO_CHANGE`, `EMPTY_FILE`, `SELF_LOCKOUT` |
| 401 | `NOT_AUTHENTICATED`, `INVALID_TOKEN`, `INVALID_CREDENTIALS` |
| 403 | `FORBIDDEN`, `ACCOUNT_DISABLED` |
| 404 | `NOT_FOUND` |
| 409 | `DUPLICATE_APPLICATION`, `VERSION_CONFLICT`, `EMAIL_TAKEN` |
| 413 | `FILE_TOO_LARGE` |
| 415 | `INVALID_FILE_TYPE`, `INVALID_FILE_CONTENT` |
| 422 | `VALIDATION_ERROR` |
| 429 | `RATE_LIMITED` |

## Examples

Captured from a running instance with seeded demo data.

### Submit an application

```bash
curl -X POST http://localhost:8000/api/v1/applications \
  -F full_name="Meera Iyer" -F email=meera.iyer@example.com -F phone="+91 90000 12345" \
  -F qualification=bachelors -F skills="Python, FastAPI, React" -F experience_years=2 \
  -F resume=@docs/sample_resume.pdf
```

`201 Created`
```json
{
  "reference_id": "DRS-2026-ANFU27",
  "status": "pending",
  "submitted_at": "2026-12-17T01:30:40.755333+05:30",
  "message": "Application submitted successfully. Save your reference ID to check your status later."
}
```

`qualification` is one of `high_school`, `diploma`, `bachelors`, `masters`, `doctorate`, `other`.

Same email again while the first is pending gives `409`:
```json
{"error":{"code":"DUPLICATE_APPLICATION","message":"An application with this email is already pending review. Use your reference ID to check its status."}}
```

A text file renamed to `.pdf` gives `415`:
```json
{"error":{"code":"INVALID_FILE_CONTENT","message":"The file is not a valid PDF (content check failed)."}}
```

### Check status (candidate)

```bash
curl "http://localhost:8000/api/v1/applications/status?ref=DRS-2026-ANFU27&email=meera.iyer@example.com"
```
```json
{ "reference_id": "DRS-2026-ANFU27", "full_name": "Meera Iyer", "status": "pending",
  "submitted_at": "2026-12-17T01:30:40.755333+05:30", "updated_at": "2026-12-17T01:30:40.755333+05:30" }
```

### Sign in

```bash
curl -c cookies.txt -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" -d '{"email":"hr@example.com","password":"Hr@12345"}'
```
```json
{
  "user": { "id": 2, "full_name": "Demo HR", "email": "hr@example.com", "role": "hr",
            "is_active": true, "created_at": "2026-12-17T01:16:26.479866+05:30" },
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "token_type": "bearer"
}
```

### Search applications

```bash
curl -b cookies.txt "http://localhost:8000/api/v1/admin/applications?search=meera&status=pending&page_size=1"
```
```json
{
  "items": [{
    "id": 43, "reference_id": "DRS-2026-ANFU27", "full_name": "Meera Iyer",
    "email": "meera.iyer@example.com", "qualification": "bachelors",
    "skills": ["Python", "FastAPI", "React"], "experience_years": "2.0",
    "status": "pending", "created_at": "2026-12-17T01:30:40.755333+05:30"
  }],
  "total": 1, "page": 1, "page_size": 1
}
```

### Change status (optimistic locking)

```bash
curl -b cookies.txt -X PATCH http://localhost:8000/api/v1/admin/applications/43/status \
  -H "Content-Type: application/json" -d '{"status":"shortlisted","version":1}'
```
`200 OK` (abridged):
```json
{
  "id": 43, "reference_id": "DRS-2026-ANFU27", "status": "shortlisted", "version": 2,
  "status_history": [{ "id": 27, "old_status": "pending", "new_status": "shortlisted",
                       "changed_at": "2026-12-17T01:30:41.090621+05:30",
                       "user": { "id": 2, "full_name": "Demo HR" } }]
}
```

Sending the old `version` again (another HR user already changed it) gives `409`:
```json
{"error":{"code":"VERSION_CONFLICT","message":"Someone else updated this application. Reload to see the latest status, then try again."}}
```

### Add a remark

```bash
curl -b cookies.txt -X POST http://localhost:8000/api/v1/admin/applications/43/remarks \
  -H "Content-Type: application/json" -d '{"body":"Clear API design experience. Move to technical round."}'
```
```json
{ "id": 26, "body": "Clear API design experience. Move to technical round.",
  "created_at": "2026-12-17T01:30:41.137362+05:30", "author": { "id": 2, "full_name": "Demo HR" } }
```

### Generate and download a demo certificate

```bash
curl -b cookies.txt -X POST http://localhost:8000/api/v1/admin/certificates \
  -H "Content-Type: application/json" -d '{"application_id":43,"certificate_type":"demo_assessment_completion"}'
```
```json
{ "id": 3, "certificate_id": "DEMO-CERT-2026-2BQ356", "application_id": 43,
  "recipient_name": "Meera Iyer", "certificate_type": "demo_assessment_completion",
  "issue_date": "2026-12-17", "created_at": "2026-12-17T01:30:41.159647+05:30",
  "issuer": { "id": 2, "full_name": "Demo HR" } }
```
```bash
curl -b cookies.txt -o cert.pdf http://localhost:8000/api/v1/admin/certificates/3/pdf
```

### Analytics

```bash
curl -b cookies.txt http://localhost:8000/api/v1/admin/analytics/summary
```
```json
{
  "total": 43,
  "by_status": [ {"key":"pending","count":16}, {"key":"shortlisted","count":14},
                 {"key":"rejected","count":10}, {"key":"selected","count":3} ],
  "by_qualification": [ {"key":"high_school","count":1}, {"key":"diploma","count":4},
                        {"key":"bachelors","count":20}, {"key":"masters","count":14},
                        {"key":"doctorate","count":4}, {"key":"other","count":0} ],
  "last_30_days": [ "... 30 entries ...", {"key":"2026-12-17","count":4} ]
}
```

### HR calling an Admin-only endpoint

```bash
curl -b cookies.txt http://localhost:8000/api/v1/admin/users
```
`403 Forbidden`
```json
{"error":{"code":"FORBIDDEN","message":"You do not have permission to perform this action."}}
```

### AI summary (bonus, advisory)

```bash
curl -b cookies.txt -X POST http://localhost:8000/api/v1/admin/applications/43/ai-summary
```
```json
{
  "provider": "local", "model": "rule-based keyword matcher",
  "skills": ["ci/cd", "docker", "fastapi", "git", "postgresql", "python", "react", "typescript"],
  "qualifications": ["Stated on form: Bachelor's degree", "Bachelor's degree"],
  "experience_highlights": ["2.0 year(s) of experience stated on the form.", "Resume mentions durations of up to 2 years."],
  "suggested_categories": [
    { "category": "Backend Development", "reason": "Matched 3 related skill(s): fastapi, postgresql, python." },
    { "category": "DevOps / Cloud", "reason": "Matched 2 related skill(s): ci/cd, docker." },
    { "category": "Frontend Development", "reason": "Matched 2 related skill(s): react, typescript." }
  ],
  "disclaimer": "AI-generated, advisory only. It may miss or misread information and must not be used on its own to shortlist, select or reject a candidate. Always review the resume yourself."
}
```
