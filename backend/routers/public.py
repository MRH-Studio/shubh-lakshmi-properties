"""Public API: settings, categories, property search, enquiries."""

from __future__ import annotations

import asyncio
import logging
import os
import re
import uuid
from datetime import datetime, timezone
from math import ceil
from typing import List, Optional

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel

from lib import security
from lib.db import db
from models.property import Property, PropertyList
from models.site import Category, Enquiry, EnquiryIn, SiteSettings, utcnow

logger = logging.getLogger(__name__)
router = APIRouter()


async def get_settings_doc() -> dict:
    """Stored settings, or in-memory defaults when none were saved yet (never persisted on read)."""
    doc = await db.settings.find_one({"key": "site"})
    return doc or SiteSettings().model_dump()


@router.get("/settings", response_model=SiteSettings)
async def public_settings():
    doc = await get_settings_doc()
    return SiteSettings(**doc)


@router.get("/categories", response_model=List[Category])
async def public_categories():
    docs = await db.categories.find({"active": True}).sort([("displayOrder", 1), ("name", 1)]).to_list(50)
    return [Category(**d) for d in docs]


def _search_clause(q: str) -> dict:
    rx = re.escape(q.strip())
    return {
        "$or": [
            {"title": {"$regex": rx, "$options": "i"}},
            {"description": {"$regex": rx, "$options": "i"}},
            {"location.city": {"$regex": rx, "$options": "i"}},
            {"location.locality": {"$regex": rx, "$options": "i"}},
            {"location.address": {"$regex": rx, "$options": "i"}},
            {"propertyId": {"$regex": rx, "$options": "i"}},
        ]
    }


def _price_clause(min_price: Optional[float], max_price: Optional[float], purpose: Optional[str]) -> dict | None:
    if min_price is None and max_price is None:
        return None
    rng: dict = {}
    if min_price is not None:
        rng["$gte"] = min_price
    if max_price is not None:
        rng["$lte"] = max_price
    if purpose == "rent":
        return {"rentPrice": rng}
    if purpose == "sale":
        return {"price": rng}
    return {"$or": [{"price": rng}, {"rentPrice": rng}]}


@router.get("/properties", response_model=PropertyList)
async def list_properties(
    category: Optional[str] = Query(None, alias="type", max_length=40),
    status: Optional[str] = Query(None, max_length=20),
    purpose: Optional[str] = Query(None, max_length=10),
    city: Optional[str] = Query(None, max_length=80),
    q: Optional[str] = Query(None, max_length=120),
    minPrice: Optional[float] = Query(None, ge=0, alias="minPrice"),
    maxPrice: Optional[float] = Query(None, ge=0, alias="maxPrice"),
    bedrooms: Optional[int] = Query(None, ge=0, le=20),
    featured: Optional[bool] = None,
    sort: str = Query("newest", max_length=20),
    page: int = Query(1, ge=1),
    limit: int = Query(12, ge=1, le=48),
    include_unpublished: bool = False,
):
    query: dict = {}
    if not include_unpublished:
        query["published"] = True
    if category:
        query["categorySlug"] = category.strip().lower()
    if status:
        query["status"] = status
    if purpose:
        query["purpose"] = purpose
    if city:
        query["city"] = city.strip().lower()
    if featured:
        query["featured"] = True
    if bedrooms:
        query["specs.bedrooms"] = {"$gte": bedrooms}
    clauses: List[dict] = []
    if q and q.strip():
        clauses.append(_search_clause(q))
    price_clause = _price_clause(minPrice, maxPrice, purpose)
    if price_clause:
        clauses.append(price_clause)
    if clauses:
        query["$and"] = clauses

    sort_map = {
        "newest": [("createdAt", -1)],
        "oldest": [("createdAt", 1)],
        "price_asc": [("price", 1), ("rentPrice", 1)],
        "price_desc": [("price", -1), ("rentPrice", -1)],
    }
    sort = sort_map.get(sort, sort_map["newest"])

    total = await db.properties.count_documents(query)
    skip = (page - 1) * limit
    docs = await db.properties.find(query).sort(sort).skip(skip).limit(limit).to_list(limit)
    return PropertyList(
        items=[Property(**d) for d in docs],
        total=total,
        page=page,
        pages=max(1, ceil(total / limit)),
    )


@router.get("/properties/{property_id}", response_model=Property)
async def get_property(property_id: str):
    doc = await db.properties.find_one(
        {"published": True, "$or": [{"propertyId": property_id.upper()}, {"id": property_id}]}
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Property not found")
    return Property(**doc)


@router.get("/meta/cities", response_model=List[str])
async def list_cities():
    cities = await db.properties.distinct("location.city", {"published": True})
    return sorted({c for c in cities if c})


@router.post("/enquiries", status_code=201, response_model=Enquiry)
async def create_enquiry(body: EnquiryIn, request: Request):
    # Honeypot: bots fill hidden fields — pretend success without saving.
    if body.website.strip():
        return Enquiry(id=str(uuid.uuid4()), name=body.name, phone=body.phone, message=body.message, createdAt=utcnow())
    ip = security.client_ip(request)
    if not await security.rate_limit_consume(f"enquiry:{ip}", limit=5, window_s=3600):
        raise HTTPException(status_code=429, detail="Too many enquiries — please try again later")

    property_title = ""
    if body.propertyId:
        prop = await db.properties.find_one(
            {"propertyId": body.propertyId.upper()}, {"title": 1, "propertyId": 1}
        )
        if prop:
            property_title = prop["title"]
    enquiry = Enquiry(
        id=str(uuid.uuid4()),
        name=body.name.strip(),
        email=body.email.strip(),
        phone=body.phone.strip(),
        message=body.message.strip(),
        propertyId=body.propertyId.upper() if body.propertyId else "",
        propertyName=property_title,
        source=body.source,
        createdAt=utcnow(),
    )
    await db.enquiries.insert_one(enquiry.model_dump())
    asyncio.create_task(_notify_business(enquiry))
    return enquiry


async def _notify_business(enquiry: Enquiry) -> None:
    """Owner notification — recipient and template are server-side records (G4)."""
    try:
        from emailer import render_enquiry_html, send_email

        doc = await get_settings_doc()
        contact = doc.get("contact", {})
        to_email = contact.get("emailPrimary") or contact.get("emailContact")
        if not to_email:
            logger.info("No business email configured — enquiry %s not emailed", enquiry.id)
            return
        site_url = os.environ.get("APP_URL", "")
        html = render_enquiry_html(
            name=enquiry.name,
            phone=enquiry.phone,
            email=enquiry.email,
            message=enquiry.message,
            property_title=enquiry.propertyName,
            site_url=site_url,
        )
        subject = f"New enquiry: {enquiry.propertyName or 'Website contact form'} — {enquiry.name}"
        await send_email(
            to=[to_email],
            subject=subject,
            html=html,
            reply_to=enquiry.email or None,
            idempotency_key=f"enquiry-{enquiry.id}",
        )
    except Exception:
        logger.exception("Enquiry notification failed for %s (enquiry is saved)", enquiry.id)
