"""Legal documents stored in MongoDB (editable without code changes), version history and acceptances.
Imported at the end of server.py."""
from typing import List, Optional

from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel

from legal_content import DOCS, REVIEW_NOTE, CONTACT
from server import api, db, NO_ID, get_user, require_admin, now_iso, new_id, log_audit, get_settings

ACCEPT_SLUGS = ("cgu", "cgv", "confidentialite")
INITIAL_DATE = "2026-06-01T00:00:00+00:00"


async def seed_legal():
    for d in DOCS:
        if not await db.legal_documents.find_one({"slug": d["slug"]}):
            await db.legal_documents.insert_one({**d, "version": "1.0", "major": 1, "effective_at": INITIAL_DATE,
                                                 "updated_at": INITIAL_DATE, "draft_notice": REVIEW_NOTE})
    # fill company legal fields left empty by earlier versions
    s = await db.settings.find_one({"_id": "platform"})
    if s:
        from server import DEFAULT_SETTINGS
        fill = {k: v for k, v in DEFAULT_SETTINGS.items() if k.startswith("company_") and not s.get(k) and v}
        if s.get("company_name") == "Digi Multi Services":
            fill["company_name"] = DEFAULT_SETTINGS["company_name"]
        if fill:
            await db.settings.update_one({"_id": "platform"}, {"$set": fill})


def _render(text: str, s: dict) -> str:
    for k, v in s.items():
        if k.startswith("company_"):
            text = text.replace("{{" + k + "}}", str(v) if v else "[à compléter]")
    return text


async def _doc_out(d: dict) -> dict:
    s = await get_settings()
    return {k: d[k] for k in ("slug", "title", "summary", "version", "major", "effective_at", "updated_at",
                              "requires_acceptance", "draft_notice")} | {
        "sections": [{**sec, "title": _render(sec["title"], s), "body": _render(sec["body"], s)} for sec in d["sections"]],
        "contact": _render(CONTACT, s)}


@api.get("/legal")
async def legal_list():
    rows = await db.legal_documents.find({}, NO_ID).to_list(50)
    order = [d["slug"] for d in DOCS]
    rows.sort(key=lambda r: order.index(r["slug"]) if r["slug"] in order else 99)
    return [{k: r[k] for k in ("slug", "title", "summary", "version", "updated_at", "requires_acceptance")} for r in rows]


@api.get("/legal/{slug}")
async def legal_doc(slug: str):
    d = await db.legal_documents.find_one({"slug": slug}, NO_ID)
    if not d:
        raise HTTPException(status_code=404, detail="Document introuvable")
    return await _doc_out(d)


async def record_acceptance(uid: str, slugs: List[str], request: Optional[Request]):
    docs = await db.legal_documents.find({"slug": {"$in": slugs}}, NO_ID).to_list(20)
    ip = None
    if request:
        fwd = request.headers.get("x-forwarded-for")
        ip = fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else None)
    for d in docs:
        await db.legal_acceptances.insert_one({
            "acceptance_id": new_id("acc"), "user_id": uid, "slug": d["slug"], "version": d["version"],
            "major": d["major"], "accepted_at": now_iso(), "ip": ip,
            "user_agent": request.headers.get("user-agent") if request else None})


@api.get("/me/legal-status")
async def legal_status(user: dict = Depends(get_user)):
    docs = await db.legal_documents.find({"slug": {"$in": list(ACCEPT_SLUGS)}}, NO_ID).to_list(10)
    pending = []
    for d in docs:
        ok = await db.legal_acceptances.find_one({"user_id": user["user_id"], "slug": d["slug"], "major": d["major"]})
        if not ok:
            pending.append({"slug": d["slug"], "title": d["title"], "version": d["version"]})
    return {"pending": pending}


class AcceptIn(BaseModel):
    slugs: List[str]


@api.post("/me/legal-accept")
async def legal_accept(body: AcceptIn, request: Request, user: dict = Depends(get_user)):
    slugs = [s for s in body.slugs if s in ACCEPT_SLUGS]
    if not slugs:
        raise HTTPException(status_code=400, detail="Aucun document à accepter.")
    await record_acceptance(user["user_id"], slugs, request)
    return {"ok": True}


class LegalUpdateIn(BaseModel):
    sections: List[dict]
    version: str
    major_change: bool = False
    change_summary: str = ""


@api.put("/admin/legal/{slug}")
async def legal_update(slug: str, body: LegalUpdateIn, user: dict = Depends(require_admin)):
    d = await db.legal_documents.find_one({"slug": slug}, NO_ID)
    if not d:
        raise HTTPException(status_code=404, detail="Document introuvable")
    if body.version == d["version"]:
        raise HTTPException(status_code=400, detail="Indiquez un nouveau numéro de version.")
    for s in body.sections:
        if not (s.get("id") and s.get("title") and s.get("body")):
            raise HTTPException(status_code=400, detail="Chaque section doit avoir un identifiant, un titre et un texte.")
    await db.legal_versions.insert_one({**d, "archived_at": now_iso(), "archived_by": user["user_id"]})
    upd = {"sections": [{"id": s["id"], "title": s["title"], "body": s["body"], "review": bool(s.get("review"))} for s in body.sections],
           "version": body.version, "updated_at": now_iso(), "effective_at": now_iso(),
           "major": d["major"] + (1 if body.major_change else 0), "change_summary": body.change_summary}
    await db.legal_documents.update_one({"slug": slug}, {"$set": upd})
    await log_audit(user, "legal.update", "legal_documents", slug, {"version": d["version"]},
                    {"version": body.version, "major_change": body.major_change})
    return {"ok": True, "version": body.version, "major": upd["major"]}


@api.get("/admin/legal/{slug}/versions")
async def legal_versions(slug: str, user: dict = Depends(require_admin)):
    rows = await db.legal_versions.find({"slug": slug}, NO_ID).to_list(100)
    rows.sort(key=lambda r: r["archived_at"], reverse=True)
    return [{k: r.get(k) for k in ("version", "major", "effective_at", "archived_at", "change_summary")} for r in rows]
