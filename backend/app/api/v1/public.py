"""Public candidate endpoints: submit an application, check its status."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile, status
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import apply_limiter, lookup_limiter
from app.core.errors import AppError
from app.models import Application, ApplicationStatus, Resume
from app.schemas import ApplicationCreate, ApplicationSubmitted, PublicStatus
from app.services import audit, storage
from app.services.identifiers import new_reference_id

router = APIRouter(tags=["Candidate (public)"])

DUPLICATE_WINDOW_DAYS = 30


@router.post(
    "/applications",
    response_model=ApplicationSubmitted,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(apply_limiter)],
    summary="Submit a job application with a PDF resume",
)
async def submit_application(
    request: Request,
    full_name: str = Form(...),
    email: str = Form(...),
    phone: str = Form(...),
    qualification: str = Form(...),
    skills: str = Form(..., description="Comma-separated, e.g. 'Python, React, SQL'"),
    experience_years: str = Form(...),
    experience_summary: str | None = Form(None),
    resume: UploadFile = File(..., description="PDF only, max 5 MB"),
    db: Session = Depends(get_db),
):
    # 1) Validate the text fields with the same Pydantic schema used everywhere.
    try:
        years = Decimal(experience_years.strip())
    except (InvalidOperation, AttributeError):
        raise AppError(422, "VALIDATION_ERROR", "Some fields are invalid.",
                       [{"field": "experience_years", "message": "Enter a number, e.g. 2 or 1.5."}])
    try:
        data = ApplicationCreate(
            full_name=full_name,
            email=email,
            phone=phone,
            qualification=qualification,
            skills=[s for s in skills.split(",")],
            experience_years=years,
            experience_summary=experience_summary,
        )
    except ValidationError as e:
        details = [{"field": ".".join(str(p) for p in err["loc"]) or None, "message": err["msg"]} for err in e.errors()]
        raise AppError(422, "VALIDATION_ERROR", "Some fields are invalid.", details)

    # 2) Business rule: one open application per email within 30 days.
    since = datetime.now(timezone.utc) - timedelta(days=DUPLICATE_WINDOW_DAYS)
    existing = db.scalar(
        select(Application.reference_id).where(
            Application.email == data.email,
            Application.status == ApplicationStatus.pending,
            Application.created_at >= since,
        )
    )
    if existing:
        raise AppError(409, "DUPLICATE_APPLICATION",
                       "An application with this email is already pending review. "
                       "Use your reference ID to check its status.")

    # 3) Validate and store the resume (server-side checks; never trust the browser).
    content, original_name = await storage.read_and_validate_pdf(resume)
    stored = storage.save_file(content, original_name)

    # 4) Insert the application + resume in one transaction. Retry on the rare
    #    reference-ID collision (guaranteed unique by a DB constraint).
    try:
        for attempt in range(5):
            app_row = Application(reference_id=new_reference_id(), **data.model_dump())
            app_row.resume = Resume(
                stored_filename=stored.stored_filename,
                original_filename=stored.original_filename,
                size_bytes=stored.size_bytes,
                sha256=stored.sha256,
            )
            db.add(app_row)
            try:
                db.flush()
                break
            except IntegrityError:
                db.rollback()
                if attempt == 4:
                    raise
        audit.record(db, user=None, action="application.submitted", entity_type="application",
                     entity_id=app_row.id, details={"reference_id": app_row.reference_id}, request=request)
        db.commit()
    except Exception:
        db.rollback()
        storage.delete_quietly(stored.stored_filename)  # don't leave orphan files
        raise

    return ApplicationSubmitted(
        reference_id=app_row.reference_id,
        status=app_row.status,
        submitted_at=app_row.created_at,
        message="Application submitted successfully. Save your reference ID to check your status later.",
    )


@router.get(
    "/applications/status",
    response_model=PublicStatus,
    dependencies=[Depends(lookup_limiter)],
    summary="Candidate checks their own status (reference ID + email must both match)",
)
def application_status(
    ref: str = Query(..., min_length=5, max_length=20),
    email: str = Query(..., min_length=3, max_length=255),
    db: Session = Depends(get_db),
):
    app_row = db.scalar(
        select(Application).where(
            Application.reference_id == ref.strip().upper(),
            Application.email == email.strip().lower(),
        )
    )
    if app_row is None:
        # Same message for "wrong ref" and "wrong email" so IDs can't be probed.
        raise AppError(404, "NOT_FOUND", "No application matches that reference ID and email.")
    return PublicStatus(
        reference_id=app_row.reference_id,
        full_name=app_row.full_name,
        status=app_row.status,
        submitted_at=app_row.created_at,
        updated_at=app_row.updated_at,
    )
