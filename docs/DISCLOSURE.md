# Third-party components and AI assistance

The assessment brief asks candidates to disclose AI-generated code and third-party components.

## AI-tool assistance

- **Claude (Anthropic)** was used to generate the initial version of this codebase, tests and
  documentation.
- The AI module inside the app (Module 6) defaults to a local rule-based matcher. It can optionally
  call the **OpenAI** API if `AI_PROVIDER=openai` and a key are set.

> **To be completed by the candidate before submission:** describe what you reviewed, changed,
> debugged or added yourself, and which parts you can explain in the review discussion.
> The brief says the evaluator may inspect commit history and ask for a live change.

## Backend libraries (Python)

| Library | Use | License |
| --- | --- | --- |
| FastAPI, Starlette | Web framework | MIT / BSD |
| Uvicorn | ASGI server | BSD |
| Pydantic, pydantic-settings, email-validator | Validation, settings | MIT / Unlicense |
| SQLAlchemy | ORM | MIT |
| Alembic | Migrations | MIT |
| psycopg 3 | PostgreSQL driver | LGPL-3.0 |
| bcrypt | Password hashing | Apache-2.0 |
| PyJWT | JWT tokens | MIT |
| python-multipart | Multipart form parsing | Apache-2.0 |
| pdfplumber | PDF validation and text extraction | MIT |
| ReportLab | Certificate and seed-resume PDFs | BSD |
| Jinja2 | Certificate template | BSD |
| httpx | HTTP client (OpenAI call) | BSD |
| Pytest, pytest-cov, Faker | Tests, coverage, synthetic seed data | MIT |

## Frontend libraries (JavaScript)

| Library | Use | License |
| --- | --- | --- |
| React, React DOM | UI | MIT |
| React Router | Routing | MIT |
| TanStack Query | Server state, caching | MIT |
| Axios | HTTP client | MIT |
| React Hook Form, Zod, @hookform/resolvers | Forms and validation | MIT |
| Recharts | Charts | MIT |
| Tailwind CSS | Styling | MIT |
| Fontsource: Bricolage Grotesque, Figtree | Self-hosted fonts | OFL-1.1 |
| Vite, TypeScript | Build tooling | MIT / Apache-2.0 |
| Vitest, Testing Library, jsdom | Frontend tests | MIT |

## Infrastructure

PostgreSQL, nginx, Docker images `python:3.12-slim`, `node:22-alpine`, `nginx:1.27-alpine`,
`postgres:16-alpine`.

No templates, UI kits or code from other projects were copied. The certificate template is original
and clearly marked as a demo sample.
