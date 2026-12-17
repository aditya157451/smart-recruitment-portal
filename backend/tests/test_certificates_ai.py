"""Module 4 (demo certificates) and Module 6 (AI assistant, advisory only)."""
import io
import re
from datetime import date, timedelta

import pdfplumber
from sqlalchemy import select

from app.models import Application, ApplicationStatus
from tests.conftest import submit


def _app_id(client, headers):
    return client.get("/api/v1/admin/applications", headers=headers).json()["items"][0]["id"]


def test_generate_preview_and_download_certificate(client, hr_headers, application):
    app_id = _app_id(client, hr_headers)
    r = client.post("/api/v1/admin/certificates", headers=hr_headers,
                    json={"application_id": app_id, "certificate_type": "demo_participation"})
    assert r.status_code == 201
    cert = r.json()
    assert re.fullmatch(r"DEMO-CERT-\d{4}-[2-9A-HJ-NP-Z]{6}", cert["certificate_id"])
    assert cert["recipient_name"] == "Asha Verma" and cert["issue_date"] == date.today().isoformat()

    html = client.get(f"/api/v1/admin/certificates/{cert['id']}/preview", headers=hr_headers)
    assert html.status_code == 200
    assert "NOT A REAL CERTIFICATE" in html.text and "Asha Verma" in html.text

    pdf = client.get(f"/api/v1/admin/certificates/{cert['id']}/pdf", headers=hr_headers)
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF-")
    assert "_DEMO.pdf" in pdf.headers["content-disposition"]
    with pdfplumber.open(io.BytesIO(pdf.content)) as doc:
        text = doc.pages[0].extract_text()
    assert cert["certificate_id"] in text and "NOT A REAL CERTIFICATE" in text


def test_certificate_requires_staff(client, application, hr_headers):
    app_id = _app_id(client, hr_headers)
    r = client.post("/api/v1/admin/certificates", json={"application_id": app_id, "certificate_type": "demo_participation"})
    assert r.status_code == 401


def test_certificate_validation(client, hr_headers, application):
    app_id = _app_id(client, hr_headers)
    future = (date.today() + timedelta(days=3)).isoformat()
    assert client.post("/api/v1/admin/certificates", headers=hr_headers,
                       json={"application_id": app_id, "certificate_type": "demo_participation",
                             "issue_date": future}).status_code == 422
    assert client.post("/api/v1/admin/certificates", headers=hr_headers,
                       json={"application_id": app_id, "certificate_type": "experience_letter"}).status_code == 422
    assert client.post("/api/v1/admin/certificates", headers=hr_headers,
                       json={"application_id": 999, "certificate_type": "demo_participation"}).status_code == 404


def test_html_in_name_is_escaped_in_certificate(client, hr_headers, db):
    submit(client, full_name="O'Brien-Smith", email="ob@example.com")
    app_id = _app_id(client, hr_headers)
    cert = client.post("/api/v1/admin/certificates", headers=hr_headers,
                       json={"application_id": app_id, "certificate_type": "demo_participation"}).json()
    html = client.get(f"/api/v1/admin/certificates/{cert['id']}/preview", headers=hr_headers).text
    assert "O&#39;Brien-Smith" in html  # Jinja autoescape


def test_ai_summary_is_advisory_and_does_not_change_status(client, hr_headers, application, db):
    app_id = _app_id(client, hr_headers)
    r = client.post(f"/api/v1/admin/applications/{app_id}/ai-summary", headers=hr_headers)
    assert r.status_code == 200
    s = r.json()
    assert s["provider"] == "local"
    assert {"python", "react", "sql"} <= set(s["skills"])
    assert s["suggested_categories"] and all(c["reason"] for c in s["suggested_categories"])
    assert "advisory" in s["disclaimer"].lower()
    assert db.scalar(select(Application.status).where(Application.id == app_id)) == ApplicationStatus.pending
