"""Property models — the backend half of the typed-fetch boundary.

TS mirrors live in frontend/src/lib/types.ts.
"""

from __future__ import annotations

import re
from datetime import datetime
from typing import List, Literal

from pydantic import BaseModel, Field, field_validator

PROPERTY_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9\-]{2,23}$")


class Pricing(BaseModel):
    price: float = Field(0, ge=0)
    priceUnit: Literal["total", "per_sqft", "per_sqyd", "per_acre"] = "total"
    rentPrice: float = Field(0, ge=0)
    rentUnit: Literal["monthly", "quarterly", "yearly"] = "monthly"
    negotiable: bool = False
    additionalCharges: str = Field("", max_length=500)


class LocationInfo(BaseModel):
    address: str = Field("", max_length=500)
    locality: str = Field("", max_length=120)
    city: str = Field("", max_length=80)
    state: str = Field("", max_length=80)
    postalCode: str = Field("", max_length=12)
    country: str = Field("India", max_length=80)
    landmarks: str = Field("", max_length=300)
    mapLink: str = Field("", max_length=500)
    latitude: str = Field("", max_length=32)
    longitude: str = Field("", max_length=32)


class Specs(BaseModel):
    totalArea: float = Field(0, ge=0)
    builtUpArea: float = Field(0, ge=0)
    carpetArea: float = Field(0, ge=0)
    areaUnit: Literal["sqft", "sqyd", "sqm", "bigha", "acre"] = "sqft"
    bedrooms: int = Field(0, ge=0, le=20)
    bathrooms: int = Field(0, ge=0, le=20)
    balconies: int = Field(0, ge=0, le=10)
    totalFloors: int = Field(0, ge=0, le=100)
    floorNumber: int = Field(0, ge=0, le=100)
    furnishing: Literal["", "unfurnished", "semi", "full"] = ""
    parking: Literal["", "none", "1", "2", "3+"] = ""
    facing: Literal[
        "", "north", "south", "east", "west",
        "north-east", "north-west", "south-east", "south-west",
    ] = ""
    constructionStatus: Literal["", "new", "under_construction", "resale"] = ""
    propertyAge: str = Field("", max_length=40)
    ownership: Literal["", "freehold", "leasehold", "power_of_attorney"] = ""


class PropertyContact(BaseModel):
    person: str = Field("", max_length=100)
    phone: str = Field("", max_length=24)
    altPhone: str = Field("", max_length=24)
    email: str = Field("", max_length=200)
    whatsapp: str = Field("", max_length=24)

    @field_validator("phone", "altPhone", "whatsapp", mode="before")
    @classmethod
    def phones(cls, v: str) -> str:
        v = str(v or "").strip()
        if v and not re.match(r"^[0-9+()\-\s]{6,24}$", v):
            raise ValueError("invalid phone number")
        return v


class PropertyImageOut(BaseModel):
    id: str
    relPath: str
    alt: str = Field("", max_length=200)
    width: int = 0
    height: int = 0
    sizeBytes: int = 0
    isCover: bool = False
    sortOrder: int = 0


class Property(BaseModel):
    id: str
    propertyId: str
    title: str
    categorySlug: str
    categoryName: str = ""
    purpose: Literal["sale", "rent"]
    description: str = ""
    status: Literal["available", "sold", "rented", "reserved"] = "available"
    featured: bool = False
    published: bool = True
    amenities: List[str] = Field(default_factory=list, max_length=30)
    pricing: Pricing = Pricing()
    location: LocationInfo = LocationInfo()
    specs: Specs = Specs()
    contact: PropertyContact = PropertyContact()
    images: List[PropertyImageOut] = Field(default_factory=list, max_length=30)
    # Denormalized query fields kept in sync by the router (filters + sorts hit these).
    city: str = ""
    locality: str = ""
    price: float = 0
    rentPrice: float = 0
    createdAt: datetime
    updatedAt: datetime


class PropertyIn(BaseModel):
    propertyId: str | None = Field(None, max_length=24)
    title: str = Field(min_length=3, max_length=160)
    categorySlug: str = Field(min_length=1, max_length=40)
    purpose: Literal["sale", "rent"]
    description: str = Field("", max_length=8000)
    status: Literal["available", "sold", "rented", "reserved"] = "available"
    featured: bool = False
    published: bool = True
    amenities: List[str] = Field(default_factory=list, max_length=30)
    pricing: Pricing = Pricing()
    location: LocationInfo = LocationInfo()
    specs: Specs = Specs()
    contact: PropertyContact = PropertyContact()

    @field_validator("propertyId", mode="before")
    @classmethod
    def pid_ok(cls, v: str | None) -> str | None:
        if v is None or str(v).strip() == "":
            return None
        v = str(v).strip().upper()
        if not PROPERTY_ID_RE.match(v):
            raise ValueError("property ID must be 3-24 letters, digits or hyphens")
        return v

    @field_validator("amenities", mode="before")
    @classmethod
    def clean_amenities(cls, v: List[str]) -> List[str]:
        cleaned = [str(a or "").strip()[:60] for a in (v or [])]
        return [a for a in cleaned if a]


class PropertyFlags(BaseModel):
    published: bool | None = None
    featured: bool | None = None
    status: Literal["available", "sold", "rented", "reserved"] | None = None


class PropertyList(BaseModel):
    items: List[Property]
    total: int
    page: int
    pages: int


def denormalize(p: Property) -> dict:
    """Top-level query fields used by list filters and sorts."""
    return {
        "city": p.location.city.strip().lower(),
        "locality": p.location.locality.strip().lower(),
        "price": p.pricing.price,
        "rentPrice": p.pricing.rentPrice,
        "categoryName": p.categoryName,
    }


def validate_for_category(category: dict, data: PropertyIn) -> None:
    """Category-aware validation: e.g. plots must declare their area but never
    need bedroom/bathroom counts; buildings need them when renting/selling."""
    kind = category.get("kind", "building")
    if kind == "plot" and data.specs.totalArea <= 0:
        raise ValueError("plots require a total area")
    if kind in ("building", "commercial"):
        if data.purpose == "sale" and data.pricing.price <= 0:
            raise ValueError("sale price is required")
        if data.purpose == "rent" and data.pricing.rentPrice <= 0:
            raise ValueError("monthly rent is required")
