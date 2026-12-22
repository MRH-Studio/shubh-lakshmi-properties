# Shubh Lakshmi Properties

Production-oriented real estate website with a MongoDB-backed public website,
form-based administrator panel, local image storage, and self-hosted deployment.

## Architecture

- React + Vite frontend
- Express API
- MongoDB + Mongoose
- Docker container deployment
- Local image storage under `/home/mrh123/data/Project-3`
- Signed, server-side sessions with bcrypt password hashing
- Application-level 5,000,000,000-byte storage enforcement
- Self-hosted GitHub Actions deployment

## Local development

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Set `MONGODB_URI`, `COOKIE_SECRET`, `SESSION_SECRET`, and initial admin values.
4. Run `npm install`.
5. Run `npm run dev`.

The development server uses port 3000 and Vite on port 5173.

## Production configuration

Create `/home/mrh123/data/Project-3/config/.env` from `.env.example`.
Do not commit this file. The application loads `ENV_FILE` and refuses to start
in production without MongoDB and authentication secrets.

The initial admin account is created only when `ADMIN_EMAIL` and
`ADMIN_PASSWORD` are set and no account with that email exists. The account
must change its password on first use.

## Administrator access

Visit `/admin` directly. The public website intentionally has no admin link.
After login, use the conventional form-based panel to manage properties,
categories, website settings, enquiries, storage, and administrator account
details.

## Storage and quota

`STORAGE_ROOT` is fixed by configuration to
`/home/mrh123/data/Project-3` and `STORAGE_LIMIT_BYTES` must equal
`5000000000`. The application checks actual filesystem usage, reservations,
physical disk space, and concurrent uploads before accepting writes.

The application-level limit is enforced. A host filesystem hard quota is
not claimed unless the host administrator verifies and enables it.

### Host quota blocker

This environment does not expose the Linux host or privileged filesystem
configuration. The exact host-side investigation commands are:

```bash
findmnt -T /home/mrh123/data/Project-3 -o TARGET,SOURCE,FSTYPE,OPTIONS
sudo xfs_quota -x -c 'report -p' /home/mrh123/data/Project-3
sudo repquota -P /home/mrh123/data/Project-3
```

For XFS project quotas, the host administrator must configure a project ID,
project mapping, and project quota, then verify:

```bash
sudo xfs_quota -x -c 'project -s -p /home/mrh123/data/Project-3 project-3' /home/mrh123/data/Project-3
sudo xfs_quota -x -c 'limit -p bhard=5000000000 project-3' /home/mrh123/data/Project-3
sudo xfs_quota -x -c 'report -p -n' /home/mrh123/data/Project-3
```

These commands require privileged host configuration and filesystem support.
They must not be run by the application account. If the host uses ext4 project
quotas or another filesystem, the host administrator must supply the matching
configuration. No hard quota is claimed until that verification succeeds.

## Deployment

The GitHub Actions workflow runs only on `runs-on: self-hosted`. It validates,
tests, builds, deploys to `/home/mrh123/data/Project-3/app`, preserves uploads,
configuration, logs and temporary data, then checks application and database
health.

The runner requires Docker, `tar`, Node.js 24, and access to the authorized
directory. The application runs in a dedicated Docker container named
`shubh-lakshmi-properties`, published only on `127.0.0.1:3001`.

The container mounts only `/home/mrh123/data/Project-3` at
`/data/Project-3`. It does not expose the Docker socket and does not run with
privileged mode.

The workflow first removes only the previous `slp-app` PM2 process so that the
old deployment cannot keep port 3001 occupied. PM2 is not used by the new
Docker deployment.

### Required GitHub environment secrets

Create a GitHub environment named `production` and add:

- `MONGODB_URI`
- `COOKIE_SECRET`
- `SESSION_SECRET`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`
- `PUBLIC_URL`
- `PORT` (optional; defaults to `3001`)

The workflow passes these secrets to the self-hosted runner and writes
`/home/mrh123/data/Project-3/config/.env` with mode `600`. The workflow does
not commit secrets or copy `.env.example` credentials into the repository.

The first deployment creates `/home/mrh123/data/Project-3` and the required
subdirectories. The runtime identity must have write permission to that
directory.

## Testing

Run:

```bash
npm run check
```

The test suite uses MongoDB Memory Server for an actual MongoDB-backed
authentication test and controlled temporary storage roots for quota,
concurrency, and traversal tests.

## Deployment status

The source, build, tests, deployment workflow, and application-level quota
enforcement are implemented. A live production deployment cannot be claimed
from this Windows workspace because the Linux host and privileged filesystem
configuration are not accessible here. The required host commands and blocker
are documented above.
