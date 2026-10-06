"""Seed data for KWABO: cities, categories, demo sellers, demo listings."""
from datetime import datetime, timezone, timedelta

CITIES = ["Cotonou", "Abomey-Calavi", "Porto-Novo", "Parakou"]

CATEGORIES = [
    {"slug": "telephones", "name": "Téléphones", "icon": "cellphone",
     "subs": [{"slug": "smartphones", "name": "Smartphones"}, {"slug": "tablettes", "name": "Tablettes"}]},
    {"slug": "ordinateurs", "name": "Ordinateurs", "icon": "laptop",
     "subs": [{"slug": "portables", "name": "Ordinateurs portables"}, {"slug": "bureau", "name": "Ordinateurs de bureau"}]},
    {"slug": "electronique", "name": "Électronique", "icon": "television",
     "subs": [{"slug": "tv", "name": "TV et vidéo"}, {"slug": "audio", "name": "Audio"}]},
    {"slug": "electromenager", "name": "Électroménager", "icon": "fridge-outline",
     "subs": [{"slug": "froid", "name": "Réfrigérateurs"}, {"slug": "clim", "name": "Climatisation"}]},
    {"slug": "mode", "name": "Mode", "icon": "tshirt-crew",
     "subs": [{"slug": "femme", "name": "Mode femme"}, {"slug": "homme", "name": "Mode homme"}]},
]

ATTRS = {
    "smartphones": [{"key": "Stockage", "options": ["64 Go", "128 Go", "256 Go", "512 Go"], "required": True},
                    {"key": "Mémoire vive", "options": ["4 Go", "6 Go", "8 Go", "12 Go"], "required": False}],
    "portables": [{"key": "Mémoire vive", "options": ["8 Go", "16 Go", "32 Go"], "required": True},
                  {"key": "Stockage", "options": ["256 Go", "512 Go", "1 To"], "required": True}],
    "femme": [{"key": "Taille", "options": ["S", "M", "L", "XL"], "required": True}],
    "homme": [{"key": "Taille", "options": ["S", "M", "L", "XL"], "required": True}],
}

# Demo sellers (also seeded as real users with password "kwabo1234")
SELLERS = [
    {"user_id": "seed_afi", "name": "Afi D.", "email": "afi@kwabo.bj", "city": "Cotonou",
     "phone_verified": True, "profile_complete": True, "identity_verified": True,
     "completed_sales": 14, "disputes_lost": 0, "rating_average": 4.8, "rating_count": 12,
     "median_response_minutes": 45, "followers": 57, "since": "mars 2026"},
    {"user_id": "seed_koffi", "name": "Koffi D.", "email": "koffi@kwabo.bj", "city": "Abomey-Calavi",
     "phone_verified": True, "profile_complete": True, "identity_verified": True,
     "completed_sales": 9, "disputes_lost": 0, "rating_average": 4.6, "rating_count": 8,
     "median_response_minutes": 120, "followers": 23, "since": "avril 2026"},
    {"user_id": "seed_mariam", "name": "Mariam S.", "email": "mariam@kwabo.bj", "city": "Porto-Novo",
     "phone_verified": True, "profile_complete": False, "identity_verified": False,
     "completed_sales": 0, "disputes_lost": 0, "rating_average": None, "rating_count": 0,
     "median_response_minutes": None, "followers": 3, "since": "septembre 2026"},
]

_IMG = {
    "iphone": "https://images.unsplash.com/photo-1632661674596-df8be070a5c5?w=800&q=80",
    "samsung": "https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?w=800&q=80",
    "laptop": "https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=800&q=80",
    "tv": "https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?w=800&q=80",
    "fridge": "https://images.unsplash.com/photo-1571175443880-49e1d25b2bc5?w=800&q=80",
    "wax": "https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?w=800&q=80",
    "tecno": "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=800&q=80",
    "clim": "https://images.unsplash.com/photo-1631545806609-c2b7f2a91752?w=800&q=80",
    "casque": "https://images.unsplash.com/photo-1583394838336-acd977736f90?w=800&q=80",
}

LISTINGS = [
    {"listing_id": "k7f3a01", "title": "iPhone 13 128 Go bleu", "category": "telephones", "subcategory": "smartphones",
     "brand": "Apple", "model": "iPhone 13", "price": 285000, "original_price": None, "city": "Cotonou", "hood": "Cadjèhoun",
     "condition": "used", "grade": "Très bon état", "note": "Légères traces sur le contour, écran sans rayure. Batterie 89 %.",
     "seller_id": "seed_afi", "delivery_modes": ["hand", "local"], "delivery_fee": 1500,
     "attributes": {"Stockage": "128 Go", "Mémoire vive": "4 Go"},
     "description": "iPhone 13 en très bon état, boîte et câble fournis. Débloqué tous opérateurs.",
     "views": 184, "photos": [_IMG["iphone"]], "days": 0},
    {"listing_id": "b2c9d02", "title": "Samsung Galaxy A54 256 Go", "category": "telephones", "subcategory": "smartphones",
     "brand": "Samsung", "model": "Galaxy A54", "price": 165000, "original_price": 190000, "city": "Cotonou", "hood": "Fidjrossè",
     "condition": "used", "grade": "Comme neuf", "note": "Utilisé trois mois avec coque et protection d'écran.",
     "seller_id": "seed_afi", "delivery_modes": ["hand"], "delivery_fee": 0,
     "attributes": {"Stockage": "256 Go", "Mémoire vive": "8 Go"},
     "description": "Galaxy A54, double SIM, chargeur d'origine. Prix baissé, vente rapide.",
     "views": 96, "photos": [_IMG["samsung"]], "days": 1},
    {"listing_id": "e5a1f03", "title": "HP EliteBook 840 G6 16 Go", "category": "ordinateurs", "subcategory": "portables",
     "brand": "HP", "model": "EliteBook 840 G6", "price": 220000, "original_price": None, "city": "Abomey-Calavi", "hood": "Godomey",
     "condition": "used", "grade": "Bon état", "note": "Batterie environ 4 heures, petite marque sur le capot.",
     "seller_id": "seed_koffi", "delivery_modes": ["hand", "local"], "delivery_fee": 2000,
     "attributes": {"Mémoire vive": "16 Go", "Stockage": "512 Go"},
     "description": "Core i5 8e génération, SSD 512 Go, clavier AZERTY, Windows 11.",
     "views": 71, "photos": [_IMG["laptop"]], "days": 1},
    {"listing_id": "a8d4c04", "title": "Smart TV 43 pouces neuve", "category": "electronique", "subcategory": "tv",
     "brand": "Hisense", "model": "43A4", "price": 175000, "original_price": None, "city": "Abomey-Calavi", "hood": "Calavi Kpota",
     "condition": "new", "grade": None, "note": "", "seller_id": "seed_koffi", "delivery_modes": ["hand", "local"], "delivery_fee": 3000,
     "attributes": {"Taille d'écran": "43 pouces"},
     "description": "Téléviseur Full HD, Smart TV, sous emballage avec facture.",
     "views": 142, "photos": [_IMG["tv"]], "days": 2},
    {"listing_id": "f1b7e05", "title": "Réfrigérateur 2 portes 210 L", "category": "electromenager", "subcategory": "froid",
     "brand": "Nasco", "model": "NAS-210", "price": 130000, "original_price": None, "city": "Cotonou", "hood": "Akpakpa",
     "condition": "used", "grade": "Bon état", "note": "Une rayure sur la porte du bas, joints en bon état.",
     "seller_id": "seed_afi", "delivery_modes": ["hand", "local"], "delivery_fee": 5000,
     "attributes": {"Capacité": "210 L"},
     "description": "Réfrigérateur combiné classe A+, fonctionne parfaitement.",
     "views": 58, "photos": [_IMG["fridge"]], "days": 3},
    {"listing_id": "c3e8a06", "title": "Ensemble pagne wax taille M", "category": "mode", "subcategory": "femme",
     "brand": "", "model": "", "price": 18000, "original_price": None, "city": "Abomey-Calavi", "hood": "Zogbadjè",
     "condition": "used", "grade": "Comme neuf", "note": "Porté une seule fois pour une cérémonie.",
     "seller_id": "seed_koffi", "delivery_modes": ["hand"], "delivery_fee": 0,
     "attributes": {"Taille": "M"},
     "description": "Ensemble jupe et haut en wax, cousu à Cotonou.",
     "views": 33, "photos": [_IMG["wax"]], "days": 4},
    {"listing_id": "d6f2b07", "title": "Tecno Camon 20 Pro 256 Go", "category": "telephones", "subcategory": "smartphones",
     "brand": "Tecno", "model": "Camon 20 Pro", "price": 95000, "original_price": None, "city": "Porto-Novo", "hood": "Ouando",
     "condition": "used", "grade": "Très bon état", "note": "Petite rayure au dos, invisible avec la coque.",
     "seller_id": "seed_mariam", "delivery_modes": ["hand"], "delivery_fee": 0,
     "attributes": {"Stockage": "256 Go", "Mémoire vive": "8 Go"},
     "description": "Téléphone avec chargeur et coque. Facture disponible.",
     "views": 41, "photos": [_IMG["tecno"]], "days": 5},
    {"listing_id": "g9c5d08", "title": "Climatiseur split 1,5 CV", "category": "electromenager", "subcategory": "clim",
     "brand": "LG", "model": "Dual Inverter", "price": 210000, "original_price": 245000, "city": "Cotonou", "hood": "Haie Vive",
     "condition": "used", "grade": "Très bon état", "note": "Entretenu tous les 6 mois, pose non incluse.",
     "seller_id": "seed_afi", "delivery_modes": ["hand", "local"], "delivery_fee": 5000,
     "attributes": {"Puissance": "12 000 BTU"},
     "description": "Climatiseur inverter économique, télécommande fournie.",
     "views": 77, "photos": [_IMG["clim"]], "days": 6},
    {"listing_id": "h4a9e09", "title": "Casque JBL Tune 510BT", "category": "electronique", "subcategory": "audio",
     "brand": "JBL", "model": "Tune 510BT", "price": 25000, "original_price": None, "city": "Parakou", "hood": "",
     "condition": "new", "grade": None, "note": "", "seller_id": "seed_mariam", "delivery_modes": ["hand"], "delivery_fee": 0,
     "attributes": {},
     "description": "Casque Bluetooth neuf, 40 heures d'autonomie.",
     "views": 22, "photos": [_IMG["casque"]], "days": 7},
]


async def seed_db(db, hash_password):
    """Idempotent seeding."""
    now = datetime.now(timezone.utc)
    if await db.cities.count_documents({}) == 0:
        await db.cities.insert_many([{"name": c} for c in CITIES])
    if await db.categories.count_documents({}) == 0:
        await db.categories.insert_many([{**c} for c in CATEGORIES])
    if await db.attributes.count_documents({}) == 0:
        await db.attributes.insert_one({"map": ATTRS})

    for s in SELLERS:
        exists = await db.users.find_one({"user_id": s["user_id"]})
        if not exists:
            await db.users.insert_one({
                "user_id": s["user_id"], "email": s["email"], "name": s["name"],
                "phone": None, "city": s["city"], "avatar": None,
                "password_hash": hash_password("kwabo1234"), "role": "user",
                "auth_provider": "email",
                "phone_verified": s["phone_verified"], "profile_complete": s["profile_complete"],
                "identity_verified": s["identity_verified"],
                "completed_sales": s["completed_sales"], "disputes_lost": s["disputes_lost"],
                "rating_average": s["rating_average"], "rating_count": s["rating_count"],
                "median_response_minutes": s["median_response_minutes"],
                "followers": s["followers"], "since": s["since"],
                "created_at": now.isoformat(), "deleted_at": None,
            })

    for l in LISTINGS:
        exists = await db.listings.find_one({"listing_id": l["listing_id"]})
        if not exists:
            created = now - timedelta(days=l["days"])
            await db.listings.insert_one({
                **{k: v for k, v in l.items() if k != "days"},
                "status": "approved", "quantity": 1, "favs": 0, "sold": False,
                "created_at": created.isoformat(), "deleted_at": None,
            })

    # Admin account
    if not await db.users.find_one({"email": "admin@kwabo.bj"}):
        await db.users.insert_one({
            "user_id": "seed_admin", "email": "admin@kwabo.bj", "name": "Admin KWABO",
            "phone": None, "city": "Cotonou", "avatar": None,
            "password_hash": hash_password("admin1234"), "role": "super_admin", "auth_provider": "email",
            "phone_verified": True, "profile_complete": True, "identity_verified": True,
            "completed_sales": 0, "disputes_lost": 0, "rating_average": None, "rating_count": 0,
            "median_response_minutes": None, "followers": 0, "since": "janvier 2026",
            "created_at": now.isoformat(), "deleted_at": None,
        })
    else:
        # Ensure the admin account is the super administrator (migration from earlier seed)
        await db.users.update_one({"email": "admin@kwabo.bj"}, {"$set": {"role": "super_admin"}})
