"""Resume upload validation and private storage.

Checks run on the server regardless of what the browser already checked:
1. filename extension is .pdf
2. declared content type is application/pdf
3. size is within MAX_UPLOAD_MB (read in chunks, stops early)
4. file starts with the PDF magic bytes "%PDF-"
5. the file can actually be parsed as a PDF with at least one page
Files are saved under a random UUID name, outside any public folder.
"""
import hashlib
import io
import os
import uuid
from dataclasses import dataclass
from pathlib import Path

import pdfplumber
from fastapi import UploadFile

from app.core.config import settings
from app.core.errors import AppError

CHUNK = 64 * 1024
ALLOWED_CONTENT_TYPES = {"application/pdf", "application/x-pdf"}


@dataclass
class StoredFile:
    stored_filename: str
    original_filename: str
    size_bytes: int
    sha256: str


def _safe_original_name(name: str | None) -> str:
    base = os.path.basename(name or "resume.pdf").replace("\x00", "")
    return base[:255] or "resume.pdf"


async def read_and_validate_pdf(file: UploadFile) -> tuple[bytes, str]:
    original = _safe_original_name(file.filename)
    if not original.lower().endswith(".pdf"):
        raise AppError(415, "INVALID_FILE_TYPE", "Resume must be a PDF file (.pdf).")
    if (file.content_type or "").lower() not in ALLOWED_CONTENT_TYPES:
        raise AppError(415, "INVALID_FILE_TYPE", "Resume must be a PDF file (application/pdf).")

    limit = settings.max_upload_bytes
    buf = io.BytesIO()
    total = 0
    while chunk := await file.read(CHUNK):
        total += len(chunk)
        if total > limit:
            raise AppError(413, "FILE_TOO_LARGE", f"Resume must be {settings.MAX_UPLOAD_MB} MB or smaller.")
        buf.write(chunk)
    data = buf.getvalue()

    if total == 0:
        raise AppError(400, "EMPTY_FILE", "The uploaded resume is empty.")
    if not data.startswith(b"%PDF-"):
        raise AppError(415, "INVALID_FILE_CONTENT", "The file is not a valid PDF (content check failed).")
    try:
        with pdfplumber.open(io.BytesIO(data)) as pdf:
            if len(pdf.pages) == 0:
                raise ValueError("no pages")
    except Exception:
        raise AppError(415, "INVALID_FILE_CONTENT", "The PDF could not be read. It may be corrupted.")
    return data, original


def save_file(data: bytes, original_filename: str) -> StoredFile:
    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)
    stored = f"{uuid.uuid4().hex}.pdf"
    path = upload_dir / stored
    # "xb" = fail if the file exists; never overwrite.
    with open(path, "xb") as fh:
        fh.write(data)
    os.chmod(path, 0o600)
    return StoredFile(
        stored_filename=stored,
        original_filename=original_filename,
        size_bytes=len(data),
        sha256=hashlib.sha256(data).hexdigest(),
    )


def resolve_path(stored_filename: str) -> Path:
    """Return the on-disk path, guarding against path traversal."""
    base = Path(settings.UPLOAD_DIR).resolve()
    path = (base / stored_filename).resolve()
    if base not in path.parents:
        raise AppError(400, "BAD_PATH", "Invalid file reference.")
    if not path.is_file():
        raise AppError(404, "FILE_MISSING", "The resume file could not be found.")
    return path


def delete_quietly(stored_filename: str) -> None:
    try:
        (Path(settings.UPLOAD_DIR) / stored_filename).unlink(missing_ok=True)
    except OSError:
        pass


def extract_text(stored_filename: str, max_pages: int = 5) -> str:
    path = resolve_path(stored_filename)
    parts: list[str] = []
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages[:max_pages]:
            parts.append(page.extract_text() or "")
    return "\n".join(parts)
