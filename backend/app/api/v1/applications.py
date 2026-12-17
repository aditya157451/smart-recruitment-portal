"""HR dashboard endpoints: list, detail, status changes, remarks, resume access."""
from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import FileResponse
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.deps import require_staff
from app.core.errors import AppError
from app.models import Application, ApplicationStatus, Qualification, Remark, StatusHistory, User
from app.schemas import ApplicationDetail, Page, RemarkCreate, RemarkOut, StatusUpdate
from app.services import audit, storage

router = APIRouter(prefix="/admin/applications", tags=["HR – Applications"])

SORTS = {
    "newest": Application.created_at.desc(),
    "oldest": Application.created_at.asc(),
    "name": Application.full_name.asc(),
    "experience": Application.experience_years.desc(),
}


def _get_or_404(db: Session, app_id: int, detailed: bool = False) -> Application:
    stmt = select(Application).where(Application.id == app_id)
    if detailed:
        stmt = stmt.options(
            selectinload(Application.resume),
            selectinload(Application.remarks).selectinload(Remark.author),
            selectinload(Application.status_history).selectinload(StatusHistory.user),
            selectinload(Application.certificates),
        )
    app_row = db.scalar(stmt)
    if app_row is None:
        raise AppError(404, "NOT_FOUND", "Application not found.")
    return app_row


@router.get("", response_model=Page, summary="Search and filter applications (paginated)")
def list_applications(
    search: str | None = Query(None, max_length=100, description="Name, email, reference ID or skill"),
    status: ApplicationStatus | None = None,
    qualification: Qualification | None = None,
    min_experience: float | None = Query(None, ge=0, le=60),
    sort: str = Query("newest", pattern="^(newest|oldest|name|experience)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_staff),
):
    filters = []
    if search:
        term = f"%{search.strip()}%"
        filters.append(
            or_(
                Application.full_name.ilike(term),
                Application.email.ilike(term),
                Application.reference_id.ilike(term),
                func.array_to_string(Application.skills, ",").ilike(term),
            )
        )
    if status:
        filters.append(Application.status == status)
    if qualification:
        filters.append(Application.qualification == qualification)
    if min_experience is not None:
        filters.append(Application.experience_years >= min_experience)

    total = db.scalar(select(func.count(Application.id)).where(*filters)) or 0
    rows = db.scalars(
        select(Application)
        .where(*filters)
        .order_by(SORTS[sort], Application.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return Page(items=rows, total=total, page=page, page_size=page_size)


@router.get("/{app_id}", response_model=ApplicationDetail)
def get_application(app_id: int, db: Session = Depends(get_db), _: User = Depends(require_staff)):
    return _get_or_404(db, app_id, detailed=True)


@router.patch("/{app_id}/status", response_model=ApplicationDetail, summary="Change status (optimistic locking)")
def change_status(
    app_id: int,
    body: StatusUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    current = _get_or_404(db, app_id)
    old_status = current.status
    if old_status == body.status:
        raise AppError(400, "NO_CHANGE", f"Application is already '{body.status.value}'.")

    # Atomic compare-and-set: only succeeds if nobody changed the row since the
    # client loaded it. Two HR users clicking at the same moment -> one wins,
    # the other gets 409 and reloads. No silent overwrite.
    result = db.execute(
        update(Application)
        .where(Application.id == app_id, Application.version == body.version)
        .values(status=body.status, version=Application.version + 1, updated_at=func.now())
        .returning(Application.id)
    )
    if result.first() is None:
        db.rollback()
        raise AppError(409, "VERSION_CONFLICT",
                       "Someone else updated this application. Reload to see the latest status, then try again.")

    db.add(StatusHistory(application_id=app_id, old_status=old_status, new_status=body.status, changed_by=user.id))
    audit.record(db, user=user, action="application.status_changed", entity_type="application", entity_id=app_id,
                 details={"from": old_status.value, "to": body.status.value}, request=request)
    db.commit()
    db.expire_all()
    return _get_or_404(db, app_id, detailed=True)


@router.post("/{app_id}/remarks", response_model=RemarkOut, status_code=201)
def add_remark(
    app_id: int,
    body: RemarkCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    _get_or_404(db, app_id)
    remark = Remark(application_id=app_id, author_id=user.id, body=body.body)
    db.add(remark)
    db.flush()
    audit.record(db, user=user, action="application.remark_added", entity_type="application", entity_id=app_id,
                 details={"remark_id": remark.id}, request=request)
    db.commit()
    db.refresh(remark)
    return remark


@router.get("/{app_id}/resume", summary="Stream the resume PDF (authorised staff only)",
            response_class=FileResponse)
def download_resume(
    app_id: int,
    request: Request,
    download: bool = False,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    app_row = _get_or_404(db, app_id, detailed=True)
    if app_row.resume is None:
        raise AppError(404, "NOT_FOUND", "This application has no resume.")
    path = storage.resolve_path(app_row.resume.stored_filename)
    audit.record(db, user=user, action="resume.viewed", entity_type="application", entity_id=app_id, request=request)
    db.commit()
    safe_name = f"{app_row.reference_id}_resume.pdf"
    return FileResponse(
        path,
        media_type="application/pdf",
        filename=safe_name,
        content_disposition_type="attachment" if download else "inline",
        headers={
            "Cache-Control": "no-store, private",
            "X-Content-Type-Options": "nosniff",
        },
    )
