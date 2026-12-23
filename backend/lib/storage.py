"""Authorized local storage with a real, enforced storage quota.

Every persistent application file (uploaded images, temp files, logs, config)
lives under one authorized directory — STORAGE_DIR (production default
/home/mrh123/data/Project-3). The quota (STORAGE_QUOTA_BYTES, 5 GB in
production) is enforced at the application layer:

- usage is measured with an actual filesystem walk (never trusted from the DB),
- every write reserves space under a lock before a single byte lands,
- temp files are written INSIDE the authorized root so processing cannot
  bypass the quota,
- failed writes are cleaned up and reservations released.

OS-level hard quotas (XFS/ext4 project quotas, loopback volumes) are the
preferred mechanism where the host supports them; `stats()` reports honestly
whether such a hard quota is active. See docs/STORAGE_QUOTA.md for the exact
host commands. All methods are synchronous and thread-safe so they can be
used from async handlers (brief, small-file IO) and standalone scripts alike.
"""

from __future__ import annotations

import logging
import os
import shutil
import threading
import time
import uuid
from contextlib import suppress
from datetime import datetime, timezone
from pathlib import Path

logger = logging.getLogger(__name__)

UPLOAD_CATEGORIES = ("properties", "branding", "content")


class QuotaExceeded(Exception):
    """Raised when a write would exceed the enforced storage quota."""


class StorageError(Exception):
    """Raised for invalid or unsafe storage paths."""


def storage_root() -> Path:
    return Path(os.environ.get("STORAGE_DIR", "/home/mrh123/data/Project-3")).resolve()


def quota_bytes() -> int:
    raw = os.environ.get("STORAGE_QUOTA_BYTES", "5000000000")
    try:
        return max(0, int(raw))
    except ValueError:
        return 5_000_000_000


class StorageManager:
    LAYOUT = (
        "uploads/properties",
        "uploads/branding",
        "uploads/content",
        "temp",
        "logs",
        "config",
        "app",
    )

    def __init__(self, root: Path | None = None, quota: int | None = None, margin: int = 10_000_000):
        self.root = (root or storage_root()).resolve()
        self.quota = quota if quota is not None else quota_bytes()
        # Head-room so temp/processing overhead can never push the root past the quota.
        self.margin = margin
        self._lock = threading.RLock()
        self._reserved = 0
        self._sizes: dict[str, int] = {}
        self._total = 0
        self._scanned_at = 0.0
        self.ensure_layout()

    # ------------------------------------------------------------------ layout
    def ensure_layout(self) -> None:
        for sub in self.LAYOUT:
            (self.root / sub).mkdir(parents=True, exist_ok=True)

    # ------------------------------------------------------------------ paths
    def resolve_upload(self, relpath: str) -> Path:
        """Resolve a stored relative path under uploads/, refusing every escape."""
        if not relpath:
            raise StorageError("empty path")
        relpath = relpath.replace("\\", "/")
        if relpath.startswith("/"):
            raise StorageError("absolute paths are not allowed")
        parts = Path(relpath).parts
        if not parts or ".." in parts or any(p.startswith(".") for p in parts):
            raise StorageError("unsafe path")
        if parts[0] not in UPLOAD_CATEGORIES or len(parts) < 2:
            raise StorageError("path is outside the upload categories")
        uploads = (self.root / "uploads").resolve()
        p = (uploads / relpath).resolve()
        if p == uploads or uploads not in p.parents:
            raise StorageError("path escapes the uploads directory")
        return p

    def relpath_of(self, p: Path) -> str:
        uploads = (self.root / "uploads").resolve()
        return str(p.resolve().relative_to(uploads)).replace(os.sep, "/")

    # ------------------------------------------------------------------ usage
    def _scan(self) -> None:
        sizes: dict[str, int] = {}
        total = 0
        for dirpath, _dirnames, filenames in os.walk(self.root):
            for fn in filenames:
                fp = os.path.join(dirpath, fn)
                if os.path.islink(fp):  # symlinks never count or get followed
                    continue
                try:
                    total += os.stat(fp).st_size
                    sizes[fp] = os.stat(fp).st_size
                except OSError:
                    continue
        self._sizes = sizes
        self._total = total
        self._scanned_at = time.monotonic()

    def usage(self, max_age: float = 5.0) -> tuple[int, int]:
        """(bytes, file_count) actually present under the authorized root."""
        with self._lock:
            if time.monotonic() - self._scanned_at > max_age:
                self._scan()
            return self._total, len(self._sizes)

    def _account_add(self, fp: str, size: int) -> None:
        with self._lock:
            old = self._sizes.get(fp)
            self._sizes[fp] = size
            self._total += size - (old or 0)

    def _account_remove(self, fp: str, size: int) -> None:
        with self._lock:
            if fp in self._sizes:
                self._total -= self._sizes.pop(fp)
            elif size:
                self._total = max(0, self._total - size)

    def disk_free(self) -> int:
        try:
            return shutil.disk_usage(self.root).free
        except OSError:
            return 1 << 60

    # --------------------------------------------------------------- quota
    def check_space(self, size: int) -> None:
        with self._lock:
            used, _ = self.usage()
            projected = used + self._reserved + size + self.margin
            if projected > self.quota:
                raise QuotaExceeded(
                    f"storage quota exceeded: {used + self._reserved} bytes in use, "
                    f"{size} more requested, limit {self.quota}"
                )
            free = self.disk_free()
            if free < size * 2 + self.margin:
                raise QuotaExceeded(f"physical disk nearly full: only {free} bytes free")

    def _reserve(self, size: int) -> None:
        with self._lock:
            self.check_space(size)
            self._reserved += size

    def _release(self, size: int) -> None:
        with self._lock:
            self._reserved = max(0, self._reserved - size)

    @property
    def reserved(self) -> int:
        with self._lock:
            return self._reserved

    # ---------------------------------------------------------------- writes
    def save_bytes(self, category: str, data: bytes, ext: str, subdir: str | None = None) -> str:
        """Write bytes under uploads/<category>/[subdir/]<unique>.<ext>.

        The temp file is created inside <root>/temp (inside the quota), fsynced,
        then atomically moved into place. Returns the stored relative path, e.g.
        'properties/SLP-H001/abcd.jpg'.
        """
        if category not in UPLOAD_CATEGORIES:
            raise StorageError(f"unknown upload category: {category}")
        ext = ext.lstrip(".")
        if not ext.isalnum() or len(ext) > 5:
            raise StorageError("unsafe extension")
        ext = f".{ext.lower()}"
        self._reserve(len(data))
        tmp_path: Path | None = None
        try:
            dest_dir = self.root / "uploads" / category / (subdir or "")
            dest_dir.mkdir(parents=True, exist_ok=True)
            final = dest_dir / f"{uuid.uuid4().hex}{ext}"
            tmp_path = self.root / "temp" / f"upl-{uuid.uuid4().hex}.tmp"
            with open(tmp_path, "wb") as fh:
                fh.write(data)
                fh.flush()
                os.fsync(fh.fileno())
            os.replace(tmp_path, final)
            tmp_path = None
            self._account_add(str(final), len(data))
            return self.relpath_of(final)
        finally:
            if tmp_path is not None:
                with suppress(OSError):
                    tmp_path.unlink()
            self._release(len(data))

    def delete(self, relpath: str) -> int:
        """Delete one stored upload. Returns the freed byte count."""
        p = self.resolve_upload(relpath)
        size = 0
        with suppress(OSError):
            size = p.stat().st_size
        with suppress(OSError):
            p.unlink()
        self._account_remove(str(p), size)
        return size

    def cleanup_temp(self, older_than_s: int = 86400) -> int:
        """Remove stale temp files (crashed uploads, abandoned processing)."""
        cutoff = time.time() - older_than_s
        freed = 0
        temp_dir = self.root / "temp"
        with suppress(OSError):
            for fp in temp_dir.iterdir():
                try:
                    if fp.is_file() and fp.stat().st_mtime < cutoff:
                        freed += fp.stat().st_size
                        fp.unlink()
                        self._account_remove(str(fp), 0)
                except OSError:
                    continue
        return freed

    # ----------------------------------------------------------------- stats
    def classify(self, p: Path) -> str:
        try:
            rel = p.resolve().relative_to(self.root).parts
        except ValueError:
            return "other"
        if not rel:
            return "other"
        top = rel[0]
        if top == "uploads" and len(rel) > 1 and rel[1] in UPLOAD_CATEGORIES:
            return rel[1]
        if top == "uploads":
            return "uploads_other"
        return top if top in ("temp", "logs", "config", "app") else "other"

    def stats(self, referenced_relpaths: set[str]) -> dict:
        """Full, honest storage report for the admin panel."""
        with self._lock:
            self._scan()
        by_cat: dict[str, dict] = {}
        orphans: list[dict] = []
        files: list[dict] = []
        uploads_root = (self.root / "uploads").resolve()
        for fp, size in self._sizes.items():
            p = Path(fp)
            cat = self.classify(p)
            bucket = by_cat.setdefault(cat, {"bytes": 0, "files": 0})
            bucket["bytes"] += size
            bucket["files"] += 1
            files.append({"relPath": str(p.relative_to(self.root)), "bytes": size})
            if p.resolve().is_relative_to(uploads_root) and self.classify(p) in UPLOAD_CATEGORIES:
                rel = self.relpath_of(p)
                if rel not in referenced_relpaths:
                    orphans.append({"relPath": rel, "bytes": size})
        missing = sorted(r for r in referenced_relpaths if not (uploads_root / r).is_file())
        used, count = self._total, len(self._sizes)
        remaining = max(0, self.quota - used)
        percent = round(used * 100.0 / self.quota, 2) if self.quota else 100.0
        warnings = []
        for threshold in (80, 90, 95, 100):
            if percent >= threshold:
                warnings.append(
                    "100%" if threshold == 100 else f"Storage usage has reached {threshold}% of the limit"
                )
        return {
            "root": str(self.root),
            "limitBytes": self.quota,
            "usedBytes": used,
            "remainingBytes": remaining,
            "percentUsed": percent,
            "fileCount": count,
            "reservedBytes": self._reserved,
            "diskFreeBytes": self.disk_free(),
            "byCategory": sorted(
                ({"name": k, **v} for k, v in by_cat.items()), key=lambda c: -c["bytes"]
            ),
            "largestFiles": sorted(files, key=lambda f: -f["bytes"])[:10],
            "orphans": sorted(orphans, key=lambda f: -f["bytes"])[:100],
            "orphanCount": len(orphans),
            "orphanBytes": sum(f["bytes"] for f in orphans),
            "missingFiles": missing[:100],
            "missingCount": len(missing),
            "warnings": warnings,
            "quotaMechanism": "application-level enforcement (reserved-space accounting + filesystem walk)",
            "hardQuotaActive": os.path.ismount(self.root),
            "quotaNote": (
                "OS-level hard quota is NOT active on this filesystem. Application-level "
                "enforcement is active. See docs/STORAGE_QUOTA.md for host commands to add a "
                "filesystem hard quota."
            )
            if not os.path.ismount(self.root)
            else "Root is a dedicated mount point; verify project quotas with `repquota`/`xfs_quota`.",
            "checkedAt": datetime.now(timezone.utc).isoformat(),
        }

    def delete_orphans(self, referenced_relpaths: set[str], relpath_filter: str | None = None) -> tuple[int, int]:
        """Safely delete uploaded files that no database record references."""
        count, freed = 0, 0
        for cat in UPLOAD_CATEGORIES:
            base = self.root / "uploads" / cat
            if not base.exists():
                continue
            for fp in list(base.rglob("*")):
                if not fp.is_file() or fp.is_symlink():
                    continue
                rel = self.relpath_of(fp)
                if rel in referenced_relpaths:
                    continue
                if relpath_filter and not rel.startswith(relpath_filter):
                    continue
                freed += self.delete(rel)
                count += 1
        return count, freed


# Single shared instance for the app process.
manager = StorageManager()
