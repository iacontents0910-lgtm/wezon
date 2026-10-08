"""Order-scoped, admin-approved permissions to share contact details (phone, address, meeting point…).
Before an order: strict protection. During an order: only granted categories, time-limited.
After the order: automatic expiry. Imported at the end of server.py."""
from datetime import datetime, timezone, timedelta
from typing import List, Optional

from fastapi import Depends, HTTPException
from pydantic import BaseModel

import domain
from server import api, db, NO_ID, get_user, require_moderator, new_id, now_iso, notify, log_audit, get_settings

CATEGORIES = {
    "PHONE": "Numéro de téléphone", "DELIVERY_ADDRESS": "Adresse de livraison", "MEETING_POINT": "Point de rendez-vous",
    "DELIVERY_INSTRUCTIONS": "Instructions de livraison", "DRIVER_CONTACT": "Contact du livreur", "EMAIL": "E-mail",
    "EXTERNAL_SOCIAL": "Réseaux sociaux", "EXTERNAL_MESSAGING": "Messageries externes",
    "VIDEO_CONFERENCE": "Visioconférence", "EXTERNAL_LINK": "Liens externes",
}
BASIC = {"PHONE", "DELIVERY_ADDRESS", "MEETING_POINT", "DELIVERY_INSTRUCTIONS", "DRIVER_CONTACT"}  # moderators
SENSITIVE = set(CATEGORIES) - BASIC  # admin / super admin only, written justification required
ACTIVE = ("APPROVED", "PARTIALLY_APPROVED")
REQUEST_STAGES = ("FUNDS_HELD", "SELLER_NOTIFIED", "ORDER_PROCESSING", "SHIPPED", "DELIVERED", "AWAITING_RECEIPT_CONFIRMATION")
ENDED = set(domain.RECEIPT_DONE) | {"CANCELLED", "REFUNDED"}

# detector type -> categories, any of which covers it
COVERS = {
    "phone": {"PHONE", "DRIVER_CONTACT"},
    "address": {"DELIVERY_ADDRESS", "MEETING_POINT", "DELIVERY_INSTRUCTIONS"},
    "contact_request": BASIC,
    "email": {"EMAIL"}, "url": {"EXTERNAL_LINK"}, "handle": {"EXTERNAL_SOCIAL"},
}
PLATFORM = {"messaging": "EXTERNAL_MESSAGING", "video": "VIDEO_CONFERENCE", "social": "EXTERNAL_SOCIAL", "link": "EXTERNAL_LINK"}


def _now():
    return datetime.now(timezone.utc)


async def sweep(query: Optional[dict] = None):
    """Expire permissions past their end date or whose order is finished."""
    q = {"status": {"$in": list(ACTIVE)}, **(query or {})}
    for p in await db.contact_permissions.find(q, NO_ID).to_list(500):
        o = await db.orders.find_one({"order_id": p["order_id"]}, {"status": 1, "_id": 0})
        reason = None
        if p.get("expires_at") and p["expires_at"] < now_iso():
            reason = "Durée d'autorisation écoulée"
        elif not o or o["status"] in ENDED:
            reason = "Commande terminée"
        if reason:
            await db.contact_permissions.update_one({"permission_id": p["permission_id"]}, {
                "$set": {"status": "EXPIRED", "ended_at": now_iso(), "end_reason": reason},
                "$push": {"history": {"action": "expire", "reason": reason, "by": "system", "at": now_iso()}}})


async def active_order_for_conversation(conv: dict) -> Optional[dict]:
    rows = await db.orders.find({"listing_id": conv["listing_id"], "buyer_id": conv["buyer_id"],
                                 "status": {"$in": list(REQUEST_STAGES) + ["DISPUTED"]}}, NO_ID).to_list(5)
    rows.sort(key=lambda o: o.get("created_at", ""), reverse=True)
    return rows[0] if rows else None


async def active_permission(order: dict) -> Optional[dict]:
    await sweep({"order_id": order["order_id"]})
    if order["status"] == "DISPUTED":  # kept but not usable during a dispute
        return None
    return await db.contact_permissions.find_one({"order_id": order["order_id"], "status": {"$in": list(ACTIVE)}}, NO_ID)


def covered(analysis: dict, granted: List[str]) -> bool:
    g = set(granted)
    for t in analysis["types"]:
        if t == "payment_bypass":
            return False
        if t == "platform":
            if not all(PLATFORM[k] in g for k in analysis.get("platform_kinds") or ["messaging"]):
                return False
        elif t in COVERS and not (COVERS[t] & g):
            return False
    return True


def _out(p: dict, staff: bool = False) -> dict:
    keys = ["permission_id", "order_id", "status", "requested", "granted", "justification", "requested_by_role",
            "created_at", "decided_at", "decided_by_name", "decision_reason", "starts_at", "expires_at", "ended_at", "end_reason"]
    if staff:
        keys += ["buyer_id", "seller_id", "buyer_name", "seller_name", "listing_title", "delivery_mode", "conversation_id",
                 "requested_by", "history", "order_status"]
    out = {k: p.get(k) for k in keys}
    out["requested_labels"] = [CATEGORIES.get(c, c) for c in p.get("requested", [])]
    out["granted_labels"] = [CATEGORIES.get(c, c) for c in p.get("granted", [])]
    return out


async def order_permission_view(o: dict) -> dict:
    await sweep({"order_id": o["order_id"]})
    act = await db.contact_permissions.find_one({"order_id": o["order_id"], "status": {"$in": list(ACTIVE)}}, NO_ID)
    pend = await db.contact_permissions.find_one({"order_id": o["order_id"], "status": "PENDING"}, NO_ID)
    last = (await db.contact_permissions.find({"order_id": o["order_id"]}, NO_ID).sort("created_at", -1).to_list(1) or [None])[0]
    return {"order_id": o["order_id"], "active": _out(act) if act else None, "pending": _out(pend) if pend else None,
            "last": _out(last) if last else None, "suspended_by_dispute": o["status"] == "DISPUTED" and bool(act),
            "can_request": o["status"] in REQUEST_STAGES and not pend,
            "categories": {k: CATEGORIES[k] for k in BASIC}}


# ---------------------------------------------------------------- user endpoints
class PermissionRequestIn(BaseModel):
    categories: List[str]
    justification: str


@api.post("/orders/{oid}/contact-permissions")
async def request_permission(oid: str, body: PermissionRequestIn, user: dict = Depends(get_user)):
    o = await db.orders.find_one({"order_id": oid}, NO_ID)
    if not o or user["user_id"] not in (o["buyer_id"], o["seller_id"]):
        raise HTTPException(status_code=404, detail="Commande introuvable")
    if o["status"] not in REQUEST_STAGES:
        raise HTTPException(status_code=400, detail="Demande possible entre le paiement et la confirmation de réception.")
    cats = sorted({c for c in body.categories if c in CATEGORIES})
    if not cats:
        raise HTTPException(status_code=400, detail="Choisissez au moins une information à partager.")
    if len(body.justification.strip()) < 10:
        raise HTTPException(status_code=400, detail="Expliquez en quelques mots pourquoi c'est nécessaire à la commande.")
    if await db.contact_permissions.find_one({"order_id": oid, "status": "PENDING"}):
        raise HTTPException(status_code=400, detail="Une demande est déjà en cours d'examen pour cette commande.")
    buyer = await db.users.find_one({"user_id": o["buyer_id"]}, {"name": 1, "_id": 0}) or {}
    seller = await db.users.find_one({"user_id": o["seller_id"]}, {"name": 1, "_id": 0}) or {}
    listing = await db.listings.find_one({"listing_id": o["listing_id"]}, {"title": 1, "_id": 0}) or {}
    conv = await db.conversations.find_one({"listing_id": o["listing_id"], "buyer_id": o["buyer_id"]}, {"conversation_id": 1, "_id": 0})
    role = "buyer" if user["user_id"] == o["buyer_id"] else "seller"
    p = {"permission_id": new_id("cpm"), "order_id": oid, "conversation_id": conv["conversation_id"] if conv else None,
         "buyer_id": o["buyer_id"], "seller_id": o["seller_id"], "buyer_name": buyer.get("name"), "seller_name": seller.get("name"),
         "listing_title": listing.get("title"), "delivery_mode": o.get("delivery_mode"), "requested_by": user["user_id"],
         "requested_by_role": role, "requested": cats, "granted": [], "justification": body.justification.strip()[:500],
         "status": "PENDING", "created_at": now_iso(), "history": [{"action": "request", "by": user.get("name"), "role": role, "at": now_iso()}]}
    await db.contact_permissions.insert_one(dict(p))
    await log_audit(user, "contact_permission.request", "contact_permissions", p["permission_id"], None, {"order_id": oid, "requested": cats})
    for st in await db.users.find({"role": {"$in": ["super_admin", "admin", "moderator"]}}, {"user_id": 1, "_id": 0}).to_list(50):
        await notify(st["user_id"], "Demande d'autorisation de coordonnées", f"Commande {oid}", "/admin/autorisations")
    return _out(p)


@api.get("/orders/{oid}/contact-permissions")
async def order_permissions(oid: str, user: dict = Depends(get_user)):
    o = await db.orders.find_one({"order_id": oid}, NO_ID)
    if not o or user["user_id"] not in (o["buyer_id"], o["seller_id"]):
        raise HTTPException(status_code=404, detail="Commande introuvable")
    return await order_permission_view(o)


@api.get("/conversations/{cid}/contact-permission")
async def conversation_permission(cid: str, user: dict = Depends(get_user)):
    c = await db.conversations.find_one({"conversation_id": cid}, NO_ID)
    if not c or user["user_id"] not in (c["buyer_id"], c["seller_id"]):
        raise HTTPException(status_code=404, detail="Conversation introuvable")
    o = await active_order_for_conversation(c)
    return await order_permission_view(o) if o else {"order_id": None, "active": None, "pending": None, "can_request": False}


# ---------------------------------------------------------------- admin / moderator
@api.get("/admin/contact-permissions")
async def admin_permissions(tab: str = "pending", q: str = "", user: dict = Depends(require_moderator)):
    await sweep()
    status = {"pending": ["PENDING"], "active": list(ACTIVE)}.get(tab, ["REJECTED", "EXPIRED", "REVOKED", "APPROVED", "PARTIALLY_APPROVED"])
    rows = await db.contact_permissions.find({"status": {"$in": status}}, NO_ID).to_list(500)
    if q:
        ql = q.lower()
        rows = [r for r in rows if any(ql in (r.get(k) or "").lower() for k in ("order_id", "buyer_name", "seller_name", "listing_title"))]
    rows.sort(key=lambda r: r.get("decided_at") or r["created_at"], reverse=True)
    out = []
    for r in rows[:200]:
        o = await db.orders.find_one({"order_id": r["order_id"]}, {"status": 1, "_id": 0}) or {}
        prior = await db.contact_exchange_attempts.count_documents({"user_id": {"$in": [r["buyer_id"], r["seller_id"]]}})
        out.append({**_out({**r, "order_status": o.get("status")}, staff=True), "risk_incidents": prior})
    return out


class DecisionIn(BaseModel):
    decision: str  # approve | reject
    categories: List[str] = []
    reason: Optional[str] = None
    hours: Optional[int] = None


@api.post("/admin/contact-permissions/{pid}/decide")
async def decide_permission(pid: str, body: DecisionIn, user: dict = Depends(require_moderator)):
    p = await db.contact_permissions.find_one({"permission_id": pid}, NO_ID)
    if not p or p["status"] != "PENDING":
        raise HTTPException(status_code=400, detail="Demande introuvable ou déjà traitée.")
    is_admin = user.get("role") in ("admin", "super_admin")
    if body.decision == "reject":
        upd = {"status": "REJECTED", "granted": []}
        title, msg = "❌ Demande refusée", "Le partage de cette information n'est pas considéré comme nécessaire à l'exécution de cette commande."
    elif body.decision == "approve":
        granted = sorted({c for c in body.categories if c in CATEGORIES})
        if not granted:
            raise HTTPException(status_code=400, detail="Sélectionnez au moins une catégorie à autoriser.")
        if not is_admin and set(granted) - BASIC:
            raise HTTPException(status_code=403, detail="Un modérateur ne peut autoriser que téléphone, adresse, point de rendez-vous, instructions et contact livreur.")
        if set(granted) & SENSITIVE and not (body.reason or "").strip():
            raise HTTPException(status_code=400, detail="Justification écrite obligatoire pour e-mail, réseaux, messageries, visio ou liens.")
        s = await get_settings()
        hours = body.hours or s.get("contact_permission_hours", 72)
        if hours < 1 or hours > 24 * 30:
            raise HTTPException(status_code=400, detail="Durée invalide (1 h à 30 jours).")
        partial = set(granted) != set(p["requested"])
        upd = {"status": "PARTIALLY_APPROVED" if partial else "APPROVED", "granted": granted, "starts_at": now_iso(),
               "expires_at": (_now() + timedelta(hours=hours)).isoformat(), "hours": hours}
        title = "✅ Autorisation accordée"
        msg = "Vous pouvez maintenant échanger les informations autorisées pour organiser cette commande : " + ", ".join(CATEGORIES[c] for c in granted) + "."
    else:
        raise HTTPException(status_code=400, detail="Décision inconnue")
    upd.update({"decided_at": now_iso(), "decided_by": user["user_id"], "decided_by_name": user.get("name"), "decision_reason": body.reason})
    # one active permission per order: the new one replaces any previous active one
    if upd["status"] in ACTIVE:
        await db.contact_permissions.update_many({"order_id": p["order_id"], "status": {"$in": list(ACTIVE)}},
                                                 {"$set": {"status": "EXPIRED", "ended_at": now_iso(), "end_reason": "Remplacée par une nouvelle autorisation"}})
    res = await db.contact_permissions.update_one({"permission_id": pid, "status": "PENDING"}, {
        "$set": upd, "$push": {"history": {"action": body.decision, "granted": upd["granted"], "reason": body.reason,
                                           "by": user.get("name"), "role": user.get("role"), "at": now_iso()}}})
    if res.modified_count != 1:
        raise HTTPException(status_code=409, detail="Demande traitée entre-temps.")
    await log_audit(user, f"contact_permission.{upd['status'].lower()}", "contact_permissions", pid, {"status": "PENDING"},
                    {"status": upd["status"], "granted": upd["granted"], "expires_at": upd.get("expires_at"), "order_id": p["order_id"], "reason": body.reason})
    for uid in (p["buyer_id"], p["seller_id"]):
        await notify(uid, title, msg, f"/commande/{p['order_id']}")
    await notify(user["user_id"], "Décision enregistrée", f"{title} · commande {p['order_id']}", "/admin/autorisations")
    return {"status": upd["status"]}


class RevokeIn(BaseModel):
    reason: str


@api.post("/admin/contact-permissions/{pid}/revoke")
async def revoke_permission(pid: str, body: RevokeIn, user: dict = Depends(require_moderator)):
    if not body.reason.strip():
        raise HTTPException(status_code=400, detail="Motif obligatoire.")
    p = await db.contact_permissions.find_one({"permission_id": pid}, NO_ID)
    if not p or p["status"] not in ACTIVE:
        raise HTTPException(status_code=400, detail="Autorisation non active.")
    await db.contact_permissions.update_one({"permission_id": pid}, {
        "$set": {"status": "REVOKED", "ended_at": now_iso(), "end_reason": body.reason},
        "$push": {"history": {"action": "revoke", "reason": body.reason, "by": user.get("name"), "role": user.get("role"), "at": now_iso()}}})
    await log_audit(user, "contact_permission.revoke", "contact_permissions", pid, {"status": p["status"]}, {"status": "REVOKED", "reason": body.reason})
    for uid in (p["buyer_id"], p["seller_id"]):
        await notify(uid, "Autorisation de coordonnées révoquée", "Le partage de coordonnées n'est plus autorisé pour cette commande.", f"/commande/{p['order_id']}")
    return {"status": "REVOKED"}
