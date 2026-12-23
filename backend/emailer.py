"""Email sending through the Emergent managed email integration.

On the user's own self-hosted server (outside the Emergent platform) no
EMERGENT_EMAIL_KEY is configured; sends are skipped with a log line and the
enquiry is still saved. See docs/DEPLOYMENT.md.
"""

import logging
import os

import httpx
from fastapi import HTTPException

from email_guard import _assert_safe_email

logger = logging.getLogger(__name__)
EMAIL_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
EMAIL_FROM_NAME = "Shubh Lakshmi Properties"
BILLING_CODES = ("insufficient_credits", "integration_disabled", "daily_limit_reached")


async def send_email(
    *,
    to: list[str],
    subject: str,
    html: str,
    reply_to: str | None = None,
    idempotency_key: str | None = None,
) -> str:
    """Send one email; `html` always comes from a server-side template (G4)."""
    _assert_safe_email(subject, html)
    key = os.environ.get("EMERGENT_EMAIL_KEY")
    if not key:
        logger.info("Email not configured (no EMERGENT_EMAIL_KEY) — skipping send to %s", to)
        raise HTTPException(503, "Email is not configured yet")
    payload = {"to": to, "subject": subject, "html": html, "from_name": EMAIL_FROM_NAME}
    if reply_to:
        payload["contact_email"] = reply_to
    if idempotency_key:
        payload["idempotency_key"] = idempotency_key
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(
            f"{EMAIL_BASE.rstrip('/')}/api/v1/email/send",
            headers={"X-Email-Key": key},
            json=payload,
        )
    if resp.status_code == 202:
        return resp.json().get("id", "")
    try:
        err = resp.json()
    except ValueError:
        err = {}
    if err.get("code") in BILLING_CODES:
        logger.warning("Email paused: %s: %s", err.get("code"), err.get("message", ""))
        raise HTTPException(503, "Email is temporarily unavailable")
    if resp.status_code == 422:
        logger.warning("Email rejected: %s", err.get("error") or resp.text[:200])
        raise HTTPException(422, "This email could not be sent")
    if resp.status_code == 429:
        raise HTTPException(429, "Too many emails, try again in a few minutes")
    logger.error("Email send failed: %s %s", resp.status_code, resp.text[:200])
    raise HTTPException(502, "Failed to send email")


def render_enquiry_html(
    *, name: str, phone: str, email: str, message: str, property_title: str, site_url: str
) -> str:
    """Server-side template for owner notifications. Every interpolated value is
    escaped; links point only at the business's own site or its contact channels."""
    from html import escape

    site_link = ""
    if site_url.startswith("https://"):
        host = escape(site_url.split("//", 1)[1].rstrip("/"))
        site_link = (
            f'<p style="margin:12px 0 0"><a href="{escape(site_url)}" '
            f'style="color:#8B0000">Open {host}</a></p>'
        )
    prop = f"<strong>{escape(property_title)}</strong><br>" if property_title else ""
    return (
        '<table role="presentation" width="100%" style="background:#FDFBF7;padding:24px">'
        "<tr><td>"
        '<table role="presentation" width="600" style="background:#ffffff;border:1px solid #E7DFD5;'
        'border-radius:8px;font-family:Arial,sans-serif;padding:24px">'
        "<tr><td>"
        f'<h2 style="color:#8B0000;margin:0 0 12px">New property enquiry</h2>'
        f"<p>{prop}"
        f"Name: <strong>{escape(name)}</strong><br>"
        f"Phone: <strong>{escape(phone)}</strong><br>"
        f"Email: <strong>{escape(email or 'not provided')}</strong></p>"
        f'<p style="white-space:pre-wrap">Message:<br>{escape(message)}</p>'
        '<p style="font-size:12px;color:#888;margin-top:20px">Sent by the Shubh Lakshmi '
        "Properties website enquiry form. We never ask for passwords or card details by email."
        f"</p>{site_link}"
        "</td></tr></table>"
        "</td></tr></table>"
    )
