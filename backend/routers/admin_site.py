"""Admin site-content management: settings, categories, enquiries, storage."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from math import ceil
from typing import List

from fastapi import APIRouter, Body, Depends, HTTPException, Query
from pydantic import BaseModel, ValidationError

from lib.db import db
from lib.security import get_current_admin
from lib.storage import StorageError, manager as storage_manager
from models.admin import CleanupResult, StorageStats
from models.site import (
    SETTINGS_SECTIONS,
    Category,
    CategoryIn,
    Enquiry,
    NavItem,
    SiteSettings,
    utcnow,
)
from routers.public import get_settings_doc

router = APIRouter(prefix="/admin", dependencies=[Depends(get_current_admin)])


def _aware(doc: dict) -> dict:
    for key in ("createdAt", "updatedAt"):
        if isinstance(doc.get(key), datetime) and doc[key].tzinfo is None:
            doc[key] = doc[key].replace(tzinfo=timezone.utc)
    return doc


def _first_ve_error(exc: ValidationError) -> str:
    err = exc.errors()[0]
    loc = ".".join(str(p) for p in err["loc"])
    return f"{loc}: {err['msg']}"


# ------------------------------------------------------------------- settings
@router.get("/settings", response_model=SiteSettings)
async def admin_get_settings():
    doc = await get_settings_doc()
    return SiteSettings(**doc)


@router.put("/settings", response_model=SiteSettings)
async def admin_update_settings(payload: dict = Body(...)):
    doc = await get_settings_doc()
    current = SiteSettings(**doc)
    known = set(SETTINGS_SECTIONS) | {"navigation"}
    unknown = [k for k in payload.keys() if k not in known]
    if unknown:
        raise HTTPException(status_code=422, detail=f"unknown settings fields: {', '.join(unknown)}")
    errors: List[str] = []
    for name, model_cls in SETTINGS_SECTIONS.items():
        if name in payload:
            try:
                setattr(current, name, model_cls.model_validate(payload[name]))
            except ValidationError as exc:
                errors.append(f"{name}: {_first_ve_error(exc)}")
    if "navigation" in payload:
        try:
            current.navigation = [NavItem.model_validate(n) for n in list(payload["navigation"])[:12]]
        except ValidationError as exc:
            errors.append(f"navigation: {_first_ve_error(exc)}")
    if errors:
        raise HTTPException(status_code=422, detail=errors)
    current.updatedAt = utcnow()
    await db.settings.replace_one({"key": "site"}, current.model_dump(), upsert=True)
    return current


# ----------------------------------------------------------------- categories
@router.get("/categories", response_model=List[Category])
async def admin_list_categories():
    docs = await db.categories.find({}).sort([("displayOrder", 1), ("name", 1)]).to_list(100)
    return [Category(**d) for d in docs]


@router.post("/categories", status_code=201, response_model=Category)
async def admin_create_category(body: CategoryIn):
    if await db.categories.find_one({"slug": body.slug}):
        raise HTTPException(status_code=409, detail=f"Slug '{body.slug}' already exists")
    if body.imageUrl:
        _require_upload_path(body.imageUrl)
    cat = Category(id=str(uuid.uuid4()), **body.model_dump())
    await db.categories.insert_one(cat.model_dump())
    return cat


@router.put("/categories/{cid}", response_model=Category)
async def admin_update_category(cid: str, body: CategoryIn):
    existing = await db.categories.find_one({"id": cid})
    if not existing:
        raise HTTPException(status_code=404, detail="Category not found")
    if body.slug != existing["slug"] and await db.categories.find_one({"slug": body.slug}):
        raise HTTPException(status_code=409, detail=f"Slug '{body.slug}' already exists")
    if body.imageUrl:
        _require_upload_path(body.imageUrl)
    if existing.get("imageUrl") and existing["imageUrl"] != body.imageUrl:
        with_suppress_file_delete(existing["imageUrl"])
    cat = Category(id=cid, **body.model_dump())
    await db.categories.replace_one({"id": cid}, cat.model_dump())
    return cat


@router.delete("/categories/{cid}", status_code=204)
async def admin_delete_category(cid: str):
    existing = await db.categories.find_one({"id": cid})
    if not existing:
        raise HTTPException(status_code=404, detail="Category not found")
    in_use = await db.properties.count_documents({"categorySlug": existing["slug"]})
    if in_use:
        raise HTTPException(
            status_code=409,
            detail=f"{in_use} properties still use this category — move or delete them first",
        )
    if existing.get("imageUrl"):
        with_suppress_file_delete(existing["imageUrl"])
    await db.categories.delete_one({"id": cid})
    return None


def _require_upload_path(relpath: str) -> None:
    try:
        storage_manager.resolve_upload(relpath)
    except StorageError as exc:
        raise HTTPException(status_code=422, detail=f"invalid image path: {exc}")


def with_suppress_file_delete(relpath: str) -> None:
    from contextlib import suppress

    with suppress(StorageError, OSError):
        storage_manager.delete(relpath)


# ------------------------------------------------------------------ enquiries
class EnquiryList(BaseModel):
    items: List[Enquiry]
    total: int
    unread: int


class EnquiryUpdate(BaseModel):
    read: bool


@router.get("/enquiries", response_model=EnquiryList)
async def admin_list_enquiries(
    unreadOnly: bool = False, page: int = Query(1, ge=1), limit: int = Query(20, ge=1, le=100)
):
    query = {"read": False} if unreadOnly else {}
    total = await db.enquiries.count_documents(query)
    unread = await db.enquiries.count_documents({"read": False})
    docs = (
        await db.enquiries.find(query)
        .sort([("createdAt", -1)])
        .skip((page - 1) * limit)
        .limit(limit)
        .to_list(limit)
    )
    return EnquiryList(
        items=[Enquiry(**_aware(d)) for d in docs], total=total, unread=unread
    )


@router.patch("/enquiries/{eid}", response_model=Enquiry)
async def admin_update_enquiry(eid: str, body: EnquiryUpdate):
    doc = await db.enquiries.find_one_and_update(
        {"id": eid}, {"$set": {"read": body.read}}, return_document=True
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Enquiry not found")
    return Enquiry(**_aware(doc))


@router.delete("/enquiries/{eid}", status_code=204)
async def admin_delete_enquiry(eid: str):
    result = await db.enquiries.delete_one({"id": eid})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Enquiry not found")
    return None


# -------------------------------------------------------------------- storage
async def _referenced_relpaths() -> set[str]:
    """Every image path the site currently uses (properties, settings, categories)."""
    referenced: set[str] = set()
    async for p in db.properties.find({}, {"images.relPath": 1}):
        for img in p.get("images") or []:
            if img.get("relPath"):
                referenced.add(img["relPath"])
    doc = await db.settings.find_one({"key": "site"}) or {}
    branding = doc.get("branding") or {}
    hero = doc.get("hero") or {}
    seo = doc.get("seo") or {}
    for value in (branding.get("logoImage"), branding.get("faviconImage"), seo.get("ogImage")):
        if value:
            referenced.add(value)
    for value in hero.get("images") or []:
        if value:
            referenced.add(value)
    async for cat in db.categories.find({}, {"imageUrl": 1}):
        if cat.get("imageUrl"):
            referenced.add(cat["imageUrl"])
    return referenced


@router.get("/storage/stats", response_model=StorageStats)
async def admin_storage_stats():
    referenced = await _referenced_relpaths()
    data = storage_manager.stats(referenced)
    data["imageCount"] = await db.images.count_documents({})
    return StorageStats(**data)


@router.post("/storage/cleanup-orphans", response_model=CleanupResult)
async def admin_cleanup_orphans():
    """Admin-triggered cleanup of uploaded files no site record references."""
    referenced = await _referenced_relpaths()
    deleted, freed = storage_manager.delete_orphans(referenced)
    if deleted:
        await db.images.delete_many({"relPath": {"$nin": list(referenced)}})
    return CleanupResult(deleted=deleted, freedBytes=freed)


@router.post("/storage/cleanup-temp", response_model=CleanupResult)
async def admin_cleanup_temp():
    freed = storage_manager.cleanup_temp()
    return CleanupResult(deleted=0, freedBytes=freed)
