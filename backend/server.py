import os
import uuid
import logging
import jwt
import bcrypt
import random
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import Optional, List

import httpx
from fastapi import FastAPI, APIRouter, Depends, HTTPException, Header, UploadFile, File, Query, Request
from fastapi.responses import Response
from starlette.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr
from dotenv import load_dotenv

import domain
import seed as seed_mod
import storage as store
import fedapay

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALG = "HS256"

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("kwabo")

app = FastAPI()
api = APIRouter(prefix="/api")

NO_ID = {"_id": 0}


# ----------------------------------------------------------- helpers
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def make_token(user: dict, scope: str = "full") -> str:
    """Session JWT bound to the user's token_version (bumped to revoke every session)."""
    days = 7 if user.get("role") in STAFF_ROLES else 30
    payload = {"user_id": user["user_id"], "tv": user.get("token_version", 0), "scope": scope,
               "exp": datetime.now(timezone.utc) + (timedelta(minutes=30) if scope != "full" else timedelta(days=days))}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"


def trust_facts(user: dict) -> dict:
    return {
        "phoneVerified": user.get("phone_verified", False),
        "profileComplete": user.get("profile_complete", False),
        "identityVerified": user.get("identity_verified", False),
        "completedSales": user.get("completed_sales", 0),
        "disputesLost": user.get("disputes_lost", 0),
        "ratingAverage": user.get("rating_average"),
        "ratingCount": user.get("rating_count", 0),
        "medianResponseMinutes": user.get("median_response_minutes"),
    }


def public_user(user: dict) -> dict:
    if not user:
        return None
    f = trust_facts(user)
    lvl = domain.trust_level(f)
    return {
        "user_id": user["user_id"],
        "name": user.get("name") or "Utilisateur",
        "email": user.get("email"),
        "phone": user.get("phone"),
        "city": user.get("city"),
        "avatar": user.get("avatar"),
        "role": user.get("role", "user"),
        "suspended": user.get("suspended", False),
        "suspended_at": user.get("suspended_at"),
        "phone_verified": user.get("phone_verified", False),
        "profile_complete": user.get("profile_complete", False),
        "identity_verified": user.get("identity_verified", False),
        "rating_average": user.get("rating_average"),
        "rating_count": user.get("rating_count", 0),
        "completed_sales": user.get("completed_sales", 0),
        "followers": user.get("followers", 0),
        "since": user.get("since"),
        "trust_level": lvl,
        "trust_label": domain.TRUST_LABELS[lvl],
        "badges": domain.compute_badges(f),
        "limits": domain.LIMITS_BY_LEVEL[lvl],
    }


async def _auth(authorization: Optional[str], scopes: set) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Non authentifié")
    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
    except Exception:
        raise HTTPException(status_code=401, detail="Session invalide")
    if payload.get("type") or "user_id" not in payload:
        raise HTTPException(status_code=401, detail="Session invalide")
    user = await db.users.find_one({"user_id": payload["user_id"], "deleted_at": None}, NO_ID)
    if not user:
        raise HTTPException(status_code=401, detail="Utilisateur introuvable")
    if payload.get("tv", 0) != user.get("token_version", 0):
        raise HTTPException(status_code=401, detail="Session expirée. Reconnectez-vous.")
    if user.get("access_revoked"):
        raise HTTPException(status_code=401, detail="Accès révoqué.")
    scope = payload.get("scope", "full")
    if scope not in scopes:
        raise HTTPException(status_code=403, detail="Double authentification requise.")
    # Super Admin: full sessions only exist once 2FA is active (defence in depth)
    if scope == "full" and user.get("role") == "super_admin" and not user.get("totp_enabled"):
        raise HTTPException(status_code=403, detail="Double authentification requise.")
    return user


async def get_user(authorization: Optional[str] = Header(None)) -> dict:
    return await _auth(authorization, {"full"})


async def get_user_setup(authorization: Optional[str] = Header(None)) -> dict:
    """Also accepts the short-lived token used only to configure mandatory 2FA."""
    return await _auth(authorization, {"full", "mfa_setup"})


async def optional_user(authorization: Optional[str] = Header(None)) -> Optional[dict]:
    if not authorization:
        return None
    try:
        return await get_user(authorization)
    except HTTPException:
        return None


STAFF_ROLES = {"super_admin", "admin", "moderator", "finance"}


def _has_role(user: dict, allowed: set) -> bool:
    role = user.get("role", "user")
    if role in ("super_admin", "admin"):
        return True  # admins can do everything staff-related
    return role in allowed


async def require_admin(user: dict = Depends(get_user)) -> dict:
    if not _has_role(user, set()):
        raise HTTPException(status_code=403, detail="Accès réservé à l'administration")
    return user


async def require_staff(user: dict = Depends(get_user)) -> dict:
    if user.get("role") not in STAFF_ROLES:
        raise HTTPException(status_code=403, detail="Accès réservé à l'équipe KWABO")
    return user


async def require_super(user: dict = Depends(get_user)) -> dict:
    if user.get("role") != "super_admin":
        raise HTTPException(status_code=403, detail="Réservé au super administrateur")
    return user


async def require_finance(user: dict = Depends(get_user)) -> dict:
    if not _has_role(user, {"finance"}):
        raise HTTPException(status_code=403, detail="Accès réservé à l'équipe finance")
    return user


async def require_moderator(user: dict = Depends(get_user)) -> dict:
    if not _has_role(user, {"moderator"}):
        raise HTTPException(status_code=403, detail="Accès réservé à la modération")
    return user


def ensure_active(user: dict):
    if user.get("suspended"):
        raise HTTPException(status_code=403, detail="Votre compte est suspendu. Contactez le support KWABO.")


DEFAULT_SETTINGS = {
    "commission_bps": domain.COMMISSION_BPS,
    "collection_bps": domain.COLLECTION_BPS,
    "floor_bps": domain.FLOOR_BPS,
    "max_rounds": domain.MAX_ROUNDS,
    "min_protected": domain.MIN_PROTECTED,
    "max_protected": domain.MAX_PROTECTED,
    "seller_delay_hours": 72,
    "protection_hours": 72,
    "four_eyes_threshold": 300000,
    "contact_permission_hours": 72,
    "version": 1,
    # legal info printed on seller declarations (editable by super admin)
    "company_name": "DIGI MULTI SERVICES", "company_sigle": "DMS",
    "company_rccm": "RB/COT/26 B 43949", "company_rccm_office": "Cotonou", "company_ifu": "3202629856989",
    "company_address": "Ilot 1171, Quartier Cadjèhoun Agonga, Cotonou, Bénin",
    "company_phone": "+229 01 66 31 81 21", "company_email": "multiservicesdigi@gmail.com",
    "company_legal_form": "Société à responsabilité limitée (SARL)", "company_manager": "AISSO Mahuton Isaac",
    "company_tax_regime": "Micro et Petites Entreprises", "company_tax_center": "CIPE Champ de Foire",
    "company_host": "",
    "terms_version": "CGU-2026-06",
}
TEXT_SETTINGS = {"company_name", "company_sigle", "company_rccm_office", "company_rccm", "company_ifu", "company_address", "company_phone", "company_email",
                 "company_legal_form", "company_manager", "company_tax_regime", "company_tax_center", "company_host",
                 "terms_version"}


async def get_settings() -> dict:
    doc = await db.settings.find_one({"_id": "platform"}, {"_id": 0})
    if not doc:
        await db.settings.insert_one({"_id": "platform", **DEFAULT_SETTINGS})
        return dict(DEFAULT_SETTINGS)
    merged = {**DEFAULT_SETTINGS, **doc}
    return merged


async def log_audit(actor: dict, action: str, table: str, target: str,
                    before=None, after=None):
    await db.audit_log.insert_one({
        "audit_id": new_id("aud"), "actor_id": actor["user_id"],
        "actor_name": actor.get("name"), "action": action, "table": table,
        "target": target, "before": before, "after": after, "created_at": now_iso(),
    })


async def listing_out(l: dict, viewer: Optional[dict] = None) -> dict:
    seller = await db.users.find_one({"user_id": l["seller_id"]}, NO_ID)
    out = {k: v for k, v in l.items() if k not in ("deleted_at", "_id")}
    out["seller"] = public_user(seller) if seller else None
    if viewer:
        out["is_favorite"] = l["listing_id"] in (viewer.get("favorites") or [])
        out["is_mine"] = l["seller_id"] == viewer["user_id"]
    else:
        out["is_favorite"] = False
        out["is_mine"] = False
    return out


async def notify(user_id: str, title: str, body: str, link: Optional[str] = None):
    await db.notifications.insert_one({
        "notif_id": new_id("ntf"), "user_id": user_id, "title": title, "body": body,
        "link": link, "read": False, "created_at": now_iso(),
    })


# ----------------------------------------------------------- models
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str
    accept_terms: bool = False


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class PhoneRequestIn(BaseModel):
    phone: str


class PhoneVerifyIn(BaseModel):
    phone: str
    code: str
    name: Optional[str] = None


class SessionIn(BaseModel):
    session_id: str


class ProfileIn(BaseModel):
    name: Optional[str] = None
    city: Optional[str] = None
    avatar: Optional[str] = None


class ListingIn(BaseModel):
    title: str
    category: str
    subcategory: str
    brand: str = ""
    model: str = ""
    price: int
    original_price: Optional[int] = None
    city: str
    hood: str = ""
    condition: str
    grade: Optional[str] = None
    note: str = ""
    description: str
    delivery_modes: List[str]
    delivery_fee: int = 0
    attributes: dict = {}
    photos: List[str] = []
    quantity: int = 1
    serial_number: str = ""
    declarations: dict = {}
    proof_doc_ids: List[str] = []


class MessageIn(BaseModel):
    text: str


class OfferIn(BaseModel):
    amount: int


class OfferRespondIn(BaseModel):
    action: str  # accept | reject | counter
    amount: Optional[int] = None


class OrderIn(BaseModel):
    listing_id: str
    delivery_mode: str  # hand | local
    payment_method: str  # mtn | moov
    offer_amount: Optional[int] = None


class TransitionIn(BaseModel):
    to: str


class DisputeIn(BaseModel):
    reason: str


class RateIn(BaseModel):
    rating: int
    comment: str = ""


class ModerateIn(BaseModel):
    decision: str  # approve | reject
    reason: Optional[str] = None


class ResolveIn(BaseModel):
    decision: str  # refund | release


# ----------------------------------------------------------- auth routes
@api.post("/auth/register")
async def register(body: RegisterIn, request: Request):
    if not body.accept_terms:
        raise HTTPException(status_code=400, detail="Vous devez accepter les CGU, les CGV et la Politique de confidentialité.")
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Un compte existe déjà avec cet e-mail.")
    uid = new_id("usr")
    user = {
        "user_id": uid, "email": body.email.lower(), "name": body.name,
        "phone": None, "city": None, "avatar": None,
        "password_hash": hash_password(body.password), "role": "user", "auth_provider": "email",
        "phone_verified": False, "profile_complete": False, "identity_verified": False,
        "completed_sales": 0, "disputes_lost": 0, "rating_average": None, "rating_count": 0,
        "median_response_minutes": None, "followers": 0, "since": "2026", "favorites": [], "follows": [],
        "created_at": now_iso(), "deleted_at": None,
    }
    await db.users.insert_one(user)
    await legal.record_acceptance(uid, list(legal.ACCEPT_SLUGS), request)
    return {"token": make_token(user), "user": public_user(user)}


@api.post("/auth/login")
async def login(body: LoginIn, request: Request):
    email = body.email.strip().lower()
    key = f"login:{email}:{access._ip(request)}"
    await access.check_rate(key)
    user = await db.users.find_one({"email": email, "deleted_at": None}, NO_ID)
    if email == access.SUPER_ADMIN_EMAIL and user and not user.get("activated"):
        await access.super_activation_hint(request)
    if not user or not verify_password(body.password, user.get("password_hash") or ""):
        await access.record_fail(key)
        if user and user.get("role") in STAFF_ROLES:
            await access.audit({"user_id": user["user_id"], "name": email}, "auth.login.failed",
                               user["user_id"], {"method": "email", "role": user.get("role"), "email": email}, request=request)
        raise HTTPException(status_code=401, detail="E-mail ou mot de passe incorrect.")
    await access.clear_fails(key)
    return await access.issue_login(user, request, "email")


@api.post("/auth/phone/request")
async def phone_request(body: PhoneRequestIn):
    code = f"{random.randint(0, 999999):06d}"
    await db.phone_codes.update_one(
        {"phone": body.phone},
        {"$set": {"phone": body.phone, "code": code, "created_at": now_iso()}},
        upsert=True,
    )
    # Demo mode: return the code directly (no SMS provider configured)
    return {"ok": True, "dev_code": code,
            "message": "Code de vérification envoyé (mode démo : le code est affiché)."}


@api.post("/auth/phone/verify")
async def phone_verify(body: PhoneVerifyIn, request: Request):
    rec = await db.phone_codes.find_one({"phone": body.phone})
    if not rec or rec["code"] != body.code:
        raise HTTPException(status_code=400, detail="Code incorrect.")
    await db.phone_codes.delete_one({"phone": body.phone})
    user = await db.users.find_one({"phone": body.phone, "deleted_at": None})
    if not user:
        uid = new_id("usr")
        user = {
            "user_id": uid, "email": None, "name": body.name or "Utilisateur",
            "phone": body.phone, "city": None, "avatar": None,
            "password_hash": None, "role": "user", "auth_provider": "phone",
            "phone_verified": True, "profile_complete": False, "identity_verified": False,
            "completed_sales": 0, "disputes_lost": 0, "rating_average": None, "rating_count": 0,
            "median_response_minutes": None, "followers": 0, "since": "2026", "favorites": [], "follows": [],
            "created_at": now_iso(), "deleted_at": None,
        }
        await db.users.insert_one(user)
    else:
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"phone_verified": True}})
        user["phone_verified"] = True
    return await access.issue_login(user, request, "phone")


@api.post("/auth/session")
async def auth_session(body: SessionIn, request: Request):
    async with httpx.AsyncClient(timeout=30) as hc:
        r = await hc.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": body.session_id},
        )
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Session Google invalide.")
    data = r.json()
    email = (data.get("email") or "").lower()
    user = await db.users.find_one({"email": email, "deleted_at": None})
    if not user:
        uid = new_id("usr")
        user = {
            "user_id": uid, "email": email, "name": data.get("name") or "Utilisateur",
            "phone": None, "city": None, "avatar": data.get("picture"),
            "password_hash": None, "role": "user", "auth_provider": "google",
            "phone_verified": False, "profile_complete": False, "identity_verified": False,
            "completed_sales": 0, "disputes_lost": 0, "rating_average": None, "rating_count": 0,
            "median_response_minutes": None, "followers": 0, "since": "2026", "favorites": [], "follows": [],
            "created_at": now_iso(), "deleted_at": None,
        }
        await db.users.insert_one(user)
    elif not user.get("avatar") and data.get("picture"):
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"avatar": data["picture"]}})
        user["avatar"] = data["picture"]
    if email == access.SUPER_ADMIN_EMAIL and not user.get("activated"):
        await access.super_activation_hint(request)
    return await access.issue_login(user, request, "google")


@api.get("/auth/me")
async def me(authorization: Optional[str] = Header(None), user: dict = Depends(get_user_setup)):
    scope = jwt.decode(authorization.split(" ", 1)[1], JWT_SECRET, algorithms=[JWT_ALG]).get("scope", "full")
    return {"user": {**public_user(user), "totp_enabled": bool(user.get("totp_enabled")),
                     "mfa_setup_required": scope == "mfa_setup"}}


@api.patch("/me")
async def update_me(body: ProfileIn, user: dict = Depends(get_user)):
    upd = {k: v for k, v in body.dict().items() if v is not None}
    merged = {**user, **upd}
    complete = bool(merged.get("name") and merged.get("city"))
    upd["profile_complete"] = complete
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": upd})
    fresh = await db.users.find_one({"user_id": user["user_id"]}, NO_ID)
    return {"user": public_user(fresh)}


@api.post("/me/kyc")
async def kyc(user: dict = Depends(get_user)):
    await db.users.update_one({"user_id": user["user_id"]},
                              {"$set": {"identity_verified": True, "profile_complete": True}})
    fresh = await db.users.find_one({"user_id": user["user_id"]}, NO_ID)
    return {"user": public_user(fresh)}


# ----------------------------------------------------------- meta
@api.get("/meta")
async def meta():
    cities = await db.cities.find({}, NO_ID).to_list(100)
    cats = await db.categories.find({}, NO_ID).to_list(100)
    attrs_doc = await db.attributes.find_one({}, NO_ID)
    s = await get_settings()
    return {
        "cities": [c["name"] for c in cities],
        "categories": cats,
        "attributes": attrs_doc["map"] if attrs_doc else {},
        "settings": {"commissionBps": s["commission_bps"], "floorBps": s["floor_bps"],
                     "maxRounds": s["max_rounds"], "minProtected": s["min_protected"]},
    }


@api.get("/price")
async def price(item: int, delivery: int = 0, quantity: int = 1):
    s = await get_settings()
    return domain.compute_price(item, quantity, delivery, s["commission_bps"], s["collection_bps"])


# ----------------------------------------------------------- listings
@api.get("/listings")
async def list_listings(
    q: str = "", category: str = "", city: str = "", condition: str = "",
    verified: bool = False, min: int = 0, max: int = 0, sort: str = "recentes",
    viewer: Optional[dict] = Depends(optional_user),
):
    query = {"status": "approved", "deleted_at": None, "sold": False}
    if category:
        query["$or"] = [{"category": category}, {"subcategory": category}]
    if city:
        query["city"] = city
    if condition:
        query["condition"] = condition
    if min:
        query["price"] = {**query.get("price", {}), "$gte": min}
    if max:
        query["price"] = {**query.get("price", {}), "$lte": max}
    rows = await db.listings.find(query, NO_ID).to_list(500)

    # hide listings from suspended sellers
    suspended = {u["user_id"] for u in await db.users.find({"suspended": True}, {"user_id": 1, "_id": 0}).to_list(500)}
    rows = [l for l in rows if l["seller_id"] not in suspended]

    if q:
        words = [w for w in "".join(ch if ch.isalnum() else " " for ch in q.lower()).split() if len(w) > 1]
        def match(l):
            hay = " ".join([l.get("title", ""), l.get("brand", ""), l.get("model", ""), l.get("description", "")]).lower()
            return all(w in hay for w in words)
        rows = [l for l in rows if match(l)]

    if verified:
        ids = {l["seller_id"] for l in rows}
        sellers = await db.users.find({"user_id": {"$in": list(ids)}}, NO_ID).to_list(500)
        vmap = {s["user_id"]: s.get("identity_verified") for s in sellers}
        rows = [l for l in rows if vmap.get(l["seller_id"])]

    if sort == "prix_asc":
        rows.sort(key=lambda l: l["price"])
    elif sort == "prix_desc":
        rows.sort(key=lambda l: -l["price"])
    else:
        rows.sort(key=lambda l: l.get("created_at", ""), reverse=True)

    return [await listing_out(l, viewer) for l in rows]


@api.get("/listings/{listing_id}")
async def get_listing(listing_id: str, viewer: Optional[dict] = Depends(optional_user)):
    l = await db.listings.find_one({"listing_id": listing_id, "deleted_at": None}, NO_ID)
    if not l:
        raise HTTPException(status_code=404, detail="Annonce introuvable")
    seller = await db.users.find_one({"user_id": l["seller_id"]}, {"suspended": 1, "_id": 0})
    privileged = viewer and (viewer["user_id"] == l["seller_id"] or viewer.get("role") in STAFF_ROLES)
    if not privileged and ((seller and seller.get("suspended")) or l.get("status") in ("suspended", "removed", "on_hold")):
        raise HTTPException(status_code=404, detail="Annonce indisponible")
    await db.listings.update_one({"listing_id": listing_id}, {"$inc": {"views": 1}})
    l["views"] = l.get("views", 0) + 1
    out = await listing_out(l, viewer)
    similar = await db.listings.find(
        {"category": l["category"], "listing_id": {"$ne": listing_id}, "status": "approved",
         "deleted_at": None, "sold": False}, NO_ID).to_list(4)
    out["similar"] = [await listing_out(s, viewer) for s in similar]
    return out


@api.post("/listings")
async def create_listing(body: ListingIn, request: Request, user: dict = Depends(get_user)):
    ensure_active(user)
    missing = [k for k in domain.DECLARATIONS if body.declarations.get(k) is not True]
    if missing:
        raise HTTPException(status_code=400,
                            detail="Vous devez accepter les trois déclarations du vendeur pour publier.")
    if body.quantity < 1 or body.price < 500:
        raise HTTPException(status_code=400, detail="Prix ou quantité invalide.")
    if contact_guard.analyse(f"{body.title}\n{body.description}\n{body.note or ''}")["decision"] in ("BLOCKED", "BLOCKED_WARNING"):
        raise HTTPException(status_code=400, detail="Retirez les coordonnées (téléphone, e-mail, liens, réseaux) de votre annonce : les échanges se font via la messagerie KWABO.")
    proofs = []
    if body.proof_doc_ids:
        proofs = await db.ownership_docs.find(
            {"doc_id": {"$in": body.proof_doc_ids}, "owner_id": user["user_id"], "listing_id": None}, NO_ID).to_list(20)
        if len(proofs) != len(set(body.proof_doc_ids)):
            raise HTTPException(status_code=400, detail="Justificatif invalide.")
    f = trust_facts(user)
    lvl = domain.trust_level(f)
    limit = domain.LIMITS_BY_LEVEL[lvl]["maxActiveListings"]
    active = await db.listings.count_documents(
        {"seller_id": user["user_id"], "status": {"$in": ["approved", "pending"]}, "deleted_at": None})
    if active >= limit:
        raise HTTPException(status_code=403,
                            detail=f"Votre niveau de confiance autorise {limit} annonce(s). Vérifiez votre identité pour publier plus.")
    lid = new_id("lst")
    data = body.dict(exclude={"declarations", "proof_doc_ids"})
    doc = {
        "listing_id": lid, "seller_id": user["user_id"], **data,
        "status": "pending", "views": 0, "favs": 0, "sold": False,
        "documents_status": "DOCUMENTS_SUBMITTED" if proofs else "DOCUMENTS_NOT_REQUESTED",
        "has_proof": bool(proofs), "risk_flag": False, "reports_count": 0,
        "created_at": now_iso(), "deleted_at": None,
    }
    await db.listings.insert_one(doc)
    if proofs:
        await db.ownership_docs.update_many({"doc_id": {"$in": body.proof_doc_ids}}, {"$set": {"listing_id": lid}})
    decl = await compliance.create_declaration(user, doc, request, has_proof=bool(proofs))
    await db.listings.update_one({"listing_id": lid}, {"$set": {"declaration_id": decl["declaration_id"]}})
    doc["declaration_id"] = decl["declaration_id"]
    await compliance.add_history(user, doc, "listing.create", "Publication avec déclaration vendeur",
                                 None, "pending", None, doc["documents_status"], body.proof_doc_ids)
    await notify(user["user_id"], "Annonce en modération",
                 f"« {body.title} » sera visible après validation.", f"/mes-annonces")
    return await listing_out(doc, user)


@api.get("/me/listings")
async def my_listings(user: dict = Depends(get_user)):
    rows = await db.listings.find({"seller_id": user["user_id"], "deleted_at": None}, NO_ID).to_list(500)
    rows.sort(key=lambda l: l.get("created_at", ""), reverse=True)
    return [await listing_out(l, user) for l in rows]


@api.get("/sellers/{seller_id}")
async def get_seller(seller_id: str, viewer: Optional[dict] = Depends(optional_user)):
    seller = await db.users.find_one({"user_id": seller_id, "deleted_at": None}, NO_ID)
    if not seller:
        raise HTTPException(status_code=404, detail="Vendeur introuvable")
    rows = await db.listings.find(
        {"seller_id": seller_id, "status": "approved", "deleted_at": None, "sold": False}, NO_ID).to_list(100)
    reviews = await db.reviews.find({"seller_id": seller_id}, NO_ID).to_list(50)
    out = public_user(seller)
    out["is_following"] = seller_id in (viewer.get("follows") or []) if viewer else False
    if viewer and viewer.get("role") in STAFF_ROLES:
        out["suspend_reason"] = seller.get("suspend_reason")
        out["suspend_history"] = list(reversed(seller.get("suspend_history", [])))[:10]
    out["listings"] = [await listing_out(l, viewer) for l in rows]
    out["reviews"] = reviews
    return out


# ----------------------------------------------------------- favorites & follows
@api.get("/me/favorites")
async def my_favorites(user: dict = Depends(get_user)):
    ids = user.get("favorites") or []
    rows = await db.listings.find({"listing_id": {"$in": ids}, "deleted_at": None}, NO_ID).to_list(200)
    return [await listing_out(l, user) for l in rows]


@api.post("/listings/{listing_id}/favorite")
async def toggle_favorite(listing_id: str, user: dict = Depends(get_user)):
    favs = user.get("favorites") or []
    if listing_id in favs:
        favs.remove(listing_id)
        active = False
    else:
        favs.append(listing_id)
        active = True
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"favorites": favs}})
    return {"is_favorite": active}


@api.post("/sellers/{seller_id}/follow")
async def toggle_follow(seller_id: str, user: dict = Depends(get_user)):
    follows = user.get("follows") or []
    if seller_id in follows:
        follows.remove(seller_id)
        active = False
        await db.users.update_one({"user_id": seller_id}, {"$inc": {"followers": -1}})
    else:
        follows.append(seller_id)
        active = True
        await db.users.update_one({"user_id": seller_id}, {"$inc": {"followers": 1}})
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"follows": follows}})
    return {"is_following": active}


# ----------------------------------------------------------- conversations / chat / offers
async def conv_out(c: dict, user: dict) -> dict:
    listing = await db.listings.find_one({"listing_id": c["listing_id"]}, NO_ID)
    other_id = c["seller_id"] if user["user_id"] == c["buyer_id"] else c["buyer_id"]
    other = await db.users.find_one({"user_id": other_id}, NO_ID)
    return {
        "conversation_id": c["conversation_id"],
        "listing": {"listing_id": listing["listing_id"], "title": listing["title"],
                    "price": listing["price"], "photos": listing.get("photos", [])} if listing else None,
        "other": public_user(other),
        "last_message": c.get("last_message"),
        "unread": c.get("unread", {}).get(user["user_id"], 0),
        "is_buyer": user["user_id"] == c["buyer_id"],
        "updated_at": c.get("updated_at"),
    }


@api.post("/conversations")
async def create_conversation(body: dict, user: dict = Depends(get_user)):
    ensure_active(user)
    listing_id = body["listing_id"]
    listing = await db.listings.find_one({"listing_id": listing_id, "deleted_at": None}, NO_ID)
    if not listing:
        raise HTTPException(status_code=404, detail="Annonce introuvable")
    if listing["seller_id"] == user["user_id"]:
        raise HTTPException(status_code=400, detail="C'est votre annonce.")
    existing = await db.conversations.find_one(
        {"listing_id": listing_id, "buyer_id": user["user_id"]}, NO_ID)
    if existing:
        return await conv_out(existing, user)
    cid = new_id("cnv")
    doc = {
        "conversation_id": cid, "listing_id": listing_id, "buyer_id": user["user_id"],
        "seller_id": listing["seller_id"], "last_message": None, "unread": {},
        "created_at": now_iso(), "updated_at": now_iso(),
    }
    await db.conversations.insert_one(doc)
    return await conv_out(doc, user)


@api.get("/conversations")
async def list_conversations(user: dict = Depends(get_user)):
    rows = await db.conversations.find(
        {"$or": [{"buyer_id": user["user_id"]}, {"seller_id": user["user_id"]}]}, NO_ID).to_list(200)
    rows.sort(key=lambda c: c.get("updated_at", ""), reverse=True)
    return [await conv_out(c, user) for c in rows]


def negotiation_view(offers: list, user_id: str, is_buyer: bool) -> dict:
    now = datetime.now(timezone.utc)
    live = []
    for o in offers:
        if o["status"] == "pending" and datetime.fromisoformat(o["expires_at"]) < now:
            o = {**o, "status": "expired"}
        live.append(o)
    pending = next((o for o in live if o["status"] == "pending"), None)
    accepted = None
    for o in reversed(live):
        if o["status"] == "accepted" and o.get("accepted_lock_until") and datetime.fromisoformat(o["accepted_lock_until"]) > now:
            accepted = {"amount": o["amount"], "until": o["accepted_lock_until"]}
            break
    pv = None
    if pending:
        pv = {**pending, "mine": pending["proposed_by"] == user_id,
              "can_respond": pending["proposed_by"] != user_id}
    return {"pending": pv, "accepted": accepted,
            "can_start_offer": is_buyer and not pending and not accepted}


@api.get("/conversations/{cid}")
async def get_conversation(cid: str, user: dict = Depends(get_user)):
    c = await db.conversations.find_one({"conversation_id": cid}, NO_ID)
    if not c or user["user_id"] not in (c["buyer_id"], c["seller_id"]):
        raise HTTPException(status_code=404, detail="Conversation introuvable")
    msgs = await db.messages.find({"conversation_id": cid}, NO_ID).to_list(500)
    msgs.sort(key=lambda m: m.get("created_at", ""))
    offers = await db.offers.find({"conversation_id": cid}, NO_ID).to_list(100)
    offers.sort(key=lambda o: o.get("created_at", ""))
    listing = await db.listings.find_one({"listing_id": c["listing_id"]}, NO_ID)
    unread = c.get("unread", {})
    unread[user["user_id"]] = 0
    await db.conversations.update_one({"conversation_id": cid}, {"$set": {"unread": unread}})
    is_buyer = user["user_id"] == c["buyer_id"]
    return {
        "conversation": await conv_out(c, user),
        "listing": await listing_out(listing, user) if listing else None,
        "messages": msgs,
        "offers": offers,
        "negotiation": negotiation_view(offers, user["user_id"], is_buyer),
    }


async def push_message(cid: str, c: dict, sender: str, body_text: str, kind: str = "text", meta: dict = None):
    other = c["seller_id"] if sender == c["buyer_id"] else c["buyer_id"]
    unread = c.get("unread", {})
    unread[other] = unread.get(other, 0) + 1
    msg = {"message_id": new_id("msg"), "conversation_id": cid, "sender_id": sender,
           "text": body_text, "kind": kind, "meta": meta or {}, "created_at": now_iso()}
    await db.messages.insert_one({k: v for k, v in msg.items()})
    await db.conversations.update_one(
        {"conversation_id": cid},
        {"$set": {"last_message": body_text, "unread": unread, "updated_at": now_iso()}})
    return {k: v for k, v in msg.items() if k != "_id"}


@api.post("/conversations/{cid}/messages")
async def send_message(cid: str, body: MessageIn, user: dict = Depends(get_user)):
    c = await db.conversations.find_one({"conversation_id": cid}, NO_ID)
    if not c or user["user_id"] not in (c["buyer_id"], c["seller_id"]):
        raise HTTPException(status_code=404, detail="Conversation introuvable")
    if not (body.text or "").strip():
        raise HTTPException(status_code=400, detail="Message vide.")
    analysis = await security.guard_text(user, body.text, "chat", conversation_id=cid)
    msg = await push_message(cid, c, user["user_id"], body.text)
    await security.store_review(analysis, msg["message_id"])
    await notify(c["seller_id"] if user["user_id"] == c["buyer_id"] else c["buyer_id"],
                 "Nouveau message", body.text[:60], f"/chat/{cid}")
    return {"message": msg, "warning": None}


@api.post("/conversations/{cid}/offers")
async def make_offer(cid: str, body: OfferIn, user: dict = Depends(get_user)):
    c = await db.conversations.find_one({"conversation_id": cid}, NO_ID)
    if not c or user["user_id"] not in (c["buyer_id"], c["seller_id"]):
        raise HTTPException(status_code=404, detail="Conversation introuvable")
    await security.ensure_chat_open(user)
    listing = await db.listings.find_one({"listing_id": c["listing_id"]}, NO_ID)
    by = "buyer" if user["user_id"] == c["buyer_id"] else "seller"
    chain = await db.offers.find({"conversation_id": cid}, NO_ID).to_list(100)
    chain.sort(key=lambda o: o.get("created_at", ""))
    chain_d = [{"amount": o["amount"], "proposedBy": o["proposed_by_party"], "status": o["status"]} for o in chain]
    s = await get_settings()
    check = domain.validate_new_offer(listing["price"], body.amount, chain_d, by, s["floor_bps"], s["max_rounds"])
    if not check["ok"]:
        raise HTTPException(status_code=400, detail=check["reason"])
    # mark previous pending as countered
    await db.offers.update_many({"conversation_id": cid, "status": "pending"}, {"$set": {"status": "countered"}})
    oid = new_id("ofr")
    now = datetime.now(timezone.utc)
    offer = {
        "offer_id": oid, "conversation_id": cid, "listing_id": c["listing_id"],
        "amount": body.amount, "proposed_by": user["user_id"], "proposed_by_party": by,
        "status": "pending",
        "expires_at": (now + timedelta(hours=domain.OFFER_TTL_HOURS)).isoformat(),
        "accepted_lock_until": None, "created_at": now_iso(),
    }
    await db.offers.insert_one({k: v for k, v in offer.items()})
    await push_message(cid, c, user["user_id"], f"Proposition : {domain.format_fcfa(body.amount)}",
                       kind="offer", meta={"offer_id": oid, "amount": body.amount})
    await notify(c["seller_id"] if by == "buyer" else c["buyer_id"],
                 "Nouvelle proposition", f"{domain.format_fcfa(body.amount)} pour « {listing['title']} »", f"/chat/{cid}")
    return {"offer_id": oid}


@api.post("/offers/{oid}/respond")
async def respond_offer(oid: str, body: OfferRespondIn, user: dict = Depends(get_user)):
    offer = await db.offers.find_one({"offer_id": oid}, NO_ID)
    if not offer:
        raise HTTPException(status_code=404, detail="Proposition introuvable")
    c = await db.conversations.find_one({"conversation_id": offer["conversation_id"]}, NO_ID)
    if user["user_id"] not in (c["buyer_id"], c["seller_id"]):
        raise HTTPException(status_code=403, detail="Non autorisé")
    if offer["status"] != "pending":
        raise HTTPException(status_code=400, detail="Cette proposition a déjà reçu une réponse.")
    if offer["proposed_by"] == user["user_id"]:
        raise HTTPException(status_code=400, detail="Vous ne pouvez pas répondre à votre propre proposition.")
    await security.ensure_chat_open(user)
    if body.action == "accept":
        now = datetime.now(timezone.utc)
        await db.offers.update_one({"offer_id": oid}, {"$set": {
            "status": "accepted",
            "accepted_lock_until": (now + timedelta(hours=domain.ACCEPTED_LOCK_HOURS)).isoformat()}})
        await push_message(offer["conversation_id"], c, user["user_id"],
                           f"Offre acceptée : {domain.format_fcfa(offer['amount'])}",
                           kind="system", meta={"accepted": offer["amount"]})
        await notify(offer["proposed_by"], "Offre acceptée !",
                     f"Prix convenu : {domain.format_fcfa(offer['amount'])}", f"/chat/{offer['conversation_id']}")
        return {"status": "accepted", "amount": offer["amount"]}
    if body.action == "reject":
        await db.offers.update_one({"offer_id": oid}, {"$set": {"status": "rejected"}})
        await push_message(offer["conversation_id"], c, user["user_id"], "Proposition refusée.", kind="system")
        return {"status": "rejected"}
    if body.action == "counter":
        if body.amount is None:
            raise HTTPException(status_code=400, detail="Montant requis pour une contre-proposition.")
        return await make_offer(offer["conversation_id"], OfferIn(amount=body.amount), user)
    raise HTTPException(status_code=400, detail="Action inconnue")


# ----------------------------------------------------------- orders / escrow
async def order_out(o: dict) -> dict:
    listing = await db.listings.find_one({"listing_id": o["listing_id"]}, NO_ID)
    buyer = await db.users.find_one({"user_id": o["buyer_id"]}, NO_ID)
    seller = await db.users.find_one({"user_id": o["seller_id"]}, NO_ID)
    out = {k: v for k, v in o.items() if k not in ("_id", "pickup_code")}
    out["status_label"] = domain.STATUS_LABELS.get(o["status"], o["status"])
    out["funds_locked"] = o["status"] in domain.FUNDS_LOCKED
    out["receipt_confirmed"] = o["status"] in domain.RECEIPT_DONE
    out["listing"] = {"listing_id": listing["listing_id"], "title": listing["title"],
                      "photos": listing.get("photos", [])} if listing else None
    out["buyer"] = public_user(buyer)
    out["seller"] = public_user(seller)
    return out


@api.post("/orders")
async def create_order(body: OrderIn, user: dict = Depends(get_user)):
    ensure_active(user)
    listing = await db.listings.find_one({"listing_id": body.listing_id, "deleted_at": None}, NO_ID)
    if not listing:
        raise HTTPException(status_code=404, detail="Annonce introuvable")
    if listing.get("sold"):
        raise HTTPException(status_code=400, detail="Cet article est déjà vendu.")
    if listing["seller_id"] == user["user_id"]:
        raise HTTPException(status_code=400, detail="C'est votre annonce.")
    item_price = body.offer_amount or listing["price"]
    delivery_fee = listing.get("delivery_fee", 0) if body.delivery_mode == "local" else 0
    s = await get_settings()
    breakdown = domain.compute_price(item_price, 1, delivery_fee, s["commission_bps"], s["collection_bps"])
    oid = new_id("ord")
    doc = {
        "order_id": oid, "listing_id": body.listing_id, "buyer_id": user["user_id"],
        "seller_id": listing["seller_id"], "item_price": item_price, "delivery_mode": body.delivery_mode,
        "delivery_fee": delivery_fee, "payment_method": body.payment_method,
        "breakdown": breakdown, "status": "PAYMENT_PENDING", "events": [],
        "dispute_reason": None, "rated": False,
        "timeline": [{"status": "PAYMENT_PENDING", "at": now_iso(), "by": "buyer"}],
        "created_at": now_iso(), "deleted_at": None,
    }
    await db.orders.insert_one(doc)
    await compliance.issue_receipt_code(doc)
    return await order_out(doc)


async def advance(order: dict, to: str, by: str):
    await db.orders.update_one(
        {"order_id": order["order_id"]},
        {"$set": {"status": to}, "$push": {"timeline": {"status": to, "at": now_iso(), "by": by}}})
    order["status"] = to


async def ledger(entry_type: str, order_id: str, amount: int, account: str):
    await db.ledger.insert_one({
        "entry_id": new_id("led"), "type": entry_type, "order_id": order_id,
        "amount": amount, "account": account, "created_at": now_iso(),
    })


async def make_payment_eligible(o: dict):
    """Called ONLY after the receipt code was validated server-side.
    Creates a pending seller payout; funds stay held until an admin approves it."""
    if o["status"] != "RECEIPT_CONFIRMED":
        raise HTTPException(status_code=400, detail="Réception non confirmée : paiement bloqué.")
    await advance(o, "PAYMENT_ELIGIBLE", "system")
    bd = o["breakdown"]
    seller = await db.users.find_one({"user_id": o["seller_id"]}, NO_ID)
    s = await get_settings()
    amount = bd["sellerAmount"]
    payout = {
        "payout_id": new_id("pay"), "order_id": o["order_id"], "seller_id": o["seller_id"],
        "seller_name": seller.get("name") if seller else None,
        "amount": amount, "payment_method": o.get("payment_method"),
        "status": "pending",  # pending -> approved -> paid
        "needs_four_eyes": amount >= s["four_eyes_threshold"],
        "approvals": [], "created_at": now_iso(),
    }
    await db.payouts.insert_one({k: v for k, v in payout.items()})
    await ledger("commission", o["order_id"], bd["commission"], "kwabo_revenue")
    await ledger("payout", o["order_id"], amount, "seller_payable")
    await notify(o["seller_id"], "Réception confirmée",
                 f"Paiement éligible : {domain.format_fcfa(amount)}. Versement après validation KWABO.", f"/commande/{o['order_id']}")


async def refund_order(o: dict, by: str = "admin"):
    await advance(o, "REFUNDED", by)
    bd = o["breakdown"]
    refund_amount = bd["itemsSubtotal"] + bd["deliveryFee"]
    await db.payouts.insert_one({
        "payout_id": new_id("pay"), "order_id": o["order_id"], "seller_id": o["buyer_id"],
        "seller_name": "Remboursement acheteur", "amount": refund_amount,
        "payment_method": o.get("payment_method"), "status": "pending", "kind": "refund",
        "needs_four_eyes": False, "approvals": [], "created_at": now_iso(),
    })
    await ledger("refund", o["order_id"], refund_amount, "buyer_refund")
    await db.users.update_one({"user_id": o["seller_id"]}, {"$inc": {"disputes_lost": 1}})
    await notify(o["buyer_id"], "Litige résolu : remboursement",
                 f"Vous serez remboursé(e) de {domain.format_fcfa(refund_amount)}.", f"/commande/{o['order_id']}")


async def mark_order_paid(o: dict):
    """Shared escrow transition after a confirmed payment (simulated or FedaPay)."""
    if o["status"] != "PAYMENT_PENDING":
        return
    await advance(o, "PAYMENT_CONFIRMED", "system")
    await advance(o, "FUNDS_HELD", "system")
    await advance(o, "SELLER_NOTIFIED", "system")
    listing = await db.listings.find_one({"listing_id": o["listing_id"]}, NO_ID)
    await db.listings.update_one({"listing_id": o["listing_id"]}, {"$set": {"sold": True}})
    await db.orders.update_one({"order_id": o["order_id"]}, {"$set": {"payment_status": "paid", "paid_at": now_iso()}})
    await notify(o["seller_id"], "Vous avez une vente !",
                 f"Paiement sécurisé reçu pour « {listing['title']} ». Préparez la remise.", f"/commande/{o['order_id']}")


@api.post("/orders/{oid}/pay")
async def pay_order(oid: str, user: dict = Depends(get_user)):
    o = await db.orders.find_one({"order_id": oid}, NO_ID)
    if not o or o["buyer_id"] != user["user_id"]:
        raise HTTPException(status_code=404, detail="Commande introuvable")
    if o["status"] != "PAYMENT_PENDING":
        raise HTTPException(status_code=400, detail="Paiement déjà traité.")
    # Real Mobile Money via FedaPay when configured; otherwise simulated.
    if fedapay.enabled():
        try:
            tx = await fedapay.create_transaction(o, user)
        except Exception as e:
            logger.error("FedaPay create failed: %s", e)
            raise HTTPException(status_code=502, detail="Le service de paiement est momentanément indisponible.")
        await db.orders.update_one({"order_id": oid}, {"$set": {
            "payment_status": "pending", "fedapay_id": tx["transaction_id"],
            "fedapay_reference": tx.get("reference")}})
        return {"mode": "fedapay", "payment_url": tx["payment_url"], "order_id": oid}
    # Simulated Mobile Money
    await mark_order_paid(o)
    out = await order_out(await db.orders.find_one({"order_id": oid}, NO_ID))
    out["mode"] = "simulated"
    return out


@api.post("/webhooks/fedapay")
async def fedapay_webhook(request: Request):
    raw = await request.body()
    signature = request.headers.get("x-fedapay-signature", "")
    if not fedapay.verify_signature(raw, signature):
        raise HTTPException(status_code=400, detail="Signature invalide")
    try:
        event = await request.json()
    except Exception:
        return {"received": True}
    name = event.get("name")
    obj = (event.get("data") or {}).get("object") or {}
    tx_id = obj.get("id")
    if not tx_id or not fedapay.enabled():
        return {"received": True}
    try:
        tx = await fedapay.get_transaction(tx_id)
    except Exception as e:
        logger.error("FedaPay fetch failed: %s", e)
        return {"received": True}
    order_id = (tx.get("custom_metadata") or {}).get("order_id")
    if not order_id:
        return {"received": True}
    o = await db.orders.find_one({"order_id": order_id}, NO_ID)
    if not o:
        return {"received": True}
    status = tx.get("status")
    if name == "transaction.approved" and status == "approved":
        await mark_order_paid(o)  # idempotent (guards on PAYMENT_PENDING)
    elif name in ("transaction.declined", "transaction.canceled"):
        if o.get("payment_status") == "pending":
            await db.orders.update_one({"order_id": order_id}, {"$set": {"payment_status": "failed"}})
    return {"received": True}


@api.get("/webhooks/fedapay/return")
async def fedapay_return(id: Optional[str] = None, status: Optional[str] = None):
    # UX redirect target only; real confirmation happens via the webhook.
    return {"received": True, "transaction_id": id, "display_status": status}


@api.get("/orders/{oid}")
async def get_order(oid: str, user: dict = Depends(get_user)):
    o = await db.orders.find_one({"order_id": oid}, NO_ID)
    is_staff = user.get("role") in STAFF_ROLES
    if not o or (user["user_id"] not in (o["buyer_id"], o["seller_id"]) and not is_staff):
        raise HTTPException(status_code=404, detail="Commande introuvable")
    out = await order_out(o)
    is_buyer = o["buyer_id"] == user["user_id"]
    actor = "buyer" if is_buyer else ("seller" if o["seller_id"] == user["user_id"] else "admin")
    out["my_role"] = actor
    out["next_actions"] = domain.next_statuses(o["status"], actor)
    await compliance.enrich_order_view(o, out, actor)
    return out


@api.post("/orders/{oid}/transition")
async def transition_order(oid: str, body: TransitionIn, user: dict = Depends(get_user)):
    o = await db.orders.find_one({"order_id": oid}, NO_ID)
    if not o:
        raise HTTPException(status_code=404, detail="Commande introuvable")
    is_buyer = o["buyer_id"] == user["user_id"]
    is_seller = o["seller_id"] == user["user_id"]
    actor = "buyer" if is_buyer else ("seller" if is_seller else ("admin" if user.get("role") in STAFF_ROLES else None))
    if not actor:
        raise HTTPException(status_code=403, detail="Non autorisé")
    if not domain.can_transition(o["status"], body.to, actor):
        raise HTTPException(status_code=400, detail=f"Action impossible depuis « {domain.STATUS_LABELS.get(o['status'])} ».")
    await advance(o, body.to, actor)
    if body.to == "DELIVERED":
        await advance(o, "AWAITING_RECEIPT_CONFIRMATION", "system")
        await notify(o["buyer_id"], "Article livré",
                     "Vérifiez l'article puis transmettez votre code de réception au vendeur.", f"/commande/{oid}")
    elif body.to == "SHIPPED":
        await notify(o["buyer_id"], "Article en route",
                     "Le vendeur a expédié ou remis votre article.", f"/commande/{oid}")
    return await order_out(await db.orders.find_one({"order_id": oid}, NO_ID))


@api.post("/orders/{oid}/dispute/respond")
async def dispute_respond(oid: str, body: ResolveIn, user: dict = Depends(get_user)):
    """Seller responds to a dispute: 'refund' (accept refund) or 'release' (contest -> escalate to KWABO)."""
    o = await db.orders.find_one({"order_id": oid}, NO_ID)
    if not o or o["seller_id"] != user["user_id"]:
        raise HTTPException(status_code=404, detail="Commande introuvable")
    if o["status"] != "DISPUTED":
        raise HTTPException(status_code=400, detail="Aucun litige à traiter.")
    if body.decision == "refund":
        await refund_order(o, by="seller")
        await notify(o["buyer_id"], "Remboursement accepté",
                     "Le vendeur a accepté de vous rembourser.", f"/commande/{oid}")
        return await order_out(await db.orders.find_one({"order_id": oid}, NO_ID))
    # contest: stays DISPUTED, flagged for KWABO arbitration
    await db.orders.update_one({"order_id": oid}, {"$set": {"seller_contested": True}})
    await notify(o["buyer_id"], "Litige contesté",
                 "Le vendeur conteste. L'équipe KWABO va trancher.", f"/commande/{oid}")
    return await order_out(await db.orders.find_one({"order_id": oid}, NO_ID))


@api.post("/orders/{oid}/dispute")
async def dispute_order(oid: str, body: DisputeIn, user: dict = Depends(get_user)):
    o = await db.orders.find_one({"order_id": oid}, NO_ID)
    if not o or o["buyer_id"] != user["user_id"]:
        raise HTTPException(status_code=404, detail="Commande introuvable")
    if not domain.can_transition(o["status"], "DISPUTED", "buyer"):
        raise HTTPException(status_code=400, detail="Vous ne pouvez pas ouvrir de litige à cette étape.")
    await db.orders.update_one({"order_id": oid}, {"$set": {"dispute_reason": body.reason}})
    await advance(o, "DISPUTED", "buyer")
    await notify(o["seller_id"], "Litige ouvert", "L'acheteur a signalé un problème. Les fonds restent bloqués.", f"/commande/{oid}")
    return await order_out(await db.orders.find_one({"order_id": oid}, NO_ID))


@api.post("/orders/{oid}/rate")
async def rate_order(oid: str, body: RateIn, user: dict = Depends(get_user)):
    o = await db.orders.find_one({"order_id": oid}, NO_ID)
    if not o or o["buyer_id"] != user["user_id"]:
        raise HTTPException(status_code=404, detail="Commande introuvable")
    if o["status"] not in domain.RECEIPT_DONE:
        raise HTTPException(status_code=400, detail="Vous pourrez noter après la confirmation de réception.")
    if o.get("rated"):
        raise HTTPException(status_code=400, detail="Déjà noté.")
    await db.reviews.insert_one({
        "review_id": new_id("rvw"), "seller_id": o["seller_id"], "buyer_id": user["user_id"],
        "buyer_name": user.get("name"), "order_id": oid,
        "rating": max(1, min(5, body.rating)), "comment": body.comment, "created_at": now_iso()})
    await db.orders.update_one({"order_id": oid}, {"$set": {"rated": True}})
    # recompute seller rating
    revs = await db.reviews.find({"seller_id": o["seller_id"]}, NO_ID).to_list(1000)
    avg = round(sum(r["rating"] for r in revs) / len(revs), 1)
    await db.users.update_one({"user_id": o["seller_id"]},
                              {"$set": {"rating_average": avg, "rating_count": len(revs)}})
    return {"ok": True}


@api.get("/me/purchases")
async def my_purchases(user: dict = Depends(get_user)):
    rows = await db.orders.find({"buyer_id": user["user_id"], "deleted_at": None}, NO_ID).to_list(200)
    rows.sort(key=lambda o: o.get("created_at", ""), reverse=True)
    return [await order_out(o) for o in rows]


@api.get("/me/sales")
async def my_sales(user: dict = Depends(get_user)):
    rows = await db.orders.find({"seller_id": user["user_id"], "deleted_at": None}, NO_ID).to_list(200)
    rows.sort(key=lambda o: o.get("created_at", ""), reverse=True)
    return [await order_out(o) for o in rows]


# ----------------------------------------------------------- notifications
@api.get("/notifications")
async def get_notifications(user: dict = Depends(get_user)):
    rows = await db.notifications.find({"user_id": user["user_id"]}, NO_ID).to_list(200)
    rows.sort(key=lambda n: n.get("created_at", ""), reverse=True)
    unread = sum(1 for n in rows if not n.get("read"))
    return {"notifications": rows, "unread": unread}


@api.post("/notifications/read")
async def mark_read(user: dict = Depends(get_user)):
    await db.notifications.update_many({"user_id": user["user_id"]}, {"$set": {"read": True}})
    return {"ok": True}


# ----------------------------------------------------------- admin
def _since(days: int) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


@api.get("/admin/stats")
async def admin_stats(period: int = 30, user: dict = Depends(require_staff)):
    since = _since(period)
    orders = await db.orders.find({}, NO_ID).to_list(5000)
    po = [o for o in orders if o.get("created_at", "") >= since]
    paid = lambda o: any(t["status"] == "PAYMENT_CONFIRMED" for t in o.get("timeline", []))
    gmv = sum(o["item_price"] for o in po if o["status"] in domain.RECEIPT_DONE)
    commission = sum(o["breakdown"]["commission"] for o in po if o["status"] in domain.PAID_OUT)
    escrow = sum(o["breakdown"]["buyerTotal"] for o in orders if o["status"] in domain.FUNDS_LOCKED)
    refunds = sum(1 for o in po if o["status"] == "REFUNDED")
    disputed = sum(1 for o in po if o["status"] == "DISPUTED")
    completed = sum(1 for o in po if o["status"] in domain.PAID_OUT)
    open_reports = await db.reports.count_documents({"status": {"$in": ["open", "examining", "escalated"]}})
    docs_to_review = await db.listings.count_documents(
        {"documents_status": {"$in": ["DOCUMENTS_SUBMITTED", "DOCUMENTS_UNDER_REVIEW"]}, "deleted_at": None})
    eligible = await db.orders.count_documents({"status": "PAYMENT_ELIGIBLE"})
    users_new = await db.users.count_documents({"created_at": {"$gte": since}, "deleted_at": None})
    users_count = await db.users.count_documents({"deleted_at": None})
    verified = await db.users.count_documents({"identity_verified": True, "deleted_at": None})
    listings_count = await db.listings.count_documents({"status": "approved", "deleted_at": None})
    pending = await db.listings.count_documents({"status": "pending", "deleted_at": None})
    open_disputes = await db.orders.count_documents({"status": "DISPUTED"})
    pending_payouts = await db.payouts.count_documents({"status": {"$ne": "paid"}})

    # daily series (sales count + commission) over period
    series = []
    for d in range(min(period, 30) - 1, -1, -1):
        day = (datetime.now(timezone.utc) - timedelta(days=d)).strftime("%Y-%m-%d")
        day_orders = [o for o in orders if o.get("created_at", "").startswith(day)]
        series.append({"day": day[5:], "sales": len(day_orders),
                       "gmv": sum(o["item_price"] for o in day_orders)})

    # funnel
    total_paid = sum(1 for o in po if paid(o))
    funnel = [
        {"label": "Commandes créées", "value": len(po)},
        {"label": "Paiements réussis", "value": total_paid},
        {"label": "Expédiées", "value": sum(1 for o in po if any(t["status"] == "SHIPPED" for t in o.get("timeline", [])))},
        {"label": "Réception confirmée", "value": sum(1 for o in po if any(t["status"] in ("RECEIPT_CONFIRMED", "RECEIVED_CONFIRMED") for t in o.get("timeline", [])))},
    ]

    return {
        "period": period, "gmv": gmv, "commission": commission, "escrow": escrow,
        "refunds": refunds, "disputed": disputed, "dispute_rate": round(disputed / max(1, len(po)) * 100, 1),
        "users": users_count, "users_new": users_new, "verified": verified,
        "listings": listings_count, "orders": len(po), "completed": completed,
        "pending_moderation": pending, "open_disputes": open_disputes, "pending_payouts": pending_payouts,
        "series": series, "funnel": funnel,
        "open_reports": open_reports, "docs_to_review": docs_to_review, "payment_eligible": eligible,
    }


@api.get("/admin/moderation")
async def admin_moderation(user: dict = Depends(require_moderator)):
    rows = await db.listings.find({"status": "pending", "deleted_at": None}, NO_ID).to_list(200)
    rows.sort(key=lambda l: l.get("created_at", ""))
    return [await listing_out(l) for l in rows]


@api.post("/admin/listings/{lid}/moderate")
async def moderate_listing(lid: str, body: ModerateIn, user: dict = Depends(require_moderator)):
    l = await db.listings.find_one({"listing_id": lid}, NO_ID)
    if not l:
        raise HTTPException(status_code=404, detail="Annonce introuvable")
    status = "approved" if body.decision == "approve" else "rejected"
    await db.listings.update_one({"listing_id": lid},
                                 {"$set": {"status": status, "reject_reason": body.reason}})
    await log_audit(user, f"listing.{body.decision}", "listings", lid,
                    {"status": l["status"]}, {"status": status})
    await compliance.add_history(user, l, f"listing.{body.decision}", body.reason, l["status"], status)
    await notify(l["seller_id"],
                 "Annonce validée" if status == "approved" else "Annonce refusée",
                 f"« {l['title']} » : {'en ligne' if status == 'approved' else (body.reason or 'non conforme')}.",
                 f"/annonce/{lid}" if status == "approved" else "/mes-annonces")
    return {"status": status}


@api.get("/admin/disputes")
async def admin_disputes(user: dict = Depends(require_admin)):
    rows = await db.orders.find({"status": "DISPUTED"}, NO_ID).to_list(200)
    return [await order_out(o) for o in rows]


@api.post("/admin/orders/{oid}/resolve")
async def resolve_dispute(oid: str, body: ResolveIn, user: dict = Depends(require_admin)):
    o = await db.orders.find_one({"order_id": oid}, NO_ID)
    if not o or o["status"] != "DISPUTED":
        raise HTTPException(status_code=404, detail="Litige introuvable")
    if body.decision == "refund":
        await refund_order(o, by="admin")
    else:
        # Seller wins the dispute, but funds can only move after the receipt code is validated.
        await advance(o, "AWAITING_RECEIPT_CONFIRMATION", "admin")
        await notify(o["seller_id"], "Litige résolu en votre faveur",
                     "Le paiement sera éligible dès que le code de réception de l'acheteur sera validé.", f"/commande/{oid}")
        await notify(o["buyer_id"], "Litige clos",
                     "KWABO a tranché en faveur du vendeur. Transmettez votre code de réception.", f"/commande/{oid}")
    await log_audit(user, f"dispute.{body.decision}", "orders", oid)
    return await order_out(await db.orders.find_one({"order_id": oid}, NO_ID))


# ---- Finance & payouts ----
@api.get("/admin/finance")
async def admin_finance(user: dict = Depends(require_finance)):
    led = await db.ledger.find({}, NO_ID).to_list(5000)
    def tot(t):
        return sum(e["amount"] for e in led if e["type"] == t)
    payouts = await db.payouts.find({}, NO_ID).to_list(1000)
    payouts.sort(key=lambda p: p.get("created_at", ""), reverse=True)
    pending = [p for p in payouts if p["status"] != "paid"]
    return {
        "revenue": tot("commission"), "payouts_total": tot("payout"), "refunds_total": tot("refund"),
        "pending_payouts": pending, "all_payouts": payouts[:50],
        "four_eyes_threshold": (await get_settings())["four_eyes_threshold"],
    }


@api.post("/admin/payouts/{pid}/approve")
async def approve_payout(pid: str, user: dict = Depends(require_finance)):
    p = await db.payouts.find_one({"payout_id": pid}, NO_ID)
    if not p or p["status"] == "paid":
        raise HTTPException(status_code=404, detail="Versement introuvable")
    o = await db.orders.find_one({"order_id": p.get("order_id")}, NO_ID) if p.get("order_id") else None
    is_refund = p.get("kind") == "refund"
    if not is_refund:
        # ABSOLUTE RULE: no seller payout without a server-validated receipt confirmation.
        if not o or not o.get("receipt_confirmed_at") or o["status"] not in ("PAYMENT_ELIGIBLE", "ADMIN_APPROVED"):
            raise HTTPException(status_code=400, detail="Réception non confirmée par code : versement bloqué.")
    if user["user_id"] in p.get("approvals", []):
        raise HTTPException(status_code=400, detail="Vous avez déjà validé ce versement.")
    # atomic: one approval per staff member, never on an already paid payout
    res = await db.payouts.update_one({"payout_id": pid, "status": {"$ne": "paid"}, "approvals": {"$ne": user["user_id"]}},
                                      {"$push": {"approvals": user["user_id"]}})
    if res.modified_count != 1:
        raise HTTPException(status_code=409, detail="Versement modifié entre-temps, réessayez.")
    approvals = (await db.payouts.find_one({"payout_id": pid}, NO_ID))["approvals"]
    needed = 2 if p.get("needs_four_eyes") else 1
    new_status = "paid" if len(approvals) >= needed else "approved"
    await db.payouts.update_one({"payout_id": pid}, {"$set": {"status": new_status}})
    await log_audit(user, "payout.approve", "payouts", pid, {"status": p["status"]}, {"status": new_status})
    if not is_refund and new_status == "paid":
        await advance(o, "ADMIN_APPROVED", "system")
        await advance(o, "SELLER_PAID", "system")
        await db.users.update_one({"user_id": o["seller_id"]}, {"$inc": {"completed_sales": 1}})
        await notify(o["seller_id"], "Vous êtes payé !",
                     f"Versement validé : {domain.format_fcfa(p['amount'])}.", f"/commande/{o['order_id']}")
    return {"status": new_status, "approvals": len(approvals), "needed": needed}


@api.get("/me/payouts")
async def my_payouts(user: dict = Depends(get_user)):
    rows = await db.payouts.find({"seller_id": user["user_id"], "kind": {"$ne": "refund"}}, NO_ID).to_list(200)
    rows.sort(key=lambda p: p.get("created_at", ""), reverse=True)
    return rows


# ---- Finance CSV export ----
def _csv_cell(v) -> str:
    s = "" if v is None else str(v)
    if any(c in s for c in [",", '"', "\n"]):
        s = '"' + s.replace('"', '""') + '"'
    return s


@api.get("/admin/finance/export")
async def export_finance(user: dict = Depends(require_finance)):
    payouts = await db.payouts.find({}, NO_ID).to_list(5000)
    payouts.sort(key=lambda p: p.get("created_at", ""))
    led = await db.ledger.find({}, NO_ID).to_list(5000)
    led.sort(key=lambda e: e.get("created_at", ""))
    lines = ["type,id,order_id,beneficiaire,montant_fcfa,methode,statut,date"]
    for p in payouts:
        kind = "remboursement" if p.get("kind") == "refund" else "versement"
        lines.append(",".join(_csv_cell(x) for x in [
            kind, p["payout_id"], p.get("order_id"), p.get("seller_name"),
            p["amount"], p.get("payment_method"), p.get("status"), p.get("created_at"),
        ]))
    for e in led:
        if e["type"] == "commission":
            lines.append(",".join(_csv_cell(x) for x in [
                "commission", e["entry_id"], e.get("order_id"), "KWABO",
                e["amount"], "", "encaissee", e.get("created_at"),
            ]))
    csv = "\n".join(lines)
    await log_audit(user, "finance.export", "payouts", "csv")
    headers = {"Content-Disposition": "attachment; filename=kwabo-finance.csv"}
    return Response(content=csv, media_type="text/csv", headers=headers)


# ---- Member suspension ----
@api.post("/admin/users/{uid}/suspend")
async def suspend_user(uid: str, body: dict, user: dict = Depends(require_admin)):
    target = await db.users.find_one({"user_id": uid, "deleted_at": None}, NO_ID)
    if not target:
        raise HTTPException(status_code=404, detail="Membre introuvable")
    if target.get("role") in ("admin", "super_admin"):
        raise HTTPException(status_code=400, detail="Impossible de suspendre un administrateur.")
    suspended = bool(body.get("suspended"))
    reason = body.get("reason")
    hist_entry = {"action": "suspend" if suspended else "reactivate", "reason": reason,
                  "by": user.get("name"), "at": now_iso()}
    await db.users.update_one({"user_id": uid}, {
        "$set": {"suspended": suspended, "suspend_reason": reason if suspended else None,
                 "suspended_at": now_iso() if suspended else None},
        "$push": {"suspend_history": hist_entry},
    })
    await log_audit(user, "user.suspend" if suspended else "user.reactivate", "users", uid,
                    {"suspended": target.get("suspended", False)}, {"suspended": suspended})
    await notify(uid, "Compte suspendu" if suspended else "Compte réactivé",
                 body.get("reason") or ("Votre compte a été suspendu par KWABO." if suspended else "Votre compte est de nouveau actif."),
                 "/compte")
    return {"suspended": suspended}


# ---- Dispute thread (buyer / seller / KWABO) ----
@api.get("/orders/{oid}/dispute")
async def get_dispute(oid: str, user: dict = Depends(get_user)):
    o = await db.orders.find_one({"order_id": oid}, NO_ID)
    is_staff = user.get("role") in STAFF_ROLES
    if not o or (user["user_id"] not in (o["buyer_id"], o["seller_id"]) and not is_staff):
        raise HTTPException(status_code=404, detail="Litige introuvable")
    msgs = await db.dispute_messages.find({"order_id": oid}, NO_ID).to_list(500)
    msgs.sort(key=lambda m: m.get("created_at", ""))
    role = "buyer" if user["user_id"] == o["buyer_id"] else ("seller" if user["user_id"] == o["seller_id"] else "kwabo")
    return {
        "order": await order_out(o),
        "reason": o.get("dispute_reason"),
        "seller_contested": o.get("seller_contested", False),
        "my_role": role,
        "messages": msgs,
    }


@api.post("/orders/{oid}/dispute/messages")
async def post_dispute_message(oid: str, body: dict, user: dict = Depends(get_user)):
    o = await db.orders.find_one({"order_id": oid}, NO_ID)
    is_staff = user.get("role") in STAFF_ROLES
    if not o or (user["user_id"] not in (o["buyer_id"], o["seller_id"]) and not is_staff):
        raise HTTPException(status_code=404, detail="Litige introuvable")
    role = "buyer" if user["user_id"] == o["buyer_id"] else ("seller" if user["user_id"] == o["seller_id"] else "kwabo")
    text = (body.get("text") or "").strip()
    photo = body.get("photo")
    if not text and not photo:
        raise HTTPException(status_code=400, detail="Message vide.")
    analysis = {}
    if text and role != "kwabo":
        # coordinates are blocked here too, but a chat suspension never prevents a buyer/seller from defending a dispute
        analysis = await security.guard_text(user, text, "dispute", order_id=oid, enforce_suspension=False)
    msg = {
        "message_id": new_id("dmsg"), "order_id": oid, "sender_id": user["user_id"],
        "sender_name": "KWABO" if role == "kwabo" else user.get("name"), "role": role,
        "text": text, "photo": photo, "created_at": now_iso(),
    }
    await db.dispute_messages.insert_one({k: v for k, v in msg.items()})
    if analysis:
        await security.store_review(analysis, msg["message_id"])
    # notify the other parties
    targets = {o["buyer_id"], o["seller_id"]} - {user["user_id"]}
    for t in targets:
        await notify(t, "Litige — nouveau message", (text[:60] or "Photo ajoutée"), f"/litige/{oid}")
    return {k: v for k, v in msg.items() if k != "_id"}


# ---- Users (admin) ----
@api.get("/admin/users")
async def admin_users(q: str = "", user: dict = Depends(require_admin)):
    rows = await db.users.find({"deleted_at": None}, NO_ID).to_list(2000)
    if q:
        ql = q.lower()
        rows = [u for u in rows if any(ql in (u.get(k) or "").lower() for k in ("name", "email", "phone", "user_id"))]
    rows.sort(key=lambda u: u.get("created_at", ""), reverse=True)
    return [public_user(u) for u in rows[:200]]


# ---- Team / roles ----
@api.get("/admin/team")
async def admin_team(user: dict = Depends(require_staff)):
    rows = await db.users.find({"role": {"$in": list(STAFF_ROLES)}, "deleted_at": None}, NO_ID).to_list(100)
    return [public_user(u) for u in rows]


# ---- Catalogue ----
@api.post("/admin/categories")
async def add_category(body: dict, user: dict = Depends(require_admin)):
    slug = body["slug"].strip().lower()
    if await db.categories.find_one({"slug": slug}):
        raise HTTPException(status_code=400, detail="Cette catégorie existe déjà.")
    doc = {"slug": slug, "name": body["name"], "icon": body.get("icon", "tag-outline"), "subs": []}
    await db.categories.insert_one(doc)
    await log_audit(user, "category.create", "categories", slug, None, {"name": body["name"]})
    return {"ok": True}


@api.post("/admin/categories/{slug}/subcategory")
async def add_subcategory(slug: str, body: dict, user: dict = Depends(require_admin)):
    sub_slug = body["slug"].strip().lower()
    cat = await db.categories.find_one({"slug": slug})
    if not cat:
        raise HTTPException(status_code=404, detail="Catégorie introuvable")
    if any(s["slug"] == sub_slug for s in cat.get("subs", [])):
        raise HTTPException(status_code=400, detail="Sous-catégorie déjà présente.")
    await db.categories.update_one({"slug": slug}, {"$push": {"subs": {"slug": sub_slug, "name": body["name"]}}})
    await log_audit(user, "subcategory.create", "categories", f"{slug}/{sub_slug}", None, {"name": body["name"]})
    return {"ok": True}


# ---- Audit ----
@api.get("/admin/audit")
async def admin_audit(table: str = "", user: dict = Depends(require_admin)):
    q = {"table": table} if table else {}
    rows = await db.audit_log.find(q, NO_ID).to_list(200)
    rows.sort(key=lambda a: a.get("created_at", ""), reverse=True)
    return rows[:100]


# ---- Settings ----
@api.get("/admin/settings")
async def read_settings(user: dict = Depends(require_admin)):
    return await get_settings()


@api.patch("/admin/settings")
async def update_settings(body: dict, user: dict = Depends(require_admin)):
    current = await get_settings()
    allowed = {"commission_bps", "collection_bps", "floor_bps", "max_rounds",
               "min_protected", "max_protected", "seller_delay_hours", "protection_hours", "four_eyes_threshold",
               "contact_permission_hours"}
    try:
        upd = {k: int(v) for k, v in body.items() if k in allowed}
    except (ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Les valeurs doivent être des nombres entiers.")
    upd.update({k: str(v).strip()[:300] for k, v in body.items() if k in TEXT_SETTINGS and v is not None})
    if not upd:
        raise HTTPException(status_code=400, detail="Aucun paramètre valide.")
    upd["version"] = current.get("version", 1) + 1
    await db.settings.update_one({"_id": "platform"}, {"$set": upd}, upsert=True)
    await log_audit(user, "settings.update", "settings", "platform",
                    {k: current.get(k) for k in upd}, upd)
    return await get_settings()


# ----------------------------------------------------------- upload
@api.post("/upload")
async def upload(file: UploadFile = File(...), user: dict = Depends(get_user)):
    ctype = (file.content_type or "").lower()
    if ctype not in ("image/jpeg", "image/jpg", "image/png", "image/webp"):
        raise HTTPException(status_code=400, detail="Format non accepté. Utilisez JPEG, PNG ou WebP.")
    data = await file.read()
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image trop lourde (15 Mo maximum).")
    ext = {"image/png": "png", "image/webp": "webp"}.get(ctype, "jpg")
    path = f"{store.APP_NAME}/uploads/{user['user_id']}/{uuid.uuid4().hex}.{ext}"
    await run_in_threadpool(store.put_object, path, data, ctype)
    await db.uploads.insert_one({"path": path, "owner_id": user["user_id"], "created_at": now_iso()})
    return {"path": path, "url": f"/api/files/{path}"}


@api.get("/files/{path:path}")
async def serve_file(path: str):
    rec = await db.uploads.find_one({"path": path})
    if not rec:
        raise HTTPException(status_code=404, detail="Fichier introuvable")
    content, ctype = await run_in_threadpool(store.get_object, path)
    return Response(content=content, media_type=ctype)


@api.get("/")
async def root():
    return {"app": "KWABO", "status": "ok"}


import compliance  # noqa: E402  (registers declaration / documents / receipt / moderation routes on `api`)
import contact_guard  # noqa: E402
import permissions  # noqa: E402  (order-scoped contact sharing permissions)
import security  # noqa: E402  (anti-circumvention guard + admin review)
import legal  # noqa: E402  (legal documents, versions, acceptances)
import access  # noqa: E402  (unique Super Admin, 2FA, staff invitations, revocation)

app.include_router(api)
app.add_middleware(
    CORSMiddleware, allow_credentials=True, allow_origins=["*"],
    allow_methods=["*"], allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    await legal.seed_legal()
    await db.users.create_index("user_id", unique=True)
    await db.users.create_index("email", sparse=True)
    await db.listings.create_index("listing_id", unique=True)
    await db.orders.create_index("order_id", unique=True)
    try:
        await seed_mod.seed_db(db, hash_password)
    except Exception as e:
        logger.error("seed failed: %s", e)
    await access.migrate()
    try:
        store.init_storage()
    except Exception as e:
        logger.error("storage init failed: %s", e)


@app.on_event("shutdown")
async def shutdown():
    client.close()
