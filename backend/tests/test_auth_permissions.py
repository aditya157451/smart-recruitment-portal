"""Module 5: authentication and role-based access."""
from datetime import datetime, timedelta, timezone

import jwt
import pytest

from app.core.config import settings
from app.models import UserRole
from tests.conftest import _make_user


def test_login_sets_httponly_cookie(client, hr_user):
    r = client.post("/api/v1/auth/login", json={"email": "HR@example.com", "password": "HrPass123"})
    assert r.status_code == 200
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie
    me = client.get("/api/v1/auth/me")  # cookie is sent automatically
    assert me.status_code == 200 and me.json()["role"] == "hr"


def test_wrong_password_and_unknown_email_give_same_error(client, hr_user):
    a = client.post("/api/v1/auth/login", json={"email": "hr@example.com", "password": "nope"})
    b = client.post("/api/v1/auth/login", json={"email": "ghost@example.com", "password": "nope"})
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json()


def test_inactive_user_cannot_login(client):
    _make_user("old@example.com", "OldPass123", UserRole.hr, active=False)
    r = client.post("/api/v1/auth/login", json={"email": "old@example.com", "password": "OldPass123"})
    assert r.status_code == 403


def test_logout_clears_cookie(client, hr_user):
    client.post("/api/v1/auth/login", json={"email": "hr@example.com", "password": "HrPass123"})
    client.post("/api/v1/auth/logout")
    assert client.get("/api/v1/auth/me").status_code == 401


@pytest.mark.parametrize("path", [
    "/api/v1/admin/applications",
    "/api/v1/admin/applications/1",
    "/api/v1/admin/applications/1/resume",
    "/api/v1/admin/analytics/summary",
    "/api/v1/admin/certificates",
    "/api/v1/admin/users",
    "/api/v1/admin/audit-logs",
])
def test_protected_routes_require_login(client, path):
    assert client.get(path).status_code == 401


def test_expired_token_rejected(client, hr_user):
    token = jwt.encode({"sub": str(hr_user.id), "role": "hr",
                        "exp": datetime.now(timezone.utc) - timedelta(minutes=1)},
                       settings.JWT_SECRET, algorithm="HS256")
    r = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 401


def test_forged_token_rejected(client, hr_user):
    token = jwt.encode({"sub": str(hr_user.id), "role": "admin",
                        "exp": datetime.now(timezone.utc) + timedelta(minutes=5)},
                       "attacker-secret-of-sufficient-length-1234", algorithm="HS256")
    r = client.get("/api/v1/admin/users", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 401


def test_role_claim_in_token_is_not_trusted(client, hr_user):
    """Even a validly-signed token claiming 'admin' only gets the role stored in the database."""
    token = jwt.encode({"sub": str(hr_user.id), "role": "admin",
                        "exp": datetime.now(timezone.utc) + timedelta(minutes=5)},
                       settings.JWT_SECRET, algorithm="HS256")
    r = client.get("/api/v1/admin/users", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 403


@pytest.mark.parametrize("method,path,body", [
    ("get", "/api/v1/admin/users", None),
    ("post", "/api/v1/admin/users", {"full_name": "New Person", "email": "n@example.com", "password": "Passw0rd!", "role": "admin"}),
    ("patch", "/api/v1/admin/users/1", {"is_active": False}),
    ("get", "/api/v1/admin/audit-logs", None),
])
def test_hr_blocked_from_admin_only_functions(client, hr_headers, method, path, body):
    r = getattr(client, method)(path, headers=hr_headers, **({"json": body} if body else {}))
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "FORBIDDEN"


def test_admin_can_create_hr_user_who_can_then_login(client, admin_headers):
    r = client.post("/api/v1/admin/users", headers=admin_headers,
                    json={"full_name": "Neha Rao", "email": "neha@example.com", "password": "Welcome123", "role": "hr"})
    assert r.status_code == 201
    assert "password" not in r.text and "password_hash" not in r.text
    assert client.post("/api/v1/auth/login", json={"email": "neha@example.com", "password": "Welcome123"}).status_code == 200


def test_duplicate_user_email_conflict(client, admin_headers, hr_user):
    r = client.post("/api/v1/admin/users", headers=admin_headers,
                    json={"full_name": "Dup", "email": "hr@example.com", "password": "Welcome123"})
    assert r.status_code == 409


def test_weak_password_rejected(client, admin_headers):
    r = client.post("/api/v1/admin/users", headers=admin_headers,
                    json={"full_name": "Weak", "email": "w@example.com", "password": "password"})
    assert r.status_code == 422


def test_admin_cannot_deactivate_self(client, admin_headers, admin_user):
    r = client.patch(f"/api/v1/admin/users/{admin_user.id}", headers=admin_headers, json={"is_active": False})
    assert r.status_code == 400


def test_deactivated_user_token_stops_working(client, admin_headers, hr_user, hr_headers):
    assert client.get("/api/v1/admin/applications", headers=hr_headers).status_code == 200
    client.patch(f"/api/v1/admin/users/{hr_user.id}", headers=admin_headers, json={"is_active": False})
    assert client.get("/api/v1/admin/applications", headers=hr_headers).status_code == 401


def test_login_rate_limit(client, hr_user, monkeypatch):
    monkeypatch.setattr(settings, "RATE_LIMIT_ENABLED", True)
    monkeypatch.setattr(settings, "LOGIN_RATE_LIMIT", 3)
    codes = [client.post("/api/v1/auth/login", json={"email": "hr@example.com", "password": "x"}).status_code
             for _ in range(4)]
    assert codes == [401, 401, 401, 429]
