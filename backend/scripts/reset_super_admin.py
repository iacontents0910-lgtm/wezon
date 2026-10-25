"""Controlled Super Admin recovery procedure (operator only, run on the server — no HTTP backdoor).

Resets the official Super Admin account (password + 2FA), closes every session and e-mails a fresh
48 h activation link to the official address only. Audited.

Usage:
  python scripts/reset_super_admin.py --base-url https://votre-domaine            # sends the e-mail
  python scripts/reset_super_admin.py --base-url https://votre-domaine --no-email # QA only: prints the link
"""
import argparse
import asyncio
import os
import secrets
import sys
from datetime import datetime, timezone, timedelta

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from dotenv import load_dotenv  # noqa: E402

load_dotenv(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env"))

import access  # noqa: E402
import mailer  # noqa: E402
from server import db, new_id, now_iso  # noqa: E402


async def main(base_url: str, send: bool):
    email = access.SUPER_ADMIN_EMAIL
    sa = await db.users.find_one({"email": email})
    if not sa:
        await access.migrate()
    await db.users.update_one({"email": email}, {
        "$set": {"role": "super_admin", "activated": False, "password_hash": None, "totp_enabled": False, "access_revoked": False},
        "$unset": {"totp_secret_enc": "", "recovery_code_hashes": "", "totp_last_step": "", "totp_pending_enc": ""},
        "$inc": {"token_version": 1}})
    await db.staff_invitations.update_many({"email": email, "status": "PENDING"}, {"$set": {"status": "CANCELLED", "cancelled_at": now_iso()}})
    raw = secrets.token_urlsafe(32)
    inv = {"invitation_id": new_id("inv"), "kind": "activation", "email": email, "role": "super_admin", "message": "",
           "token_hash": access._hash_token(raw), "status": "PENDING", "created_at": now_iso(),
           "expires_at": (datetime.now(timezone.utc) + timedelta(hours=access.INVITE_HOURS)).isoformat(),
           "invited_by": None, "invited_by_name": "Procédure de récupération", "send_count": 0}
    await db.staff_invitations.insert_one(dict(inv))
    url = f"{base_url.rstrip('/')}/invitation?token={raw}"
    status = "NOT_SENT"
    if send:
        subject, html = mailer.activation_email(url, access._fr(inv["expires_at"]))
        try:
            eid = await mailer.send_email(to=email, subject=subject, html=html)
            status = "SENT"
            await db.staff_invitations.update_one({"invitation_id": inv["invitation_id"]}, {"$set": {"email_status": "SENT", "email_id": eid, "sent_at": now_iso(), "send_count": 1}})
        except mailer.EmailError as e:
            status = f"FAILED: {e}"
    await access.audit(None, "access.super_admin.recovery_reset", email, {"email": email, "role": "super_admin", "email_status": status})
    print("email:", status)
    if not send:
        print("activation link (QA):", url)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", required=True)
    ap.add_argument("--no-email", action="store_true")
    a = ap.parse_args()
    asyncio.run(main(a.base_url, not a.no_email))
