"""HR/Admin sign-in. The JWT is set as an httpOnly cookie (not readable by
JavaScript, so an XSS bug cannot steal it) and also returned in the body for
Swagger/API clients that use the Authorization header."""
from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_current_user, login_limiter
from app.core.errors import AppError
from app.core.security import DUMMY_HASH, create_access_token, verify_password
from app.models import User
from app.schemas import LoginRequest, LoginResponse, UserOut
from app.services import audit

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/login", response_model=LoginResponse, dependencies=[Depends(login_limiter)])
def login(body: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    # Always run bcrypt so response time doesn't reveal whether the email exists.
    ok = verify_password(body.password, user.password_hash if user else DUMMY_HASH)
    if not user or not ok:
        audit.record(db, user=None, action="auth.login_failed", entity_type="user",
                     entity_id=user.id if user else None, details={"email": body.email.lower()}, request=request)
        db.commit()
        raise AppError(401, "INVALID_CREDENTIALS", "Incorrect email or password.")
    if not user.is_active:
        raise AppError(403, "ACCOUNT_DISABLED", "This account has been deactivated. Contact an administrator.")

    token = create_access_token(user.id, user.role.value)
    response.set_cookie(
        key=settings.COOKIE_NAME,
        value=token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        max_age=settings.ACCESS_TOKEN_MINUTES * 60,
        path="/",
    )
    audit.record(db, user=user, action="auth.login", entity_type="user", entity_id=user.id, request=request)
    db.commit()
    return LoginResponse(user=UserOut.model_validate(user), access_token=token)


@router.post("/logout", status_code=204)
def logout(response: Response):
    response.delete_cookie(settings.COOKIE_NAME, path="/")
    response.status_code = 204
    return response


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user
