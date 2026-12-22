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

mkdir -p "${APP_DIR}/dist"
tar -C dist -cf - . | tar -xf - -C "${APP_DIR}/dist"
npm ci --omit=dev --prefix "${APP_DIR}"

PM2_BIN="${APP_DIR}/node_modules/pm2/bin/pm2"
test -f "${PM2_BIN}" || {
  echo "Project-local pm2 binary is missing" >&2
  exit 1
}

bash "${APP_DIR}/scripts/rotate-logs.sh"
find "${DEPLOY_ROOT}/temp" -type f -mtime +1 -delete

node "${PM2_BIN}" startOrReload "${APP_DIR}/ecosystem.config.cjs" --update-env

PORT_VALUE="$(
  node -e "require('dotenv').config({path:'${ENV_FILE}',quiet:true}); process.stdout.write(process.env.PORT || '3001')"
)"

if [[ ! "${PORT_VALUE}" =~ ^[0-9]+$ ]]; then
  echo "Invalid application port: ${PORT_VALUE}" >&2
  exit 1
fi

curl --fail --retry 12 --retry-delay 5 --retry-connrefused \
  "http://127.0.0.1:${PORT_VALUE}/api/health"
curl --fail --retry 12 --retry-delay 5 --retry-connrefused \
  "http://127.0.0.1:${PORT_VALUE}/api/health/db"

node "${APP_DIR}/scripts/storage-check.js"
