# Storage quota — how the 5 GB limit is enforced

Limit: **5,000,000,000 bytes** for everything under `/home/mrh123/data/Project-3`
(uploads, temp, logs; the Docker image itself lives in Docker's own storage).

## What is enforced today (verified)

**Application-level enforcement** (`backend/lib/storage.py`) — active everywhere:

| Mechanism | Detail |
|---|---|
| Real usage | Full filesystem walk of the project root (symlinks ignored), not DB sizes |
| Reservation lock | Every write reserves its bytes under a lock *before* writing; concurrent uploads can never jointly exceed the limit (tested: 10 parallel writers into a small quota → exactly the ones that fit succeed) |
| Temp files | Upload temp files are written inside `Project-3/temp` and count toward the quota; deploy-time pip cache also lives there and is removed |
| Disk check | Rejects writes if the physical disk has < 2× the upload size free |
| Cleanup | Failed writes delete their temp file and release the reservation; stale temp files are swept on startup and on demand |
| At 100% | Uploads are rejected (HTTP 422 "storage quota exceeded"); reads, deletes and cleanup keep working |
| Deploy | `deploy/storage_check.py` blocks a deploy when < 80 MB remain |

## OS-level hard quota — NOT active (honest status)

The pod used for development runs on an `overlay` filesystem with no quota
tooling, and the production host's filesystem was not inspectable from here.
`storage_check.py` and the admin Storage page report **"OS hard quota: NOT ACTIVE"**
unless the project directory is its own mount. Application-level enforcement
does not stop *other programs* (or a human) writing into the folder.

## Making it a hard filesystem quota (needs root — run once, by you)

Pick the option matching your host. None of these touch other projects.

**Option A — dedicated 5 GB loopback volume (works on any filesystem):**

```bash
docker stop shubh-lakshmi-web
sudo mv /home/mrh123/data/Project-3 /home/mrh123/data/Project-3.migrating
sudo fallocate -l 5000000000 /home/mrh123/data/Project-3.img
sudo mkfs.ext4 -m 0 /home/mrh123/data/Project-3.img
sudo mkdir /home/mrh123/data/Project-3
echo '/home/mrh123/data/Project-3.img /home/mrh123/data/Project-3 ext4 loop,nodev,nosuid,noexec 0 2' | sudo tee -a /etc/fstab
sudo mount /home/mrh123/data/Project-3
sudo rsync -a /home/mrh123/data/Project-3.migrating/ /home/mrh123/data/Project-3/
sudo chown -R mrh123:mrh123 /home/mrh123/data/Project-3
docker start shubh-lakshmi-web
# after verifying: sudo rm -rf /home/mrh123/data/Project-3.migrating
```
Note: the image file lives beside (not inside) Project-3 — that is the one
artifact outside the directory, and it is what makes the limit physical.
`noexec` is safe: the app code runs from the Docker image, and only data lives here.

**Option B — XFS project quota (if `/home/mrh123/data` is XFS mounted with `prjquota`):**

```bash
echo "53:/home/mrh123/data/Project-3" | sudo tee -a /etc/projects
echo "project3:53" | sudo tee -a /etc/projid
sudo xfs_quota -x -c 'project -s project3' /home/mrh123/data
sudo xfs_quota -x -c 'limit -p bhard=5000000000 project3' /home/mrh123/data
sudo xfs_quota -x -c 'report -p -b' /home/mrh123/data
```

**Option C — ext4 project quota** requires the `project` feature and a remount
with `prjquota`; this is a filesystem-wide change, so it is not recommended
without a maintenance window.

The application-level enforcement stays active on top of any hard quota.

## Testing without using 5 GB

`backend/tests/test_storage_quota.py` runs against a temporary root with a
200 KB quota: limit rejection, concurrency, temp/log accounting, failure
cleanup, orphan detection, traversal and symlink refusal.
