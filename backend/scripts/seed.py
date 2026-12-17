"""Seed demo data: an Admin, an HR user and synthetic candidates with generated
PDF resumes. All people are fictional (generated with Faker).

Usage (from backend/):  python -m scripts.seed [--applications 40] [--reset]
"""
import argparse
import io
import random
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from faker import Faker
from sqlalchemy import select, text

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import (
    Application,
    ApplicationStatus,
    AuditLog,
    Qualification,
    Remark,
    Resume,
    StatusHistory,
    User,
    UserRole,
)
from app.services.identifiers import new_reference_id
from app.services.storage import save_file

fake = Faker("en_IN")
Faker.seed(2026)
random.seed(2026)

SKILL_SETS = [
    ["Python", "FastAPI", "PostgreSQL", "Docker"],
    ["JavaScript", "React", "TypeScript", "CSS"],
    ["Python", "Machine Learning", "PyTorch", "Pandas"],
    ["Java", "Spring", "MySQL", "AWS"],
    ["SQL", "Excel", "Power BI", "Statistics"],
    ["Figma", "UI/UX", "HTML", "CSS"],
    ["Kubernetes", "Docker", "Terraform", "Linux"],
    ["Flutter", "Android", "Kotlin"],
    ["Selenium", "Pytest", "Testing", "Jest"],
    ["Recruitment", "Communication", "Excel"],
]


def resume_pdf(name: str, email: str, qualification: str, skills: list[str], years: Decimal) -> bytes:
    """One-page synthetic resume built with ReportLab (pure Python, works on Windows)."""
    from reportlab.lib.colors import HexColor
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    _, h = A4
    y = h - 60
    c.setFillColor(HexColor("#b91c1c"))
    c.setFont("Helvetica", 9)
    c.drawString(50, y, "SYNTHETIC DEMO RESUME - fictional person")
    c.setFillColor(HexColor("#111827"))
    c.setFont("Helvetica-Bold", 20)
    c.drawString(50, y - 28, name)
    c.setFont("Helvetica", 11)
    c.drawString(50, y - 46, email)
    sections = [
        ("Education", f"{qualification} - {fake.city()} Institute of Technology"),
        ("Skills", ", ".join(skills)),
        ("Experience", f"{years} years. {fake.sentence(nb_words=14)}"),
    ]
    y -= 84
    for title, text in sections:
        c.setFont("Helvetica-Bold", 13)
        c.drawString(50, y, title)
        c.setFont("Helvetica", 11)
        c.drawString(50, y - 18, text[:95])
        y -= 52
    c.showPage()
    c.save()
    return buf.getvalue()


QUAL_LABEL = {
    Qualification.high_school: "High School",
    Qualification.diploma: "Diploma in Engineering",
    Qualification.bachelors: "B.Tech in Computer Science",
    Qualification.masters: "M.Tech in Computer Science",
    Qualification.doctorate: "PhD in Computer Science",
    Qualification.other: "Professional Certification",
}


def ensure_user(db, email: str, name: str, password: str, role: UserRole) -> User:
    user = db.scalar(select(User).where(User.email == email))
    if user:
        return user
    user = User(full_name=name, email=email, password_hash=hash_password(password), role=role)
    db.add(user)
    db.flush()
    return user


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--applications", type=int, default=40)
    parser.add_argument("--reset", action="store_true", help="Delete existing applications first")
    args = parser.parse_args()

    db = SessionLocal()
    try:
        if args.reset:
            db.execute(text("TRUNCATE applications, audit_logs RESTART IDENTITY CASCADE"))
            db.commit()

        admin = ensure_user(db, settings.SEED_ADMIN_EMAIL, "Demo Admin", settings.SEED_ADMIN_PASSWORD, UserRole.admin)
        hr = ensure_user(db, settings.SEED_HR_EMAIL, "Demo HR", settings.SEED_HR_PASSWORD, UserRole.hr)
        db.commit()

        existing = db.query(Application).count()
        if existing and not args.reset:
            print(f"{existing} applications already exist; skipping candidates (use --reset to recreate).")
            return

        weights = [0.45, 0.25, 0.2, 0.1]
        for i in range(args.applications):
            name = fake.name()
            email = f"{name.lower().replace(' ', '.').replace('..', '.')}.{i}@example.com"
            qual = random.choices(list(Qualification), weights=[1, 2, 6, 3, 1, 1])[0]
            skills = random.choice(SKILL_SETS)
            years = Decimal(str(round(random.uniform(0, 12) * 2) / 2))
            status = random.choices(list(ApplicationStatus), weights=weights)[0]
            created = datetime.now(timezone.utc) - timedelta(days=random.randint(0, 28), hours=random.randint(0, 23))

            stored = save_file(resume_pdf(name, email, QUAL_LABEL[qual], skills, years), f"{name.replace(' ', '_')}.pdf")
            app_row = Application(
                reference_id=new_reference_id(), full_name=name, email=email,
                phone=f"+91{random.randint(6000000000, 9999999999)}",
                qualification=qual, skills=skills, experience_years=years,
                experience_summary=fake.sentence(nb_words=14), status=status,
                version=1 if status == ApplicationStatus.pending else 2,
                created_at=created, updated_at=created,
            )
            app_row.resume = Resume(stored_filename=stored.stored_filename, original_filename=stored.original_filename,
                                    size_bytes=stored.size_bytes, sha256=stored.sha256)
            db.add(app_row)
            db.flush()
            db.add(AuditLog(action="application.submitted", entity_type="application", entity_id=app_row.id,
                            details={"reference_id": app_row.reference_id, "seed": True}, created_at=created))
            if status != ApplicationStatus.pending:
                by = random.choice([admin, hr])
                db.add(StatusHistory(application_id=app_row.id, old_status=ApplicationStatus.pending,
                                     new_status=status, changed_by=by.id, changed_at=created + timedelta(days=1)))
                db.add(AuditLog(user_id=by.id, action="application.status_changed", entity_type="application",
                                entity_id=app_row.id, details={"from": "pending", "to": status.value, "seed": True},
                                created_at=created + timedelta(days=1)))
                db.add(Remark(application_id=app_row.id, author_id=by.id,
                              body=random.choice(["Strong fundamentals in the phone screen.",
                                                  "Portfolio reviewed; projects relevant to the role.",
                                                  "Skills do not match current openings.",
                                                  "Good communication; schedule technical round."]),
                              created_at=created + timedelta(days=1)))
        db.commit()
        print(f"Seeded {args.applications} synthetic applications.")
        print(f"Admin: {settings.SEED_ADMIN_EMAIL} / HR: {settings.SEED_HR_EMAIL} (passwords from .env)")
    finally:
        db.close()


if __name__ == "__main__":
    main()
