"""Module 2 (HR dashboard), Module 3 (analytics) and the audit trail."""
from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import select

from app.models import AuditLog, StatusHistory
from tests.conftest import submit


def _first_id(client, headers) -> int:
    return client.get("/api/v1/admin/applications", headers=headers).json()["items"][0]["id"]


def test_list_search_filter_and_paginate(client, hr_headers):
    submit(client, full_name="Arjun Mehta", email="arjun@example.com", skills="Java, Spring", qualification="masters")
    submit(client, full_name="Bela Singh", email="bela@example.com", skills="Figma, CSS", qualification="bachelors")
    submit(client, full_name="Chetan Das", email="chetan@example.com", skills="Python, Pandas", qualification="masters")

    all_ = client.get("/api/v1/admin/applications", headers=hr_headers).json()
    assert all_["total"] == 3

    by_skill = client.get("/api/v1/admin/applications", params={"search": "pandas"}, headers=hr_headers).json()
    assert [i["full_name"] for i in by_skill["items"]] == ["Chetan Das"]

    by_qual = client.get("/api/v1/admin/applications", params={"qualification": "masters"}, headers=hr_headers).json()
    assert by_qual["total"] == 2

    page2 = client.get("/api/v1/admin/applications", params={"page": 2, "page_size": 2}, headers=hr_headers).json()
    assert len(page2["items"]) == 1 and page2["total"] == 3

    by_name = client.get("/api/v1/admin/applications", params={"sort": "name"}, headers=hr_headers).json()
    assert [i["full_name"] for i in by_name["items"]] == ["Arjun Mehta", "Bela Singh", "Chetan Das"]


def test_invalid_filter_value_rejected(client, hr_headers):
    r = client.get("/api/v1/admin/applications", params={"status": "hired"}, headers=hr_headers)
    assert r.status_code == 422


def test_detail_and_missing(client, hr_headers, application):
    app_id = _first_id(client, hr_headers)
    d = client.get(f"/api/v1/admin/applications/{app_id}", headers=hr_headers).json()
    assert d["reference_id"] == application["reference_id"]
    assert d["version"] == 1 and d["resume"]["original_filename"] == "resume.pdf"
    assert "stored_filename" not in d["resume"]  # internal storage name is never exposed
    assert client.get("/api/v1/admin/applications/9999", headers=hr_headers).status_code == 404


def test_status_change_records_history_and_audit(client, hr_headers, application, db):
    app_id = _first_id(client, hr_headers)
    r = client.patch(f"/api/v1/admin/applications/{app_id}/status", headers=hr_headers,
                     json={"status": "shortlisted", "version": 1})
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "shortlisted" and body["version"] == 2
    assert body["status_history"][0]["old_status"] == "pending"
    assert body["status_history"][0]["user"]["full_name"] == "Test HR"

    log = db.scalar(select(AuditLog).where(AuditLog.action == "application.status_changed"))
    assert log.details == {"from": "pending", "to": "shortlisted"} and log.user_id is not None


def test_same_status_is_rejected(client, hr_headers, application):
    app_id = _first_id(client, hr_headers)
    r = client.patch(f"/api/v1/admin/applications/{app_id}/status", headers=hr_headers,
                     json={"status": "pending", "version": 1})
    assert r.status_code == 400


def test_stale_version_gives_409(client, hr_headers, application):
    app_id = _first_id(client, hr_headers)
    client.patch(f"/api/v1/admin/applications/{app_id}/status", headers=hr_headers,
                 json={"status": "shortlisted", "version": 1})
    r = client.patch(f"/api/v1/admin/applications/{app_id}/status", headers=hr_headers,
                     json={"status": "rejected", "version": 1})
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "VERSION_CONFLICT"


def test_concurrent_updates_only_one_wins(client, hr_headers, application, db):
    """Two HR users submit a change based on the same version at the same moment."""
    app_id = _first_id(client, hr_headers)

    def change(new_status):
        return client.patch(f"/api/v1/admin/applications/{app_id}/status", headers=hr_headers,
                            json={"status": new_status, "version": 1}).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        codes = sorted(pool.map(change, ["shortlisted", "rejected"]))
    assert codes == [200, 409]
    assert len(db.scalars(select(StatusHistory)).all()) == 1


def test_add_remark(client, hr_headers, application):
    app_id = _first_id(client, hr_headers)
    r = client.post(f"/api/v1/admin/applications/{app_id}/remarks", headers=hr_headers,
                    json={"body": "  Good portfolio.  "})
    assert r.status_code == 201 and r.json()["body"] == "Good portfolio."
    assert client.post(f"/api/v1/admin/applications/{app_id}/remarks", headers=hr_headers,
                       json={"body": "   "}).status_code == 422
    d = client.get(f"/api/v1/admin/applications/{app_id}", headers=hr_headers).json()
    assert len(d["remarks"]) == 1


def test_resume_download_is_authorised_and_logged(client, hr_headers, application, db):
    app_id = _first_id(client, hr_headers)
    assert client.get(f"/api/v1/admin/applications/{app_id}/resume").status_code == 401
    r = client.get(f"/api/v1/admin/applications/{app_id}/resume", headers=hr_headers)
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/pdf"
    assert r.content.startswith(b"%PDF-")
    assert "no-store" in r.headers["cache-control"]
    assert db.scalar(select(AuditLog).where(AuditLog.action == "resume.viewed")) is not None


def test_analytics_counts_come_from_database(client, hr_headers):
    for i, q in enumerate(["bachelors", "bachelors", "masters"]):
        submit(client, email=f"a{i}@example.com", qualification=q)
    app_id = _first_id(client, hr_headers)
    client.patch(f"/api/v1/admin/applications/{app_id}/status", headers=hr_headers,
                 json={"status": "selected", "version": 1})

    s = client.get("/api/v1/admin/analytics/summary", headers=hr_headers).json()
    assert s["total"] == 3
    status = {i["key"]: i["count"] for i in s["by_status"]}
    assert status == {"pending": 2, "shortlisted": 0, "rejected": 0, "selected": 1}
    qual = {i["key"]: i["count"] for i in s["by_qualification"]}
    assert qual["bachelors"] == 2 and qual["masters"] == 1
    assert len(s["last_30_days"]) == 30 and sum(i["count"] for i in s["last_30_days"]) == 3


def test_admin_audit_log_view(client, hr_headers, admin_headers, application):
    app_id = _first_id(client, hr_headers)
    client.patch(f"/api/v1/admin/applications/{app_id}/status", headers=hr_headers,
                 json={"status": "shortlisted", "version": 1})
    r = client.get("/api/v1/admin/audit-logs", headers=admin_headers,
                   params={"action": "application.status_changed"})
    assert r.status_code == 200
    item = r.json()["items"][0]
    assert item["user"]["full_name"] == "Test HR" and item["entity_id"] == app_id
