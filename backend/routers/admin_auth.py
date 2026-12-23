"""Admin authentication: login, logout, session info, email/password change.

- Login is rate-limited per email (5/15 min) and per IP (10/15 min).
- Password/email changes require the current password (reauthentication) and
  invalidate every other session.
- Credentials are bcrypt-hashed; sessions are opaque tokens in httpOnly cookies.
"""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from lib import security
from lib.db import db
from models.admin import ChangeEmailIn, ChangePasswordIn, LoginIn

router = APIRouter(prefix="/admin")

LOGIN_EMAIL_LIMIT, LOGIN_IP_LIMIT, WINDOW_S, LOCKOUT_S = 5, 10, 900, 900


@router.post("/login")
async def admin_login(body: LoginIn, request: Request, response: Response):
    email = body.email.lower().strip()
    email_key = f"login:email:{email}"
    ip_key = f"login:ip:{security.client_ip(request)}"
    await security.rate_limit_gate(email_key)
    await security.rate_limit_gate(ip_key)

    admin = await db.admin_accounts.find_one({"email": email})
    if not admin or not security.verify_password(body.password, admin["passwordHash"]):
        await security.rate_limit_record_failure(email_key, LOGIN_EMAIL_LIMIT, WINDOW_S, LOCKOUT_S)
        await security.rate_limit_record_failure(ip_key, LOGIN_IP_LIMIT, WINDOW_S, LOCKOUT_S)
        raise HTTPException(status_code=401, detail="Invalid email or password")

    await security.rate_limit_reset(email_key)
    await security.rate_limit_reset(ip_key)
    await security.create_session(response, admin["id"], request)
    return {"user": {"email": admin["email"], "role": admin.get("role", "admin")}}


@router.post("/logout")
async def admin_logout(request: Request, response: Response, admin: dict = Depends(security.get_current_admin)):
    await security.destroy_session(admin["session_token"])
    security.clear_session_cookie(response)
    return {"ok": True}


@router.get("/me")
async def admin_me(admin: dict = Depends(security.get_current_admin)):
    return {"user": {"email": admin["email"], "role": admin["role"]}}


@router.post("/change-email")
async def change_email(
    body: ChangeEmailIn, request: Request, response: Response, admin: dict = Depends(security.get_current_admin)
):
    account = await db.admin_accounts.find_one({"id": admin["id"]})
    if not account or not security.verify_password(body.currentPassword, account["passwordHash"]):
        raise HTTPException(status_code=403, detail="Current password is incorrect")
    new_email = body.newEmail.lower().strip()
    if new_email != account["email"] and await db.admin_accounts.find_one({"email": new_email}):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    await db.admin_accounts.update_one(
        {"id": admin["id"]},
        {"$set": {"email": new_email, "updatedAt": datetime.now(timezone.utc)}},
    )
    await security.destroy_other_sessions(admin["id"], admin["session_token"])
    await security.create_session(response, admin["id"], request)
    return {"user": {"email": new_email, "role": "admin"}, "message": "Login email updated. Other sessions were signed out."}


@router.post("/change-password")
async def change_password(body: ChangePasswordIn, admin: dict = Depends(security.get_current_admin)):
    account = await db.admin_accounts.find_one({"id": admin["id"]})
    if not account or not security.verify_password(body.currentPassword, account["passwordHash"]):
        raise HTTPException(status_code=403, detail="Current password is incorrect")
    if security.verify_password(body.newPassword, account["passwordHash"]):
        raise HTTPException(status_code=422, detail="New password must be different from the current one")
    await db.admin_accounts.update_one(
        {"id": admin["id"]},
        {"$set": {"passwordHash": security.hash_password(body.newPassword), "updatedAt": datetime.now(timezone.utc)}},
    )
    await security.destroy_other_sessions(admin["id"], admin["session_token"])
    return {"ok": True, "message": "Password updated. Other sessions were signed out."}
