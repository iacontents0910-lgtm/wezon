from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os, logging, uuid, random, jwt, bcrypt, httpx
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Any
from datetime import datetime, timezone, timedelta

from seed_data import CATEGORIES, build_products, REVIEWS
from emailer import send_email, order_confirmation_html, shipping_update_html

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGO = "HS256"

app = FastAPI(title="WEZON API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("wezon")


# ---------------- Helpers ----------------
def now_utc():
    return datetime.now(timezone.utc)

def iso(dt):
    return dt.isoformat()

def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def check_pw(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False

def make_jwt(user_id: str) -> str:
    payload = {"user_id": user_id, "exp": now_utc() + timedelta(days=7)}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


async def get_current_user(request: Request, required: bool = True):
    token = None
    auth = request.headers.get("Authorization")
    if auth and auth.startswith("Bearer "):
        token = auth.split(" ", 1)[1]
    if not token:
        token = request.cookies.get("session_token")
    if not token:
        if required:
            raise HTTPException(status_code=401, detail="Non authentifié")
        return None
    # Try JWT first
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
        user = await db.users.find_one({"user_id": payload["user_id"]}, {"_id": 0})
        if user:
            return user
    except Exception:
        pass
    # Try Google session token
    sess = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if sess:
        exp = sess["expires_at"]
        if isinstance(exp, str):
            exp = datetime.fromisoformat(exp)
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp >= now_utc():
            user = await db.users.find_one({"user_id": sess["user_id"]}, {"_id": 0})
            if user:
                return user
    if required:
        raise HTTPException(status_code=401, detail="Session invalide")
    return None


async def require_user(request: Request):
    return await get_current_user(request, required=True)

async def optional_user(request: Request):
    return await get_current_user(request, required=False)

async def require_admin(request: Request):
    user = await get_current_user(request, required=True)
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Accès réservé à l'administrateur")
    return user


def public_user(u: dict):
    return {k: u.get(k) for k in ("user_id", "email", "name", "picture", "role", "points", "created_at")}


# ---------------- Models ----------------
class RegisterIn(BaseModel):
    name: str
    email: EmailStr
    password: str

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class SessionIn(BaseModel):
    session_id: str

class ReviewIn(BaseModel):
    author: str
    rating: int
    comment: str
    photo: Optional[str] = None

class OrderItemIn(BaseModel):
    product_id: str
    name: str
    price: float
    qty: int
    variant: Optional[str] = None
    image: Optional[str] = None

class AddressIn(BaseModel):
    first_name: str
    last_name: str
    email: EmailStr
    phone: Optional[str] = ""
    address: str
    city: str
    zip: str
    country: str

class OrderIn(BaseModel):
    items: List[OrderItemIn]
    address: AddressIn
    shipping_method: str = "standard"
    shipping_cost: float = 0.0
    subtotal: float
    total: float
    promo: Optional[str] = None

class StatusIn(BaseModel):
    status: str

class ContactIn(BaseModel):
    name: str
    email: EmailStr
    subject: Optional[str] = ""
    message: str

class ProductIn(BaseModel):
    name: str
    category: str
    brand: str = "Wezon"
    price: float
    old_price: Optional[float] = None
    images: List[str] = []
    video: Optional[str] = None
    description: str = ""
    composition: str = ""
    size_guide: str = ""
    shipping_info: str = ""
    variants: Optional[Any] = None
    stock: int = 0
    featured: bool = False
    upsells: List[str] = []
    custom_upsells: List[dict] = []

class BundleIn(BaseModel):
    name: str
    description: str = ""
    image: Optional[str] = None
    images: List[str] = []
    product_slugs: List[str] = []
    discount_pct: float = 15.0
    custom_price: Optional[float] = None
    stock: int = 0
    colors: List[dict] = []
    active: bool = True

class ImportIn(BaseModel):
    url: str


# ---------------- Badges ----------------
def compute_badges(p: dict):
    badges = []
    if p.get("days_ago", 999) < 30:
        badges.append("Nouveau")
    if p.get("sold", 0) > 300:
        badges.append("Bestseller")
    if 0 < p.get("stock", 0) < 5:
        badges.append("Bientôt épuisé")
    if p.get("old_price"):
        pct = round((1 - p["price"] / p["old_price"]) * 100)
        badges.append(f"-{pct}%")
    return badges

def enrich(p: dict):
    p.pop("_id", None)
    p["badges"] = compute_badges(p)
    return p


# ---------------- Auth routes ----------------
@api.post("/auth/register")
async def register(body: RegisterIn):
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Un compte existe déjà avec cet e-mail")
    uid = f"user_{uuid.uuid4().hex[:12]}"
    doc = {
        "user_id": uid, "email": body.email.lower(), "name": body.name,
        "password": hash_pw(body.password), "picture": None, "role": "customer",
        "points": 0, "created_at": iso(now_utc()),
    }
    await db.users.insert_one(doc)
    token = make_jwt(uid)
    return {"token": token, "user": public_user(doc)}

@api.post("/auth/login")
async def login(body: LoginIn):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or not user.get("password") or not check_pw(body.password, user["password"]):
        raise HTTPException(status_code=401, detail="E-mail ou mot de passe incorrect")
    token = make_jwt(user["user_id"])
    return {"token": token, "user": public_user(user)}

# REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
@api.post("/auth/session")
async def google_session(body: SessionIn, response: Response):
    async with httpx.AsyncClient() as hc:
        r = await hc.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": body.session_id},
        )
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Session Google invalide")
    data = r.json()
    email = data["email"].lower()
    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user:
        uid = f"user_{uuid.uuid4().hex[:12]}"
        user = {
            "user_id": uid, "email": email, "name": data.get("name", "Client"),
            "picture": data.get("picture"), "role": "customer", "points": 0,
            "created_at": iso(now_utc()),
        }
        await db.users.insert_one(dict(user))
    else:
        await db.users.update_one({"email": email}, {"$set": {"picture": data.get("picture")}})
    session_token = data["session_token"]
    await db.user_sessions.insert_one({
        "user_id": user["user_id"], "session_token": session_token,
        "expires_at": iso(now_utc() + timedelta(days=7)), "created_at": iso(now_utc()),
    })
    response.set_cookie("session_token", session_token, httponly=True, secure=True,
                        samesite="none", path="/", max_age=7 * 24 * 3600)
    return {"token": session_token, "user": public_user(user)}

@api.get("/auth/me")
async def me(user=Depends(require_user)):
    return public_user(user)

@api.post("/auth/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get("session_token")
    if token:
        await db.user_sessions.delete_many({"session_token": token})
    response.delete_cookie("session_token", path="/")
    return {"ok": True}


# ---------------- Catalog ----------------
@api.get("/categories")
async def categories():
    out = []
    for c in CATEGORIES:
        count = await db.products.count_documents({"category": c["slug"]})
        out.append({**c, "count": count})
    return out

@api.get("/filters")
async def filters():
    prods = await db.products.find({}, {"_id": 0}).to_list(1000)
    brands = sorted({p["brand"] for p in prods})
    colors, sizes = set(), set()
    prices = [p["price"] for p in prods] or [0]
    for p in prods:
        for opt in (p.get("variants") or {}).get("options", []):
            for v in opt["values"]:
                if opt["type"] == "color":
                    colors.add(v["label"])
                else:
                    sizes.add(v["label"])
    return {"brands": brands, "colors": sorted(colors), "sizes": sorted(sizes),
            "min_price": min(prices), "max_price": max(prices)}

@api.get("/products")
async def list_products(category: Optional[str] = None, search: Optional[str] = None,
                        color: Optional[str] = None, size: Optional[str] = None,
                        brand: Optional[str] = None, min_price: Optional[float] = None,
                        max_price: Optional[float] = None, availability: Optional[str] = None,
                        sort: Optional[str] = "featured", featured: Optional[bool] = None):
    q = {}
    if category:
        q["category"] = category
    if brand:
        q["brand"] = brand
    if search:
        q["name"] = {"$regex": search, "$options": "i"}
    if featured is not None:
        q["featured"] = featured
    if min_price is not None or max_price is not None:
        pr = {}
        if min_price is not None:
            pr["$gte"] = min_price
        if max_price is not None:
            pr["$lte"] = max_price
        q["price"] = pr
    prods = await db.products.find(q, {"_id": 0}).to_list(1000)
    # facet filters that require variant inspection
    def has_color(p):
        for opt in (p.get("variants") or {}).get("options", []):
            if opt["type"] == "color" and any(v["label"] == color for v in opt["values"]):
                return True
        return False
    def has_size(p):
        for opt in (p.get("variants") or {}).get("options", []):
            if opt["type"] != "color" and any(v["label"] == size for v in opt["values"]):
                return True
        return False
    if color:
        prods = [p for p in prods if has_color(p)]
    if size:
        prods = [p for p in prods if has_size(p)]
    if availability == "instock":
        prods = [p for p in prods if p.get("stock", 0) > 0]
    if sort == "price_asc":
        prods.sort(key=lambda p: p["price"])
    elif sort == "price_desc":
        prods.sort(key=lambda p: -p["price"])
    elif sort == "new":
        prods.sort(key=lambda p: p.get("days_ago", 999))
    elif sort == "rating":
        prods.sort(key=lambda p: -p.get("rating", 0))
    else:
        prods.sort(key=lambda p: (not p.get("featured"), -p.get("sold", 0)))
    return [enrich(p) for p in prods]

@api.get("/products/{slug}")
async def get_product(slug: str):
    p = await db.products.find_one({"slug": slug}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Produit introuvable")
    enrich(p)
    related = await db.products.find(
        {"category": p["category"], "slug": {"$ne": slug}}, {"_id": 0}).to_list(8)
    p["related"] = [enrich(r) for r in related[:6]]
    comp = await db.products.find(
        {"category": {"$ne": p["category"]}}, {"_id": 0}).to_list(4)
    p["complementary"] = [enrich(c) for c in comp[:4]]
    # upsells (admin-defined); fallback to complementary
    up_slugs = p.get("upsells") or []
    if up_slugs:
        ups = await db.products.find({"slug": {"$in": up_slugs}}, {"_id": 0}).to_list(20)
        p["upsell_products"] = [enrich(u) for u in ups]
    else:
        p["upsell_products"] = p["complementary"]
    p["custom_upsells"] = p.get("custom_upsells", [])
    reviews = await db.reviews.find({"product_slug": slug}, {"_id": 0}).sort("created_at", -1).to_list(100)
    p["reviews"] = reviews
    return p

@api.get("/products/{slug}/reviews")
async def get_reviews(slug: str):
    return await db.reviews.find({"product_slug": slug}, {"_id": 0}).sort("created_at", -1).to_list(200)

@api.post("/products/{slug}/reviews")
async def add_review(slug: str, body: ReviewIn):
    doc = {"id": str(uuid.uuid4()), "product_slug": slug, "author": body.author,
           "rating": max(1, min(5, body.rating)), "comment": body.comment,
           "photo": body.photo, "created_at": iso(now_utc())}
    await db.reviews.insert_one(dict(doc))
    doc.pop("_id", None)
    # recompute rating
    revs = await db.reviews.find({"product_slug": slug}, {"_id": 0}).to_list(500)
    avg = round(sum(r["rating"] for r in revs) / len(revs), 1)
    await db.products.update_one({"slug": slug}, {"$set": {"rating": avg, "reviews_count": len(revs)}})
    return doc


# ---------------- Wishlist ----------------
@api.get("/wishlist")
async def get_wishlist(user=Depends(require_user)):
    ids = user.get("wishlist", [])
    prods = await db.products.find({"slug": {"$in": ids}}, {"_id": 0}).to_list(200)
    return [enrich(p) for p in prods]

@api.post("/wishlist/toggle")
async def toggle_wishlist(body: dict, user=Depends(require_user)):
    slug = body.get("slug")
    wl = set(user.get("wishlist", []))
    if slug in wl:
        wl.discard(slug)
        added = False
    else:
        wl.add(slug)
        added = True
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"wishlist": list(wl)}})
    return {"wishlist": list(wl), "added": added}


# ---------------- Orders ----------------
def gen_order_number():
    return "WZ-" + "".join(random.choices("0123456789", k=6))

@api.post("/orders")
async def create_order(body: OrderIn, request: Request):
    user = await optional_user(request)
    num = gen_order_number()
    doc = {
        "id": str(uuid.uuid4()), "order_number": num,
        "user_id": user["user_id"] if user else None,
        "items": [i.model_dump() for i in body.items],
        "address": body.address.model_dump(),
        "shipping_method": body.shipping_method, "shipping_cost": body.shipping_cost,
        "subtotal": body.subtotal, "total": body.total, "promo": body.promo,
        "status": "en préparation", "created_at": iso(now_utc()),
        "timeline": [{"status": "en préparation", "at": iso(now_utc())}],
    }
    await db.orders.insert_one(dict(doc))
    doc.pop("_id", None)
    if user:
        pts = int(body.total)
        await db.users.update_one({"user_id": user["user_id"]}, {"$inc": {"points": pts}})
    # Send order confirmation email (non-blocking, non-fatal)
    try:
        if doc["address"].get("email"):
            await send_email(to=doc["address"]["email"],
                             subject=f"Votre commande WEZON #{num} est confirmée",
                             html=order_confirmation_html(doc))
    except Exception as e:
        logger.error(f"Order email failed: {e}")
    return doc

@api.get("/orders/mine")
async def my_orders(user=Depends(require_user)):
    return await db.orders.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)

@api.get("/orders/track/{order_number}")
async def track_order(order_number: str):
    o = await db.orders.find_one({"order_number": order_number}, {"_id": 0})
    if not o:
        raise HTTPException(status_code=404, detail="Commande introuvable")
    return o


# ---------------- Contact ----------------
@api.post("/contact")
async def contact(body: ContactIn):
    doc = {"id": str(uuid.uuid4()), **body.model_dump(), "created_at": iso(now_utc())}
    await db.contacts.insert_one(dict(doc))
    return {"ok": True}


# ---------------- Admin: products ----------------
def slugify(name):
    import re
    s = name.lower()
    for a, b in [("é", "e"), ("è", "e"), ("ê", "e"), ("à", "a"), ("&", "et"), ("'", " ")]:
        s = s.replace(a, b)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s

@api.get("/admin/products")
async def admin_products(admin=Depends(require_admin)):
    prods = await db.products.find({}, {"_id": 0}).to_list(1000)
    return [enrich(p) for p in prods]

@api.post("/admin/products")
async def admin_create(body: ProductIn, admin=Depends(require_admin)):
    slug = slugify(body.name)
    if await db.products.find_one({"slug": slug}):
        slug = f"{slug}-{uuid.uuid4().hex[:4]}"
    doc = {**body.model_dump(), "slug": slug, "currency": "EUR", "rating": 5.0,
           "reviews_count": 0, "sold": 0, "days_ago": 0, "complementary": []}
    if not doc.get("variants"):
        doc["variants"] = {"options": [], "combinations": []}
    if not doc.get("images"):
        doc["images"] = ["https://images.unsplash.com/photo-1620916297397-a4a5402a3c6c?q=85&w=900"]
    await db.products.insert_one(dict(doc))
    return enrich(doc)

@api.put("/admin/products/{slug}")
async def admin_update(slug: str, body: ProductIn, admin=Depends(require_admin)):
    upd = body.model_dump()
    await db.products.update_one({"slug": slug}, {"$set": upd})
    p = await db.products.find_one({"slug": slug}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Introuvable")
    return enrich(p)

@api.delete("/admin/products/{slug}")
async def admin_delete(slug: str, admin=Depends(require_admin)):
    await db.products.delete_one({"slug": slug})
    return {"ok": True}


# ---------------- Admin: orders ----------------
@api.get("/admin/orders")
async def admin_orders(admin=Depends(require_admin)):
    return await db.orders.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)

@api.put("/admin/orders/{order_id}/status")
async def admin_order_status(order_id: str, body: StatusIn, admin=Depends(require_admin)):
    o = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not o:
        raise HTTPException(status_code=404, detail="Introuvable")
    timeline = o.get("timeline", [])
    timeline.append({"status": body.status, "at": iso(now_utc())})
    await db.orders.update_one({"id": order_id}, {"$set": {"status": body.status, "timeline": timeline}})
    o["status"] = body.status
    o["timeline"] = timeline
    try:
        if o["address"].get("email"):
            await send_email(to=o["address"]["email"],
                             subject=f"Mise à jour de votre commande WEZON #{o['order_number']}",
                             html=shipping_update_html(o))
    except Exception as e:
        logger.error(f"Status email failed: {e}")
    return o


# ---------------- Admin: DSers / AliExpress import (demo) ----------------
@api.post("/admin/import/preview")
async def import_preview(body: ImportIn, admin=Depends(require_admin)):
    """Demo DSers import: simule la récupération d'un produit AliExpress via DSers."""
    seed = abs(hash(body.url)) % 1000
    cat = ["beaute", "mode", "maison", "tech", "sport", "enfant"][seed % 6]
    from seed_data import IMG, build_variants
    imgs = IMG[cat]
    base = round(9.9 + (seed % 50), 2)
    name = f"Produit AliExpress #{seed}"
    return {
        "source": "AliExpress via DSers (démo)",
        "source_url": body.url,
        "name": name, "category": cat, "brand": "AliExpress Supplier",
        "price": round(base * 2.4, 2), "cost": base, "old_price": round(base * 3.1, 2),
        "images": imgs, "description": "Produit importé automatiquement depuis AliExpress via DSers. Marge appliquée automatiquement (x2.4).",
        "variants": build_variants(cat, round(base * 2.4, 2), imgs),
        "stock": 50 + seed % 200,
    }

@api.post("/admin/import/confirm")
async def import_confirm(body: dict, admin=Depends(require_admin)):
    slug = slugify(body.get("name", "produit-importe"))
    if await db.products.find_one({"slug": slug}):
        slug = f"{slug}-{uuid.uuid4().hex[:4]}"
    doc = {
        "slug": slug, "name": body.get("name"), "category": body.get("category", "tech"),
        "brand": body.get("brand", "Import"), "price": body.get("price", 0),
        "old_price": body.get("old_price"), "currency": "EUR",
        "images": body.get("images", []), "video": None,
        "description": body.get("description", ""), "composition": "", "size_guide": "",
        "shipping_info": "Expédition depuis l'entrepôt partenaire — 8 à 15 jours.",
        "variants": body.get("variants", {"options": [], "combinations": []}),
        "stock": body.get("stock", 0), "rating": 5.0, "reviews_count": 0,
        "sold": 0, "days_ago": 0, "featured": False, "complementary": [],
        "imported_from": body.get("source_url"),
    }
    await db.products.insert_one(dict(doc))
    return enrich(doc)


# ---------------- Bundles / Packs ----------------
async def build_bundle(b):
    b.pop("_id", None)
    prods = await db.products.find({"slug": {"$in": b.get("product_slugs", [])}}, {"_id": 0}).to_list(20)
    prods = [enrich(p) for p in prods]
    b["products"] = prods
    full = sum(p["price"] for p in prods)
    b["full_price"] = round(full, 2)
    if b.get("custom_price") is not None:
        b["price"] = round(float(b["custom_price"]), 2)
    else:
        b["price"] = round(full * (1 - b.get("discount_pct", 0) / 100), 2)
    b["saving"] = round(max(0, full - b["price"]), 2)
    b.setdefault("images", [])
    b.setdefault("colors", [])
    b.setdefault("stock", 0)
    # cover image: custom uploaded image first, else first product image
    if b.get("images"):
        b["image"] = b["images"][0]
    elif not b.get("image") and prods:
        b["image"] = prods[0]["images"][0]
    # aggregated reviews + rating from the bundle's products
    slugs = b.get("product_slugs", [])
    reviews = await db.reviews.find({"product_slug": {"$in": slugs}}, {"_id": 0}).sort("created_at", -1).to_list(60)
    b["reviews"] = reviews
    b["rating"] = round(sum(r["rating"] for r in reviews) / len(reviews), 1) if reviews else 5.0
    b["reviews_count"] = len(reviews)
    return b

@api.get("/bundles")
async def list_bundles():
    bundles = await db.bundles.find({"active": True}, {"_id": 0}).to_list(100)
    return [await build_bundle(b) for b in bundles]

@api.get("/bundles/{slug}")
async def get_bundle(slug: str):
    b = await db.bundles.find_one({"slug": slug}, {"_id": 0})
    if not b:
        raise HTTPException(status_code=404, detail="Pack introuvable")
    return await build_bundle(b)

@api.get("/admin/bundles")
async def admin_bundles(admin=Depends(require_admin)):
    bundles = await db.bundles.find({}, {"_id": 0}).to_list(100)
    return [await build_bundle(b) for b in bundles]

@api.post("/admin/bundles")
async def admin_bundle_create(body: BundleIn, admin=Depends(require_admin)):
    slug = slugify(body.name)
    if await db.bundles.find_one({"slug": slug}):
        slug = f"{slug}-{uuid.uuid4().hex[:4]}"
    doc = {**body.model_dump(), "id": str(uuid.uuid4()), "slug": slug}
    if not doc.get("image") and doc.get("product_slugs"):
        p = await db.products.find_one({"slug": doc["product_slugs"][0]}, {"_id": 0})
        if p:
            doc["image"] = p["images"][0]
    await db.bundles.insert_one(dict(doc))
    return await build_bundle(doc)

@api.put("/admin/bundles/{slug}")
async def admin_bundle_update(slug: str, body: BundleIn, admin=Depends(require_admin)):
    await db.bundles.update_one({"slug": slug}, {"$set": body.model_dump()})
    b = await db.bundles.find_one({"slug": slug}, {"_id": 0})
    if not b:
        raise HTTPException(status_code=404, detail="Introuvable")
    return await build_bundle(b)

@api.delete("/admin/bundles/{slug}")
async def admin_bundle_delete(slug: str, admin=Depends(require_admin)):
    await db.bundles.delete_one({"slug": slug})
    return {"ok": True}
@api.get("/admin/analytics")
async def analytics(from_date: Optional[str] = None, to_date: Optional[str] = None, admin=Depends(require_admin)):
    s = await db.settings.find_one({"key": "analytics"}, {"_id": 0})
    reset = bool(s and s.get("reset"))
    today = now_utc().date()

    def parse(d, fallback):
        try:
            return datetime.fromisoformat(d).date()
        except Exception:
            return fallback
    end = parse(to_date, today) if to_date else today
    start = parse(from_date, end - timedelta(days=13)) if from_date else end - timedelta(days=13)
    if start > end:
        start, end = end, start
    ndays = min((end - start).days, 90)
    dates = [(start + timedelta(days=i)).isoformat() for i in range(ndays + 1)]

    orders = await db.orders.find({}, {"_id": 0}).to_list(5000)
    products = await db.products.find({}, {"_id": 0}).to_list(1000)
    rng_orders = [o for o in orders if start.isoformat() <= o["created_at"][:10] <= end.isoformat()]

    days = []
    for di in dates:
        rev = sum(o["total"] for o in orders if o["created_at"][:10] == di)
        cnt = sum(1 for o in orders if o["created_at"][:10] == di)
        if not reset:
            base = 300 + (hash(di) % 900)
            rev += base; cnt += base // 120
        days.append({"date": di[5:], "revenue": round(rev, 2), "orders": cnt})

    traffic = []
    for di in dates:
        v = 0 if reset else 800 + (hash("t" + di) % 2200)
        conv = 0 if reset else round(2 + (hash("c" + di) % 40) / 10, 1)
        traffic.append({"date": di[5:], "visits": v, "unique": int(v * 0.72), "conversion": conv})

    total_revenue = sum(d["revenue"] for d in days)
    total_orders = sum(d["orders"] for d in days)
    aov = round(total_revenue / total_orders, 2) if total_orders else 0
    total_visits = sum(t["visits"] for t in traffic)
    conv_rate = round((total_orders / total_visits) * 100, 2) if total_visits else 0

    by_cat = {}
    for o in rng_orders:
        for it in o["items"]:
            p = next((x for x in products if x["slug"] == it["product_id"] or x["name"] == it["name"]), None)
            cat = p["category"] if p else "autre"
            by_cat[cat] = by_cat.get(cat, 0) + it["price"] * it["qty"]
    cat_data = [{"category": k, "revenue": round(v, 2)} for k, v in by_cat.items()]
    if not cat_data and not reset:
        cat_data = [{"category": c["slug"], "revenue": 1200 + (hash(c["slug"]) % 4000)} for c in CATEGORIES]

    top = sorted(products, key=lambda p: -p.get("sold", 0))[:6]
    top_data = [{"name": p["name"], "sold": p.get("sold", 0), "revenue": round(p.get("sold", 0) * p["price"], 2),
                 "image": (p["images"][0] if p.get("images") else ""), "stock": p["stock"]} for p in top]

    sources = [
        {"name": "Recherche organique", "value": 42}, {"name": "Réseaux sociaux", "value": 28},
        {"name": "Direct", "value": 16}, {"name": "Publicité", "value": 10}, {"name": "Email", "value": 4},
    ]
    low_stock = [{"name": p["name"], "stock": p["stock"]} for p in products if p["stock"] < 20][:8]

    return {
        "kpis": {
            "revenue": round(total_revenue, 2), "orders": total_orders,
            "aov": aov, "visits": total_visits, "conversion": conv_rate,
            "customers": await db.users.count_documents({"role": "customer"}),
            "products": len(products),
        },
        "sales_series": days, "traffic_series": traffic, "category_sales": cat_data,
        "top_products": top_data, "traffic_sources": sources, "low_stock": low_stock,
        "range": {"from": start.isoformat(), "to": end.isoformat()}, "reset": reset,
    }

@api.post("/admin/analytics/reset")
async def analytics_reset(admin=Depends(require_admin)):
    await db.orders.delete_many({})
    await db.products.update_many({}, {"$set": {"sold": 0}})
    await db.settings.update_one({"key": "analytics"},
                                 {"$set": {"reset": True, "reset_at": iso(now_utc())}}, upsert=True)
    return {"ok": True}


@api.get("/")
async def root():
    return {"message": "WEZON API", "status": "ok"}


app.include_router(api)
app.add_middleware(
    CORSMiddleware, allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"], allow_headers=["*"],
)


@app.on_event("startup")
async def seed():
    # Seed admin
    admin_email = os.environ["ADMIN_EMAIL"].lower()
    if not await db.users.find_one({"email": admin_email}):
        await db.users.insert_one({
            "user_id": f"user_{uuid.uuid4().hex[:12]}", "email": admin_email,
            "name": "Administrateur Wezon", "password": hash_pw(os.environ["ADMIN_PASSWORD"]),
            "picture": None, "role": "admin", "points": 0, "created_at": iso(now_utc()),
        })
        logger.info("Admin seeded")
    # Seed products
    if await db.products.count_documents({}) == 0:
        prods = build_products()
        await db.products.insert_many([dict(p) for p in prods])
        # link complementary
        for p in prods:
            others = [x["slug"] for x in prods if x["category"] != p["category"]][:3]
            await db.products.update_one({"slug": p["slug"]}, {"$set": {"complementary": others}})
        # seed reviews
        for p in prods[:14]:
            for i, (author, rating, comment, hasphoto) in enumerate(REVIEWS):
                await db.reviews.insert_one({
                    "id": str(uuid.uuid4()), "product_slug": p["slug"], "author": author,
                    "rating": rating, "comment": comment,
                    "photo": p["images"][i % len(p["images"])] if hasphoto else None,
                    "created_at": iso(now_utc() - timedelta(days=i * 3)),
                })
        logger.info("Products + reviews seeded")
    # Seed sample orders for analytics
    if await db.orders.count_documents({}) == 0:
        prods = await db.products.find({}, {"_id": 0}).to_list(1000)
        names = ["Camille Rousseau", "Théo Marchand", "Inès Bianchi", "Lucas Fontaine",
                 "Nora Haddad", "Élise Dupont", "Karim Benali", "Manon Girard"]
        cities = ["Paris", "Lyon", "Bruxelles", "Genève", "Marseille", "Lille", "Bordeaux", "Nice"]
        statuses = ["en préparation", "expédiée", "livrée"]
        for i in range(12):
            p1 = random.choice(prods)
            qty = random.randint(1, 3)
            subtotal = round(p1["price"] * qty, 2)
            fn, ln = names[i % len(names)].split(" ")
            st = statuses[i % 3]
            await db.orders.insert_one({
                "id": str(uuid.uuid4()), "order_number": gen_order_number(), "user_id": None,
                "items": [{"product_id": p1["slug"], "name": p1["name"], "price": p1["price"],
                           "qty": qty, "variant": "Or / M", "image": p1["images"][0]}],
                "address": {"first_name": fn, "last_name": ln,
                            "email": f"{fn.lower()}.{ln.lower()}@example.com", "phone": "+33 6 12 34 56 78",
                            "address": f"{10 + i} rue des Lilas", "city": cities[i % len(cities)],
                            "zip": f"7500{i % 10}", "country": "France"},
                "shipping_method": "standard", "shipping_cost": 0.0,
                "subtotal": subtotal, "total": subtotal, "promo": None, "status": st,
                "created_at": iso(now_utc() - timedelta(days=i)),
                "timeline": [{"status": "en préparation", "at": iso(now_utc() - timedelta(days=i))}],
            })
        logger.info("Sample orders seeded")
    # Seed bundles / packs
    if await db.bundles.count_documents({}) == 0:
        prods = await db.products.find({}, {"_id": 0}).to_list(1000)
        by_cat = {}
        for p in prods:
            by_cat.setdefault(p["category"], []).append(p["slug"])
        packs = [
            ("Pack Rituel Beauté", "Le trio soin visage signé Wezon pour une routine complète.", by_cat.get("beaute", [])[:3], 20),
            ("Pack Maison Cosy", "Ambiance chaleureuse : déco et senteurs réunies.", by_cat.get("maison", [])[:3], 18),
            ("Pack Tech Essentiel", "Les indispensables connectés au meilleur prix.", by_cat.get("tech", [])[:3], 15),
        ]
        for name, desc, slugs, disc in packs:
            if len(slugs) < 2:
                continue
            first = await db.products.find_one({"slug": slugs[0]}, {"_id": 0})
            await db.bundles.insert_one({
                "id": str(uuid.uuid4()), "slug": slugify(name), "name": name,
                "description": desc, "image": first["images"][0] if first else None,
                "product_slugs": slugs, "discount_pct": disc, "active": True,
            })
        logger.info("Bundles seeded")


@app.on_event("shutdown")
async def shutdown():
    client.close()
