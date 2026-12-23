import asyncio
import logging
import os
import uuid
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timezone
from pathlib import Path
from typing import List

from dotenv import load_dotenv
from fastapi import FastAPI, APIRouter
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.middleware.cors import CORSMiddleware
from starlette.responses import JSONResponse

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
from lib.db import client, db, ensure_indexes
from lib.storage import manager as storage_manager

# Routers (each exposes an APIRouter mounted below onto api_router)
from routers.public import router as public_router
from routers.media import router as media_router
from routers.admin_auth import router as admin_auth_router
from routers.admin_properties import router as admin_properties_router
from routers.admin_site import router as admin_site_router


# Startup runs before the yield, shutdown after it.
@asynccontextmanager
async def lifespan(app: FastAPI):
    storage_manager.ensure_layout()
    storage_manager.cleanup_temp(older_than_s=7 * 86400)  # stale temp from crashed runs
    app.state.index_task = asyncio.create_task(ensure_indexes())  # background: a big index build must not block boot
    yield
    app.state.index_task.cancel()  # stop a build still running before its client closes
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()


# Create the main app without a prefix
app = FastAPI(lifespan=lifespan)


# ------------------------------------------------------------------ middleware
@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
    if request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https":
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    return response


@app.middleware("http")
async def origin_guard(request, call_next):
    """CSRF defense-in-depth: mutating /api calls must originate from this site
    (or an explicitly allowed CORS origin) when the Origin header is present."""
    if request.method in ("POST", "PUT", "PATCH", "DELETE") and request.url.path.startswith("/api"):
        origin = request.headers.get("origin")
        cors = os.environ.get("CORS_ORIGINS", "*").strip()
        if origin and cors != "*":
            allowed = {f"http://{request.headers.get('host')}", f"https://{request.headers.get('host')}"}
            allowed |= {o.strip().rstrip("/") for o in cors.split(",") if o.strip()}
            if origin.rstrip("/") not in allowed:
                return JSONResponse({"detail": "Origin not allowed"}, status_code=403)
    return await call_next(request)


# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")


# Define Models (template demo endpoints kept for the status-check pattern)
class StatusCheck(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    client_name: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class StatusCheckCreate(BaseModel):
    client_name: str


@api_router.get("/")
async def root():
    return {"message": "Shubh Lakshmi Properties API"}


@api_router.post("/status", response_model=StatusCheck)
async def create_status_check(input: StatusCheckCreate):
    status_dict = input.model_dump()
    status_obj = StatusCheck(**status_dict)
    _ = await db.status_checks.insert_one(status_obj.model_dump())
    return status_obj


@api_router.get("/status", response_model=List[StatusCheck])
async def get_status_checks():
    status_checks = await db.status_checks.find().to_list(1000)
    return [StatusCheck(**status_check) for status_check in status_checks]


@api_router.get("/health")
async def health():
    db_ok = True
    try:
        await client.admin.command("ping")
    except Exception:
        db_ok = False
    used, _files = storage_manager.usage()
    quota = storage_manager.quota
    return {
        "status": "ok" if db_ok else "degraded",
        "db": db_ok,
        "storage": {
            "usedBytes": used,
            "quotaBytes": quota,
            "percentUsed": round(used * 100.0 / quota, 2) if quota else 100.0,
            "ok": used < quota,
        },
        "time": datetime.now(timezone.utc).isoformat(),
    }


# Mount feature routers onto /api
api_router.include_router(public_router)
api_router.include_router(media_router)
api_router.include_router(admin_auth_router)
api_router.include_router(admin_properties_router)
api_router.include_router(admin_site_router)

# Include the router in the main app
app.include_router(api_router)


# ------------------------------------------------- production SPA static serving
# In production the built React bundle (frontend/dist) is served by the backend so
# the whole site lives behind a single origin. In dev (Vite on :3000) dist is
# absent and this mount is skipped.
_STATIC_DIR = Path(os.environ.get("STATIC_DIR", str(ROOT_DIR.parent / "frontend" / "dist")))


class SPAStaticFiles(StaticFiles):
    """Serve the SPA: unknown extension-less paths fall back to index.html."""

    async def get_response(self, path: str, scope):
        from starlette.exceptions import HTTPException as StarletteHTTPException

        try:
            response = await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            if exc.status_code != 404 or "." in path.rsplit("/", 1)[-1] or path.startswith("api"):
                raise
            return await super().get_response("index.html", scope)
        if response.status_code == 404 and "." not in path.rsplit("/", 1)[-1]:
            response = await super().get_response("index.html", scope)
        return response


if _STATIC_DIR.is_dir() and (_STATIC_DIR / "index.html").is_file():
    app.mount("/", SPAStaticFiles(directory=str(_STATIC_DIR), html=True), name="spa")

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Bounded on-disk logs inside the authorized directory (max 3 x 5 MB) when enabled.
if os.environ.get("LOG_TO_FILE", "false").lower() == "true":
    from logging.handlers import RotatingFileHandler

    _log_dir = storage_manager.root / "logs"
    _handler = RotatingFileHandler(_log_dir / "app.log", maxBytes=5_000_000, backupCount=2)
    _handler.setFormatter(logging.Formatter('%(asctime)s - %(name)s - %(levelname)s - %(message)s'))
    logging.getLogger().addHandler(_handler)
logger.info("Storage root: %s (quota %s bytes)", storage_manager.root, storage_manager.quota)
