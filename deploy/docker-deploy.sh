#!/usr/bin/env bash
# Run the Shubh Lakshmi Properties container on the self-hosted VPS.
#
#   usage: deploy/docker-deploy.sh <image:tag>
#
# - Credentials come ONLY from this process's environment (GitHub Repository
#   Secrets). They are forwarded with `-e NAME` (name only), so values never
#   appear on the command line, in logs, on disk, or inside the image.
# - Persistent data stays in /home/mrh123/data/Project-3 (bind-mounted at the
#   same path): uploads, temp, logs. MongoDB data is external (MONGO_URL).
# - `--restart unless-stopped` brings the app back after a VPS reboot.
# - If the new container fails its health check, the previous one is restored.
set -euo pipefail

IMAGE="${1:?usage: docker-deploy.sh <image:tag>}"
NAME="${CONTAINER_NAME:-shubh-lakshmi-web}"
ROOT="/home/mrh123/data/Project-3"
PORT="${HOST_PORT:-3001}"
BIND="${HOST_BIND:-0.0.0.0}"
RUN_AS="$(id -u):$(id -g)"
SECRET_VARS="MONGO_URL DB_NAME SESSION_SECRET CORS_ORIGINS APP_URL"
OPTIONAL_VARS="BUSINESS_EMAIL EMERGENT_EMAIL_KEY INTEGRATION_PROXY_URL"
CONFIG_VARS="COOKIE_SECURE SESSION_IDLE_HOURS SESSION_ABSOLUTE_DAYS LOG_TO_FILE SEED_SAMPLE_PROPERTIES"

missing=""
for v in $SECRET_VARS; do [ -n "${!v:-}" ] || missing="$missing $v"; done
[ -z "$missing" ] || { echo "Missing required GitHub Secret(s):$missing"; exit 1; }

mkdir -p "$ROOT"/{uploads/properties,uploads/branding,uploads/content,temp,logs}

env_args=()
for v in $SECRET_VARS $OPTIONAL_VARS $CONFIG_VARS; do env_args+=(-e "$v"); done
common=(--user "$RUN_AS" -v "$ROOT:$ROOT" -e STORAGE_DIR="$ROOT" -e STORAGE_QUOTA_BYTES=5000000000
        --add-host=host.docker.internal:host-gateway "${env_args[@]}")

echo "==> Storage pre-flight"
docker run --rm "${common[@]}" "$IMAGE" python /srv/deploy/storage_check.py --root "$ROOT" --need-mb 20

echo "==> Database setup (idempotent; existing admin and data are never changed)"
docker run --rm "${common[@]}" -e ADMIN_EMAIL -e ADMIN_PASSWORD "$IMAGE" python seed.py

# One-time migration: stop the old non-Docker uvicorn process if it is still running.
OLD_PID_FILE="$ROOT/app/app.pid"
if [ -f "$OLD_PID_FILE" ]; then
  pid=$(cat "$OLD_PID_FILE")
  if kill -0 "$pid" 2>/dev/null && grep -q uvicorn "/proc/$pid/cmdline" 2>/dev/null; then
    echo "==> Stopping legacy non-Docker process $pid"; kill "$pid" || true; sleep 2
  fi
  rm -f "$OLD_PID_FILE"
fi

PREV_EXISTS=0
if docker container inspect "$NAME" >/dev/null 2>&1; then
  PREV_EXISTS=1
  docker rm -f "$NAME-prev" >/dev/null 2>&1 || true
  docker stop "$NAME" >/dev/null
  docker rename "$NAME" "$NAME-prev"
fi

echo "==> Starting $NAME from $IMAGE on $BIND:$PORT"
docker run -d --name "$NAME" --restart unless-stopped \
  -p "$BIND:$PORT:3001" --log-opt max-size=20m --log-opt max-file=3 \
  "${common[@]}" "$IMAGE" >/dev/null

healthy=0
for _ in $(seq 45); do
  if curl -fsS "http://127.0.0.1:$PORT/api/health" 2>/dev/null | grep -q '"status":"ok"'; then healthy=1; break; fi
  [ "$(docker inspect -f '{{.State.Running}}' "$NAME" 2>/dev/null)" = "true" ] || break
  sleep 2
done

if [ "$healthy" != 1 ]; then
  echo "!! New container failed its health check — last log lines:"
  docker logs --tail 20 "$NAME" 2>&1 || true
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  if [ "$PREV_EXISTS" = 1 ]; then
    echo "==> Rolling back to previous container"
    docker rename "$NAME-prev" "$NAME" && docker start "$NAME" >/dev/null
  fi
  exit 1
fi

[ "$PREV_EXISTS" = 1 ] && docker rm "$NAME-prev" >/dev/null
echo "==> Healthy. Pruning old images of this app only (keep 3)"
docker image ls --format '{{.CreatedAt}}|{{.Repository}}:{{.Tag}}' "${IMAGE%%:*}" \
  | sort -r | awk -F'|' 'NR>3 {print $2}' | grep -vx "$IMAGE" | xargs -r docker rmi >/dev/null 2>&1 || true
find "$ROOT/temp" -type f -mtime +2 -delete 2>/dev/null || true
echo "==> Deploy finished"
