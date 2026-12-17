"""Pydantic request/response schemas. Server-side validation never relies on the client."""
import re
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models import ApplicationStatus, CertificateType, Qualification, UserRole

NAME_RE = re.compile(r"^[A-Za-z][A-Za-z .'\-]{1,99}$")
PHONE_RE = re.compile(r"^\+?[0-9]{10,15}$")
SKILL_RE = re.compile(r"^[\w .+#/\-]{1,50}$")


def _clean_name(v: str) -> str:
    v = " ".join(v.split())
    if not NAME_RE.match(v):
        raise ValueError("Use 2–100 letters, spaces, dots, apostrophes or hyphens.")
    return v


# ---------- Candidate application ----------
class ApplicationCreate(BaseModel):
    full_name: str
    email: EmailStr
    phone: str
    qualification: Qualification
    skills: list[str] = Field(min_length=1, max_length=20)
    experience_years: Decimal = Field(ge=0, le=60, decimal_places=1)
    experience_summary: str | None = Field(default=None, max_length=2000)

    @field_validator("full_name")
    @classmethod
    def v_name(cls, v: str) -> str:
        return _clean_name(v)

    @field_validator("email")
    @classmethod
    def v_email(cls, v: str) -> str:
        return v.lower()

    @field_validator("phone")
    @classmethod
    def v_phone(cls, v: str) -> str:
        v = re.sub(r"[\s\-()]", "", v)
        if not PHONE_RE.match(v):
            raise ValueError("Enter 10–15 digits, optionally starting with +.")
        return v

    @field_validator("skills")
    @classmethod
    def v_skills(cls, v: list[str]) -> list[str]:
        cleaned: list[str] = []
        seen: set[str] = set()
        for s in v:
            s = " ".join(s.split())
            if not s:
                continue
            if not SKILL_RE.match(s):
                raise ValueError(f"Invalid skill: '{s[:50]}'. Max 50 characters each.")
            if s.lower() not in seen:
                seen.add(s.lower())
                cleaned.append(s)
        if not cleaned:
            raise ValueError("Add at least one skill.")
        return cleaned

    @field_validator("experience_summary")
    @classmethod
    def v_summary(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        return v or None


class ApplicationSubmitted(BaseModel):
    reference_id: str
    status: ApplicationStatus
    submitted_at: datetime
    message: str


class PublicStatus(BaseModel):
    reference_id: str
    full_name: str
    status: ApplicationStatus
    submitted_at: datetime
    updated_at: datetime


# ---------- Auth & users ----------
class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    full_name: str
    email: str
    role: UserRole
    is_active: bool
    created_at: datetime


class LoginResponse(BaseModel):
    user: UserOut
    access_token: str
    token_type: str = "bearer"


class UserCreate(BaseModel):
    full_name: str
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: UserRole = UserRole.hr

    @field_validator("full_name")
    @classmethod
    def v_name(cls, v: str) -> str:
        return _clean_name(v)

    @field_validator("email")
    @classmethod
    def v_email(cls, v: str) -> str:
        return v.lower()

    @field_validator("password")
    @classmethod
    def v_password(cls, v: str) -> str:
        if not (re.search(r"[A-Za-z]", v) and re.search(r"\d", v)):
            raise ValueError("Password needs at least one letter and one number.")
        return v


class UserUpdate(BaseModel):
    is_active: bool | None = None
    role: UserRole | None = None


# ---------- HR dashboard ----------
class UserBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    full_name: str


class ResumeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    original_filename: str
    size_bytes: int
    uploaded_at: datetime


class RemarkOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    body: str
    created_at: datetime
    author: UserBrief


class StatusHistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    old_status: ApplicationStatus
    new_status: ApplicationStatus
    changed_at: datetime
    user: UserBrief


class CertificateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    certificate_id: str
    application_id: int
    recipient_name: str
    certificate_type: CertificateType
    issue_date: date
    created_at: datetime
    issuer: UserBrief


class ApplicationListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    reference_id: str
    full_name: str
    email: str
    qualification: Qualification
    skills: list[str]
    experience_years: Decimal
    status: ApplicationStatus
    created_at: datetime


class ApplicationDetail(ApplicationListItem):
    phone: str
    experience_summary: str | None
    version: int
    updated_at: datetime
    resume: ResumeOut | None
    remarks: list[RemarkOut]
    status_history: list[StatusHistoryOut]
    certificates: list[CertificateOut]


class Page(BaseModel):
    items: list[ApplicationListItem]
    total: int
    page: int
    page_size: int


class StatusUpdate(BaseModel):
    status: ApplicationStatus
    version: int = Field(ge=1, description="The version you last loaded; prevents overwriting a colleague's change.")


class RemarkCreate(BaseModel):
    body: str = Field(min_length=1, max_length=2000)

    @field_validator("body")
    @classmethod
    def v_body(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Remark cannot be empty.")
        return v


# ---------- Analytics ----------
class CountItem(BaseModel):
    key: str
    count: int


class AnalyticsSummary(BaseModel):
    total: int
    by_status: list[CountItem]
    by_qualification: list[CountItem]
    last_30_days: list[CountItem]


# ---------- Certificates ----------
class CertificateCreate(BaseModel):
    application_id: int
    certificate_type: CertificateType
    issue_date: date | None = None


# ---------- Audit ----------
class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    action: str
    entity_type: str
    entity_id: int | None
    details: dict | None
    ip_address: str | None
    created_at: datetime
    user: UserBrief | None


class AuditPage(BaseModel):
    items: list[AuditLogOut]
    total: int
    page: int
    page_size: int


# ---------- AI ----------
class AISuggestion(BaseModel):
    category: str
    reason: str


class AISummary(BaseModel):
    provider: str
    model: str | None
    skills: list[str]
    qualifications: list[str]
    experience_highlights: list[str]
    suggested_categories: list[AISuggestion]
    disclaimer: str
