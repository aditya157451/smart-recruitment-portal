# Smart Recruitment & Candidate Management Portal

A full-stack web app for the Dristhritva technical assessment. Candidates apply with a PDF resume
and get a reference ID. Authorised HR and Admin users review, filter, shortlist and comment on
applications through a secure dashboard, view analytics, and generate **demo-only** certificates.

> Technical assessment project. All candidate data is synthetic. Certificates are clearly marked
> sample templates and are not employment or experience credentials.

![Overview dashboard](docs/screenshots/overview.png)

## Design

Evergreen and marigold palette, Bricolage Grotesque headlines with Figtree body text (self-hosted,
no external font requests). The candidate side follows an application journey: a three-step track
(Submitted, HR review, Decision) and, after submitting, a ticket-style **application pass** whose stub
holds the reference ID. The HR side keeps the same palette but stays quiet: a pipeline bar for status
counts, status filter chips, and application rows that become cards on phones. Fully responsive,
visible keyboard focus, and reduced-motion respected.

| Candidate pass | HR application view | Phone |
| --- | --- | --- |
| ![Pass](docs/screenshots/pass.png) | ![Detail](docs/screenshots/detail.png) | ![Phone](docs/screenshots/m_list.png) |

## What it does

| Module | Status | Where |
| --- | --- | --- |
| 1. Candidate application form, PDF upload, reference ID, status lookup | Done | `/` and `/status` |
| 2. HR dashboard: sign-in, search/filter/sort/paginate, detail, secure resume, 4 statuses, remarks, status history | Done | `/hr/applications` |
| 3. Analytics: totals, counts by status and qualification, 30-day trend (SQL aggregates) | Done | `/hr` |
| 4. Demo certificate: HTML preview, PDF download, unique certificate ID | Done | application page, `/hr/certificates` |
| 5. Security, relational schema, roles (Admin/HR), upload validation, audit trail | Done | see [docs/SECURITY.md](docs/SECURITY.md) |
| 6. AI resume assistant (bonus, advisory only) | Done | application page |

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query, React Router, React Hook Form + Zod, Recharts |
| Backend | Python 3.12+, FastAPI, Pydantic 2, SQLAlchemy 2, Alembic |
| Database | PostgreSQL 16 |
| Auth | JWT in an httpOnly cookie (Bearer header also accepted for API clients), bcrypt password hashes |
| PDFs | pdfplumber (resume validation and text extraction), ReportLab (certificate PDFs, pure Python), Jinja2 (certificate HTML preview) |
| Testing | Pytest + FastAPI TestClient (55 tests, 94% coverage), Vitest + Testing Library |
| DevOps | Docker, docker-compose, nginx, GitHub Actions CI |

Why this stack: it is the suggested stack in the brief. FastAPI gives request validation and
OpenAPI docs out of the box. PostgreSQL gives native enums, check constraints, arrays and JSONB,
which the schema relies on. More detail in [docs/DECISIONS.md](docs/DECISIONS.md).

## Project structure

```
recruitment-portal/
├─ backend/
│  ├─ app/
│  │  ├─ api/v1/        # routers: public, auth, applications, analytics, certificates, users, ai
│  │  ├─ core/          # config, database, security (JWT, bcrypt), deps (role guards, rate limit), errors
│  │  ├─ models/        # SQLAlchemy models + enums
│  │  ├─ schemas/       # Pydantic request/response models (server-side validation)
│  │  ├─ services/      # storage (upload checks), audit, certificates, identifiers, ai
│  │  ├─ templates/     # demo certificate HTML template
│  │  └─ main.py
│  ├─ alembic/          # migrations (0001_initial_schema.py)
│  ├─ scripts/seed.py   # demo users + synthetic candidates
│  └─ tests/            # Pytest suite
├─ frontend/
│  └─ src/{api,auth,components,lib,pages,test}
├─ docs/                # ER diagram, API, security note, test results, decisions, screenshots
├─ docker-compose.yml
└─ .github/workflows/ci.yml
```

## Option A: run everything with Docker (recommended)

Prerequisites: Docker Desktop (or Docker Engine with the Compose plugin, v2.24+).

```bash
docker compose up --build
```

- App: http://localhost:8080
- API docs (Swagger): http://localhost:8000/docs
- The backend container applies migrations and seeds demo data on start.

Stop with `Ctrl+C`; reset all data with `docker compose down -v`.

## Option B: run locally without Docker

Prerequisites: Python 3.12+, Node 20+, PostgreSQL 16. No other system libraries are needed:
every Python package, including the PDF libraries, installs with `pip` on Windows, macOS and Linux.

### 1. Database

```bash
createdb recruitment
createdb recruitment_test   # only needed for running tests
```

### 2. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows PowerShell: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env               # then edit DATABASE_URL and JWT_SECRET
alembic upgrade head               # create tables
python -m scripts.seed             # demo users + 40 synthetic applications
uvicorn app.main:app --reload --port 8000
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev                        # http://localhost:5173 (proxies /api to :8000)
```

## Demo accounts

Created by `scripts/seed.py` from the values in `.env`:

| Role | Email | Password |
| --- | --- | --- |
| Admin | admin@example.com | Admin@12345 |
| HR | hr@example.com | Hr@12345 |

These are local demo credentials only. Change `SEED_*` values and `JWT_SECRET` before any
shared deployment. A sample resume for testing uploads is in `docs/sample_resume.pdf`.

## Tests

```bash
cd backend
pytest --cov=app                   # uses TEST_DATABASE_URL or postgres://localhost/recruitment_test

cd frontend
npm test
npm run typecheck
```

Results: [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md).

## Documentation

- [docs/ER_DIAGRAM.md](docs/ER_DIAGRAM.md): tables, relationships and constraints
- [docs/API.md](docs/API.md): endpoints with example requests and responses (live docs at `/docs`)
- [docs/SECURITY.md](docs/SECURITY.md): authentication, authorisation, uploads, data protection
- [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md): test summary
- [docs/DECISIONS.md](docs/DECISIONS.md): design decisions, concurrency, scaling, limitations
- [docs/DISCLOSURE.md](docs/DISCLOSURE.md): third-party libraries and AI-tool assistance

## Environment variables

See `backend/.env.example`. Key ones:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Signing key for session tokens (long random string) |
| `COOKIE_SECURE` | `true` when served over HTTPS |
| `UPLOAD_DIR` | Private folder for resumes (outside any web root) |
| `MAX_UPLOAD_MB` | Resume size limit (default 5) |
| `AI_PROVIDER` | `local` (default, no external calls) or `openai` |
| `OPENAI_API_KEY` | Only if `AI_PROVIDER=openai` |
