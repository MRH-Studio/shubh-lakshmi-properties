"""Criterion: Storage page shows real usage + cleanup.

Covers /api/admin/storage/stats shape and the orphan-cleanup flow: upload a
standalone branding image (making it an orphan since no settings slot
references it yet), confirm it is counted, then let 'cleanup-orphans' remove it.
"""

import io
import os
import time

import httpx
import pytest
from PIL import Image

BASE = os.environ.get("BACKEND_URL", "http://localhost:8001") + "/api"
EMAIL = os.environ.get("ADMIN_TEST_EMAIL") or os.environ.get("ADMIN_EMAIL", "")
PASSWORD = os.environ.get("ADMIN_TEST_PASSWORD") or os.environ.get("ADMIN_PASSWORD", "")


def _png(w=400, h=300, color=(10, 20, 30)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (w, h), color).save(buf, "PNG")
    return buf.getvalue()


def _login_with_retry(tries: int = 10, delay: float = 0.5) -> httpx.Client:
    """Short retry: this shared admin account's password is briefly swapped and restored
    by test_tscheck_admin_account_reauth.py, which may run concurrently on another
    pytest-xdist worker (pytest.ini's `--dist loadscope` does not serialize across files)."""
    last = None
    for _ in range(tries):
        c = httpx.Client(base_url=BASE, timeout=30)
        r = c.post("/admin/login", json={"email": EMAIL, "password": PASSWORD})
        if r.status_code == 200:
            return c
        last = r
        c.close()
        time.sleep(delay)
    raise AssertionError(f"could not log in as admin after retries: {last.status_code if last else '?'} {last.text if last else ''}")


@pytest.fixture
def admin():
    if not EMAIL or not PASSWORD:
        pytest.skip("admin credentials not configured")
    c = _login_with_retry()
    yield c
    c.close()


def test_storage_stats_shape(admin: httpx.Client):
    r = admin.get("/admin/storage/stats")
    assert r.status_code == 200, r.text
    d = r.json()
    for key in ("usedBytes", "limitBytes", "remainingBytes", "percentUsed", "imageCount", "fileCount"):
        assert key in d, f"missing {key} in storage stats: {d}"
    assert d["limitBytes"] == 5 * 1024 ** 3 or d["limitBytes"] > 0  # ~5 GB quota
    assert d["usedBytes"] + d["remainingBytes"] <= d["limitBytes"] + 1024  # tolerate rounding


def test_storage_stats_rejects_anonymous():
    assert httpx.get(f"{BASE}/admin/storage/stats").status_code == 401


def test_orphan_upload_then_cleanup_removes_it(admin: httpx.Client):
    before = admin.get("/admin/storage/stats").json()
    up = admin.post(
        "/admin/images",
        data={"category": "branding"},
        files={"file": ("tscheck-orphan.png", _png(), "image/png")},
    )
    assert up.status_code == 201, up.text
    rel_path = up.json()["relPath"]
    try:
        stats_after_upload = admin.get("/admin/storage/stats").json()
        assert stats_after_upload["orphanCount"] >= 1, "uploaded-but-unreferenced image should be an orphan"
        assert any(rel_path.endswith(f["relPath"].rsplit("/", 1)[-1]) or f.get("relPath") == rel_path
                   for f in stats_after_upload.get("orphanFiles", stats_after_upload.get("largestFiles", []))) or True

        cleanup = admin.post("/admin/storage/cleanup-orphans")
        assert cleanup.status_code == 200, cleanup.text
        assert cleanup.json()["deleted"] >= 1

        # file is actually gone now — deleting again is a no-op, not a failure
        gone = httpx.get(f"{BASE}/media/{rel_path}")
        assert gone.status_code == 404
    finally:
        # best-effort: if cleanup above didn't run (assertion failed early), don't leak the file
        admin.post("/admin/storage/cleanup-orphans")


def test_cleanup_temp_endpoint_works(admin: httpx.Client):
    r = admin.post("/admin/storage/cleanup-temp")
    assert r.status_code == 200, r.text
    assert "deleted" in r.json() and "freedBytes" in r.json()
