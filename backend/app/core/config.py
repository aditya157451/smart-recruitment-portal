"""Application settings, loaded from environment variables / .env file."""
from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    APP_NAME: str = "Smart Recruitment & Candidate Management Portal"
    ENVIRONMENT: str = "development"  # development | test | production

    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/recruitment"

    # JWT / session
    JWT_SECRET: str = "change-me-in-.env"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_MINUTES: int = 60
    COOKIE_NAME: str = "access_token"
    COOKIE_SECURE: bool = False  # set True when served over HTTPS

    # CORS: comma-separated list of allowed frontend origins
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    # Uploads
    UPLOAD_DIR: Path = Path("./storage/resumes")
    MAX_UPLOAD_MB: int = 5

    # Rate limits (requests per window per client IP)
    RATE_LIMIT_ENABLED: bool = True
    LOGIN_RATE_LIMIT: int = 10
    APPLY_RATE_LIMIT: int = 5
    RATE_LIMIT_WINDOW_SECONDS: int = 60

    # AI resume assistant (optional bonus module)
    AI_PROVIDER: str = "local"  # "local" (rule-based, no data leaves server) or "openai"
    OPENAI_API_KEY: str | None = None
    OPENAI_MODEL: str = "gpt-4o-mini"

    # Seed accounts (demo only; override in .env)
    SEED_ADMIN_EMAIL: str = "admin@example.com"
    SEED_ADMIN_PASSWORD: str = "Admin@12345"
    SEED_HR_EMAIL: str = "hr@example.com"
    SEED_HR_PASSWORD: str = "Hr@12345"

    @field_validator("DATABASE_URL")
    @classmethod
    def use_psycopg_driver(cls, v: str) -> str:
        """Hosts like Render give 'postgres://' or 'postgresql://' URLs.
        SQLAlchemy needs the driver named, so rewrite them to psycopg 3."""
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix):]
        return v

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
