#!/bin/sh
set -e
echo "Applying database migrations..."
alembic upgrade head
if [ "${SEED_DEMO_DATA:-true}" = "true" ]; then
  python -m scripts.seed --applications "${SEED_APPLICATIONS:-40}"
fi
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips="*"
