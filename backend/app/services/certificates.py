"""Demo certificate rendering.

- HTML preview: Jinja2 template (templates/certificate.html), autoescaped.
- PDF download: ReportLab, pure Python, so it installs with pip on Windows,
  macOS and Linux without any system libraries.
Both show the same content and the same DEMO / SAMPLE markings.
"""
import io
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape
from reportlab.lib.colors import Color, HexColor, white
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

from app.models import Certificate, CertificateType

TEMPLATE_DIR = Path(__file__).resolve().parent.parent / "templates"
_env = Environment(loader=FileSystemLoader(TEMPLATE_DIR), autoescape=select_autoescape(["html"]))

TYPE_LABELS = {
    CertificateType.demo_participation: "Certificate of Participation",
    CertificateType.demo_assessment_completion: "Certificate of Assessment Completion",
    CertificateType.demo_shortlist_acknowledgement: "Shortlisting Acknowledgement",
}

TYPE_TEXT = {
    CertificateType.demo_participation: "for participating in the Dristhritva demo recruitment workflow.",
    CertificateType.demo_assessment_completion: "for completing a sample assessment in the demo recruitment portal.",
    CertificateType.demo_shortlist_acknowledgement: "for being shortlisted in a sample recruitment round of this demo portal.",
}

BANNER = "DEMO / SAMPLE TEMPLATE — NOT A REAL CERTIFICATE"
DISCLAIMER = (
    "Generated for technical-assessment demonstration only. This document is not an offer letter, "
    "employment certificate, experience certificate or any other credential, and carries no legal or professional value."
)


def _context(cert: Certificate) -> dict:
    return {
        "recipient_name": cert.recipient_name,
        "title": TYPE_LABELS[cert.certificate_type],
        "body": TYPE_TEXT[cert.certificate_type],
        "issue_date": cert.issue_date.strftime("%d %B %Y"),
        "certificate_id": cert.certificate_id,
        "reference_id": cert.application.reference_id,
    }


def render_html(cert: Certificate) -> str:
    return _env.get_template("certificate.html").render(**_context(cert))


def _wrap(c: canvas.Canvas, text: str, font: str, size: float, max_width: float) -> list[str]:
    words, lines, line = text.split(), [], ""
    for w in words:
        trial = f"{line} {w}".strip()
        if c.stringWidth(trial, font, size) <= max_width:
            line = trial
        else:
            lines.append(line)
            line = w
    if line:
        lines.append(line)
    return lines


def render_pdf(cert: Certificate) -> bytes:
    ctx = _context(cert)
    buf = io.BytesIO()
    width, height = landscape(A4)
    c = canvas.Canvas(buf, pagesize=(width, height))
    c.setTitle(f"{ctx['title']} (Demo) - {ctx['certificate_id']}")
    c.setAuthor("Smart Recruitment Portal (demo)")

    ink, muted, red = HexColor("#1f2937"), HexColor("#6b7280"), HexColor("#b91c1c")
    margin = 10 * mm

    # Watermark
    c.saveState()
    c.setFillColor(Color(0.73, 0.11, 0.11, alpha=0.08))
    c.setFont("Helvetica-Bold", 110)
    c.translate(width / 2, height / 2 - 20 * mm)
    c.rotate(18)
    c.drawCentredString(0, 0, "SAMPLE")
    c.restoreState()

    # Double frame
    c.setStrokeColor(HexColor("#4b5563"))
    c.setLineWidth(1.2)
    c.rect(margin, margin, width - 2 * margin, height - 2 * margin)
    c.setLineWidth(0.5)
    c.rect(margin + 2, margin + 2, width - 2 * margin - 4, height - 2 * margin - 4)

    # Red banner
    banner_h = 8 * mm
    c.setFillColor(red)
    c.rect(margin + 2, height - margin - 2 - banner_h, width - 2 * margin - 4, banner_h, stroke=0, fill=1)
    c.setFillColor(white)
    c.setFont("Helvetica-Bold", 10)
    c.drawCentredString(width / 2, height - margin - 2 - banner_h + 2.8 * mm, BANNER.replace("—", "-"))

    cx = width / 2
    c.setFillColor(muted)
    c.setFont("Helvetica", 10)
    c.drawCentredString(cx, height - 40 * mm, "SMART RECRUITMENT PORTAL  ·  DEMO TEMPLATE")

    c.setFillColor(ink)
    c.setFont("Times-Roman", 32)
    c.drawCentredString(cx, height - 58 * mm, ctx["title"])

    c.setFillColor(HexColor("#4b5563"))
    c.setFont("Times-Roman", 14)
    c.drawCentredString(cx, height - 72 * mm, "This sample certificate is presented to")

    c.setFillColor(ink)
    c.setFont("Times-Bold", 30)
    c.drawCentredString(cx, height - 88 * mm, ctx["recipient_name"])
    name_w = c.stringWidth(ctx["recipient_name"], "Times-Bold", 30)
    c.setStrokeColor(HexColor("#9ca3af"))
    c.setLineWidth(0.6)
    c.line(cx - name_w / 2 - 12 * mm, height - 92 * mm, cx + name_w / 2 + 12 * mm, height - 92 * mm)

    c.setFillColor(HexColor("#374151"))
    c.setFont("Times-Roman", 14)
    c.drawCentredString(cx, height - 104 * mm, ctx["body"])

    # Meta row
    y = 38 * mm
    left, right = margin + 18 * mm, width - margin - 18 * mm
    for x, label, value, align in (
        (left, "Certificate ID", ctx["certificate_id"], "left"),
        (cx, "Application reference", ctx["reference_id"], "center"),
        (right, "Issue date", ctx["issue_date"], "right"),
    ):
        draw = {"left": c.drawString, "center": c.drawCentredString, "right": c.drawRightString}[align]
        c.setFillColor(HexColor("#4b5563"))
        c.setFont("Helvetica", 9)
        draw(x, y + 5 * mm, label)
        c.setFillColor(HexColor("#111827"))
        c.setFont("Helvetica-Bold", 10)
        draw(x, y, value)

    # Disclaimer
    c.setStrokeColor(HexColor("#fecaca"))
    c.line(left, 26 * mm, right, 26 * mm)
    c.setFillColor(red)
    c.setFont("Helvetica", 8)
    for i, line in enumerate(_wrap(c, DISCLAIMER, "Helvetica", 8, right - left)):
        c.drawCentredString(cx, 21 * mm - i * 4 * mm, line)

    c.showPage()
    c.save()
    return buf.getvalue()
