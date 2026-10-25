"""Access management: unique Super Admin, TOTP 2FA, staff invitations (48 h), revocation, security audit."""
import asyncio
import hashlib
import logging
import os
import secrets
from datetime import datetime, timezone, timedelta
from typing import Optional

import bcrypt
import jwt
import pyotp
from cryptography.fernet import Fernet
from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel

import mailer
from server import (api, db, NO_ID, JWT_SECRET, JWT_ALG, get_user, get_user_setup, require_staff, require_super,
                    public_user, hash_password, verify_password, make_token, new_id, now_iso, log_audit, STAFF_ROLES)

logger = logging.getLogger(__name__)

SUPER_ADMIN_EMAIL = "multiservicesdigi@gmail.com"
INVITABLE_ROLES = {"admin", "moderator", "finance"}
INVITE_HOURS = 48
MAX_FAILS, FAIL_WINDOW_MIN = 5, 15
_fernet = Fernet(os.environ["TOTP_ENCRYPTION_KEY"].encode())


def _now():
    return datetime.now(timezone.utc)


def _fr(iso: str) -> str:
    d = datetime.fromisoformat(iso).astimezone(timezone(timedelta(hours=1)))
    return d.strftime("%d/%m/%Y à %H:%M") + " (heure de Cotonou)"


def _hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


def app_url(request: Request) -> str:
    env = (os.environ.get("APP_PUBLIC_URL") or "").rstrip("/")
    if env:
        return env
    host = request.headers.get("x-forwarded-host") or request.headers.get("host") or ""
    return f"https://{host.split(',')[0].strip()}"


def _ip(request: Optional[Request]) -> str:
    if not request:
        return ""
    return (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "")).split(",")[0].strip()


async def audit(actor: Optional[dict], action: str, target: str, after: Optional[dict] = None, before=None, request=None):
    a = actor or {"user_id": None, "name": "système"}
    await log_audit(a, action, "security", target, before, {**(after or {}), "ip": _ip(request)})


async def _notify_mail(to: Optional[str], title: str, text: str):
    """Security notices are sent in the background so they never delay or block the operation."""
    if to:
        asyncio.create_task(_send_notice(to, title, text))


async def _send_notice(to: str, title: str, text: str):
    try:
        subject, html = mailer.security_email(title, text)
        await mailer.send_email(to=to, subject=subject, html=html)
    except Exception as e:  # security notices never block the operation, but are logged
        logger.warning("security notice not sent: %s", e)


# ---------------------------------------------------------------- brute-force protection
async def check_rate(key: str):
    since = (_now() - timedelta(minutes=FAIL_WINDOW_MIN)).isoformat()
    if await db.auth_failures.count_documents({"key": key, "at": {"$gte": since}}) >= MAX_FAILS:
        raise HTTPException(status_code=429, detail=f"Trop de tentatives. Réessayez dans {FAIL_WINDOW_MIN} minutes.")


async def record_fail(key: str):
    await db.auth_failures.insert_one({"key": key, "at": now_iso()})


async def clear_fails(key: str):
    await db.auth_failures.delete_many({"key": key})


# ---------------------------------------------------------------- login issuance (all providers)
async def issue_login(user: dict, request: Optional[Request], method: str) -> dict:
    """Single exit point for every login method: enforces revocation, 2FA and Super Admin rules."""
    if user.get("access_revoked"):
        await audit(user, "auth.login.blocked", user["user_id"], {"method": method, "reason": "revoked"}, request=request)
        raise HTTPException(status_code=403, detail="Accès révoqué. Contactez le Super Admin KWABO.")
    if user.get("role") == "super_admin" and (user.get("email") or "").lower() != SUPER_ADMIN_EMAIL:
        raise HTTPException(status_code=403, detail="Compte non autorisé.")
    if user.get("totp_enabled"):
        challenge = jwt.encode({"user_id": user["user_id"], "tv": user.get("token_version", 0), "type": "mfa_challenge",
                                "method": method, "exp": _now() + timedelta(minutes=5)}, JWT_SECRET, algorithm=JWT_ALG)
        return {"mfa_required": True, "challenge": challenge}
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"last_login_at": now_iso()}})
    if user.get("role") in STAFF_ROLES:  # only staff logins go to the security journal (privacy)
        await audit(user, "auth.login.success", user["user_id"], {"method": method, "role": user.get("role")}, request=request)
    if user.get("role") == "super_admin":
        return {"mfa_setup_required": True, "token": make_token(user, scope="mfa_setup"), "user": public_user(user)}
    return {"token": make_token(user), "user": public_user(user)}


async def super_activation_hint(request: Request) -> dict:
    """Login attempt on the official Super Admin address while not yet activated: send the activation link."""
    sa = await db.users.find_one({"email": SUPER_ADMIN_EMAIL}, NO_ID)
    if sa and sa.get("activated"):
        return {}
    recent = await db.staff_invitations.find_one({"kind": "activation", "status": "PENDING",
                                                  "sent_at": {"$gte": (_now() - timedelta(minutes=10)).isoformat()}})
    if not recent:
        try:
            await create_invitation(None, SUPER_ADMIN_EMAIL, "super_admin", "", request, kind="activation")
        except HTTPException:
            pass
    raise HTTPException(status_code=403, detail="Compte Super Admin non activé. Un lien d'activation valable 48 h a été envoyé à cette adresse e-mail.")


# ---------------------------------------------------------------- 2FA
def _totp(secret: str) -> pyotp.TOTP:
    return pyotp.TOTP(secret, interval=30, digits=6)


def _new_codes(n=10):
    return [f"{secrets.token_hex(3).upper()}-{secrets.token_hex(3).upper()}" for _ in range(n)]


async def _check_totp(user: dict, code: str) -> bool:
    """TOTP with ±1 step drift and anti-replay (a code can be used once)."""
    code = (code or "").replace(" ", "")
    if not user.get("totp_secret_enc") or not code.isdigit() or len(code) != 6:
        return False
    t = _totp(_fernet.decrypt(user["totp_secret_enc"].encode()).decode())
    step = t.timecode(_now())
    for s in (step - 1, step, step + 1):
        if secrets.compare_digest(t.generate_otp(s), code) and s > user.get("totp_last_step", 0):
            r = await db.users.update_one({"user_id": user["user_id"], "$or": [{"totp_last_step": {"$lt": s}},
                                                                              {"totp_last_step": {"$exists": False}}]},
                                          {"$set": {"totp_last_step": s}})
            return r.modified_count == 1
    return False


async def _check_recovery(user: dict, code: str) -> bool:
    code = (code or "").strip().upper()
    for h in user.get("recovery_code_hashes", []):
        if bcrypt.checkpw(code.encode(), h.encode()):
            r = await db.users.update_one({"user_id": user["user_id"], "recovery_code_hashes": h},
                                          {"$pull": {"recovery_code_hashes": h}})
            return r.modified_count == 1
    return False


async def require_code(user: dict, code: Optional[str], request: Request, action: str):
    """Re-authentication for sensitive operations (TOTP of the acting user)."""
    if not user.get("totp_enabled"):
        if user.get("role") == "super_admin":
            raise HTTPException(status_code=403, detail="Double authentification requise.")
        return
    key = f"reauth:{user['user_id']}"
    await check_rate(key)
    if not await _check_totp(user, code or ""):
        await record_fail(key)
        await audit(user, "2fa.reauth.failed", user["user_id"], {"for": action}, request=request)
        raise HTTPException(status_code=401, detail="Code de double authentification invalide.")
    await clear_fails(key)


@api.get("/auth/2fa/status")
async def tfa_status(user: dict = Depends(get_user_setup)):
    return {"enabled": bool(user.get("totp_enabled")), "required": user.get("role") == "super_admin",
            "recovery_remaining": len(user.get("recovery_code_hashes", [])), "enabled_at": user.get("totp_enabled_at")}


@api.post("/auth/2fa/setup")
async def tfa_setup(user: dict = Depends(get_user_setup)):
    if user.get("totp_enabled"):
        raise HTTPException(status_code=400, detail="La double authentification est déjà active.")
    secret = pyotp.random_base32()
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {
        "totp_pending_enc": _fernet.encrypt(secret.encode()).decode(), "totp_pending_at": now_iso()}})
    uri = _totp(secret).provisioning_uri(name=user.get("email") or user["user_id"], issuer_name="KWABO")
    return {"otpauth_uri": uri, "secret": secret}


class CodeIn(BaseModel):
    code: str


@api.post("/auth/2fa/confirm")
async def tfa_confirm(body: CodeIn, request: Request, user: dict = Depends(get_user_setup)):
    key = f"2fa-setup:{user['user_id']}"
    await check_rate(key)
    pend, at = user.get("totp_pending_enc"), user.get("totp_pending_at")
    if not pend or datetime.fromisoformat(at) < _now() - timedelta(minutes=15):
        raise HTTPException(status_code=400, detail="Configuration expirée. Recommencez.")
    secret = _fernet.decrypt(pend.encode()).decode()
    if not _totp(secret).verify(body.code.replace(" ", ""), valid_window=1):
        await record_fail(key)
        raise HTTPException(status_code=400, detail="Code incorrect. Vérifiez l'heure de votre téléphone et réessayez.")
    await clear_fails(key)
    codes = _new_codes()
    await db.users.update_one({"user_id": user["user_id"]}, {
        "$set": {"totp_enabled": True, "totp_secret_enc": pend, "totp_enabled_at": now_iso(),
                 "totp_last_step": _totp(secret).timecode(_now()),
                 "recovery_code_hashes": [bcrypt.hashpw(c.encode(), bcrypt.gensalt()).decode() for c in codes]},
        "$unset": {"totp_pending_enc": "", "totp_pending_at": ""}, "$inc": {"token_version": 1}})
    fresh = await db.users.find_one({"user_id": user["user_id"]}, NO_ID)
    await audit(fresh, "2fa.enabled", user["user_id"], {"role": user.get("role")}, request=request)
    await _notify_mail(fresh.get("email"), "Double authentification activée",
                       "La double authentification vient d'être activée sur votre compte KWABO.")
    return {"recovery_codes": codes, "token": make_token(fresh), "user": public_user(fresh)}


class VerifyIn(BaseModel):
    challenge: str
    code: str


@api.post("/auth/2fa/verify")
async def tfa_verify(body: VerifyIn, request: Request):
    try:
        p = jwt.decode(body.challenge, JWT_SECRET, algorithms=[JWT_ALG])
        if p.get("type") != "mfa_challenge":
            raise ValueError()
    except Exception:
        raise HTTPException(status_code=401, detail="Étape de vérification expirée. Reconnectez-vous.")
    user = await db.users.find_one({"user_id": p["user_id"], "deleted_at": None}, NO_ID)
    if not user or p.get("tv", 0) != user.get("token_version", 0) or user.get("access_revoked"):
        raise HTTPException(status_code=401, detail="Étape de vérification expirée. Reconnectez-vous.")
    key = f"2fa:{user['user_id']}"
    await check_rate(key)
    used_recovery = False
    ok = await _check_totp(user, body.code)
    if not ok and "-" in body.code:
        ok = used_recovery = await _check_recovery(user, body.code)
    if not ok:
        await record_fail(key)
        await audit(user, "2fa.verify.failed", user["user_id"], {"method": p.get("method")}, request=request)
        raise HTTPException(status_code=401, detail="Code invalide.")
    await clear_fails(key)
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"last_login_at": now_iso()}})
    await audit(user, "auth.login.success", user["user_id"], {"method": p.get("method"), "role": user.get("role"),
                                                              "second_factor": "recovery" if used_recovery else "totp"}, request=request)
    if used_recovery:
        left = len(user.get("recovery_code_hashes", [])) - 1
        await audit(user, "2fa.recovery.used", user["user_id"], {"remaining": left}, request=request)
        await _notify_mail(user.get("email"), "Code de récupération utilisé",
                           f"Un code de récupération a été utilisé pour vous connecter. Il vous en reste {left}.")
    return {"token": make_token(user), "user": public_user(user)}


class DisableIn(BaseModel):
    password: str = ""
    code: str


@api.post("/auth/2fa/disable")
async def tfa_disable(body: DisableIn, request: Request, user: dict = Depends(get_user)):
    if user.get("role") == "super_admin":
        raise HTTPException(status_code=403, detail="La double authentification est obligatoire pour le Super Admin.")
    if user.get("password_hash") and not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Mot de passe incorrect.")
    await require_code(user, body.code, request, "2fa.disable")
    await db.users.update_one({"user_id": user["user_id"]}, {
        "$set": {"totp_enabled": False}, "$unset": {"totp_secret_enc": "", "recovery_code_hashes": "", "totp_last_step": ""},
        "$inc": {"token_version": 1}})
    fresh = await db.users.find_one({"user_id": user["user_id"]}, NO_ID)
    await audit(user, "2fa.disabled", user["user_id"], {"role": user.get("role")}, request=request)
    await _notify_mail(user.get("email"), "Double authentification désactivée",
                       "La double authentification vient d'être désactivée sur votre compte KWABO.")
    return {"token": make_token(fresh), "user": public_user(fresh)}


@api.post("/auth/2fa/recovery-codes")
async def tfa_regen(body: CodeIn, request: Request, user: dict = Depends(get_user)):
    if not user.get("totp_enabled"):
        raise HTTPException(status_code=400, detail="Double authentification inactive.")
    await require_code(user, body.code, request, "2fa.recovery.regenerate")
    codes = _new_codes()
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {
        "recovery_code_hashes": [bcrypt.hashpw(c.encode(), bcrypt.gensalt()).decode() for c in codes]}})
    await audit(user, "2fa.recovery.regenerated", user["user_id"], request=request)
    await _notify_mail(user.get("email"), "Nouveaux codes de récupération",
                       "De nouveaux codes de récupération ont été générés ; les anciens ne fonctionnent plus.")
    return {"recovery_codes": codes}


@api.post("/auth/sessions/revoke-all")
async def revoke_sessions(request: Request, user: dict = Depends(get_user)):
    await db.users.update_one({"user_id": user["user_id"]}, {"$inc": {"token_version": 1}})
    fresh = await db.users.find_one({"user_id": user["user_id"]}, NO_ID)
    await audit(user, "auth.sessions.revoked", user["user_id"], {"by": "self"}, request=request)
    return {"token": make_token(fresh), "user": public_user(fresh)}


# ---------------------------------------------------------------- invitations
async def _sweep():
    await db.staff_invitations.update_many({"status": "PENDING", "expires_at": {"$lt": now_iso()}},
                                           {"$set": {"status": "EXPIRED"}})


def _inv_out(i: dict) -> dict:
    return {k: i.get(k) for k in ("invitation_id", "kind", "email", "role", "message", "status", "created_at", "sent_at",
                                  "expires_at", "accepted_at", "cancelled_at", "invited_by_name", "email_status",
                                  "email_error", "send_count", "user_id")}


async def _send_invite(inv: dict, raw: str, request: Request) -> dict:
    url = f"{app_url(request)}/invitation?token={raw}"
    if inv["kind"] == "activation":
        subject, html = mailer.activation_email(url, _fr(inv["expires_at"]))
    else:
        subject, html = mailer.invitation_email(inv["role"], url, inv.get("invited_by_name") or "Le Super Admin KWABO",
                                                inv.get("message") or "", _fr(inv["expires_at"]))
    upd = {"sent_at": now_iso()}
    try:
        upd["email_id"] = await mailer.send_email(to=inv["email"], subject=subject, html=html)
        upd.update({"email_status": "SENT", "email_error": None})
    except mailer.EmailError as e:
        upd.update({"email_status": "FAILED", "email_error": str(e)})
    await db.staff_invitations.update_one({"invitation_id": inv["invitation_id"]}, {"$set": upd, "$inc": {"send_count": 1}})
    return {**inv, **upd}


async def create_invitation(actor: Optional[dict], email: str, role: str, message: str, request: Request, kind="staff") -> dict:
    raw = secrets.token_urlsafe(32)
    inv = {"invitation_id": new_id("inv"), "kind": kind, "email": email, "role": role, "message": message[:500],
           "token_hash": _hash_token(raw), "status": "PENDING", "created_at": now_iso(),
           "expires_at": (_now() + timedelta(hours=INVITE_HOURS)).isoformat(),
           "invited_by": actor["user_id"] if actor else None, "invited_by_name": actor.get("name") if actor else "KWABO",
           "send_count": 0}
    await db.staff_invitations.update_many({"email": email, "status": "PENDING"},
                                           {"$set": {"status": "CANCELLED", "cancelled_at": now_iso()}})
    await db.staff_invitations.insert_one(dict(inv))
    inv = await _send_invite(inv, raw, request)
    await audit(actor, "access.invitation.created" if inv["email_status"] == "SENT" else "access.invitation.send_failed", inv["invitation_id"],
                {"email": email, "role": role, "kind": kind, "email_status": inv["email_status"]}, request=request)
    return inv


class InviteIn(BaseModel):
    email: str
    role: str
    message: str = ""


@api.post("/access/invitations")
async def invite(body: InviteIn, request: Request, user: dict = Depends(require_super)):
    email = body.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1] or len(email) > 200:
        raise HTTPException(status_code=400, detail="Adresse e-mail invalide.")
    if body.role not in INVITABLE_ROLES:
        raise HTTPException(status_code=400, detail="Rôle non attribuable par invitation.")
    if email == SUPER_ADMIN_EMAIL:
        raise HTTPException(status_code=400, detail="Cette adresse est celle du Super Admin.")
    existing = await db.users.find_one({"email": email, "deleted_at": None}, NO_ID)
    if existing and existing.get("role") in STAFF_ROLES and not existing.get("access_revoked"):
        raise HTTPException(status_code=400, detail="Ce membre fait déjà partie de l'équipe.")
    since = (_now() - timedelta(hours=1)).isoformat()
    if await db.staff_invitations.count_documents({"invited_by": user["user_id"], "created_at": {"$gte": since}}) >= 20:
        raise HTTPException(status_code=429, detail="Trop d'invitations envoyées en une heure.")
    inv = await create_invitation(user, email, body.role, body.message.strip(), request)
    return _inv_out(inv)


@api.post("/access/invitations/{iid}/resend")
async def resend_invite(iid: str, request: Request, user: dict = Depends(require_super)):
    await _sweep()
    inv = await db.staff_invitations.find_one({"invitation_id": iid, "kind": "staff"}, NO_ID)
    if not inv or inv["status"] not in ("PENDING", "EXPIRED"):
        raise HTTPException(status_code=400, detail="Invitation introuvable ou déjà traitée.")
    raw = secrets.token_urlsafe(32)
    upd = {"token_hash": _hash_token(raw), "status": "PENDING", "created_at": now_iso(),
           "expires_at": (_now() + timedelta(hours=INVITE_HOURS)).isoformat()}
    await db.staff_invitations.update_one({"invitation_id": iid}, {"$set": upd})
    inv = await _send_invite({**inv, **upd}, raw, request)
    await audit(user, "access.invitation.resent" if inv["email_status"] == "SENT" else "access.invitation.send_failed", iid, {"email": inv["email"], "role": inv["role"],
                                                        "email_status": inv["email_status"]}, request=request)
    return _inv_out(inv)


@api.post("/access/invitations/{iid}/cancel")
async def cancel_invite(iid: str, request: Request, user: dict = Depends(require_super)):
    r = await db.staff_invitations.find_one_and_update({"invitation_id": iid, "status": "PENDING", "kind": "staff"},
                                                       {"$set": {"status": "CANCELLED", "cancelled_at": now_iso()}})
    if not r:
        raise HTTPException(status_code=400, detail="Invitation introuvable ou déjà traitée.")
    await audit(user, "access.invitation.cancelled", iid, {"email": r["email"], "role": r["role"]}, request=request)
    return {"ok": True}


@api.get("/access/invitations")
async def list_invites(status: str = "", user: dict = Depends(require_staff)):
    if user.get("role") not in ("super_admin", "admin"):
        raise HTTPException(status_code=403, detail="Accès refusé")
    await _sweep()
    qry = {"kind": "staff"}
    if status:
        qry["status"] = status
    rows = await db.staff_invitations.find(qry, NO_ID).sort("created_at", -1).to_list(300)
    return [_inv_out(r) for r in rows]


async def _find_invite(raw: str) -> dict:
    await _sweep()
    inv = await db.staff_invitations.find_one({"token_hash": _hash_token(raw or "")}, NO_ID)
    if not inv:
        raise HTTPException(status_code=404, detail="Lien d'invitation invalide.")
    return inv


_STATUS_MSG = {
    "EXPIRED": "Cette invitation a expiré. Veuillez contacter le Super Admin pour recevoir une nouvelle invitation.",
    "ACCEPTED": "Cette invitation a déjà été utilisée.",
    "REVOKED": "Cette invitation a été révoquée.",
    "CANCELLED": "Cette invitation a été annulée ou remplacée par une plus récente.",
}


@api.get("/access/invitation")
async def invitation_info(token: str):
    inv = await _find_invite(token)
    existing = await db.users.find_one({"email": inv["email"], "deleted_at": None}, {"password_hash": 1, "name": 1, "_id": 0})
    return {"email": inv["email"], "role": inv["role"], "role_label": mailer.ROLE_FR.get(inv["role"], inv["role"]),
            "kind": inv["kind"], "status": inv["status"], "expires_at": inv["expires_at"],
            "message": _STATUS_MSG.get(inv["status"]), "existing_account": bool(existing and existing.get("password_hash")
                                                                                 and inv["kind"] == "staff"),
            "name": (existing or {}).get("name") if inv["kind"] == "activation" else None}


class AcceptIn(BaseModel):
    token: str
    name: str = ""
    password: str


@api.post("/access/invitation/accept")
async def accept_invitation(body: AcceptIn, request: Request):
    key = f"invite:{_ip(request)}"
    await check_rate(key)
    inv = await _find_invite(body.token)
    if inv["status"] != "PENDING":
        await record_fail(key)
        raise HTTPException(status_code=410, detail=_STATUS_MSG.get(inv["status"], "Invitation invalide."))
    role, email = inv["role"], inv["email"]
    # role comes ONLY from the stored invitation; super_admin ONLY via activation of the official address
    if role == "super_admin" and not (inv["kind"] == "activation" and email == SUPER_ADMIN_EMAIL):
        raise HTTPException(status_code=403, detail="Invitation invalide.")
    if role != "super_admin" and role not in INVITABLE_ROLES:
        raise HTTPException(status_code=403, detail="Invitation invalide.")
    existing = await db.users.find_one({"email": email, "deleted_at": None}, NO_ID)
    reuse_pw = inv["kind"] == "staff" and existing and existing.get("password_hash")
    if reuse_pw:
        if not verify_password(body.password, existing["password_hash"]):
            await record_fail(key)
            raise HTTPException(status_code=401, detail="Mot de passe de votre compte KWABO existant incorrect.")
    elif len(body.password) < 10 or body.password.isdigit() or body.password.isalpha():
        raise HTTPException(status_code=400, detail="Mot de passe : 10 caractères minimum, avec lettres et chiffres.")
    # single-use: atomically consume the invitation
    claimed = await db.staff_invitations.find_one_and_update(
        {"invitation_id": inv["invitation_id"], "status": "PENDING", "expires_at": {"$gte": now_iso()}},
        {"$set": {"status": "ACCEPTED", "accepted_at": now_iso()}})
    if not claimed:
        raise HTTPException(status_code=410, detail="Invitation déjà utilisée ou expirée.")
    name = body.name.strip()[:80]
    staff_fields = {"role": role, "access_revoked": False, "staff_status": "active", "invited_at": inv["created_at"],
                    "accepted_at": now_iso(), "invitation_id": inv["invitation_id"], "email_verified": True}
    if existing:
        upd = dict(staff_fields)
        if not reuse_pw:
            upd["password_hash"] = hash_password(body.password)
        if name:
            upd["name"] = name
        if role == "super_admin":
            upd["activated"] = True
        await db.users.update_one({"user_id": existing["user_id"]}, {"$set": upd, "$inc": {"token_version": 1}})
        uid = existing["user_id"]
    else:
        uid = new_id("usr")
        await db.users.insert_one({
            "user_id": uid, "email": email, "name": name or email.split("@")[0], "phone": None, "city": None, "avatar": None,
            "password_hash": hash_password(body.password), "auth_provider": "email", "phone_verified": False,
            "profile_complete": False, "identity_verified": False, "completed_sales": 0, "disputes_lost": 0,
            "rating_average": None, "rating_count": 0, "median_response_minutes": None, "followers": 0, "since": "2026",
            "favorites": [], "follows": [], "created_at": now_iso(), "deleted_at": None, "token_version": 0,
            "activated": role == "super_admin", **staff_fields})
    await db.staff_invitations.update_one({"invitation_id": inv["invitation_id"]}, {"$set": {"user_id": uid}})
    user = await db.users.find_one({"user_id": uid}, NO_ID)
    await audit(user, "access.invitation.accepted", inv["invitation_id"], {"email": email, "role": role, "user_id": uid}, request=request)
    await audit(user, "access.account.created" if not existing else "access.account.activated", uid, {"email": email, "role": role}, request=request)
    if role != "super_admin":
        await _notify_mail(SUPER_ADMIN_EMAIL, "Invitation acceptée",
                           f"{user.get('name')} ({email}) a accepté son invitation et a rejoint l'équipe en tant que {mailer.ROLE_FR.get(role)}.")
    return await issue_login(user, request, "invitation")


# ---------------------------------------------------------------- members
def _member_out(u: dict, full: bool) -> dict:
    out = {"user_id": u["user_id"], "name": u.get("name"), "email": u.get("email"), "role": u.get("role"),
           "status": "revoked" if u.get("access_revoked") else ("pending_activation" if u.get("role") == "super_admin" and not u.get("activated") else "active"),
           "invited_at": u.get("invited_at"), "accepted_at": u.get("accepted_at"), "is_super": u.get("role") == "super_admin",
           "revoked_at": u.get("revoked_at")}
    if full:
        out.update({"last_login_at": u.get("last_login_at"), "totp_enabled": bool(u.get("totp_enabled")),
                    "revoke_reason": u.get("revoke_reason")})
    return out


@api.get("/access/members")
async def members(user: dict = Depends(require_staff)):
    if user.get("role") not in ("super_admin", "admin"):
        raise HTTPException(status_code=403, detail="Accès refusé")
    rows = await db.users.find({"deleted_at": None, "$or": [{"role": {"$in": list(STAFF_ROLES)}}, {"staff_status": "revoked"}]},
                               NO_ID).to_list(300)
    order = {"super_admin": 0, "admin": 1, "moderator": 2, "finance": 3}
    rows.sort(key=lambda u: (u.get("access_revoked", False), order.get(u.get("role"), 9), u.get("name") or ""))
    return {"members": [_member_out(u, user["role"] == "super_admin") for u in rows], "can_manage": user["role"] == "super_admin"}


class RevokeIn(BaseModel):
    reason: str
    code: str = ""


async def _staff_target(uid: str) -> dict:
    t = await db.users.find_one({"user_id": uid, "deleted_at": None}, NO_ID)
    if not t or (t.get("role") not in STAFF_ROLES and t.get("staff_status") != "revoked"):
        raise HTTPException(status_code=404, detail="Membre introuvable.")
    if t.get("role") == "super_admin":
        raise HTTPException(status_code=403, detail="Le compte Super Admin ne peut pas être modifié depuis la gestion des membres.")
    return t


@api.post("/access/members/{uid}/revoke")
async def revoke_member(uid: str, body: RevokeIn, request: Request, user: dict = Depends(require_super)):
    if not body.reason.strip():
        raise HTTPException(status_code=400, detail="Motif obligatoire.")
    t = await _staff_target(uid)
    if t.get("access_revoked"):
        raise HTTPException(status_code=400, detail="Accès déjà révoqué.")
    await require_code(user, body.code, request, "access.revoke")
    await db.users.update_one({"user_id": uid}, {"$set": {"access_revoked": True, "staff_status": "revoked", "revoked_at": now_iso(),
                                                          "revoked_by": user["user_id"], "revoke_reason": body.reason.strip()[:300]},
                                                 "$inc": {"token_version": 1}})
    await db.staff_invitations.update_many({"email": t.get("email"), "status": "PENDING"}, {"$set": {"status": "REVOKED"}})
    await audit(user, "access.revoked", uid, {"email": t.get("email"), "role": t.get("role"), "reason": body.reason.strip()},
                before={"status": "active"}, request=request)
    await _notify_mail(t.get("email"), "Accès révoqué", "Votre accès à l'administration KWABO a été révoqué par le Super Admin.")
    return {"ok": True}


@api.post("/access/members/{uid}/reactivate")
async def reactivate_member(uid: str, body: RevokeIn, request: Request, user: dict = Depends(require_super)):
    t = await _staff_target(uid)
    if not t.get("access_revoked"):
        raise HTTPException(status_code=400, detail="Ce compte est déjà actif.")
    await require_code(user, body.code, request, "access.reactivate")
    await db.users.update_one({"user_id": uid}, {"$set": {"access_revoked": False, "staff_status": "active", "reactivated_at": now_iso()},
                                                 "$inc": {"token_version": 1}})
    await audit(user, "access.reactivated", uid, {"email": t.get("email"), "role": t.get("role"), "reason": body.reason.strip()},
                before={"status": "revoked"}, request=request)
    await _notify_mail(t.get("email"), "Accès rétabli", "Votre accès à l'administration KWABO a été rétabli par le Super Admin.")
    return {"ok": True}


class RoleIn(BaseModel):
    role: str
    code: str = ""


@api.post("/access/members/{uid}/role")
async def change_role(uid: str, body: RoleIn, request: Request, user: dict = Depends(require_super)):
    if body.role not in INVITABLE_ROLES:
        raise HTTPException(status_code=400, detail="Rôle non attribuable.")
    t = await _staff_target(uid)
    if t.get("access_revoked"):
        raise HTTPException(status_code=400, detail="Réactivez d'abord ce compte.")
    await require_code(user, body.code, request, "access.role.change")
    await db.users.update_one({"user_id": uid}, {"$set": {"role": body.role}, "$inc": {"token_version": 1}})
    await audit(user, "access.role.changed", uid, {"email": t.get("email"), "role": body.role}, before={"role": t.get("role")}, request=request)
    return {"ok": True}


@api.get("/access/members/{uid}/history")
async def member_history(uid: str, user: dict = Depends(require_super)):
    rows = await db.audit_log.find({"table": "security", "$or": [{"target": uid}, {"actor_id": uid}, {"after.user_id": uid}]},
                                   NO_ID).sort("created_at", -1).to_list(100)
    return rows


@api.get("/access/history")
async def history(kind: str = "", role: str = "", q: str = "", since: str = "", user: dict = Depends(require_staff)):
    if user.get("role") not in ("super_admin", "admin"):
        raise HTTPException(status_code=403, detail="Accès refusé")
    qry: dict = {"table": "security"}
    prefixes = {"invitations": "^access\\.invitation", "access": "^access\\.(revoked|reactivated|role|account)",
                "auth": "^auth\\.", "2fa": "^2fa\\."}
    if kind in prefixes:
        qry["action"] = {"$regex": prefixes[kind]}
    if role:
        qry["$or"] = [{"after.role": role}, {"before.role": role}]
    if since:
        qry["created_at"] = {"$gte": since}
    rows = await db.audit_log.find(qry, NO_ID).sort("created_at", -1).to_list(400)
    if q:
        ql = q.lower()
        rows = [r for r in rows if ql in str(r.get("after", "")).lower() or ql in (r.get("actor_name") or "").lower()]
    if user["role"] != "super_admin":  # admin: read-only, no IPs
        for r in rows:
            if isinstance(r.get("after"), dict):
                r["after"].pop("ip", None)
    return rows[:200]


# ---------------------------------------------------------------- migration
async def migrate():
    """Idempotent: backs up roles, demotes any non-official super_admin to admin, prepares the official Super Admin."""
    others = await db.users.find({"role": "super_admin", "email": {"$ne": SUPER_ADMIN_EMAIL}}, NO_ID).to_list(50)
    if others:
        await db.migrations_backup.insert_one({"migration": "super_admin_unique", "at": now_iso(),
                                               "users": [{"user_id": u["user_id"], "email": u.get("email"), "role": u["role"]} for u in others]})
        for u in others:
            await db.users.update_one({"user_id": u["user_id"]}, {"$set": {"role": "admin", "staff_status": "active"}})
            await audit(None, "access.migration.role", u["user_id"], {"email": u.get("email"), "role": "admin"}, before={"role": "super_admin"})
    sa = await db.users.find_one({"email": SUPER_ADMIN_EMAIL}, NO_ID)
    if not sa:
        await db.users.insert_one({
            "user_id": new_id("usr"), "email": SUPER_ADMIN_EMAIL, "name": "Super Admin KWABO", "phone": None, "city": "Cotonou",
            "avatar": None, "password_hash": None, "role": "super_admin", "auth_provider": "email", "activated": False,
            "phone_verified": False, "profile_complete": False, "identity_verified": False, "completed_sales": 0, "disputes_lost": 0,
            "rating_average": None, "rating_count": 0, "median_response_minutes": None, "followers": 0, "since": "2026",
            "favorites": [], "follows": [], "created_at": now_iso(), "deleted_at": None, "token_version": 0, "staff_status": "active"})
        await audit(None, "access.migration.super_admin_created", SUPER_ADMIN_EMAIL, {"email": SUPER_ADMIN_EMAIL, "role": "super_admin"})
    elif sa.get("role") != "super_admin":
        # a pre-existing account on the official address must be (re)activated through the e-mailed link
        await db.users.update_one({"email": SUPER_ADMIN_EMAIL}, {"$set": {"role": "super_admin", "activated": False, "password_hash": None},
                                                                 "$inc": {"token_version": 1}})
    await db.staff_invitations.create_index("token_hash", unique=True)

