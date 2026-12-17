"""Audit trail. Rows are added to the caller's session so the log entry is
committed in the same transaction as the change it describes."""
from typing import Any

from fastapi import Request
from sqlalchemy.orm import Session

from app.core.deps import client_ip
from app.models import AuditLog, User


def record(
    db: Session,
    *,
    user: User | None,
    action: str,
    entity_type: str,
    entity_id: int | None,
    details: dict[str, Any] | None = None,
    request: Request | None = None,
) -> AuditLog:
    entry = AuditLog(
        user_id=user.id if user else None,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details,
        ip_address=client_ip(request) if request else None,
    )
    db.add(entry)
    return entry
