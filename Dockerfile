# syntax=docker/dockerfile:1
# Shubh Lakshmi Properties — single production image.
# Secrets are injected at runtime.

# ---------- 1. Frontend ----------
FROM node:20-alpine AS frontend

WORKDIR /src/frontend

ENV NODE_OPTIONS="--max-old-space-size=512"

COPY frontend/package.json frontend/yarn.lock ./

RUN --mount=type=cache,id=slp-yarn-cache,target=/usr/local/share/.cache/yarn \
    sed -i 's|https://registry.yarnpkg.com|https://registry.npmjs.org|g' yarn.lock \
    && yarn config set registry https://registry.npmjs.org \
    && yarn install \
       --frozen-lockfile \
       --non-interactive \
       --network-concurrency 1 \
       --network-timeout 120000 \
       --cache-folder /usr/local/share/.cache/yarn

COPY frontend/ ./

RUN yarn typecheck && yarn build

# ---------- 2. Python dependencies ----------
FROM python:3.11-slim AS pydeps

ENV PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_NO_CACHE_DIR=1

COPY backend/requirements-prod.txt /tmp/requirements-prod.txt

RUN python -m venv /opt/venv \
    && /opt/venv/bin/pip install -q -r /tmp/requirements-prod.txt

# ---------- 3. Backend tests ----------
FROM pydeps AS backend-test

RUN /opt/venv/bin/pip install -q pytest pytest-xdist pytest-asyncio

WORKDIR /srv/backend

COPY backend/ ./

ENV MONGO_URL=mongodb://127.0.0.1:1 \
    DB_NAME=ci \
    STORAGE_DIR=/tmp/slp-ci-storage

RUN mkdir -p /tmp/slp-ci-storage \
    && /opt/venv/bin/python -m compileall -q . \
    && /opt/venv/bin/python -c "import server" \
    && /opt/venv/bin/python -m pytest -q -p no:cacheprovider -n 0 tests/test_storage_quota.py

# ---------- 4. Production runtime ----------
FROM python:3.11-slim AS runtime

ENV PATH=/opt/venv/bin:$PATH \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOME=/tmp \
    APP_PORT=3001 \
    STORAGE_DIR=/home/mrh123/data/Project-3 \
    STORAGE_QUOTA_BYTES=5000000000 \
    FORWARDED_ALLOW_IPS=127.0.0.1,172.16.0.0/12

COPY --from=pydeps /opt/venv /opt/venv

WORKDIR /srv/backend

COPY backend/ ./

RUN rm -rf tests .env __pycache__ pytest.ini

COPY deploy/storage_check.py /srv/deploy/storage_check.py

COPY --from=frontend /src/frontend/dist /srv/frontend/dist

ENV STATIC_DIR=/srv/frontend/dist

USER 65534:65534

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request,sys; sys.exit(0 if b'\"status\":\"ok\"' in urllib.request.urlopen('http://127.0.0.1:3001/api/health', timeout=4).read() else 1)"

CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "3001", "--workers", "1", "--proxy-headers", "--no-server-header"]