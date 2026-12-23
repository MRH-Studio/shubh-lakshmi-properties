#!/usr/bin/env python3
"""Storage verification for CI/deploy. Measures the authorized directory on disk
(real bytes), reports honestly whether an OS-level hard quota exists, and exits
non-zero when the quota is exhausted or cannot fit the requested headroom.

usage: storage_check.py [--root DIR] [--quota BYTES] [--need-mb N]
"""
import argparse
import os
import shutil
import subprocess
import sys


def du(root: str) -> tuple[int, int]:
    total = files = 0
    for dirpath, _d, names in os.walk(root):
        for n in names:
            p = os.path.join(dirpath, n)
            if os.path.islink(p):
                continue
            try:
                total += os.stat(p).st_size
                files += 1
            except OSError:
                pass
    return total, files


def hard_quota_status(root: str) -> str:
    """Best-effort, read-only detection of filesystem-level quota enforcement."""
    try:
        fstype = subprocess.run(["stat", "-f", "-c", "%T", root], capture_output=True, text=True, timeout=5).stdout.strip()
    except Exception:
        fstype = "unknown"
    if os.path.ismount(root):
        return f"dedicated mount point ({fstype}) — size of this filesystem caps usage"
    if fstype == "xfs" and shutil.which("xfs_quota"):
        return f"xfs filesystem: project quota MAY be configured — verify with `xfs_quota -x -c 'report -p'`"
    return f"NOT ACTIVE ({fstype}) — application-level enforcement only; see docs/STORAGE_QUOTA.md"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=os.environ.get("STORAGE_DIR", "/home/mrh123/data/Project-3"))
    ap.add_argument("--quota", type=int, default=int(os.environ.get("STORAGE_QUOTA_BYTES", "5000000000")))
    ap.add_argument("--need-mb", type=int, default=0)
    a = ap.parse_args()
    if not os.path.isdir(a.root):
        print(f"storage root {a.root} does not exist")
        return 1
    used, files = du(a.root)
    free_disk = shutil.disk_usage(a.root).free
    remaining = max(0, a.quota - used)
    pct = used * 100 / a.quota if a.quota else 100
    print(f"storage root     : {a.root}")
    print(f"quota            : {a.quota:,} bytes")
    print(f"used (on disk)   : {used:,} bytes ({pct:.2f}%) in {files} files")
    print(f"remaining        : {remaining:,} bytes")
    print(f"physical disk free: {free_disk:,} bytes")
    print(f"OS hard quota    : {hard_quota_status(a.root)}")
    for t in (100, 95, 90, 80):
        if pct >= t:
            print(f"WARNING: usage at or above {t}%")
            break
    need = a.need_mb * 1_000_000
    if used >= a.quota:
        print("FAIL: quota exhausted")
        return 2
    if need and remaining < need:
        print(f"FAIL: less than {a.need_mb} MB remaining in quota")
        return 3
    if need and free_disk < need * 2:
        print("FAIL: physical disk nearly full")
        return 4
    print("OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
