"""Recruitment analytics. Every figure is a SQL aggregate over stored rows."""
from datetime import date, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import cast, Date, func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_staff
from app.models import Application, ApplicationStatus, Qualification, User
from app.schemas import AnalyticsSummary, CountItem

router = APIRouter(prefix="/admin/analytics", tags=["HR – Analytics"])


@router.get("/summary", response_model=AnalyticsSummary)
def summary(db: Session = Depends(get_db), _: User = Depends(require_staff)):
    total = db.scalar(select(func.count(Application.id))) or 0

    status_counts = dict(db.execute(select(Application.status, func.count()).group_by(Application.status)).all())
    by_status = [CountItem(key=s.value, count=status_counts.get(s, 0)) for s in ApplicationStatus]

    qual_counts = dict(db.execute(select(Application.qualification, func.count()).group_by(Application.qualification)).all())
    by_qualification = [CountItem(key=q.value, count=qual_counts.get(q, 0)) for q in Qualification]

    start = date.today() - timedelta(days=29)
    day = cast(Application.created_at, Date)
    daily = dict(
        db.execute(select(day, func.count()).where(day >= start).group_by(day)).all()
    )
    last_30 = [
        CountItem(key=(start + timedelta(days=i)).isoformat(), count=daily.get(start + timedelta(days=i), 0))
        for i in range(30)
    ]
    return AnalyticsSummary(total=total, by_status=by_status, by_qualification=by_qualification, last_30_days=last_30)
