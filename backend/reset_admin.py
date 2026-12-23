"""Emergency admin credential reset (server-side, requires shell access).

usage: python reset_admin.py <email> <new-password>
Updates the single admin account (or creates it if none exists) and revokes all sessions.
"""

import asyncio
import sys
import uuid
from datetime import datetime, timezone

from lib.db import db
from lib.security import hash_password


async def main(email: str, password: str) -> None:
    if len(password) < 8:
        sys.exit("password must be at least 8 characters")
    now = datetime.now(timezone.utc)
    email = email.strip().lower()
    admin = await db.admin_accounts.find_one({})
    if admin:
        await db.admin_accounts.update_one({"id": admin["id"]}, {"$set": {"email": email, "passwordHash": hash_password(password), "updatedAt": now}})
        await db.sessions.delete_many({"adminId": admin["id"]})
    else:
        await db.admin_accounts.insert_one({"id": str(uuid.uuid4()), "email": email, "passwordHash": hash_password(password), "role": "admin", "createdAt": now, "updatedAt": now})
    print(f"admin login set to {email}; all sessions revoked")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    asyncio.run(main(sys.argv[1], sys.argv[2]))
