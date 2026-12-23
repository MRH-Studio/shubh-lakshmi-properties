"""Admin property CRUD, flags and the image manager (upload/cover/order/alt/remove).

Every route requires a live admin session cookie. Deletes are single-record,
admin-triggered actions backed by confirmation dialogs in the panel.
"""

from __future__ import annotations

import logging
import os
import re
import uuid
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile

from lib.images import EXT_FOR_MIME, MAX_UPLOAD_BYTES, optimize
from lib.db import db
from lib.security import get_current_admin
from lib.storage import StorageError, manager as storage_manager
from models.admin import ImageMeta, ImageUpdateIn
from models.property import (
    Property,
    PropertyFlags,
    PropertyImageOut,
    PropertyIn,
    PropertyList,
    denormalize,
    validate_for_category,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/admin", dependencies=[Depends(get_current_admin)])


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(doc: dict) -> dict:
    """Motor returns naive UTC datetimes — normalize so Pydantic serializes an offset."""
    for key in ("createdAt", "updatedAt"):
        if isinstance(doc.get(key), datetime) and doc[key].tzinfo is None:
            doc[key] = doc[key].replace(tzinfo=timezone.utc)
    return doc


def _safe_name(name: str | None) -> str:
    if not name:
        return ""
    base = os.path.basename(name.replace("\\", "/"))
    return re.sub(r"[^A-Za-z0-9._\- ]", "", base)[:120]


async def _get_category(slug: str) -> dict:
    cat = await db.categories.find_one({"slug": slug})
    if not cat:
        raise HTTPException(status_code=422, detail=f"Unknown category '{slug}'")
    return cat


async def _find_property(pid: str) -> dict:
    doc = await db.properties.find_one({"$or": [{"id": pid}, {"propertyId": pid.upper()}]})
    if not doc:
        raise HTTPException(status_code=404, detail="Property not found")
    return doc


def _prefix_for(slug: str) -> str:
    mapping = {"house": "H", "plot": "P", "rental": "R", "commercial": "C"}
    return f"SLP-{mapping.get(slug, slug[:1].upper() or 'X')}"


async def _gen_property_id(slug: str) -> str:
    base = _prefix_for(slug)
    n = await db.properties.count_documents({"propertyId": {"$regex": f"^{re.escape(base)}-"}})
    while True:
        candidate = f"{base}-{n + 1:03d}"
        if not await db.properties.find_one({"propertyId": candidate}):
            return candidate
        n += 1


# ------------------------------------------------------------------ properties
@router.get("/properties", response_model=PropertyList)
async def admin_list_properties(
    q: str | None = Query(None, max_length=120),
    categorySlug: str | None = Query(None, max_length=40),
    status: str | None = Query(None, max_length=20),
    purpose: str | None = Query(None, max_length=10),
    published: bool | None = None,
    featured: bool | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    query: dict = {}
    if q and q.strip():
        query.update(public_search_clause := _admin_search(q))
    if categorySlug:
        query["categorySlug"] = categorySlug
    if status:
        query["status"] = status
    if purpose:
        query["purpose"] = purpose
    if published is not None:
        query["published"] = published
    if featured:
        query["featured"] = True
    total = await db.properties.count_documents(query)
    from math import ceil

    docs = (
        await db.properties.find(query)
        .sort([("createdAt", -1)])
        .skip((page - 1) * limit)
        .limit(limit)
        .to_list(limit)
    )
    return PropertyList(
        items=[Property(**_aware(d)) for d in docs],
        total=total,
        page=page,
        pages=max(1, ceil(total / limit)),
    )


def _admin_search(q: str) -> dict:
    rx = re.escape(q.strip())
    return {
        "$or": [
            {"title": {"$regex": rx, "$options": "i"}},
            {"propertyId": {"$regex": rx, "$options": "i"}},
            {"location.city": {"$regex": rx, "$options": "i"}},
            {"location.locality": {"$regex": rx, "$options": "i"}},
        ]
    }


@router.get("/properties/{pid}", response_model=Property)
async def admin_get_property(pid: str):
    doc = await _find_property(pid)
    return Property(**_aware(doc))


@router.post("/properties", status_code=201, response_model=Property)
async def admin_create_property(data: PropertyIn):
    cat = await _get_category(data.categorySlug)
    try:
        validate_for_category(cat, data)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    pid_value = data.propertyId or await _gen_property_id(data.categorySlug)
    if await db.properties.find_one({"propertyId": pid_value}):
        raise HTTPException(status_code=409, detail=f"Property ID {pid_value} is already in use")
    now = _now()
    prop = Property(
        id=str(uuid.uuid4()),
        propertyId=pid_value,
        title=data.title.strip(),
        categorySlug=cat["slug"],
        categoryName=cat["name"],
        purpose=data.purpose,
        description=data.description.strip(),
        status=data.status,
        featured=data.featured,
        published=data.published,
        amenities=data.amenities,
        pricing=data.pricing,
        location=data.location,
        specs=data.specs,
        contact=data.contact,
        images=[],
        createdAt=now,
        updatedAt=now,
    )
    prop = prop.model_copy(update=denormalize(prop))
    await db.properties.insert_one(prop.model_dump())
    return prop


@router.put("/properties/{pid}", response_model=Property)
async def admin_update_property(pid: str, data: PropertyIn):
    existing = await _find_property(pid)
    new_pid = data.propertyId or existing["propertyId"]
    if new_pid != existing["propertyId"] and await db.properties.find_one({"propertyId": new_pid}):
        raise HTTPException(status_code=409, detail=f"Property ID {new_pid} is already in use")
    cat = await _get_category(data.categorySlug)
    try:
        validate_for_category(cat, data)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    payload = data.model_dump(exclude={"propertyId"})
    payload["title"] = payload["title"].strip()
    payload["description"] = payload["description"].strip()
    prop = Property(
        id=existing["id"],
        propertyId=new_pid,
        createdAt=existing["createdAt"],
        updatedAt=_now(),
        images=[PropertyImageOut(**img) for img in existing.get("images", [])],
        **payload,
    )
    prop.categoryName = cat["name"]
    prop = prop.model_copy(update=denormalize(prop))
    await db.properties.replace_one({"id": existing["id"]}, prop.model_dump())
    return prop


@router.patch("/properties/{pid}/flags", response_model=Property)
async def admin_patch_flags(pid: str, flags: PropertyFlags):
    existing = await _find_property(pid)
    set_fields = {k: v for k, v in flags.model_dump().items() if v is not None}
    if not set_fields:
        raise HTTPException(status_code=422, detail="Nothing to update")
    set_fields["updatedAt"] = _now()
    await db.properties.update_one({"id": existing["id"]}, {"$set": set_fields})
    doc = await db.properties.find_one({"id": existing["id"]})
    return Property(**_aware(doc))


@router.delete("/properties/{pid}", status_code=204)
async def admin_delete_property(pid: str):
    """Explicit admin action (UI confirmation). Removes the property, its image
    files and their metadata — narrowly filtered to this single record."""
    existing = await _find_property(pid)
    async for meta in db.images.find({"propertyId": existing["propertyId"]}):
        with suppress_storage():
            storage_manager.delete(meta["relPath"])
    await db.images.delete_many({"propertyId": existing["propertyId"]})
    await db.properties.delete_one({"id": existing["id"]})
    return None


from contextlib import suppress as _suppress


def suppress_storage():
    return _suppress(StorageError, OSError)


# --------------------------------------------------------------------- images
@router.post("/properties/{pid}/images", status_code=201, response_model=List[PropertyImageOut])
async def admin_upload_property_images(pid: str, files: List[UploadFile] = File(...)):
    existing = await _find_property(pid)
    if len(files) > 10:
        raise HTTPException(status_code=422, detail="Up to 10 images per request")
    created: List[PropertyImageOut] = []
    start_order = len(existing.get("images", []))
    for idx, file in enumerate(files):
        data = await file.read(MAX_UPLOAD_BYTES + 1)
        if len(data) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail=f"{file.filename}: exceeds the 10 MB limit")
        try:
            out, mime, width, height = optimize(data)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=f"{file.filename}: {exc}")
        try:
            rel = storage_manager.save_bytes("properties", out, EXT_FOR_MIME[mime], subdir=existing["propertyId"])
        except StorageError as exc:
            raise HTTPException(status_code=422, detail=str(exc))
        meta = ImageMeta(
            id=str(uuid.uuid4()),
            relPath=rel,
            category="properties",
            propertyId=existing["propertyId"],
            originalName=_safe_name(file.filename),
            sizeBytes=len(out),
            width=width,
            height=height,
            mimeType=mime,
            isCover=start_order + idx == 0,
            sortOrder=start_order + idx,
            createdAt=_now(),
        )
        await db.images.insert_one(meta.model_dump())
        img_out = PropertyImageOut(**meta.model_dump(exclude={"category", "mimeType", "originalName", "createdAt"}))
        created.append(img_out)
        await db.properties.update_one({"id": existing["id"]}, {"$push": {"images": img_out.model_dump()}})
    return created


@router.patch("/images/{image_id}", response_model=ImageMeta)
async def admin_update_image(image_id: str, body: ImageUpdateIn):
    meta = await db.images.find_one({"id": image_id})
    if not meta:
        raise HTTPException(status_code=404, detail="Image not found")
    set_fields = {k: v for k, v in body.model_dump().items() if v is not None}
    if set_fields.get("isCover") and meta.get("propertyId"):
        await db.properties.update_one(
            {"propertyId": meta["propertyId"]},
            {"$set": {"images.$[e].isCover": False}},
            array_filters=[{"e.id": {"$ne": image_id}}],
        )
    if set_fields:
        await db.images.update_one({"id": image_id}, {"$set": set_fields})
        if meta.get("propertyId"):
            await db.properties.update_one(
                {"propertyId": meta["propertyId"]},
                {"$set": {f"images.$[e].{k}": v for k, v in set_fields.items()}},
                array_filters=[{"e.id": image_id}],
            )
    updated = await db.images.find_one({"id": image_id})
    return ImageMeta(**_aware(updated))


@router.delete("/images/{image_id}", status_code=204)
async def admin_delete_image(image_id: str):
    """Explicit admin action — removes the file, its metadata and any property reference."""
    meta = await db.images.find_one({"id": image_id})
    if not meta:
        raise HTTPException(status_code=404, detail="Image not found")
    if meta.get("propertyId"):
        await db.properties.update_one(
            {"propertyId": meta["propertyId"]}, {"$pull": {"images": {"id": image_id}}}
        )
    with suppress_storage():
        storage_manager.delete(meta["relPath"])
    await db.images.delete_one({"id": image_id})
    return None


@router.post("/images", status_code=201, response_model=ImageMeta)
async def admin_upload_standalone_image(
    category: str = Form(...), file: UploadFile = File(...)
):
    """Standalone image upload for branding/content slots (logo, hero, banners…)."""
    if category not in ("branding", "content"):
        raise HTTPException(status_code=422, detail="category must be 'branding' or 'content'")
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail=f"{file.filename}: exceeds the 10 MB limit")
    try:
        out, mime, width, height = optimize(data)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=f"{file.filename}: {exc}")
    try:
        rel = storage_manager.save_bytes(category, out, EXT_FOR_MIME[mime])
    except StorageError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    meta = ImageMeta(
        id=str(uuid.uuid4()),
        relPath=rel,
        category=category,
        originalName=_safe_name(file.filename),
        sizeBytes=len(out),
        width=width,
        height=height,
        mimeType=mime,
        createdAt=_now(),
    )
    await db.images.insert_one(meta.model_dump())
    return meta
