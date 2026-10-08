"""Anti-circumvention enforcement: message guard, graduated chat suspensions, admin review.
Imported at the end of server.py."""
from datetime import datetime, timezone, timedelta
from typing import Optional

from fastapi import Depends, HTTPException
from pydantic import BaseModel

import contact_guard
import permissions
from server import api, db, NO_ID, get_user, require_moderator, new_id, now_iso, notify, log_audit

LADDER_HOURS = [24, 72, 168]   # 1st confirmed attempt 24h, 2nd 72h (+review), 3rd+ 7 days (+mandatory review)
REPEAT_WINDOW_DAYS = 7
RETENTION_DAYS = 180          # security logs retention
BLOCK_MSG = ("Pour votre sécurité et pour protéger les transactions KWABO, l'échange de coordonnées permettant de "
             "poursuivre une transaction en dehors de KWABO n'est pas autorisé. Utilisez la messagerie et les "
             "fonctionnalités sécurisées de KWABO pour poursuivre votre échange.")
SUSPEND_MSG = ("Une tentative de partage de coordonnées permettant de poursuivre un échange en dehors de KWABO a été "
               "détectée. Par mesure de sécurité, votre accès à la messagerie est temporairement suspendu. Vous pourrez "
               "utiliser à nouveau la messagerie à l'expiration de cette période. Pour vos transactions, utilisez les "
               "fonctionnalités sécurisées de KWABO.")


def _now():
    return datetime.now(timezone.utc)


def _suspended_until(user: dict) -> Optional[datetime]:
    v = user.get("chat_suspended_until")
    if not v:
        return None
    end = datetime.fromisoformat(v)
    return end if end > _now() else None


def _suspension_error(user: dict):
    end = _suspended_until(user)
    raise HTTPException(status_code=423, detail={
        "code": "CHAT_SUSPENDED", "message": SUSPEND_MSG,
        "started_at": user.get("chat_suspended_at"), "ends_at": end.isoformat() if end else None})


async def ensure_chat_open(user: dict):
    if _suspended_until(user):
        _suspension_error(user)


async def guard_text(user: dict, text: str, context: str, conversation_id: str = None,
                     order_id: str = None, enforce_suspension: bool = True) -> dict:
    """Raises 403/423 when the message must not be sent. Returns the analysis otherwise."""
    if enforce_suspension:
        await ensure_chat_open(user)
    a = contact_guard.analyse(text)
    if a["decision"] == "ALLOWED":
        return a
    order = None
    if conversation_id and "payment_bypass" not in a["types"]:
        conv = await db.conversations.find_one({"conversation_id": conversation_id}, NO_ID)
        order = await permissions.active_order_for_conversation(conv) if conv else None
        if order:
            perm = await permissions.active_permission(order)
            if perm and permissions.covered(a, perm["granted"]):
                await db.contact_permissions.update_one({"permission_id": perm["permission_id"]},
                                                        {"$inc": {"messages_allowed": 1}, "$set": {"last_used_at": now_iso()}})
                return {**a, "decision": "ALLOWED", "permission_id": perm["permission_id"]}
    since = (_now() - timedelta(days=REPEAT_WINDOW_DAYS)).isoformat()
    previous = await db.contact_exchange_attempts.count_documents(
        {"user_id": user["user_id"], "decision": {"$in": ["BLOCKED", "BLOCKED_WARNING"]}, "created_at": {"$gte": since},
         "status": {"$ne": "false_positive"}})
    rec = {
        "attempt_id": new_id("cxa"), "user_id": user["user_id"], "user_name": user.get("name"),
        "conversation_id": conversation_id, "order_id": order_id, "message_id": None, "context": context,
        "detection_types": a["types"], "labels": a["labels"], "risk_score": a["score"], "decision": a["decision"],
        "content": (text or "")[:500], "previous_attempts": previous, "status": "open",
        "suspension_started_at": None, "suspension_ends_at": None, "created_at": now_iso(), "reviews": [],
    }
    if a["decision"] == "REVIEW_REQUIRED":
        rec["action_taken"] = "SENT_FLAGGED"
        a["_record"] = rec  # caller stores it with the message id
        return a
    if order:
        # an order exists: block without sanction and invite the user to request an order-scoped permission
        rec.update({"order_id": order["order_id"], "action_taken": "BLOCKED_PERMISSION_REQUIRED"})
        await db.contact_exchange_attempts.insert_one(dict(rec))
        raise HTTPException(status_code=403, detail={
            "code": "CONTACT_BLOCKED", "request_permission": True, "order_id": order["order_id"],
            "message": "Cette information n'est pas autorisée pour cette commande. Vous pouvez demander à KWABO "
                       "l'autorisation de partager uniquement les coordonnées nécessaires à la remise ou à la livraison."})
    confirmed = a["decision"] == "BLOCKED" or previous >= 1
    if not confirmed:
        rec["action_taken"] = "MESSAGE_BLOCKED"
        await db.contact_exchange_attempts.insert_one(dict(rec))
        raise HTTPException(status_code=403, detail={"code": "CONTACT_BLOCKED", "message": BLOCK_MSG})
    n = user.get("chat_suspension_count", 0)
    hours = LADDER_HOURS[min(n, len(LADDER_HOURS) - 1)]
    start, end = _now(), _now() + timedelta(hours=hours)
    risk = "high" if n >= 2 else ("medium" if n == 1 else "low")
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {
        "chat_suspended_at": start.isoformat(), "chat_suspended_until": end.isoformat(),
        "chat_risk_level": risk, "chat_review_required": n >= 1}, "$inc": {"chat_suspension_count": 1}})
    rec.update({"decision": "USER_SUSPENDED", "action_taken": f"CHAT_SUSPENDED_{hours}H",
                "suspension_started_at": start.isoformat(), "suspension_ends_at": end.isoformat(),
                "suspension_hours": hours, "review_required": n >= 1})
    await db.contact_exchange_attempts.insert_one(dict(rec))
    await log_audit({"user_id": "system", "name": "Système KWABO", "role": "system"}, "chat.auto_suspend", "users",
                    user["user_id"], None, {"hours": hours, "attempt_id": rec["attempt_id"], "risk": risk})
    await notify(user["user_id"], "Messagerie temporairement suspendue",
                 f"Suspension de {hours} h suite à une tentative d'échange de coordonnées.", "/messages")
    user.update({"chat_suspended_at": start.isoformat(), "chat_suspended_until": end.isoformat()})
    _suspension_error(user)


async def store_review(a: dict, message_id: str):
    rec = a.get("_record")
    if rec:
        rec["message_id"] = message_id
        await db.contact_exchange_attempts.insert_one(dict(rec))


@api.get("/me/chat-status")
async def my_chat_status(user: dict = Depends(get_user)):
    end = _suspended_until(user)
    return {"suspended": bool(end), "started_at": user.get("chat_suspended_at") if end else None,
            "ends_at": end.isoformat() if end else None, "message": SUSPEND_MSG if end else None}


# ---------------------------------------------------------------- admin
@api.get("/admin/security/attempts")
async def list_attempts(status: str = "", user: dict = Depends(require_moderator)):
    cutoff = (_now() - timedelta(days=RETENTION_DAYS)).isoformat()
    await db.contact_exchange_attempts.delete_many({"created_at": {"$lt": cutoff}})
    q = {"status": status} if status else {}
    rows = await db.contact_exchange_attempts.find(q, NO_ID).to_list(500)
    rows.sort(key=lambda r: r["created_at"], reverse=True)
    uids = list({r["user_id"] for r in rows})
    users = {u["user_id"]: u for u in await db.users.find({"user_id": {"$in": uids}}, NO_ID).to_list(500)}
    for r in rows:
        u = users.get(r["user_id"], {})
        r["user_suspended_until"] = u.get("chat_suspended_until") if _suspended_until(u) else None
        r["user_suspension_count"] = u.get("chat_suspension_count", 0)
        r["user_risk_level"] = u.get("chat_risk_level")
    return rows


class AttemptActionIn(BaseModel):
    action: str  # reviewed | false_positive | lift | extend | escalate
    hours: int = 24
    reason: Optional[str] = None


@api.post("/admin/security/attempts/{aid}/action")
async def attempt_action(aid: str, body: AttemptActionIn, user: dict = Depends(require_moderator)):
    a = await db.contact_exchange_attempts.find_one({"attempt_id": aid}, NO_ID)
    if not a:
        raise HTTPException(status_code=404, detail="Incident introuvable")
    target = await db.users.find_one({"user_id": a["user_id"]}, NO_ID)
    upd_user, new_status = {}, a["status"]
    if body.action == "reviewed":
        new_status = "reviewed"
    elif body.action == "false_positive":
        new_status = "false_positive"
        if a.get("suspension_ends_at") and target.get("chat_suspended_until") == a["suspension_ends_at"]:
            upd_user = {"$set": {"chat_suspended_until": None}, "$inc": {"chat_suspension_count": -1}}
    elif body.action == "lift":
        new_status = "reviewed"
        upd_user = {"$set": {"chat_suspended_until": None, "chat_review_required": False}}
    elif body.action == "extend":
        if body.hours < 1 or body.hours > 24 * 30:
            raise HTTPException(status_code=400, detail="Durée invalide (1 h à 30 jours).")
        base = _suspended_until(target) or _now()
        upd_user = {"$set": {"chat_suspended_until": (base + timedelta(hours=body.hours)).isoformat(),
                             "chat_suspended_at": target.get("chat_suspended_at") or now_iso()}}
        new_status = "reviewed"
    elif body.action == "escalate":
        new_status = "escalated"
    else:
        raise HTTPException(status_code=400, detail="Action inconnue")
    if upd_user:
        await db.users.update_one({"user_id": a["user_id"]}, upd_user)
    entry = {"action": body.action, "hours": body.hours if body.action == "extend" else None, "reason": body.reason,
             "by": user.get("name"), "role": user.get("role"), "at": now_iso()}
    await db.contact_exchange_attempts.update_one({"attempt_id": aid}, {"$set": {"status": new_status}, "$push": {"reviews": entry}})
    await log_audit(user, f"security.{body.action}", "contact_exchange_attempts", aid,
                    {"status": a["status"]}, {"status": new_status, "reason": body.reason})
    if body.action in ("lift", "false_positive") and upd_user:
        await notify(a["user_id"], "Messagerie réactivée", "Votre accès à la messagerie KWABO est rétabli.", "/messages")
    return {"status": new_status}
