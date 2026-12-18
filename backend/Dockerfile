FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY requirements.txt requirements-dev.txt ./
RUN pip install --no-cache-dir -r requirements-dev.txt

COPY . .
# Strip Windows line endings so the entrypoint runs even if it was saved on Windows.
RUN sed -i 's/\r$//' docker-entrypoint.sh

# Run as a non-root user; resumes live in a volume owned by this user.
RUN useradd --create-home appuser && mkdir -p /data/resumes && chown -R appuser /data /app
USER appuser

ENV UPLOAD_DIR=/data/resumes
EXPOSE 8000
CMD ["sh", "./docker-entrypoint.sh"]
