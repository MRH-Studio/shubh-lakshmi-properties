"""Idempotent initial setup / migration. Safe to run on every deploy.

- Never drops or overwrites existing data: settings, categories and the admin
  account are only inserted when missing; sample properties are only inserted
  when the properties collection is empty AND SEED_SAMPLE_PROPERTIES=true.
- The initial admin comes from ADMIN_EMAIL / ADMIN_PASSWORD env vars (never
  hardcoded). Once the account exists, those env vars are ignored, so changing
  the login from the admin panel is permanent.

Run:  cd backend && python seed.py
"""

import asyncio
import os
import uuid
from datetime import datetime, timedelta, timezone

from lib.db import db, ensure_indexes
from lib.security import hash_password
from models.site import SiteSettings

NOW = datetime.now(timezone.utc)

CATEGORIES = [
    {"name": "Plots", "slug": "plot", "kind": "plot", "icon": "MapPin", "description": "Freehold residential & commercial land", "displayOrder": 1},
    {"name": "Houses", "slug": "house", "kind": "building", "icon": "Home", "description": "Independent houses, villas & builder floors", "displayOrder": 2},
    {"name": "Rentals", "slug": "rental", "kind": "building", "icon": "Building2", "description": "Rooms, flats & furnished apartments on rent", "displayOrder": 3},
    {"name": "Commercial", "slug": "commercial", "kind": "commercial", "icon": "Landmark", "description": "Shops, offices & showrooms", "displayOrder": 4},
]


def default_settings() -> dict:
    s = SiteSettings().model_dump()
    s["branding"].update(
        businessName="Shubh Lakshmi Properties",
        websiteTitle="Shubh Lakshmi Properties",
        tagline="Bringing prosperity and success to your real estate journey",
    )
    s["contact"].update(
        phoneMain="",  # set from the admin panel — empty values never render as links
        phoneEmergency="",
        whatsappNumber="",
        emailPrimary=os.environ.get("BUSINESS_EMAIL", ""),
        emailContact=os.environ.get("BUSINESS_EMAIL", ""),
        whatsappGroupUrl="https://chat.whatsapp.com/GQWe0iAAVHN74BXEpDPC48",
    )
    s["address"].update(serviceArea="Serving properties globally with local expertise", country="India")
    s["hero"].update(
        title="Find Your Dream Property",
        subtitle="Bringing prosperity and success to your real estate journey with trusted properties across the globe",
    )
    s["home"].update(
        ctaDescription="Join thousands of satisfied customers who found their dream homes with us",
        featuredSubtitle="Hand-picked listings from our latest collection",
    )
    s["contactPage"].update(
        subtitle="Get in touch with us for any inquiries. We're here to help you find your perfect property.",
    )
    s["footer"].update(
        aboutText="Your trusted partner in finding the perfect property. We bring prosperity and success to your real estate journey.",
        copyright=f"© {NOW.year} Shubh Lakshmi Properties. All rights reserved.",
        hours=["Mon – Sat: 9:30 AM – 7:00 PM", "Sunday: By appointment"],
    )
    s["seo"].update(
        defaultTitle="Shubh Lakshmi Properties — Plots, Houses, Rentals & Commercial",
        defaultDescription="Find plots, houses, rental rooms and commercial properties with Shubh Lakshmi Properties. Trusted listings, direct contact, WhatsApp updates.",
    )
    s["navigation"] = [
        {"label": "Home", "path": "/"},
        {"label": "Properties", "path": "/properties"},
        {"label": "Houses", "path": "/properties?type=house"},
        {"label": "Plots", "path": "/properties?type=plot"},
        {"label": "Rentals", "path": "/properties?type=rental"},
        {"label": "Commercial", "path": "/properties?type=commercial"},
        {"label": "Contact", "path": "/contact"},
    ]
    s["key"] = "site"
    s["updatedAt"] = NOW
    return s


def sample_properties() -> list[dict]:
    def base(pid, title, slug, cat_name, purpose, desc, price=0, rent=0, city="Gurugram", locality="", featured=False, specs=None, amenities=None, status="available", days=0):
        created = NOW - timedelta(days=days)
        return {
            "id": str(uuid.uuid4()),
            "propertyId": pid,
            "title": title,
            "categorySlug": slug,
            "categoryName": cat_name,
            "purpose": purpose,
            "description": desc,
            "status": status,
            "featured": featured,
            "published": True,
            "amenities": amenities or [],
            "pricing": {"price": price, "priceUnit": "total", "rentPrice": rent, "rentUnit": "monthly", "negotiable": True, "additionalCharges": ""},
            "location": {"address": "", "locality": locality, "city": city, "state": "Haryana" if city == "Gurugram" else "", "postalCode": "", "country": "India", "landmarks": "", "mapLink": "", "latitude": "", "longitude": ""},
            "specs": {"totalArea": 0, "builtUpArea": 0, "carpetArea": 0, "areaUnit": "sqft", "bedrooms": 0, "bathrooms": 0, "balconies": 0, "totalFloors": 0, "floorNumber": 0, "furnishing": "", "parking": "", "facing": "", "constructionStatus": "", "propertyAge": "", "ownership": "", **(specs or {})},
            "contact": {"person": "", "phone": "", "altPhone": "", "email": "", "whatsapp": ""},
            "images": [],
            "city": city.lower(),
            "locality": locality.lower(),
            "price": price,
            "rentPrice": rent,
            "createdAt": created,
            "updatedAt": created,
        }

    return [
        base("SLP-H-001", "Spacious 4 BHK Independent Villa", "house", "Houses", "sale",
             "A sun-lit four bedroom villa with a private garden, modular kitchen and covered parking for two cars. Located in a gated, tree-lined lane.",
             price=47500000, locality="Sector 57", featured=True, days=1,
             specs={"totalArea": 2800, "builtUpArea": 3400, "bedrooms": 4, "bathrooms": 4, "balconies": 2, "totalFloors": 2, "furnishing": "semi", "parking": "2", "facing": "east", "constructionStatus": "new"},
             amenities=["Gated Society", "24x7 Security", "Power Backup", "Park Facing", "Vastu Compliant"]),
        base("SLP-H-002", "Modern 3 BHK Builder Floor", "house", "Houses", "sale",
             "Ready-to-move third floor with lift, three bedrooms with attached baths and a large living area.",
             price=18500000, locality="Sushant Lok 1", days=4,
             specs={"totalArea": 1650, "bedrooms": 3, "bathrooms": 3, "balconies": 2, "totalFloors": 4, "floorNumber": 3, "furnishing": "unfurnished", "parking": "1", "facing": "north", "constructionStatus": "resale", "propertyAge": "3 years"},
             amenities=["Lift", "Power Backup", "Covered Parking"]),
        base("SLP-P-001", "300 Sq.Yd Freehold Residential Plot", "plot", "Plots", "sale",
             "East-facing freehold plot in a developed sector with wide roads, water and electricity connections available.",
             price=9500000, city="Manesar", locality="Sector 1", featured=True, days=2,
             specs={"totalArea": 300, "areaUnit": "sqyd", "facing": "east", "ownership": "freehold"},
             amenities=["Gated Society", "Wide Roads", "Corner Plot"]),
        base("SLP-P-002", "500 Sq.Yd Plot near Holy Corridor", "plot", "Plots", "sale",
             "Peaceful plot close to the temple corridor, ideal for a family home or ashram-style residence.",
             price=12500000, city="Vrindavan", locality="Chhatikara Road", days=6,
             specs={"totalArea": 500, "areaUnit": "sqyd", "facing": "north-east", "ownership": "freehold"}),
        base("SLP-R-001", "Furnished 2 BHK Apartment for Rent", "rental", "Rentals", "rent",
             "Fully furnished two bedroom apartment with AC, wardrobes and kitchen appliances in a secure society.",
             rent=35000, locality="Golf Course Road", featured=True, days=3,
             specs={"totalArea": 1200, "bedrooms": 2, "bathrooms": 2, "balconies": 1, "totalFloors": 14, "floorNumber": 8, "furnishing": "full", "parking": "1", "facing": "west"},
             amenities=["Lift", "Gym", "Swimming Pool", "24x7 Security"]),
        base("SLP-R-002", "Single Room with Attached Bath", "rental", "Rentals", "rent",
             "Neat single room for working professionals, attached bath, Wi-Fi ready, near the metro.",
             rent=9500, city="Noida", locality="Sector 62", days=8,
             specs={"totalArea": 180, "bedrooms": 1, "bathrooms": 1, "furnishing": "semi", "parking": "none"}),
        base("SLP-C-001", "Ground Floor Retail Showroom", "commercial", "Commercial", "sale",
             "High-street glass-front showroom with double height ceiling and excellent footfall.",
             price=38000000, city="Noida", locality="Sector 18", featured=True, days=5,
             specs={"totalArea": 1800, "carpetArea": 1500, "totalFloors": 4, "floorNumber": 0, "parking": "3+", "facing": "south", "constructionStatus": "new"},
             amenities=["Power Backup", "Lift", "Visitor Parking"]),
        base("SLP-C-002", "Furnished Office Space on Lease", "commercial", "Commercial", "rent",
             "Plug-and-play office for 40 seats with two cabins, conference room and pantry.",
             rent=185000, locality="Cyber City", days=9,
             specs={"totalArea": 3200, "carpetArea": 2700, "totalFloors": 12, "floorNumber": 6, "furnishing": "full", "parking": "3+"},
             amenities=["Power Backup", "Lift", "24x7 Security", "Cafeteria"]),
    ]


async def main() -> None:
    await ensure_indexes()

    # Settings — insert only when missing (never overwrite admin edits). A doc with
    # updatedAt=None was auto-created and never saved by an admin, so it is upgraded.
    existing = await db.settings.find_one({"key": "site"})
    if not existing or existing.get("updatedAt") is None:
        await db.settings.replace_one({"key": "site"}, default_settings(), upsert=True)
        print("settings: created")
    else:
        print("settings: exists (kept)")

    # Categories — insert any missing default slugs.
    for i, cat in enumerate(CATEGORIES):
        if not await db.categories.find_one({"slug": cat["slug"]}):
            await db.categories.insert_one({"id": str(uuid.uuid4()), "imageUrl": "", "active": True, **cat})
            print(f"category {cat['slug']}: created")

    # Admin account — bootstrap from env only if no admin exists yet.
    if await db.admin_accounts.count_documents({}) == 0:
        email = (os.environ.get("ADMIN_EMAIL") or "").strip().lower()
        password = os.environ.get("ADMIN_PASSWORD") or ""
        if email and len(password) >= 8:
            await db.admin_accounts.insert_one({
                "id": str(uuid.uuid4()), "email": email, "passwordHash": hash_password(password),
                "role": "admin", "createdAt": NOW, "updatedAt": NOW,
            })
            print(f"admin {email}: created")
        else:
            print("admin: NOT created — set ADMIN_EMAIL and ADMIN_PASSWORD (8+ chars) and re-run")
    else:
        print("admin: exists (kept)")

    # Sample listings — only into an empty collection, and only when enabled.
    if os.environ.get("SEED_SAMPLE_PROPERTIES", "true").lower() == "true":
        if await db.properties.count_documents({}) == 0:
            props = sample_properties()
            await db.properties.insert_many(props)
            print(f"properties: inserted {len(props)} sample listings")
        else:
            print("properties: collection not empty (kept)")
        await seed_sample_images()


SAMPLE_IMAGES = {
    "SLP-H-001": ["https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=1400&q=80"],
    "SLP-H-002": ["https://images.unsplash.com/photo-1721815693498-cc28507c0ba2?w=1400&q=80"],
    "SLP-P-001": ["https://images.pexels.com/photos/15422584/pexels-photo-15422584.jpeg?auto=compress&w=1400"],
    "SLP-P-002": ["https://images.pexels.com/photos/9289801/pexels-photo-9289801.jpeg?auto=compress&w=1400"],
    "SLP-R-001": ["https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1400&q=80"],
    "SLP-R-002": ["https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=1400&q=80"],
    "SLP-C-001": ["https://images.unsplash.com/photo-1621831337128-35676ca30868?w=1400&q=80"],
    "SLP-C-002": ["https://images.unsplash.com/photo-1497366216548-37526070297c?w=1400&q=80"],
}


async def seed_sample_images() -> None:
    """Download sample photos into LOCAL storage (quota-enforced) for sample
    listings that still have no images. Network failures are non-fatal."""
    import httpx

    from lib.images import EXT_FOR_MIME, optimize
    from lib.storage import manager

    async with httpx.AsyncClient(timeout=30, follow_redirects=True) as http:
        for pid, urls in SAMPLE_IMAGES.items():
            prop = await db.properties.find_one({"propertyId": pid})
            if not prop:
                continue
            # Sample listings only: drop references whose files no longer exist on
            # disk (e.g. an ephemeral preview volume) so they get re-downloaded.
            dangling = [i for i in prop.get("images", []) if not (manager.root / "uploads" / i["relPath"]).is_file()]
            if dangling:
                ids = [i["id"] for i in dangling]
                await db.properties.update_one({"propertyId": pid}, {"$pull": {"images": {"id": {"$in": ids}}}})
                await db.images.delete_many({"id": {"$in": ids}})
                prop = await db.properties.find_one({"propertyId": pid})
                print(f"image for {pid}: removed {len(ids)} reference(s) to missing files")
            if prop.get("images"):
                continue
            for order, url in enumerate(urls):
                try:
                    resp = await http.get(url)
                    resp.raise_for_status()
                    out, mime, w, h = optimize(resp.content)
                    rel = manager.save_bytes("properties", out, EXT_FOR_MIME[mime], subdir=pid)
                except Exception as exc:
                    print(f"image for {pid}: skipped ({exc})")
                    continue
                img = {"id": str(uuid.uuid4()), "relPath": rel, "alt": prop["title"], "width": w, "height": h,
                       "sizeBytes": len(out), "isCover": order == 0, "sortOrder": order}
                await db.images.insert_one({**img, "category": "properties", "propertyId": pid,
                                            "originalName": "sample.jpg", "mimeType": mime, "createdAt": NOW})
                await db.properties.update_one({"propertyId": pid}, {"$push": {"images": img}})
                print(f"image for {pid}: stored {rel} ({len(out)} bytes)")


if __name__ == "__main__":
    asyncio.run(main())
