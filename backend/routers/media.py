"""Controlled serving of locally-stored uploaded images.

Only files under <STORAGE_DIR>/uploads are reachable; path traversal, symlink
escapes and hidden files are refused. Filenames are server-generated, so long
immutable caching is safe.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import FileResponse

from lib.storage import StorageError, manager as storage_manager

router = APIRouter()


@router.get("/media/{relpath:path}")
async def serve_media(relpath: str, request: Request):
    try:
        p = storage_manager.resolve_upload(relpath)
    except StorageError:
        raise HTTPException(status_code=404, detail="Not found")
    if p.is_symlink() or not p.is_file():
        raise HTTPException(status_code=404, detail="Not found")
    try:
        stat = p.stat()
    except OSError:
        raise HTTPException(status_code=404, detail="Not found")
    etag = f'"img-{stat.st_mtime_ns:x}-{stat.st_size:x}"'
    headers = {"Cache-Control": "public, max-age=31536000, immutable", "ETag": etag}
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers=headers)
    return FileResponse(p, headers=headers)
