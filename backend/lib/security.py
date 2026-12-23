"""Admin authentication primitives: bcrypt hashing, DB-backed httpOnly cookie
sessions, login rate limiting, and abuse rate limiting for public forms.

Sessions are opaque random tokens; only an HMAC of the token (keyed with
SESSION_SECRET) is stored, so a database leak cannot forge cookies. Cookies are
httpOnly + SameSite=Lax; the Secure flag is applied automatically when the
request arrives over HTTPS (directly or via X-Forwarded-Proto).
"""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import math
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Request, Response
from passlib.context import CryptContext

from lib.db import db

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

SESSION_COOKIE = "slp_admin_session"
IDLE_SECONDS = int(os.environ.get("SESSION_IDLE_HOURS", "12")) * 3600
ABSOLUTE_SECONDS = int(os.environ.get("SESSION_ABSOLUTE_DAYS", "7")) * 86400


def _now() -> datetime:
    return datetime.now(timezone.utc)


def to_utc(dt: datetime) -> datetime:
    """Motor returns naive datetimes for BSON dates — normalize before comparing."""
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    try:
        return pwd_context.verify(password, hashed)
    except Exception:
        return False


def _secret() -> str:
    return os.environ.get("SESSION_SECRET") or "insecure-dev-session-secret-change-me"


def _token_id(token: str) -> str:
    return hmac.new(_secret().encode(), token.encode(), hashlib.sha256).hexdigest()


def client_ip(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[0].strip()[:64]
    return request.client.host if request.client else "unknown"


def _cookie_secure(request: Request) -> bool:
    mode = os.environ.get("COOKIE_SECURE", "auto").lower()
    if mode == "true":
        return True
    if mode == "false":
        return False
    return request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"


async def create_session(response: Response, admin_id: str, request: Request) -> str:
    token = secrets.token_urlsafe(32)
    now = _now()
    await db.sessions.insert_one(
        {
            "id": _token_id(token),
            "adminId": admin_id,
            "createdAt": now,
            "lastSeenAt": now,
            "idleExpiresAt": now + timedelta(seconds=IDLE_SECONDS),
            "absoluteExpiresAt": now + timedelta(seconds=ABSOLUTE_SECONDS),
            "ip": client_ip(request),
            "userAgent": (request.headers.get("user-agent") or "")[:200],
        }
    )
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=ABSOLUTE_SECONDS,
        httponly=True,
        samesite="lax",
        secure=_cookie_secure(request),
        path="/",
    )
    return token


async def get_current_admin(request: Request) -> dict:
    """FastAPI dependency — raises 401 unless a live session cookie is present."""
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    sess = await db.sessions.find_one({"id": _token_id(token)})
    if not sess:
        raise HTTPException(status_code=401, detail="Session invalid or expired")
    now = _now()
    if now >= to_utc(sess["idleExpiresAt"]) or now >= to_utc(sess["absoluteExpiresAt"]):
        await db.sessions.delete_one({"id": sess["id"]})
        raise HTTPException(status_code=401, detail="Session expired")
    await db.sessions.update_one(
        {"id": sess["id"]},
        {"$set": {"lastSeenAt": now, "idleExpiresAt": now + timedelta(seconds=IDLE_SECONDS)}},
    )
    admin = await db.admin_accounts.find_one({"id": sess["adminId"]})
    if not admin:
        raise HTTPException(status_code=401, detail="Account no longer exists")
    return {
        "id": admin["id"],
        "email": admin["email"],
        "role": admin.get("role", "admin"),
        "session_token": token,
    }


async def destroy_session(token: str | None) -> None:
    if token:
        await db.sessions.delete_one({"id": _token_id(token)})


async def destroy_other_sessions(admin_id: str, keep_token: str) -> None:
    await db.sessions.delete_many(
        {"adminId": admin_id, "id": {"$ne": _token_id(keep_token)}}
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(SESSION_COOKIE, path="/")


# ---------------------------------------------------------------- rate limiting
async def _rl_doc(key: str) -> dict | None:
    doc = await db.rate_limits.find_one({"key": key})
    if doc and doc.get("windowStart"):
        doc["windowStart"] = to_utc(doc["windowStart"])
    if doc and doc.get("lockedUntil"):
        doc["lockedUntil"] = to_utc(doc["lockedUntil"])
    return doc


async def rate_limit_gate(key: str) -> None:
    """Block login only while an active lockout exists."""
    doc = await _rl_doc(key)

    if not doc or not doc.get("lockedUntil"):
        return

    now = _now()
    locked_until = doc["lockedUntil"]

    if locked_until <= now:
        await db.rate_limits.delete_one({
            "key": key,
            "lockedUntil": {"$lte": now}
        })
        return

    remaining_seconds = (locked_until - now).total_seconds()
    remaining = max(1, math.ceil(remaining_seconds / 60))

    raise HTTPException(
        status_code=429,
        detail=f"Too many attempts — try again in ~{remaining} minute(s)"
    )

async def rate_limit_record_failure(key: str, limit: int, window_s: int, lockout_s: int) -> None:
    now = _now()
    doc = await _rl_doc(key)
    if not doc or now - doc["windowStart"] > timedelta(seconds=window_s):
        await db.rate_limits.update_one(
            {"key": key},
            {"$set": {"count": 1, "windowStart": now, "lockedUntil": None}},
            upsert=True,
        )
        return
    count = int(doc["count"]) + 1
    update: dict = {"count": count}
    if count >= limit:
        update["lockedUntil"] = now + timedelta(seconds=lockout_s)
    await db.rate_limits.update_one({"key": key}, {"$set": update})
    if count >= limit:
        raise HTTPException(status_code=429, detail="Too many failed attempts — temporarily locked")


async def rate_limit_reset(key: str) -> None:
    await db.rate_limits.delete_one({"key": key})


async def rate_limit_consume(key: str, limit: int, window_s: int) -> bool:
    """Rolling-window counter for public forms. True = allowed within the window."""
    now = _now()
    doc = await _rl_doc(key)
    if doc and now - doc["windowStart"] <= timedelta(seconds=window_s):
        if int(doc["count"]) >= limit:
            return False
        await db.rate_limits.update_one({"key": key}, {"$inc": {"count": 1}})
        return True
    await db.rate_limits.update_one(
        {"key": key},
        {"$set": {"count": 1, "windowStart": now, "lockedUntil": None}},
        upsert=True,
    )
    return True
