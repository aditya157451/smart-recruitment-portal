"""Human-friendly unique IDs. Uniqueness is guaranteed by UNIQUE constraints in
the database; callers retry on a (very unlikely) collision."""
import secrets
from datetime import datetime, timezone

# No 0/O/1/I to avoid confusion when read aloud or typed.
ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"


def _code(n: int) -> str:
    return "".join(secrets.choice(ALPHABET) for _ in range(n))


def new_reference_id() -> str:
    return f"DRS-{datetime.now(timezone.utc).year}-{_code(6)}"


def new_certificate_id() -> str:
    return f"DEMO-CERT-{datetime.now(timezone.utc).year}-{_code(6)}"
