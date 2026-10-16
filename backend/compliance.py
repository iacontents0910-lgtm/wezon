"""KWABO compliance layer: seller declarations (PDF + proof of acceptance), private ownership
documents, one-time receipt codes, reinforced moderation, listing reports.

Imported at the end of server.py (after every helper is defined) so routes register on `api`."""
import hashlib
import hmac
import io
import json
import secrets
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional
from xml.sax.saxutils import escape

import jwt
from fastapi import Depends, HTTPException, UploadFile, File, Form, Request
from fastapi.responses import Response
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

import domain
from server import (
    api, db, NO_ID, JWT_SECRET, STAFF_ROLES, get_user, require_staff, require_moderator,
    new_id, now_iso, notify, log_audit, listing_out, order_out, public_user, push_message,
    advance, get_settings, make_payment_eligible, store, logger,
)

DOC_ROLES = {"super_admin", "admin", "moderator"}  # may read private ownership documents
SYSTEM_ACTOR = {"user_id": "system", "name": "Système KWABO", "role": "system"}
MAX_CODE_ATTEMPTS = 5
LINK_TTL_MIN = 10
DOC_KINDS = {
    "invoice": "Facture d'achat", "receipt": "Reçu", "certificate": "Certificat",
    "registration": "Document d'immatriculation", "warranty": "Document de garantie",
    "purchase_proof": "Preuve d'achat", "other": "Autre document",
}
DOC_MIME = {"application/pdf": "pdf", "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/webp": "webp"}


def is_doc_staff(user: dict) -> bool:
    return user.get("role") in DOC_ROLES


def _magic_ok(data: bytes, mime: str) -> bool:
    if mime == "application/pdf":
        return data[:4] == b"%PDF"
    if mime in ("image/jpeg", "image/jpg"):
        return data[:3] == b"\xff\xd8\xff"
    if mime == "image/png":
        return data[:8] == b"\x89PNG\r\n\x1a\n"
    if mime == "image/webp":
        return data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    return False


def client_ip(request: Request) -> Optional[str]:
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else None


# ------------------------------------------------------------------ signed short-lived links
def signed_link(path: str, filename: str, mime: str) -> dict:
    exp = datetime.now(timezone.utc) + timedelta(minutes=LINK_TTL_MIN)
    tok = jwt.encode({"k": "file", "p": path, "n": filename, "t": mime, "exp": exp}, JWT_SECRET, algorithm="HS256")
    return {"url": f"/api/secure/{tok}", "expires_at": exp.isoformat()}


@api.get("/secure/{token}")
async def secure_file(token: str):
    try:
        p = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=410, detail="Lien expiré. Générez un nouveau lien.")
    except Exception:
        raise HTTPException(status_code=403, detail="Lien invalide.")
    if p.get("k") != "file":
        raise HTTPException(status_code=403, detail="Lien invalide.")
    content, _ = await run_in_threadpool(store.get_object, p["p"])
    safe = "".join(c for c in p.get("n", "document") if c.isalnum() or c in "-_.") or "document"
    return Response(content=content, media_type=p.get("t") or "application/octet-stream",
                    headers={"Content-Disposition": f'inline; filename="{safe}"', "Cache-Control": "no-store"})


# ------------------------------------------------------------------ moderation history
async def add_history(actor: dict, listing: dict, action: str, reason: Optional[str],
                      old_status, new_status, old_doc=None, new_doc=None, documents=None):
    await db.moderation_history.insert_one({
        "history_id": new_id("mod"), "listing_id": listing["listing_id"], "listing_title": listing.get("title"),
        "actor_id": actor["user_id"], "actor_name": actor.get("name"), "actor_role": actor.get("role", "user"),
        "action": action, "reason": reason, "old_status": old_status, "new_status": new_status,
        "old_documents_status": old_doc, "new_documents_status": new_doc,
        "documents": documents or [], "created_at": now_iso(),
    })


# ------------------------------------------------------------------ declaration PDF
def _build_pdf(rec: dict, version: int, order_id: Optional[str]) -> bytes:
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib import colors
    from reportlab.lib.units import mm
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm,
                            topMargin=16 * mm, bottomMargin=16 * mm,
                            title=f"Déclaration vendeur {rec['reference']}", author="KWABO")
    ss = getSampleStyleSheet()
    teal = colors.HexColor("#0A3D38")
    h1 = ParagraphStyle("h1", parent=ss["Title"], textColor=teal, fontSize=17, spaceAfter=4)
    h2 = ParagraphStyle("h2", parent=ss["Heading3"], textColor=teal, spaceBefore=8, spaceAfter=4)
    body = ParagraphStyle("b", parent=ss["BodyText"], fontSize=9.5, leading=13)
    small = ParagraphStyle("s", parent=body, fontSize=8, leading=11, textColor=colors.HexColor("#5C626E"))
    e = lambda v: escape(str(v)) if v not in (None, "") else "—"

    def table(rows):
        t = Table([[Paragraph(f"<b>{e(k)}</b>", body), Paragraph(e(v), body)] for k, v in rows], colWidths=[52 * mm, 122 * mm])
        t.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#E7E2D9")),
                               ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#F3EEE5")),
                               ("VALIGN", (0, 0), (-1, -1), "TOP")]))
        return t

    c, s, it = rec["company_snapshot"], rec["seller_snapshot"], rec["item_snapshot"]
    story = [
        Paragraph("KWABO — Déclaration du vendeur", h1),
        Paragraph("Document de traçabilité et de déclaration du vendeur", small),
        Spacer(1, 6),
        Paragraph("Plateforme", h2),
        table([("Plateforme", "KWABO (marketplace de mise en relation)"), ("Exploitant", " ".join(x for x in [c.get("company_name"), f"({c['company_sigle']})" if c.get("company_sigle") else ""] if x)),
               ("RCCM", c.get("company_rccm")), ("IFU", c.get("company_ifu")), ("Adresse", c.get("company_address")),
               ("Contact", " · ".join(x for x in [c.get("company_phone"), c.get("company_email")] if x) or None),
               ("Référence du document", rec["reference"]), ("Version du document", f"v{version}")]),
        Paragraph("Vendeur", h2),
        table([("Nom et prénom", s.get("name")), ("Identifiant utilisateur", s.get("user_id")),
               ("Téléphone", s.get("phone")), ("E-mail", s.get("email")), ("Pays", s.get("country")),
               ("Région / département", s.get("region")), ("Ville", s.get("city"))]),
        Paragraph("Bien proposé", h2),
        table([("Titre de l'annonce", it.get("title")), ("Catégorie", f"{it.get('category')} / {it.get('subcategory')}"),
               ("Description", it.get("description")), ("Marque", it.get("brand")), ("Modèle", it.get("model")),
               ("Numéro de série", it.get("serial_number")), ("Prix", domain.format_fcfa(it.get("price") or 0)),
               ("Quantité", it.get("quantity")), ("Localisation", it.get("city")),
               ("Identifiant de l'annonce", it.get("listing_id")),
               ("Justificatif de propriété fourni", "Oui" if rec.get("has_proof") else "Non (déclaration seule)")]),
        Paragraph("Déclarations acceptées par le vendeur", h2),
    ]
    for key, (title, text) in domain.DECLARATIONS.items():
        story.append(Paragraph(f"<b>☑ {e(title)}</b> — {e(rec['texts'].get(key, text))}", body))
        story.append(Spacer(1, 3))
    story.append(Paragraph("Le vendeur s'engage en outre à ne pas proposer de biens interdits ou frauduleux.", body))
    story += [
        Paragraph("Preuve d'acceptation", h2),
        table([("Date et heure d'acceptation (UTC)", rec["accepted_at"]), ("Version de la déclaration", rec["declaration_version"]),
               ("Version des conditions applicables", rec["terms_version"]), ("Adresse IP", rec.get("ip")),
               ("Empreinte d'acceptation (SHA-256)", rec["acceptance_hash"]),
               ("Identifiant de commande", order_id), ("Identifiant de transaction", rec.get("transaction_id")),
               ("Document généré le (UTC)", now_iso())]),
        Spacer(1, 8),
        Paragraph(
            "Ce document constitue une déclaration du vendeur et un élément de traçabilité. Il ne constitue ni une "
            "preuve absolue de propriété, ni une garantie, ni une exonération de responsabilité de Digi Multi Services. "
            "KWABO conserve ses mécanismes de modération, de demande de justificatifs, de signalement, de retrait "
            "d'annonces et de coopération avec les autorités lorsque la loi l'impose. Le vendeur reste identifié comme "
            "la personne qui propose le bien.", small),
    ]
    doc.build(story)
    return buf.getvalue()


async def _store_version(rec: dict, order_id: Optional[str] = None) -> dict:
    version = len(rec.get("versions", [])) + 1
    pdf = await run_in_threadpool(_build_pdf, rec, version, order_id)
    path = f"{store.APP_NAME}/private/declarations/{rec['user_id']}/{rec['reference']}-v{version}.pdf"
    await run_in_threadpool(store.put_object, path, pdf, "application/pdf")
    v = {"version": version, "path": path, "sha256": hashlib.sha256(pdf).hexdigest(), "size": len(pdf),
         "order_id": order_id, "generated_at": now_iso()}
    await db.declarations.update_one({"declaration_id": rec["declaration_id"]}, {"$push": {"versions": v}})
    rec.setdefault("versions", []).append(v)
    return v


async def create_declaration(user: dict, listing: dict, request: Request, has_proof: bool) -> dict:
    s = await get_settings()
    accepted_at = now_iso()
    texts = {k: t for k, (_, t) in domain.DECLARATIONS.items()}
    ref = f"KWB-DEC-{datetime.now(timezone.utc):%Y%m%d}-{secrets.token_hex(3).upper()}"
    canonical = json.dumps({"user": user["user_id"], "listing": listing["listing_id"], "at": accepted_at,
                            "texts": texts, "v": domain.DECLARATION_VERSION, "terms": s["terms_version"]},
                           sort_keys=True, ensure_ascii=False)
    rec = {
        "declaration_id": new_id("dcl"), "reference": ref, "user_id": user["user_id"],
        "listing_id": listing["listing_id"], "accepted": {k: True for k in texts}, "texts": texts,
        "declaration_version": domain.DECLARATION_VERSION, "terms_version": s["terms_version"],
        "accepted_at": accepted_at, "ip": client_ip(request), "user_agent": request.headers.get("user-agent"),
        "acceptance_hash": hashlib.sha256(canonical.encode()).hexdigest(), "has_proof": has_proof,
        "seller_snapshot": {"name": user.get("name"), "user_id": user["user_id"], "phone": user.get("phone"),
                            "email": user.get("email"), "country": "Bénin", "region": user.get("region"),
                            "city": user.get("city")},
        "item_snapshot": {k: listing.get(k) for k in ("title", "category", "subcategory", "description", "brand", "model",
                                                        "serial_number", "price", "quantity", "city", "listing_id")},
        "company_snapshot": {k: s.get(k) for k in ("company_name", "company_sigle", "company_rccm", "company_ifu", "company_address",
                                                    "company_phone", "company_email")},
        "versions": [], "created_at": accepted_at,
    }
    await db.declarations.insert_one(dict(rec))
    try:
        await _store_version(rec)
    except Exception as ex:  # PDF can be regenerated on demand; acceptance proof is already stored
        logger.error("declaration pdf failed: %s", ex)
    return rec


async def _declaration_link(rec: dict, user: dict, version: Optional[int] = None) -> dict:
    if not rec.get("versions"):
        await _store_version(rec)
    v = next((x for x in rec["versions"] if x["version"] == version), None) if version else rec["versions"][-1]
    if not v:
        raise HTTPException(status_code=404, detail="Version introuvable")
    if user["user_id"] != rec["user_id"]:
        await log_audit(user, "declaration.download", "declarations", rec["declaration_id"], None, {"version": v["version"]})
    return {**signed_link(v["path"], f"{rec['reference']}-v{v['version']}.pdf", "application/pdf"),
            "reference": rec["reference"], "version": v["version"], "sha256": v["sha256"]}


async def _buyer_has_receipt(user: dict, listing_id: str) -> bool:
    return bool(await db.orders.find_one({"listing_id": listing_id, "buyer_id": user["user_id"],
                                          "status": {"$in": list(domain.RECEIPT_DONE)}}, {"_id": 1}))


@api.get("/declarations/{did}/link")
async def declaration_link(did: str, version: Optional[int] = None, user: dict = Depends(get_user)):
    rec = await db.declarations.find_one({"declaration_id": did}, NO_ID)
    if not rec:
        raise HTTPException(status_code=404, detail="Document introuvable")
    if not (user["user_id"] == rec["user_id"] or is_doc_staff(user) or await _buyer_has_receipt(user, rec["listing_id"])):
        raise HTTPException(status_code=403, detail="Accès non autorisé à ce document.")
    return await _declaration_link(rec, user, version)


@api.get("/orders/{oid}/declaration/link")
async def order_declaration_link(oid: str, user: dict = Depends(get_user)):
    o = await db.orders.find_one({"order_id": oid}, NO_ID)
    if not o:
        raise HTTPException(status_code=404, detail="Commande introuvable")
    is_buyer = o["buyer_id"] == user["user_id"]
    if is_buyer and o["status"] not in domain.RECEIPT_DONE:
        raise HTTPException(status_code=403, detail="Disponible après la confirmation de réception par code.")
    if not (is_buyer or o["seller_id"] == user["user_id"] or is_doc_staff(user)):
        raise HTTPException(status_code=403, detail="Accès non autorisé à ce document.")
    rec = await db.declarations.find_one({"listing_id": o["listing_id"]}, NO_ID)
    if not rec:
        raise HTTPException(status_code=404, detail="Aucune déclaration pour cette annonce.")
    return await _declaration_link(rec, user)


# ------------------------------------------------------------------ private ownership documents
@api.post("/ownership-docs")
async def upload_ownership_doc(file: UploadFile = File(...), kind: str = Form("other"),
                               listing_id: Optional[str] = Form(None), user: dict = Depends(get_user)):
    mime = (file.content_type or "").lower()
    if mime not in DOC_MIME:
        raise HTTPException(status_code=400, detail="Format non accepté (PDF, JPG, PNG ou WebP).")
    data = await file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Fichier trop lourd (10 Mo maximum).")
    if not _magic_ok(data, mime):
        raise HTTPException(status_code=400, detail="Fichier illisible ou corrompu.")
    listing = None
    if listing_id:
        listing = await db.listings.find_one({"listing_id": listing_id, "seller_id": user["user_id"], "deleted_at": None}, NO_ID)
        if not listing:
            raise HTTPException(status_code=404, detail="Annonce introuvable")
    path = f"{store.APP_NAME}/private/docs/{user['user_id']}/{uuid.uuid4().hex}.{DOC_MIME[mime]}"
    await run_in_threadpool(store.put_object, path, data, mime)
    doc = {"doc_id": new_id("doc"), "owner_id": user["user_id"], "listing_id": listing_id,
           "kind": kind if kind in DOC_KINDS else "other", "filename": (file.filename or "document")[:120],
           "mime": mime, "size": len(data), "sha256": hashlib.sha256(data).hexdigest(), "path": path,
           "review_status": "submitted", "created_at": now_iso()}
    await db.ownership_docs.insert_one(dict(doc))
    if listing:
        old = listing.get("documents_status", "DOCUMENTS_NOT_REQUESTED")
        new = "DOCUMENTS_SUBMITTED" if old != "DOCUMENTS_APPROVED" else old
        await db.listings.update_one({"listing_id": listing_id}, {"$set": {"documents_status": new, "has_proof": True}})
        await add_history(user, listing, "docs.submit", f"Justificatif déposé : {DOC_KINDS[doc['kind']]}",
                          listing["status"], listing["status"], old, new, [doc["doc_id"]])
    return {k: v for k, v in doc.items() if k != "path"}


@api.get("/ownership-docs/{doc_id}/link")
async def ownership_doc_link(doc_id: str, user: dict = Depends(get_user)):
    d = await db.ownership_docs.find_one({"doc_id": doc_id}, NO_ID)
    if not d or not (d["owner_id"] == user["user_id"] or is_doc_staff(user)):
        raise HTTPException(status_code=404, detail="Document introuvable")
    if d["owner_id"] != user["user_id"]:
        await log_audit(user, "ownership_doc.view", "ownership_docs", doc_id)
    return signed_link(d["path"], d["filename"], d["mime"])


def _doc_meta(d: dict) -> dict:
    return {k: v for k, v in d.items() if k != "path"} | {"kind_label": DOC_KINDS.get(d["kind"], d["kind"])}


def _decl_meta(rec: Optional[dict]) -> Optional[dict]:
    if not rec:
        return None
    return {"declaration_id": rec["declaration_id"], "reference": rec["reference"], "accepted_at": rec["accepted_at"],
            "declaration_version": rec["declaration_version"], "terms_version": rec["terms_version"],
            "acceptance_hash": rec["acceptance_hash"], "has_proof": rec.get("has_proof"), "ip": rec.get("ip"),
            "texts": rec["texts"],
            "versions": [{k: v for k, v in x.items() if k != "path"} for x in rec.get("versions", [])]}


async def _verification(listing: dict, staff: bool) -> dict:
    docs = await db.ownership_docs.find({"listing_id": listing["listing_id"]}, NO_ID).to_list(50)
    rec = await db.declarations.find_one({"listing_id": listing["listing_id"]}, NO_ID)
    hist = await db.moderation_history.find({"listing_id": listing["listing_id"]}, NO_ID).to_list(200)
    hist.sort(key=lambda h: h["created_at"], reverse=True)
    if not staff:  # sellers see decisions, not staff identities
        hist = [{k: h[k] for k in ("action", "reason", "new_status", "new_documents_status", "created_at")} for h in hist]
    return {
        "listing": {k: listing.get(k) for k in ("listing_id", "title", "price", "photos", "status", "documents_status",
                                                 "doc_request", "info_request", "risk_flag", "risk_reason", "reject_reason",
                                                 "has_proof", "reports_count", "serial_number")},
        "documents": [_doc_meta(d) for d in docs], "declaration": _decl_meta(rec), "history": hist,
        "doc_kinds": DOC_KINDS,
    }


@api.get("/listings/{lid}/verification")
async def listing_verification(lid: str, user: dict = Depends(get_user)):
    l = await db.listings.find_one({"listing_id": lid, "deleted_at": None}, NO_ID)
    if not l or not (l["seller_id"] == user["user_id"] or is_doc_staff(user)):
        raise HTTPException(status_code=404, detail="Annonce introuvable")
    return await _verification(l, is_doc_staff(user) and l["seller_id"] != user["user_id"])


# ------------------------------------------------------------------ reinforced moderation
class ListingActionIn(BaseModel):
    action: str
    reason: Optional[str] = None


ACTIONS = {
    # action: (new listing status | None, new documents status | None, notification title)
    "approve": ("approved", None, "Annonce validée"),
    "reject": ("rejected", None, "Annonce refusée"),
    "hold": ("on_hold", None, "Annonce mise en attente"),
    "request_docs": (None, "DOCUMENTS_REQUESTED", "Justificatif de propriété demandé"),
    "review_docs": (None, "DOCUMENTS_UNDER_REVIEW", None),
    "approve_docs": (None, "DOCUMENTS_APPROVED", "Justificatifs acceptés"),
    "reject_docs": (None, "DOCUMENTS_REJECTED", "Justificatifs refusés"),
    "request_info": (None, None, "Informations complémentaires demandées"),
    "suspend": ("suspended", None, "Annonce suspendue"),
    "reactivate": ("approved", None, "Annonce réactivée"),
    "remove": ("removed", None, "Annonce retirée"),
    "flag_risk": (None, None, None),
    "clear_risk": (None, None, None),
}
REASON_REQUIRED = {"reject", "hold", "request_docs", "reject_docs", "request_info", "suspend", "remove", "flag_risk"}


async def apply_listing_action(user: dict, lid: str, action: str, reason: Optional[str]) -> dict:
    if action not in ACTIONS:
        raise HTTPException(status_code=400, detail="Action inconnue")
    if action in REASON_REQUIRED and not (reason or "").strip():
        raise HTTPException(status_code=400, detail="Un motif est obligatoire pour cette action.")
    l = await db.listings.find_one({"listing_id": lid, "deleted_at": None}, NO_ID)
    if not l:
        raise HTTPException(status_code=404, detail="Annonce introuvable")
    new_status, new_doc, title = ACTIONS[action]
    old_status, old_doc = l["status"], l.get("documents_status", "DOCUMENTS_NOT_REQUESTED")
    upd = {}
    if new_status:
        upd["status"] = new_status
    if new_doc:
        upd["documents_status"] = new_doc
    if action == "reject":
        upd["reject_reason"] = reason
    if action == "request_docs":
        upd["doc_request"] = {"reason": reason, "at": now_iso(), "by": user.get("name")}
    if action == "request_info":
        upd["info_request"] = {"reason": reason, "at": now_iso(), "by": user.get("name")}
    if action == "flag_risk":
        upd.update({"risk_flag": True, "risk_reason": reason})
    if action == "clear_risk":
        upd.update({"risk_flag": False, "risk_reason": None})
    if action in ("approve_docs", "reject_docs", "review_docs"):
        st = {"approve_docs": "approved", "reject_docs": "rejected", "review_docs": "under_review"}[action]
        await db.ownership_docs.update_many({"listing_id": lid}, {"$set": {"review_status": st}})
    if upd:
        await db.listings.update_one({"listing_id": lid}, {"$set": upd})
    docs = [d["doc_id"] for d in await db.ownership_docs.find({"listing_id": lid}, {"doc_id": 1, "_id": 0}).to_list(50)]
    await add_history(user, l, action, reason, old_status, upd.get("status", old_status),
                      old_doc, upd.get("documents_status", old_doc), docs)
    await log_audit(user, f"listing.{action}", "listings", lid,
                    {"status": old_status, "documents_status": old_doc},
                    {"status": upd.get("status", old_status), "documents_status": upd.get("documents_status", old_doc), "reason": reason})
    if title:
        await notify(l["seller_id"], title, f"« {l['title']} »" + (f" : {reason}" if reason else ""), f"/verification/{lid}")
    return {"status": upd.get("status", old_status), "documents_status": upd.get("documents_status", old_doc)}


@api.post("/admin/listings/{lid}/action")
async def listing_action(lid: str, body: ListingActionIn, user: dict = Depends(require_moderator)):
    return await apply_listing_action(user, lid, body.action, body.reason)


@api.get("/admin/listings")
async def admin_listings(filter: str = "all", q: str = "", user: dict = Depends(require_moderator)):
    query: dict = {"deleted_at": None}
    if filter == "docs":
        query["documents_status"] = {"$in": ["DOCUMENTS_REQUESTED", "DOCUMENTS_SUBMITTED", "DOCUMENTS_UNDER_REVIEW", "DOCUMENTS_REJECTED"]}
    elif filter == "flagged":
        query["$or"] = [{"risk_flag": True}, {"reports_count": {"$gt": 0}}]
    elif filter in domain.LISTING_STATUSES:
        query["status"] = filter
    rows = await db.listings.find(query, NO_ID).to_list(500)
    if q:
        ql = q.lower()
        rows = [r for r in rows if ql in r.get("title", "").lower() or ql in r["listing_id"]]
    rows.sort(key=lambda r: r.get("created_at", ""), reverse=True)
    return [await listing_out(r) for r in rows[:200]]


@api.get("/admin/listings/{lid}/dossier")
async def admin_dossier(lid: str, user: dict = Depends(require_moderator)):
    l = await db.listings.find_one({"listing_id": lid, "deleted_at": None}, NO_ID)
    if not l:
        raise HTTPException(status_code=404, detail="Annonce introuvable")
    out = await _verification(l, True)
    out["full"] = await listing_out(l)
    reports = await db.reports.find({"listing_id": lid}, NO_ID).to_list(100)
    reports.sort(key=lambda r: r["created_at"], reverse=True)
    out["reports"] = reports
    out["can_view_documents"] = is_doc_staff(user)
    if not is_doc_staff(user):
        out["documents"] = [{k: d[k] for k in ("doc_id", "kind_label", "created_at", "review_status")} for d in out["documents"]]
    return out


@api.get("/admin/declarations")
async def admin_declarations(user: dict = Depends(require_moderator)):
    rows = await db.declarations.find({}, NO_ID).to_list(500)
    rows.sort(key=lambda r: r["created_at"], reverse=True)
    return [{**_decl_meta(r), "listing_id": r["listing_id"], "seller_name": r["seller_snapshot"].get("name"),
             "title": r["item_snapshot"].get("title")} for r in rows]


# ------------------------------------------------------------------ reports
class ReportIn(BaseModel):
    reason: str
    details: str = ""


@api.post("/listings/{lid}/report")
async def report_listing(lid: str, body: ReportIn, user: dict = Depends(get_user)):
    if body.reason not in domain.REPORT_REASONS:
        raise HTTPException(status_code=400, detail="Motif invalide")
    l = await db.listings.find_one({"listing_id": lid, "deleted_at": None}, NO_ID)
    if not l:
        raise HTTPException(status_code=404, detail="Annonce introuvable")
    if l["seller_id"] == user["user_id"]:
        raise HTTPException(status_code=400, detail="Vous ne pouvez pas signaler votre propre annonce.")
    if await db.reports.find_one({"listing_id": lid, "reporter_id": user["user_id"], "status": {"$in": ["open", "examining", "escalated"]}}):
        raise HTTPException(status_code=400, detail="Vous avez déjà signalé cette annonce. Elle est en cours d'examen.")
    rep = {"report_id": new_id("rpt"), "listing_id": lid, "listing_title": l["title"], "seller_id": l["seller_id"],
           "reporter_id": user["user_id"], "reporter_name": user.get("name"), "reason": body.reason,
           "reason_label": domain.REPORT_REASONS[body.reason], "details": body.details[:1000],
           "status": "open", "actions": [], "created_at": now_iso()}
    await db.reports.insert_one(dict(rep))
    upd = {"$inc": {"reports_count": 1}}
    if body.reason in ("stolen", "counterfeit", "fake_ownership", "suspect_document") and not l.get("risk_flag"):
        upd["$set"] = {"risk_flag": True, "risk_reason": f"Signalement : {domain.REPORT_REASONS[body.reason]}"}
        await add_history(SYSTEM_ACTOR, l, "flag_risk", f"Signalement automatique : {domain.REPORT_REASONS[body.reason]}",
                          l["status"], l["status"])
    await db.listings.update_one({"listing_id": lid}, upd)
    return {"ok": True, "report_id": rep["report_id"]}


class ReportActionIn(BaseModel):
    action: str  # examine | request_docs | suspend | reactivate | remove | escalate | dismiss
    reason: Optional[str] = None


@api.get("/admin/reports")
async def admin_reports(status: str = "", user: dict = Depends(require_moderator)):
    q = {"status": status} if status else {}
    rows = await db.reports.find(q, NO_ID).to_list(500)
    rows.sort(key=lambda r: r["created_at"], reverse=True)
    return rows


@api.post("/admin/reports/{rid}/action")
async def report_action(rid: str, body: ReportActionIn, user: dict = Depends(require_moderator)):
    r = await db.reports.find_one({"report_id": rid}, NO_ID)
    if not r:
        raise HTTPException(status_code=404, detail="Signalement introuvable")
    new_status = {"examine": "examining", "request_docs": "examining", "suspend": "actioned", "reactivate": "resolved",
                  "remove": "actioned", "escalate": "escalated", "dismiss": "dismissed"}.get(body.action)
    if not new_status:
        raise HTTPException(status_code=400, detail="Action inconnue")
    if body.action in ("request_docs", "suspend", "reactivate", "remove"):
        await apply_listing_action(user, r["listing_id"], body.action,
                                   body.reason or f"Suite au signalement : {r['reason_label']}")
    entry = {"action": body.action, "reason": body.reason, "by": user.get("name"), "role": user.get("role"), "at": now_iso()}
    await db.reports.update_one({"report_id": rid}, {"$set": {"status": new_status}, "$push": {"actions": entry}})
    await log_audit(user, f"report.{body.action}", "reports", rid, {"status": r["status"]}, {"status": new_status})
    if body.action == "escalate":
        for su in await db.users.find({"role": "super_admin"}, {"user_id": 1, "_id": 0}).to_list(20):
            await notify(su["user_id"], "Signalement escaladé", f"« {r['listing_title']} » : {r['reason_label']}", "/admin/signalements")
    return {"status": new_status}


# ------------------------------------------------------------------ admin orders & escrow
@api.get("/admin/orders")
async def admin_orders(status: str = "", user: dict = Depends(require_staff)):
    q = {"deleted_at": None}
    if status:
        q["status"] = status
    rows = await db.orders.find(q, NO_ID).to_list(500)
    rows.sort(key=lambda o: o.get("created_at", ""), reverse=True)
    return [await order_out(o) for o in rows[:200]]


@api.get("/admin/escrow")
async def admin_escrow(user: dict = Depends(require_staff)):
    rows = await db.orders.find({"status": {"$in": domain.FUNDS_LOCKED}}, NO_ID).to_list(1000)
    by_status: dict = {}
    for o in rows:
        b = by_status.setdefault(o["status"], {"status": o["status"], "label": domain.STATUS_LABELS.get(o["status"]), "count": 0, "amount": 0})
        b["count"] += 1
        b["amount"] += o["breakdown"]["buyerTotal"]
    rows.sort(key=lambda o: o.get("created_at", ""), reverse=True)
    return {"total": sum(b["amount"] for b in by_status.values()), "count": len(rows),
            "by_status": list(by_status.values()), "orders": [await order_out(o) for o in rows[:100]]}


# ------------------------------------------------------------------ receipt code (one-time, server-verified)
async def issue_receipt_code(o: dict) -> dict:
    existing = await db.receipt_codes.find_one({"order_id": o["order_id"]}, NO_ID)
    if existing:
        return existing
    for _ in range(20):
        code = f"{secrets.randbelow(1_000_000):06d}"
        if not await db.receipt_codes.find_one({"code": code, "used": False}):
            break
    rc = {"code_id": new_id("rcd"), "order_id": o["order_id"], "buyer_id": o["buyer_id"], "seller_id": o["seller_id"],
          "code": code, "used": False, "attempts": 0, "locked": False, "created_at": now_iso(), "used_at": None}
    await db.receipt_codes.insert_one(dict(rc))
    return rc


CODE_STAGES = ("SHIPPED", "DELIVERED", "AWAITING_RECEIPT_CONFIRMATION")


async def _event(oid: str, kind: str, by: str, extra: dict = None):
    await db.orders.update_one({"order_id": oid}, {"$push": {"events": {"type": kind, "by": by, "at": now_iso(), **(extra or {})}}})


async def _order_conversation(o: dict) -> dict:
    c = await db.conversations.find_one({"listing_id": o["listing_id"], "buyer_id": o["buyer_id"]}, NO_ID)
    if c:
        return c
    c = {"conversation_id": new_id("cnv"), "listing_id": o["listing_id"], "buyer_id": o["buyer_id"],
         "seller_id": o["seller_id"], "last_message": None, "unread": {}, "created_at": now_iso(), "updated_at": now_iso()}
    await db.conversations.insert_one(dict(c))
    return c


async def enrich_order_view(o: dict, out: dict, actor: str):
    rc = await issue_receipt_code(o)
    stage_ok = o["status"] in CODE_STAGES
    if actor == "buyer":
        show = not rc["used"] and o["status"] in domain.FUNDS_LOCKED and o["status"] not in ("DISPUTED", "CANCELLED")
        out["receipt_code"] = rc["code"] if show else None
        out["can_send_code"] = stage_ok and not rc["used"] and not rc["locked"]
    out["receipt_code_used"] = rc["used"]
    out["code_locked"] = rc["locked"]
    if actor in ("seller", "admin"):
        out["code_attempts_left"] = max(0, MAX_CODE_ATTEMPTS - rc["attempts"])
    out["can_submit_code"] = actor == "seller" and stage_ok and not rc["used"] and not rc["locked"]
    c = await db.conversations.find_one({"listing_id": o["listing_id"], "buyer_id": o["buyer_id"]}, {"conversation_id": 1, "_id": 0})
    out["conversation_id"] = c["conversation_id"] if c else None
    rec = await db.declarations.find_one({"listing_id": o["listing_id"]}, {"reference": 1, "declaration_id": 1, "_id": 0})
    out["declaration"] = {"reference": rec["reference"], "declaration_id": rec["declaration_id"],
                          "available": actor != "buyer" or o["status"] in domain.RECEIPT_DONE} if rec else None


@api.post("/orders/{oid}/send-code")
async def send_receipt_code(oid: str, user: dict = Depends(get_user)):
    o = await db.orders.find_one({"order_id": oid}, NO_ID)
    if not o or o["buyer_id"] != user["user_id"]:
        raise HTTPException(status_code=404, detail="Commande introuvable")
    if o["status"] not in CODE_STAGES:
        raise HTTPException(status_code=400, detail="Le code s'envoie une fois l'article remis ou livré.")
    rc = await issue_receipt_code(o)
    if rc["used"] or rc["locked"]:
        raise HTTPException(status_code=400, detail="Ce code n'est plus utilisable.")
    c = await _order_conversation(o)
    msg = await push_message(c["conversation_id"], c, user["user_id"],
                             f"🔐 Code de réception : {rc['code']} (commande {oid}). J'ai bien reçu l'article.",
                             kind="receipt_code", meta={"order_id": oid})
    await _event(oid, "RECEIPT_CODE_SENT", "buyer", {"message_id": msg["message_id"]})
    await notify(o["seller_id"], "Code de réception reçu", "L'acheteur vous a transmis son code. Validez-le sur la commande.", f"/commande/{oid}")
    return {"ok": True, "conversation_id": c["conversation_id"]}


class CodeIn(BaseModel):
    code: str


@api.post("/orders/{oid}/receipt-code")
async def submit_receipt_code(oid: str, body: CodeIn, user: dict = Depends(get_user)):
    o = await db.orders.find_one({"order_id": oid}, NO_ID)
    if not o or o["seller_id"] != user["user_id"]:
        raise HTTPException(status_code=404, detail="Commande introuvable")
    if o["status"] not in CODE_STAGES:
        raise HTTPException(status_code=400, detail="Le code ne peut pas être validé à cette étape.")
    rc = await issue_receipt_code(o)
    if rc["used"]:
        raise HTTPException(status_code=400, detail="Ce code a déjà été utilisé.")
    if rc["locked"]:
        raise HTTPException(status_code=423, detail="Trop d'essais. Code bloqué : contactez le support KWABO.")
    code = "".join(ch for ch in body.code if ch.isdigit())
    if not hmac.compare_digest(code, rc["code"]):
        attempts = rc["attempts"] + 1
        locked = attempts >= MAX_CODE_ATTEMPTS
        await db.receipt_codes.update_one({"code_id": rc["code_id"]}, {"$set": {"attempts": attempts, "locked": locked}})
        await _event(oid, "RECEIPT_CODE_REJECTED", "seller", {"attempt": attempts})
        await log_audit(user, "receipt_code.invalid", "orders", oid, None, {"attempt": attempts, "locked": locked})
        if locked:
            await notify(o["buyer_id"], "Code de réception bloqué", "Trop d'essais erronés. L'équipe KWABO va vérifier.", f"/commande/{oid}")
        left = MAX_CODE_ATTEMPTS - attempts
        raise HTTPException(status_code=400, detail="Code incorrect. Code bloqué." if locked else f"Code incorrect. {left} essai(s) restant(s).")
    # atomic one-time consumption: only one request can flip used False -> True
    res = await db.receipt_codes.update_one({"code_id": rc["code_id"], "used": False, "locked": False},
                                            {"$set": {"used": True, "used_at": now_iso(), "used_by": user["user_id"]}})
    if res.modified_count != 1:
        raise HTTPException(status_code=409, detail="Ce code a déjà été utilisé.")
    if o["status"] == "SHIPPED":
        await advance(o, "DELIVERED", "system")
    if o["status"] == "DELIVERED":
        await advance(o, "AWAITING_RECEIPT_CONFIRMATION", "system")
    await advance(o, "RECEIPT_CODE_SUBMITTED", "seller")
    await db.orders.update_one({"order_id": oid}, {"$set": {"receipt_confirmed_at": now_iso()}})
    await advance(o, "RECEIPT_CONFIRMED", "system")
    o["receipt_confirmed_at"] = now_iso()
    await _event(oid, "RECEIPT_CONFIRMED", "system")
    await make_payment_eligible(o)
    await log_audit(user, "receipt_code.confirmed", "orders", oid, None, {"status": "PAYMENT_ELIGIBLE"})
    rec = await db.declarations.find_one({"listing_id": o["listing_id"]}, NO_ID)
    if rec:
        try:
            await _store_version(rec, order_id=oid)  # post-sale version carrying the order id
        except Exception as ex:
            logger.error("post-sale declaration failed: %s", ex)
    await notify(o["buyer_id"], "Réception confirmée",
                 "Merci ! Le document de déclaration du vendeur est disponible dans votre achat.", f"/commande/{oid}")
    return await order_out(await db.orders.find_one({"order_id": oid}, NO_ID))
