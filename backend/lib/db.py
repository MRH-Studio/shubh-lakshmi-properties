"""Shared Mongo handle — import `client`/`db` from here (server.py, routers, seed.py)."""

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

logger = logging.getLogger(__name__)

# One entry per collection: every field a route filters, sorts, or dedupes on. Applied by ensure_indexes() at startup.
INDEXES: dict[str, list[IndexModel]] = {
    "status_checks": [IndexModel([("timestamp", DESCENDING)], name="timestamp_desc")],
    "admin_accounts": [IndexModel([("email", ASCENDING)], name="email_unique", unique=True)],
    "sessions": [
        IndexModel([("id", ASCENDING)], name="id_unique", unique=True),
        # TTL: Mongo removes a session doc once its absolute expiry passes.
        IndexModel([("absoluteExpiresAt", ASCENDING)], name="absolute_expiry_ttl", expireAfterSeconds=0),
    ],
    "rate_limits": [IndexModel([("key", ASCENDING)], name="key_unique", unique=True)],
    "properties": [
        IndexModel([("propertyId", ASCENDING)], name="propertyId_unique", unique=True),
        IndexModel([("published", ASCENDING), ("status", ASCENDING), ("categorySlug", ASCENDING)], name="pub_status_cat"),
        IndexModel([("categorySlug", ASCENDING), ("createdAt", DESCENDING)], name="cat_created"),
        IndexModel([("purpose", ASCENDING), ("createdAt", DESCENDING)], name="purpose_created"),
        IndexModel([("city", ASCENDING)], name="city"),
        IndexModel([("featured", ASCENDING), ("createdAt", DESCENDING)], name="featured_created"),
    ],
    "categories": [
        IndexModel([("slug", ASCENDING)], name="slug_unique", unique=True),
        IndexModel([("displayOrder", ASCENDING), ("name", ASCENDING)], name="order_name"),
    ],
    "images": [
        IndexModel([("relPath", ASCENDING)], name="relPath_unique", unique=True),
        IndexModel([("propertyId", ASCENDING)], name="propertyId"),
    ],
    "enquiries": [
        IndexModel([("read", ASCENDING), ("createdAt", DESCENDING)], name="read_created"),
        IndexModel([("createdAt", DESCENDING)], name="created_desc"),
    ],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
