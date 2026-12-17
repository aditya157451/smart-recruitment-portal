"""Test setup: a separate PostgreSQL database, migrated with Alembic, wiped
between tests. Set TEST_DATABASE_URL to point somewhere else if needed."""
import io
import os
import tempfile

TEST_DB = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://postgres:postgres@localhost:5432/recruitment_test"
)
os.environ["DATABASE_URL"] = TEST_DB
os.environ["ENVIRONMENT"] = "test"
os.environ["UPLOAD_DIR"] = tempfile.mkdtemp(prefix="resumes-test-")
os.environ["RATE_LIMIT_ENABLED"] = "false"
os.environ["JWT_SECRET"] = "test-secret-key-that-is-long-enough-for-hs256"
os.environ["AI_PROVIDER"] = "local"

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.core.database import SessionLocal, engine  # noqa: E402
from app.core.deps import apply_limiter, login_limiter, lookup_limiter  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User, UserRole  # noqa: E402

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


@pytest.fixture(scope="session", autouse=True)
def migrated_db():
    cfg = Config(os.path.join(BACKEND_DIR, "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(BACKEND_DIR, "alembic"))
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")  # also proves the migration works
    yield


@pytest.fixture(autouse=True)
def clean_tables():
    with engine.begin() as conn:
        conn.execute(text(
            "TRUNCATE audit_logs, certificates, remarks, status_history, resumes, applications, users "
            "RESTART IDENTITY CASCADE"
        ))
    for limiter in (apply_limiter, login_limiter, lookup_limiter):
        limiter.reset()
    yield


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def db():
    s = SessionLocal()
    yield s
    s.close()


def _make_user(email: str, password: str, role: UserRole, active: bool = True) -> User:
    s = SessionLocal()
    u = User(full_name=f"Test {role.value.upper()}", email=email, password_hash=hash_password(password),
             role=role, is_active=active)
    s.add(u)
    s.commit()
    s.refresh(u)
    s.close()
    return u


@pytest.fixture
def hr_user():
    return _make_user("hr@example.com", "HrPass123", UserRole.hr)


@pytest.fixture
def admin_user():
    return _make_user("admin@example.com", "AdminPass123", UserRole.admin)


def login(client: TestClient, email: str, password: str) -> dict:
    r = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def hr_headers(client, hr_user):
    h = login(client, "hr@example.com", "HrPass123")
    client.cookies.clear()  # use the header only, so each test controls its auth explicitly
    return h


@pytest.fixture
def admin_headers(client, admin_user):
    h = login(client, "admin@example.com", "AdminPass123")
    client.cookies.clear()
    return h


def make_pdf(text_content: str = "Sample resume. Python, React, SQL. B.Tech. 3 years experience.") -> bytes:
    """Build a tiny valid one-page PDF without extra dependencies."""
    stream = f"BT /F1 12 Tf 72 720 Td ({text_content}) Tj ET".encode()
    objs = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R "
        b"/Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = io.BytesIO()
    out.write(b"%PDF-1.4\n")
    offsets = []
    for i, body in enumerate(objs, start=1):
        offsets.append(out.tell())
        out.write(f"{i} 0 obj\n".encode() + body + b"\nendobj\n")
    xref = out.tell()
    out.write(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode())
    for off in offsets:
        out.write(f"{off:010d} 00000 n \n".encode())
    out.write(f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return out.getvalue()


VALID_FORM = {
    "full_name": "Asha Verma",
    "email": "asha.verma@example.com",
    "phone": "+91 98765 43210",
    "qualification": "bachelors",
    "skills": "Python, React, SQL",
    "experience_years": "2.5",
    "experience_summary": "Built internal tools with FastAPI and React.",
}


def submit(client: TestClient, **overrides):
    form = {**VALID_FORM, **{k: v for k, v in overrides.items() if k != "file"}}
    file = overrides.get("file", ("resume.pdf", make_pdf(), "application/pdf"))
    return client.post("/api/v1/applications", data=form, files={"resume": file})


@pytest.fixture
def application(client):
    r = submit(client)
    assert r.status_code == 201, r.text
    return r.json()


@pytest.fixture
def settings_obj():
    return settings
