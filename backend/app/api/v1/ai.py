"""Optional bonus: advisory AI resume summary. Never changes application status."""
from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api.v1.applications import _get_or_404
from app.core.database import get_db
from app.core.deps import require_staff
from app.core.errors import AppError
from app.models import User
from app.schemas import AISummary
from app.services import ai, audit, storage

router = APIRouter(prefix="/admin/applications", tags=["HR – AI assistant (bonus)"])


@router.post("/{app_id}/ai-summary", response_model=AISummary)
def ai_summary(app_id: int, request: Request, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    app_row = _get_or_404(db, app_id, detailed=True)
    if app_row.resume is None:
        raise AppError(404, "NOT_FOUND", "This application has no resume.")
    try:
        text = storage.extract_text(app_row.resume.stored_filename)
    except AppError:
        raise
    except Exception:
        text = ""
    result = ai.summarise(app_row, text)
    audit.record(db, user=user, action="ai.summary_generated", entity_type="application", entity_id=app_id,
                 details={"provider": result.provider}, request=request)
    db.commit()
    return result
