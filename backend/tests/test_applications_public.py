"""Module 1: candidate application form, validation and uploads."""
import re

from sqlalchemy import select

from app.models import Application, AuditLog
from tests.conftest import make_pdf, submit


def test_submit_success_returns_reference_id(client, db):
    r = submit(client)
    assert r.status_code == 201
    body = r.json()
    assert re.fullmatch(r"DRS-\d{4}-[2-9A-HJ-NP-Z]{6}", body["reference_id"])
    assert body["status"] == "pending"

    row = db.scalar(select(Application).where(Application.reference_id == body["reference_id"]))
    assert row.email == "asha.verma@example.com"
    assert row.phone == "+919876543210"  # normalised
    assert row.skills == ["Python", "React", "SQL"]
    assert row.resume is not None and row.resume.size_bytes > 0
    assert db.scalar(select(AuditLog).where(AuditLog.action == "application.submitted")) is not None


def test_reference_ids_are_unique(client):
    refs = {submit(client, email=f"user{i}@example.com").json()["reference_id"] for i in range(10)}
    assert len(refs) == 10


def test_invalid_fields_return_422_with_field_messages(client):
    r = submit(client, full_name="1", email="not-an-email", phone="12", qualification="wizard", experience_years="-3")
    assert r.status_code == 422
    fields = {d["field"] for d in r.json()["error"]["details"]}
    assert {"full_name", "email", "phone", "qualification", "experience_years"} <= fields


def test_non_numeric_experience_is_rejected(client):
    r = submit(client, experience_years="two")
    assert r.status_code == 422
    assert r.json()["error"]["details"][0]["field"] == "experience_years"


def test_missing_resume_is_rejected(client):
    from tests.conftest import VALID_FORM
    r = client.post("/api/v1/applications", data=VALID_FORM)
    assert r.status_code == 422


def test_wrong_extension_rejected(client):
    r = submit(client, file=("resume.docx", make_pdf(), "application/pdf"))
    assert r.status_code == 415
    assert r.json()["error"]["code"] == "INVALID_FILE_TYPE"


def test_wrong_content_type_rejected(client):
    r = submit(client, file=("resume.pdf", make_pdf(), "image/png"))
    assert r.status_code == 415


def test_renamed_non_pdf_rejected_by_magic_bytes(client):
    """Client-side checks can be bypassed: a text file renamed to .pdf with a PDF content type."""
    r = submit(client, file=("resume.pdf", b"MZ this is really an executable", "application/pdf"))
    assert r.status_code == 415
    assert r.json()["error"]["code"] == "INVALID_FILE_CONTENT"


def test_corrupted_pdf_rejected(client):
    r = submit(client, file=("resume.pdf", b"%PDF-1.4\n garbage without structure", "application/pdf"))
    assert r.status_code == 415


def test_oversized_file_rejected(client, settings_obj):
    big = make_pdf() + b"0" * (settings_obj.max_upload_bytes + 1)
    r = submit(client, file=("resume.pdf", big, "application/pdf"))
    assert r.status_code == 413
    assert r.json()["error"]["code"] == "FILE_TOO_LARGE"


def test_empty_file_rejected(client):
    r = submit(client, file=("resume.pdf", b"", "application/pdf"))
    assert r.status_code in (400, 415)


def test_path_traversal_filename_is_neutralised(client, db):
    r = submit(client, file=("../../etc/passwd.pdf", make_pdf(), "application/pdf"))
    assert r.status_code == 201
    row = db.scalar(select(Application))
    assert row.resume.original_filename == "passwd.pdf"
    assert re.fullmatch(r"[0-9a-f]{32}\.pdf", row.resume.stored_filename)


def test_duplicate_pending_application_blocked(client):
    assert submit(client).status_code == 201
    r = submit(client, email="ASHA.VERMA@example.com")  # case-insensitive
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "DUPLICATE_APPLICATION"


def test_status_lookup_requires_matching_email(client, application):
    ref = application["reference_id"]
    ok = client.get("/api/v1/applications/status", params={"ref": ref, "email": "asha.verma@example.com"})
    assert ok.status_code == 200 and ok.json()["status"] == "pending"
    bad = client.get("/api/v1/applications/status", params={"ref": ref, "email": "someone@example.com"})
    assert bad.status_code == 404


def test_apply_rate_limit(client, settings_obj, monkeypatch):
    monkeypatch.setattr(settings_obj, "RATE_LIMIT_ENABLED", True)
    monkeypatch.setattr(settings_obj, "APPLY_RATE_LIMIT", 2)
    codes = [submit(client, email=f"r{i}@example.com").status_code for i in range(3)]
    assert codes == [201, 201, 429]
