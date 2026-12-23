# Deployment & administration guide (Docker)

## Architecture

- **One Docker image** (`Dockerfile`, multi-stage) contains the built React site and the FastAPI backend. One container, one port: **3001** (`/api/*` + the website).
- **Database**: MongoDB (Atlas or self-hosted) via `MONGO_URL`. Data lives in MongoDB, not in the container.
- **Images**: local files under `/home/mrh123/data/Project-3/uploads/`, bind-mounted into the container at the same path. Only metadata + relative paths are in MongoDB (never Base64/GridFS).
- **No credentials in the image**: `.dockerignore` excludes every `.env`, and secrets are injected only at `docker run`.

```
/home/mrh123/data/Project-3/        (bind-mounted into the container, same path)
├── uploads/{properties,branding,content}/   persistent images — never touched by deploys
├── temp/                 upload temp files (inside the 5 GB quota)
└── logs/                 app.log (rotating 3×5 MB)
```
The container's own stdout logs are capped by Docker (`max-size=20m`, 3 files).
Leftovers from the old non-Docker setup (`app/releases`, `app/venv`, `app/current`, `config/`)
are no longer used. You can delete them to free quota: `rm -rf /home/mrh123/data/Project-3/app /home/mrh123/data/Project-3/config`.

### Docker stages
| Stage | Purpose |
|---|---|
| `frontend` | `yarn install --frozen-lockfile`, `yarn typecheck`, `yarn build` |
| `pydeps` | production Python venv from `backend/requirements-prod.txt` |
| `backend-test` | CI gate: compile check + storage-quota tests (`docker build --target backend-test .`) |
| `runtime` | slim Python image with the venv, backend and built site; `HEALTHCHECK` on `/api/health` |

## One-time server setup (no sudo needed by the workflow)

1. On the VPS: Docker installed, and the runner user (`mrh123`) in the `docker` group. Also `curl` and `git`.
2. The self-hosted runner is registered for this repository (`runs-on: self-hosted`).
3. Add the GitHub Repository Secrets below (repo → Settings → Secrets and variables → Actions). **No `.env` / `app.env` file is needed on the VPS.**
4. Push to `main` (or Actions → Run workflow → `deploy`). The workflow builds, tests, deploys and verifies health.
5. The site is published on **`0.0.0.0:3001`**. Point your reverse proxy / domain at `http://127.0.0.1:3001` if you use one (this repo does not change proxy config). Send `X-Forwarded-Proto: https` so cookies get the `Secure` flag.

## Required GitHub Repository Secrets

GitHub Repository Secrets are the **only** source of production credentials. The workflow
step receives them as environment variables, and `deploy/docker-deploy.sh` forwards them with
`docker run -e NAME` (name only). Values never appear on the command line, in logs, on disk or in the image.
Missing required secrets are reported **by name only**.

| Secret | Required | Purpose |
|---|---|---|
| `MONGO_URL` | yes | MongoDB connection string. For MongoDB running on the VPS itself use `mongodb://host.docker.internal:27017` (the container maps that name to the host), and make mongod listen on the Docker bridge address |
| `DB_NAME` | yes | Database name. Keep the current one to preserve data and the admin login |
| `SESSION_SECRET` | yes | HMAC key for session tokens (e.g. `openssl rand -hex 32`) |
| `CORS_ORIGINS` | yes | Public origin(s), comma-separated; also used by the CSRF origin check |
| `APP_URL` | yes | Public URL, used in notification emails |
| `BUSINESS_EMAIL` | optional | Initial business email for a fresh database (afterwards edit in /admin → Settings) |
| `EMERGENT_EMAIL_KEY` / `INTEGRATION_PROXY_URL` | optional | Managed email for enquiry notifications; without them, emails are skipped |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | optional | Creates the first admin **only if none exists in MongoDB**. Existing admin credentials are never changed. Only the one-off seed container gets these, not the running app |

Non-secret settings live in the workflow `env:` block: `HOST_PORT=3001`, `STORAGE_DIR=/home/mrh123/data/Project-3`,
`COOKIE_SECURE`, session lifetimes, `LOG_TO_FILE`, `SEED_SAMPLE_PROPERTIES=false`.
`STORAGE_QUOTA_BYTES=5000000000` is fixed in the image and passed again by the deploy script.

Note: anyone with Docker access on the VPS can read a container's environment with `docker inspect`.
Keep the `docker` group limited to the runner user.

## What a deploy does (`deploy/docker-deploy.sh`)

1. Checks that the required secrets are present (by name).
2. Storage pre-flight inside the new image (`storage_check.py`).
3. `seed.py` in a one-off container: idempotent, only adds missing settings/categories/admin. **It never drops or overwrites data.**
4. Stops any legacy non-Docker uvicorn process (one-time migration).
5. Renames the running container to `shubh-lakshmi-web-prev` and starts the new one with `--restart unless-stopped`, port `3001`, the Project-3 bind mount and the runner's UID/GID, so file ownership stays the same.
6. Health check on `/api/health`. If it fails, the new container is removed and the previous one is restored automatically. The job then fails.
7. On success: removes the `-prev` container and old images **of this app only** (keeps 3). No global `docker prune`.

`concurrency` ensures only one deploy runs at a time.

## Restart procedure

- **After a VPS reboot**: nothing to do. Docker starts the container again (`--restart unless-stopped`) with the environment it was created with. The Docker service itself must be enabled at boot (`systemctl is-enabled docker`).
- **Manual restart**: GitHub → Actions → *Build and Deploy (Docker, self-hosted)* → Run workflow → action `restart`. Or on the server: `docker restart shubh-lakshmi-web`.
- **Changed a secret?** Run a `deploy` (secrets are applied when a container is created; a restart keeps the old values).
- **Stop / start**: `docker stop shubh-lakshmi-web` (stays stopped across reboots until started) / `docker start shubh-lakshmi-web`.
- **Status / logs**: `docker ps --filter name=shubh-lakshmi-web`, `docker logs --tail 100 shubh-lakshmi-web`, `tail -f /home/mrh123/data/Project-3/logs/app.log`.
- **Storage report**: `docker exec shubh-lakshmi-web python /srv/deploy/storage_check.py --root /home/mrh123/data/Project-3`.

## Admin access

- URL: `https://<your-domain>/admin` (not linked anywhere on the public site).
- Login: the existing admin in MongoDB (or, on a fresh database, the `ADMIN_EMAIL` / `ADMIN_PASSWORD` secrets at first deploy).
- Change email/password: **/admin → My Account** (requires current password; signs out other sessions).
- Login rate limit: 5 failures per email / 10 per IP in 15 min → 15 min lockout.
- Sessions: httpOnly, SameSite=Lax, Secure over HTTPS; 12 h idle / 7 day absolute expiry.
- Locked out completely? On the server: `docker exec -it shubh-lakshmi-web python reset_admin.py new@email.com 'NewPassword123'` (uses the container's own environment; nothing is saved to disk).

## Enquiry email notifications

New enquiries are emailed to the main business email through Emergent managed email
when `EMERGENT_EMAIL_KEY` is set. Without it, emails are skipped (logged) and enquiries
remain in **/admin → Enquiries**.
