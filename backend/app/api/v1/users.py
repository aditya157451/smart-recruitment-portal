"""Admin-only: manage HR/Admin accounts and view the audit trail."""
from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.deps import require_admin
from app.core.errors import AppError
from app.core.security import hash_password
from app.models import AuditLog, User, UserRole
from app.schemas import AuditPage, UserCreate, UserOut, UserUpdate
from app.services import audit

router = APIRouter(prefix="/admin", tags=["Admin only"])


@router.get("/users", response_model=list[UserOut])
def list_users(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    return db.scalars(select(User).order_by(User.created_at)).all()


@router.post("/users", response_model=UserOut, status_code=201)
def create_user(body: UserCreate, request: Request, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    if db.scalar(select(User.id).where(User.email == body.email)):
        raise AppError(409, "EMAIL_TAKEN", "A user with this email already exists.")
    user = User(full_name=body.full_name, email=body.email, password_hash=hash_password(body.password), role=body.role)
    db.add(user)
    db.flush()
    audit.record(db, user=admin, action="user.created", entity_type="user", entity_id=user.id,
                 details={"email": user.email, "role": user.role.value}, request=request)
    db.commit()
    return user


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user(user_id: int, body: UserUpdate, request: Request, db: Session = Depends(get_db),
                admin: User = Depends(require_admin)):
    user = db.get(User, user_id)
    if user is None:
        raise AppError(404, "NOT_FOUND", "User not found.")
    if user.id == admin.id and (body.is_active is False or (body.role and body.role != UserRole.admin)):
        raise AppError(400, "SELF_LOCKOUT", "You cannot deactivate or demote your own account.")
    changes = body.model_dump(exclude_none=True)
    if not changes:
        raise AppError(400, "NO_CHANGE", "Nothing to update.")
    for k, v in changes.items():
        setattr(user, k, v)
    audit.record(db, user=admin, action="user.updated", entity_type="user", entity_id=user.id,
                 details={k: (v.value if hasattr(v, "value") else v) for k, v in changes.items()}, request=request)
    db.commit()
    return user


@router.get("/audit-logs", response_model=AuditPage)
def audit_logs(
    action: str | None = Query(None, max_length=50),
    entity_type: str | None = Query(None, max_length=30),
    entity_id: int | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    filters = []
    if action:
        filters.append(AuditLog.action == action)
    if entity_type:
        filters.append(AuditLog.entity_type == entity_type)
    if entity_id is not None:
        filters.append(AuditLog.entity_id == entity_id)
    total = db.scalar(select(func.count(AuditLog.id)).where(*filters)) or 0
    rows = db.scalars(
        select(AuditLog).where(*filters).options(selectinload(AuditLog.user))
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    return AuditPage(items=rows, total=total, page=page, page_size=page_size)
