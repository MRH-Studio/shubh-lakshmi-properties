"""Image upload validation and optimization.

Every accepted image is verified by magic bytes AND fully decoded with Pillow,
then re-encoded server-side — so a polyglot or corrupt payload never reaches
disk as-is. Large images are downscaled and JPEG-compressed for fast pages.
"""

from __future__ import annotations

import io

from PIL import Image, ImageOps

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB per image before optimization
MAX_DIMENSION = 2000
JPEG_QUALITY = 82

EXT_FOR_MIME = {"image/jpeg": ".jpg", "image/png": ".png"}


def sniff_mime(data: bytes) -> str | None:
    """Detect the real content type from magic bytes — never trust the extension."""
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def optimize(data: bytes) -> tuple[bytes, str, int, int]:
    """Validate + normalize an upload. Returns (bytes, mime, width, height).

    Raises ValueError for anything that is not a genuine, decodable
    JPEG/PNG/WebP image within the size limits.
    """
    if len(data) == 0:
        raise ValueError("empty file")
    if len(data) > MAX_UPLOAD_BYTES:
        raise ValueError("file exceeds the 10 MB upload limit")
    sniffed = sniff_mime(data)
    if not sniffed:
        raise ValueError("unsupported file type — JPEG, PNG or WebP images only")

    try:
        with Image.open(io.BytesIO(data)) as im:
            im.load()
            fmt = (im.format or "").upper()
            if fmt not in ("JPEG", "PNG", "WEBP"):
                raise ValueError(f"unsupported image format: {fmt}")
            width, height = im.size
            im = ImageOps.exif_transpose(im)

            # Keep alpha only for genuine transparent PNGs; everything else becomes JPEG.
            has_alpha = im.mode in ("RGBA", "LA") or (
                im.mode == "P" and "transparency" in im.info
            )
            if max(im.size) > MAX_DIMENSION:
                im.thumbnail((MAX_DIMENSION, MAX_DIMENSION), Image.LANCZOS)
            width, height = im.size
            out = io.BytesIO()
            if has_alpha and fmt == "PNG":
                im.save(out, "PNG", optimize=True)
                out_mime = "image/png"
            else:
                im.convert("RGB").save(
                    out, "JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True
                )
                out_mime = "image/jpeg"
            out_bytes = out.getvalue()
    except ValueError:
        raise
    except Exception as exc:  # corrupt/truncated payloads land here
        raise ValueError(f"invalid or corrupt image: {exc}") from exc

    if len(out_bytes) > MAX_UPLOAD_BYTES:
        raise ValueError("image too large even after optimization")
    return out_bytes, out_mime, width, height
