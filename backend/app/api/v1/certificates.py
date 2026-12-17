"""Demo certificate generation. Output is a clearly marked SAMPLE and must not
be presented as a real employment or experience certificate."""
from datetime import date

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import HTMLResponse, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.deps import require_staff
from app.core.errors import AppError
from app.models import Application, Certificate, User
from app.schemas import CertificateCreate, CertificateOut
from app.services import audit
from app.services.certificates import render_html, render_pdf
from app.services.identifiers import new_certificate_id

router = APIRouter(prefix="/admin/certificates", tags=["HR – Demo certificates"])


def _load(db: Session, cert_id: int) -> Certificate:
    cert = db.scalar(
        select(Certificate)
        .where(Certificate.id == cert_id)
        .options(selectinload(Certificate.application), selectinload(Certificate.issuer))
    )
    if cert is None:
        raise AppError(404, "NOT_FOUND", "Certificate not found.")
    return cert


@router.get("", response_model=list[CertificateOut])
def list_certificates(
    application_id: int | None = None,
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(require_staff),
):
    stmt = select(Certificate).options(selectinload(Certificate.issuer)).order_by(Certificate.created_at.desc())
    if application_id:
        stmt = stmt.where(Certificate.application_id == application_id)
    return db.scalars(stmt.limit(limit)).all()


@router.post("", response_model=CertificateOut, status_code=201)
def create_certificate(
    body: CertificateCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    app_row = db.get(Application, body.application_id)
    if app_row is None:
        raise AppError(404, "NOT_FOUND", "Application not found.")
    issue = body.issue_date or date.today()
    if issue > date.today():
        raise AppError(422, "VALIDATION_ERROR", "Issue date cannot be in the future.",
                       [{"field": "issue_date", "message": "Use today or an earlier date."}])

    for attempt in range(5):
        cert = Certificate(
            certificate_id=new_certificate_id(),
            application_id=app_row.id,
            recipient_name=app_row.full_name,
            certificate_type=body.certificate_type,
            issue_date=issue,
            issued_by=user.id,
        )
        db.add(cert)
        try:
            db.flush()
            break
        except IntegrityError:
            db.rollback()
            if attempt == 4:
                raise
    audit.record(db, user=user, action="certificate.generated", entity_type="certificate", entity_id=cert.id,
                 details={"certificate_id": cert.certificate_id, "application_id": app_row.id,
                          "type": body.certificate_type.value}, request=request)
    db.commit()
    return _load(db, cert.id)


@router.get("/{cert_id}/preview", response_class=HTMLResponse, summary="HTML preview of the demo certificate")
def preview(cert_id: int, db: Session = Depends(get_db), _: User = Depends(require_staff)):
    return HTMLResponse(render_html(_load(db, cert_id)), headers={"Cache-Control": "no-store"})


@router.get("/{cert_id}/pdf", summary="Download the demo certificate as PDF")
def download_pdf(cert_id: int, request: Request, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    cert = _load(db, cert_id)
    pdf = render_pdf(cert)
    audit.record(db, user=user, action="certificate.downloaded", entity_type="certificate", entity_id=cert.id,
                 request=request)
    db.commit()
    return Response(
        pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{cert.certificate_id}_DEMO.pdf"',
            "Cache-Control": "no-store",
        },
    )

