"""Storage quota enforcement — unit tests against a controlled small quota.

Uses an isolated temporary root (never the production directory) so we never
consume real storage. Covers: hard rejection at the limit, concurrent uploads
racing for the last bytes, temp files counting toward the quota, partial-write
cleanup, path traversal and symlink refusal.
"""

import os
import threading
from pathlib import Path

import pytest

from lib.storage import QuotaExceeded, StorageError, StorageManager

KB = 1024


@pytest.fixture()
def sm(tmp_path: Path) -> StorageManager:
    return StorageManager(root=tmp_path / "Project-3", quota=200 * KB, margin=0)


def test_accepts_within_quota_and_reports_real_usage(sm: StorageManager):
    rel = sm.save_bytes("properties", b"x" * (50 * KB), "jpg", subdir="SLP-T-1")
    assert (sm.root / "uploads" / rel).stat().st_size == 50 * KB
    used, files = sm.usage(max_age=0)
    assert used == 50 * KB and files == 1


def test_rejects_write_that_would_exceed_quota(sm: StorageManager):
    sm.save_bytes("properties", b"x" * (150 * KB), "jpg")
    with pytest.raises(QuotaExceeded):
        sm.save_bytes("properties", b"x" * (60 * KB), "jpg")
    # Nothing partial left behind, existing data intact.
    used, files = sm.usage(max_age=0)
    assert used == 150 * KB and files == 1
    assert list((sm.root / "temp").iterdir()) == []


def test_non_upload_files_count_toward_quota(sm: StorageManager):
    # Logs/config/temp inside the authorized root consume the same budget.
    (sm.root / "logs" / "app.log").write_bytes(b"l" * (120 * KB))
    (sm.root / "temp" / "stray.tmp").write_bytes(b"t" * (50 * KB))
    with pytest.raises(QuotaExceeded):
        sm.save_bytes("branding", b"x" * (40 * KB), "png")
    stats = sm.stats(set())
    assert stats["usedBytes"] == 170 * KB
    names = {c["name"] for c in stats["byCategory"]}
    assert {"logs", "temp"} <= names


def test_concurrent_uploads_never_exceed_quota(sm: StorageManager):
    # 10 threads each try to write 30 KB into a 200 KB quota: at most 6 may succeed.
    results: list[str] = []
    errors: list[Exception] = []
    barrier = threading.Barrier(10)

    def worker():
        barrier.wait()
        try:
            results.append(sm.save_bytes("properties", b"c" * (30 * KB), "jpg"))
        except QuotaExceeded as exc:
            errors.append(exc)

    threads = [threading.Thread(target=worker) for _ in range(10)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    used, _ = sm.usage(max_age=0)
    assert used <= sm.quota
    assert len(results) == 6 and len(errors) == 4
    assert sm.reserved == 0


def test_failed_write_cleans_temp_and_releases_reservation(sm: StorageManager, monkeypatch):
    def boom(*_a, **_k):
        raise OSError("disk error during rename")

    monkeypatch.setattr(os, "replace", boom)
    with pytest.raises(OSError):
        sm.save_bytes("properties", b"x" * (10 * KB), "jpg")
    assert list((sm.root / "temp").iterdir()) == []
    assert sm.reserved == 0


def test_delete_frees_space_allowing_new_writes(sm: StorageManager):
    rel = sm.save_bytes("content", b"x" * (190 * KB), "jpg")
    with pytest.raises(QuotaExceeded):
        sm.save_bytes("content", b"x" * (20 * KB), "jpg")
    assert sm.delete(rel) == 190 * KB
    sm.save_bytes("content", b"x" * (20 * KB), "jpg")


def test_full_quota_reports_zero_remaining_and_100_warning(sm: StorageManager):
    (sm.root / "logs" / "big.log").write_bytes(b"x" * (200 * KB))
    stats = sm.stats(set())
    assert stats["remainingBytes"] == 0
    assert stats["percentUsed"] >= 100
    assert "100%" in stats["warnings"]


@pytest.mark.parametrize("bad", ["../config/x", "properties/../../temp/a", "/etc/passwd", ".hidden", "properties/.env", ""])
def test_path_traversal_refused(sm: StorageManager, bad: str):
    with pytest.raises(StorageError):
        sm.resolve_upload(bad)


def test_symlink_escape_refused(sm: StorageManager, tmp_path: Path):
    outside = tmp_path / "outside.txt"
    outside.write_text("secret")
    link = sm.root / "uploads" / "properties" / "evil.jpg"
    link.symlink_to(outside)
    with pytest.raises(StorageError):
        sm.resolve_upload("properties/evil.jpg")
    # Symlinks never count as usage either.
    assert sm.usage(max_age=0)[1] == 0


def test_orphan_detection_and_cleanup(sm: StorageManager):
    keep = sm.save_bytes("properties", b"k" * KB, "jpg")
    orphan = sm.save_bytes("branding", b"o" * KB, "png")
    stats = sm.stats({keep})
    assert [o["relPath"] for o in stats["orphans"]] == [orphan]
    deleted, freed = sm.delete_orphans({keep})
    assert (deleted, freed) == (1, KB)
    assert (sm.root / "uploads" / keep).exists()


def test_unsafe_extension_and_category_rejected(sm: StorageManager):
    with pytest.raises(StorageError):
        sm.save_bytes("properties", b"x", "../sh")
    with pytest.raises(StorageError):
        sm.save_bytes("secrets", b"x", "jpg")
