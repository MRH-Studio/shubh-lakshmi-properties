#!/usr/bin/env bash
set -euo pipefail

DEPLOY_ROOT="/home/mrh123/data/Project-3"
APP_DIR="${DEPLOY_ROOT}/app"
CONFIG_DIR="${DEPLOY_ROOT}/config"
ENV_FILE="${CONFIG_DIR}/.env"

mkdir -p "${APP_DIR}" "${CONFIG_DIR}" "${DEPLOY_ROOT}/uploads/properties" \
  "${DEPLOY_ROOT}/uploads/branding" "${DEPLOY_ROOT}/uploads/content" \
  "${DEPLOY_ROOT}/temp" "${DEPLOY_ROOT}/logs"

if [[ "${CREATE_ONLY:-0}" == "1" ]]; then
  echo "Project-3 directory and subdirectories created"
  exit 0
fi

if [[ "${DEPLOY_ROOT}" != "/home/mrh123/data/Project-3" ]]; then
  echo "Refusing deployment outside authorized directory" >&2
  exit 1
fi

command -v tar >/dev/null 2>&1 || {
  echo "tar is required on the self-hosted runner" >&2
  exit 1
}
command -v docker >/dev/null 2>&1 || {
  echo "docker is required on the self-hosted runner" >&2
  exit 1
}
test -f "${ENV_FILE}" || {
  if [[ -z "${MONGODB_URI:-}" || -z "${COOKIE_SECRET:-}" ||
        -z "${SESSION_SECRET:-}" || -z "${PUBLIC_URL:-}" ||
        -z "${ADMIN_EMAIL:-}" || -z "${ADMIN_PASSWORD:-}" ]]; then
    echo "Production configuration is missing and required GitHub secrets were not supplied" >&2
    exit 1
  fi
  {
    printf 'NODE_ENV=production\n'
    printf 'PORT=%s\n' "${PORT:-3001}"
    printf 'PUBLIC_URL=%s\n' "${PUBLIC_URL}"
    printf 'MONGODB_URI=%s\n' "${MONGODB_URI}"
    printf 'COOKIE_SECRET=%s\n' "${COOKIE_SECRET}"
    printf 'SESSION_SECRET=%s\n' "${SESSION_SECRET}"
    printf 'ADMIN_EMAIL=%s\n' "${ADMIN_EMAIL}"
    printf 'ADMIN_PASSWORD=%s\n' "${ADMIN_PASSWORD}"
    printf 'STORAGE_ROOT=%s\n' "${STORAGE_ROOT:-/home/mrh123/data/Project-3}"
    printf 'STORAGE_LIMIT_BYTES=%s\n' "${STORAGE_LIMIT_BYTES:-5000000000}"
    printf 'ENV_FILE=%s\n' "${ENV_FILE}"
  } > "${ENV_FILE}"
  chmod 600 "${ENV_FILE}"
}

tar \
  --exclude='./.git' \
  --exclude='./node_modules' \
  --exclude='./dist' \
  --exclude='./uploads' \
  --exclude='./temp' \
  --exclude='./config' \
  --exclude='./logs' \
  --exclude='./.env' \
  -cf - . | tar -xf - -C "${APP_DIR}"

bash "${APP_DIR}/scripts/rotate-logs.sh"
find "${DEPLOY_ROOT}/temp" -type f -mtime +1 -delete

IMAGE_NAME="shubh-lakshmi-properties"
IMAGE_TAG="${IMAGE_NAME}:${GITHUB_SHA:-latest}"
CONTAINER_NAME="shubh-lakshmi-properties"

docker build --pull --tag "${IMAGE_TAG}" "${APP_DIR}"
docker image tag "${IMAGE_TAG}" "${IMAGE_NAME}:latest"

docker rm -f "${CONTAINER_NAME}" >/dev/null 2>&1 || true
docker run -d \
  --name "${CONTAINER_NAME}" \
  --restart unless-stopped \
  --init \
  --read-only \
  --user "$(id -u):$(id -g)" \
  --tmpfs /tmp:rw,noexec,nosuid,size=64m \
  --mount "type=bind,source=${DEPLOY_ROOT},target=/data/Project-3,bind-propagation=rprivate" \
  --env-file "${ENV_FILE}" \
  --env "ENV_FILE=/data/Project-3/config/.env" \
  --env "STORAGE_ROOT=/data/Project-3" \
  --env "NODE_ENV=production" \
  --publish "127.0.0.1:${PORT:-3001}:${PORT:-3001}" \
  "${IMAGE_TAG}"

PORT_VALUE="$(
  node -e "require('dotenv').config({path:'${ENV_FILE}',quiet:true}); process.stdout.write(process.env.PORT || '3001')"
)"

if [[ ! "${PORT_VALUE}" =~ ^[0-9]+$ ]]; then
  echo "Invalid application port: ${PORT_VALUE}" >&2
  exit 1
fi

if ! curl --fail --retry 12 --retry-delay 5 --retry-connrefused \
  "http://127.0.0.1:${PORT_VALUE}/api/health"; then
  echo "Application health check failed" >&2
  docker logs --tail 120 "${CONTAINER_NAME}" >&2 || true
  docker inspect "${CONTAINER_NAME}" >&2 || true
  exit 1
fi

if ! curl --fail --retry 12 --retry-delay 5 --retry-connrefused \
  "http://127.0.0.1:${PORT_VALUE}/api/health/db"; then
  echo "Database health check failed" >&2
  docker logs --tail 120 "${CONTAINER_NAME}" >&2 || true
  exit 1
fi

docker exec \
  --env "STORAGE_ROOT=/data/Project-3" \
  --env "ENV_FILE=/data/Project-3/config/.env" \
  "${CONTAINER_NAME}" node scripts/storage-check.js
