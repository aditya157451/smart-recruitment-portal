"""FastAPI entry point."""
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import ai, analytics, applications, auth, certificates, public, users
from app.core.config import settings
from app.core.errors import register_error_handlers

API_PREFIX = "/api/v1"

app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description=(
        "Technical assessment project. Candidates submit applications with a PDF resume; "
        "authorised HR/Admin users review them. All data is synthetic demo data.\n\n"
        "**Auth:** call `POST /api/v1/auth/login`, then click *Authorize* and paste the `access_token`."
    ),
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,  # needed for the httpOnly auth cookie
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    return response


register_error_handlers(app)

for r in (public.router, auth.router, applications.router, ai.router, analytics.router, certificates.router, users.router):
    app.include_router(r, prefix=API_PREFIX)


@app.get("/health", tags=["Health"])
def health():
    return {"status": "ok"}
