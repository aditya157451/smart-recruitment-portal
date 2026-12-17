"""FastAPI dependencies: current user, role guards, rate limiting."""
import time
from collections import defaultdict, deque
from collections.abc import Callable

import jwt
from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import decode_access_token
from app.models import User, UserRole


def _token_from_request(request: Request) -> str | None:
    # 1) httpOnly cookie set by /auth/login (used by the React app)
    token = request.cookies.get(settings.COOKIE_NAME)
    if token:
        return token
    # 2) Authorization: Bearer <token> (used by Swagger UI, scripts and tests)
    auth = request.headers.get("Authorization", "")
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    return None


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = _token_from_request(request)
    if not token:
        raise AppError(401, "NOT_AUTHENTICATED", "Please sign in.")
    try:
        payload = decode_access_token(token)
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise AppError(401, "INVALID_TOKEN", "Your session is invalid or has expired. Please sign in again.")

    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise AppError(401, "INVALID_TOKEN", "Your account is not active.")
    return user


def require_roles(*roles: UserRole) -> Callable[..., User]:
    """Dependency factory. Access is checked on the server for every request;
    hiding buttons in the UI is only a convenience, not a security control."""

    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise AppError(403, "FORBIDDEN", "You do not have permission to perform this action.")
        return user

    return checker


require_staff = require_roles(UserRole.hr, UserRole.admin)
require_admin = require_roles(UserRole.admin)


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


class RateLimiter:
    """Simple in-memory sliding-window limiter per client IP.

    Good enough for a single-instance demo. With several API instances this
    would move to Redis so that all instances share the counters.
    """

    def __init__(self, name: str, limit_getter: Callable[[], int]):
        self.name = name
        self.limit_getter = limit_getter
        self.hits: dict[str, deque[float]] = defaultdict(deque)

    def __call__(self, request: Request) -> None:
        if not settings.RATE_LIMIT_ENABLED:
            return
        now = time.monotonic()
        window = settings.RATE_LIMIT_WINDOW_SECONDS
        q = self.hits[client_ip(request)]
        while q and now - q[0] > window:
            q.popleft()
        if len(q) >= self.limit_getter():
            raise AppError(429, "RATE_LIMITED", "Too many requests. Please wait a minute and try again.")
        q.append(now)

    def reset(self) -> None:
        self.hits.clear()


login_limiter = RateLimiter("login", lambda: settings.LOGIN_RATE_LIMIT)
apply_limiter = RateLimiter("apply", lambda: settings.APPLY_RATE_LIMIT)
lookup_limiter = RateLimiter("lookup", lambda: settings.APPLY_RATE_LIMIT * 4)
