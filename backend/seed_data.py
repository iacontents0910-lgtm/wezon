"""Seed catalogue for WEZON — demo products across 6 niches with JSON variants."""

CATEGORIES = [
    {"slug": "beaute", "name": "Beauté & Bien-être", "desc": "Soins, rituels, cosmétique", "tint": "#96233a"},
    {"slug": "mode", "name": "Mode & Accessoires", "desc": "Prêt-à-porter, sacs, bijoux", "tint": "#c9a24b"},
    {"slug": "maison", "name": "Maison & Déco", "desc": "Art de vivre, décoration", "tint": "#6e7d5e"},
    {"slug": "tech", "name": "Tech & Gadgets", "desc": "Innovation connectée", "tint": "#3f6a7a"},
    {"slug": "sport", "name": "Sport & Outdoor", "desc": "Performance & plein air", "tint": "#a5502a"},
    {"slug": "enfant", "name": "Enfant & Bébé", "desc": "Douceur et éveil", "tint": "#7a6a96"},
]

IMG = {
    "beaute": [
        "https://images.unsplash.com/photo-1679394270597-e90694d70350?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1613803745799-ba6c10aace85?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1620916297397-a4a5402a3c6c?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1748543668687-624e058c367c?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
    ],
    "mode": [
        "https://images.unsplash.com/photo-1559563458-527698bf5295?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1705909237050-7a7625b47fac?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1492707892479-7bc8d5a4ee93?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1591348278863-a8fb3887e2aa?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
    ],
    "maison": [
        "https://images.unsplash.com/photo-1774364830979-b32229a0d827?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1759936236914-e8b1ac061030?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1774364830927-70912b28ca52?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1774499646476-9cb0ddd030ab?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
    ],
    "tech": [
        "https://images.unsplash.com/photo-1498049794561-7780e7231661?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1519335553051-96f1218cd5fa?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1580807915738-b08f92978715?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1515940279136-2f419eea8051?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
    ],
    "sport": [
        "https://images.unsplash.com/photo-1607962815971-449d73b02eb8?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1607962252830-5d8891933517?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1681438953951-2f5da1eabfc8?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1667579775110-670ae8a64100?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
    ],
    "enfant": [
        "https://images.unsplash.com/photo-1695469560264-6d5a53ded730?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1696527014341-a874bd839540?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1622473541183-ddae2b015b9d?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
        "https://images.unsplash.com/photo-1662191368300-8e7374ad2644?crop=entropy&cs=srgb&fm=jpg&q=85&w=900",
    ],
}

COLORS = [
    {"label": "Or", "hex": "#c9a24b"},
    {"label": "Bordeaux", "hex": "#6e1423"},
    {"label": "Noir", "hex": "#1c191e"},
    {"label": "Ivoire", "hex": "#e8e0d0"},
]

def build_variants(category, base_price, images):
    """Return Shopify-like variant JSON: options + combinations."""
    if category == "beaute":
        sizes = ["30ml", "50ml", "100ml"]
    elif category in ("mode", "sport", "enfant"):
        sizes = ["S", "M", "L"]
    else:
        sizes = ["Standard", "XL"]
    colors = COLORS[:3]
    combos = []
    for ci, c in enumerate(colors):
        for si, s in enumerate(sizes):
            combos.append({
                "sku": f"{category[:2].upper()}-{ci}{si}",
                "color": c["label"],
                "size": s,
                "price": round(base_price + si * 5.0, 2),
                "stock": [3, 12, 40, 0][(ci + si) % 4] if (ci + si) % 5 != 0 else 2,
                "image": images[ci % len(images)],
            })
    return {
        "options": [
            {"name": "Couleur", "type": "color", "values": colors},
            {"name": "Taille", "type": "size", "values": [{"label": s} for s in sizes]},
        ],
        "combinations": combos,
    }


# name, category, price, old_price, brand, days_ago, sold
_RAW = [
    ("Sérum Rituel Doré", "beaute", 34.90, 44.90, "Wezon Paris", 12, 420),
    ("Coffret Rituel Visage", "beaute", 39.90, 46.90, "Wezon Paris", 40, 180),
    ("Brume Éclat Eau de Rose", "beaute", 18.90, None, "Aurélia", 8, 95),
    ("Baume Lèvres Miel & Or", "beaute", 14.90, 19.90, "Aurélia", 60, 260),
    ("Sac Bandoulière Terracotta", "mode", 59.90, 79.90, "Maison Lys", 25, 510),
    ("Pochette Satin Dorée", "mode", 21.90, None, "Maison Lys", 5, 60),
    ("Foulard Soie Impériale", "mode", 29.90, 39.90, "Étoffe", 90, 140),
    ("Ceinture Cuir Signature", "mode", 34.90, None, "Étoffe", 20, 75),
    ("Bougie Ambre & Santal", "maison", 24.90, None, "Lueur", 15, 320),
    ("Vase Céramique Lune", "maison", 32.90, 42.90, "Lueur", 70, 110),
    ("Photophore Géométrique Or", "maison", 27.90, 34.90, "Atelier N", 3, 45),
    ("Plaid Laine Mérinos", "maison", 49.90, 64.90, "Atelier N", 55, 200),
    ("Enceinte Nomade Sphère", "tech", 44.90, 56.90, "Sonora", 18, 380),
    ("Montre Connectée Aura", "tech", 79.90, 99.90, "Sonora", 6, 290),
    ("Écouteurs Sans Fil Pure", "tech", 54.90, 74.90, "Nimbus", 45, 610),
    ("Chargeur Induction Halo", "tech", 24.90, None, "Nimbus", 2, 55),
    ("Brassard Running ProFit", "sport", 19.90, 26.90, "Kinetix", 10, 240),
    ("Tapis Yoga Éco Grip", "sport", 39.90, 49.90, "Kinetix", 35, 175),
    ("Gourde Isotherme Titane", "sport", 29.90, None, "Trekk", 4, 88),
    ("Doudou Brodé Lune", "enfant", 22.90, None, "Petit Nid", 14, 330),
    ("Veilleuse Étoile Douce", "enfant", 26.90, 33.90, "Petit Nid", 65, 150),
    ("Coffret Éveil Sensoriel", "enfant", 34.90, 44.90, "Petit Nid", 3, 40),
]


def build_products():
    products = []
    for i, (name, cat, price, old, brand, days_ago, sold) in enumerate(_RAW):
        imgs = IMG[cat]
        slug = (name.lower()
                .replace("é", "e").replace("è", "e").replace("ê", "e").replace("à", "a")
                .replace("&", "et").replace("'", " ").replace("  ", " ").strip()
                .replace(" ", "-"))
        variants = build_variants(cat, price, imgs)
        total_stock = sum(c["stock"] for c in variants["combinations"])
        products.append({
            "slug": slug,
            "name": name,
            "category": cat,
            "brand": brand,
            "price": price,
            "old_price": old,
            "currency": "EUR",
            "images": imgs,
            "video": None,
            "description": f"{name} — une pièce sélectionnée par le comité produit Wezon pour sa qualité de fabrication, ses finitions soignées et son excellent rapport plaisir/prix. Livrée dans son écrin signature, prête à offrir ou à s'offrir.",
            "composition": "Matériaux premium sélectionnés. Fabrication responsable. Emballage recyclable signé Wezon.",
            "size_guide": "Consultez notre guide des tailles pour choisir la référence idéale. En cas de doute, notre conciergerie vous conseille 7j/7.",
            "shipping_info": "Expédition sous 24h. Livraison estimée 7 à 10 jours ouvrés. Retours gratuits sous 30 jours.",
            "variants": variants,
            "stock": total_stock,
            "rating": round(4.3 + (i % 7) * 0.1, 1),
            "reviews_count": 40 + (sold % 300),
            "sold": sold,
            "days_ago": days_ago,
            "featured": i % 3 == 0,
            "complementary": [],
        })
    return products


REVIEWS = [
    ("Aïcha M.", 5, "Impeccablement emballé, résultat bluffant dès la première semaine.", True),
    ("Julien R.", 5, "Commande suivie en temps réel, livraison en 8 jours comme annoncé.", False),
    ("Sophie L.", 4, "Encore plus beau en vrai, la qualité des finitions est au rendez-vous.", True),
    ("Marc D.", 5, "Service client hyper réactif. Je recommande les yeux fermés.", False),
    ("Fatou K.", 4, "Très satisfaite, le packaging donne vraiment envie d'offrir.", True),
    ("Léa P.", 3, "Bien mais la couleur diffère légèrement des photos.", False),
]
