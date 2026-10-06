"""KWABO domain logic ported from packages/domain (TS).
Money is always integer FCFA (XOF, no subunit)."""
import math
import re
from typing import List, Optional

# ---------------------------------------------------------------- Pricing
COMMISSION_BPS = 500      # 5% KWABO commission on item price
COLLECTION_BPS = 195      # Mobile Money collection fee ~1.95% (demo)
FLOOR_BPS = 5000          # offers must be >= 50% of listed price
MAX_ROUNDS = 3
OFFER_TTL_HOURS = 48
ACCEPTED_LOCK_HOURS = 24
MIN_PROTECTED = 5000
MAX_PROTECTED = 1_000_000


def apply_rate_bps(amount: int, rate_bps: int) -> int:
    return math.floor((amount * rate_bps + 5000) / 10000)


def compute_price(item_price: int, quantity: int, delivery_fee: int,
                  commission_bps: int = COMMISSION_BPS, collection_bps: int = COLLECTION_BPS) -> dict:
    items_subtotal = item_price * quantity
    commission = apply_rate_bps(items_subtotal, commission_bps)
    seller_amount = items_subtotal - commission + delivery_fee
    before = items_subtotal + delivery_fee
    fees = math.ceil(before * 10000 / (10000 - collection_bps)) - before
    buyer_total = before + fees
    return {
        "itemsSubtotal": items_subtotal,
        "deliveryFee": delivery_fee,
        "mobileMoneyFees": fees,
        "buyerTotal": buyer_total,
        "commission": commission,
        "sellerAmount": seller_amount,
    }


def format_fcfa(amount: int) -> str:
    s = f"{amount:,}".replace(",", "\u202f")
    return f"{s}\u00a0FCFA"


# ---------------------------------------------------------------- Trust
TRUST_LABELS = {
    0: "Invité", 1: "Téléphone vérifié", 2: "Profil complet",
    3: "Identité vérifiée", 4: "Vendeur fiable",
}


def trust_level(f: dict) -> int:
    if not f.get("phoneVerified"):
        return 0
    if not f.get("profileComplete"):
        return 1
    if not f.get("identityVerified"):
        return 2
    reliable = (
        f.get("completedSales", 0) >= 5
        and f.get("disputesLost", 0) == 0
        and (f.get("ratingAverage") or 0) >= 4.5
    )
    return 4 if reliable else 3


def compute_badges(f: dict) -> List[str]:
    b = []
    if f.get("identityVerified"):
        b.append("Identité vérifiée")
    if f.get("phoneVerified"):
        b.append("Téléphone vérifié")
    if trust_level(f) == 4:
        b.append("Vendeur fiable")
    if (f.get("ratingAverage") or 0) >= 4.7 and f.get("ratingCount", 0) >= 10:
        b.append("Très bien noté")
    if f.get("medianResponseMinutes") is not None and f["medianResponseMinutes"] <= 60:
        b.append("Répond rapidement")
    if f.get("completedSales", 0) >= 50:
        b.append("Expérimenté")
    return b


LIMITS_BY_LEVEL = {
    0: {"canBuy": False, "canChat": False, "maxActiveListings": 0},
    1: {"canBuy": True, "canChat": True, "maxActiveListings": 0},
    2: {"canBuy": True, "canChat": True, "maxActiveListings": 3},
    3: {"canBuy": True, "canChat": True, "maxActiveListings": 100},
    4: {"canBuy": True, "canChat": True, "maxActiveListings": 500},
}


# ---------------------------------------------------------------- Offers
def validate_new_offer(listed_price: int, amount: int, chain: list, by: str,
                       floor_bps: int = FLOOR_BPS, max_rounds: int = MAX_ROUNDS) -> dict:
    if not isinstance(amount, int) or amount <= 0:
        return {"ok": False, "reason": "Montant invalide."}
    if amount >= listed_price:
        return {"ok": False, "reason": "La proposition doit être inférieure au prix affiché."}
    floor = math.ceil((listed_price * floor_bps) / 10000)
    if amount < floor:
        return {"ok": False, "reason": f"La proposition doit être d'au moins {floor} FCFA."}
    last = chain[-1] if chain else None
    if not last:
        if by == "buyer":
            return {"ok": True}
        return {"ok": False, "reason": "C'est l'acheteur qui fait la première proposition."}
    if len(chain) >= max_rounds * 2:
        return {"ok": False, "reason": "Nombre maximum de propositions atteint."}
    if last.get("status") != "pending":
        return {"ok": False, "reason": "La négociation est terminée."}
    if last.get("proposedBy") == by:
        return {"ok": False, "reason": "Attendez la réponse de l'autre partie."}
    if by == "seller" and amount <= last["amount"]:
        return {"ok": False, "reason": "La contre-proposition doit être supérieure à l'offre reçue."}
    if by == "buyer" and amount >= last["amount"]:
        return {"ok": False, "reason": "Votre nouvelle proposition doit être inférieure à la contre-proposition."}
    return {"ok": True}


# ---------------------------------------------------------------- Order state machine
ORDER_STATUSES = [
    "PAYMENT_PENDING", "PAYMENT_CONFIRMED", "FUNDS_HELD", "SELLER_NOTIFIED",
    "ORDER_PROCESSING", "SHIPPED", "DELIVERED", "RECEIVED_CONFIRMED",
    "FUNDS_RELEASED", "COMPLETED", "DISPUTED", "CANCELLED", "REFUNDED",
]

STATUS_LABELS = {
    "PAYMENT_PENDING": "Paiement en attente",
    "PAYMENT_CONFIRMED": "Paiement confirmé",
    "FUNDS_HELD": "Fonds sécurisés",
    "SELLER_NOTIFIED": "Vendeur informé",
    "ORDER_PROCESSING": "En préparation",
    "SHIPPED": "Expédié ou remis",
    "DELIVERED": "Livré",
    "RECEIVED_CONFIRMED": "Réception confirmée",
    "FUNDS_RELEASED": "Fonds libérés",
    "COMPLETED": "Vendeur payé",
    "DISPUTED": "Litige en cours",
    "CANCELLED": "Annulée",
    "REFUNDED": "Remboursée",
}

# allowed transitions: from -> list of (to, [actors])
RULES = {
    "PAYMENT_PENDING": [("PAYMENT_CONFIRMED", ["system"]), ("CANCELLED", ["system", "buyer"])],
    "PAYMENT_CONFIRMED": [("FUNDS_HELD", ["system"])],
    "FUNDS_HELD": [("SELLER_NOTIFIED", ["system"]), ("CANCELLED", ["system", "admin"])],
    "SELLER_NOTIFIED": [("ORDER_PROCESSING", ["seller"]), ("SHIPPED", ["seller"]), ("CANCELLED", ["system", "admin", "seller"])],
    "ORDER_PROCESSING": [("SHIPPED", ["seller"]), ("CANCELLED", ["system", "admin", "seller"])],
    "SHIPPED": [("DELIVERED", ["seller", "system", "buyer"]), ("RECEIVED_CONFIRMED", ["buyer"]), ("DISPUTED", ["buyer"])],
    "DELIVERED": [("RECEIVED_CONFIRMED", ["buyer"]), ("FUNDS_RELEASED", ["system"]), ("DISPUTED", ["buyer"])],
    "RECEIVED_CONFIRMED": [("FUNDS_RELEASED", ["system"])],
    "FUNDS_RELEASED": [("COMPLETED", ["system", "finance"])],
    "COMPLETED": [],
    "DISPUTED": [("REFUNDED", ["finance", "admin"]), ("FUNDS_RELEASED", ["admin"])],
    "CANCELLED": [("REFUNDED", ["finance", "system"])],
    "REFUNDED": [],
}

FUNDS_LOCKED = ["FUNDS_HELD", "SELLER_NOTIFIED", "ORDER_PROCESSING", "SHIPPED", "DELIVERED", "RECEIVED_CONFIRMED", "DISPUTED", "CANCELLED"]


def can_transition(frm: str, to: str, by: str) -> bool:
    for (t, actors) in RULES.get(frm, []):
        if t == to and by in actors:
            return True
    return False


def next_statuses(frm: str, by: str) -> List[str]:
    return [t for (t, actors) in RULES.get(frm, []) if by in actors]


# ---------------------------------------------------------------- Contact detection
NUMBER_WORDS = {
    "zero": "0", "zéro": "0", "un": "1", "une": "1", "deux": "2", "trois": "3",
    "quatre": "4", "cinq": "5", "six": "6", "sept": "7", "huit": "8", "neuf": "9",
}
CONTACT_WARNING = ("Pour rester protégé, payez et échangez via KWABO. Hors plateforme, "
                   "aucun remboursement n'est possible en cas de problème.")


def scan_for_contact(text: str) -> dict:
    t = (text or "").lower()
    for w, d in NUMBER_WORDS.items():
        t = re.sub(rf"\b{w}\b", d, t)
    signals = set()
    for run in re.findall(r"(?:\+?\d[\s.\-_/]*){8,}", t):
        digits = re.sub(r"\D", "", run)
        if 8 <= len(digits) <= 13 and not re.search(r"\d\s*(f|fcfa|cfa|xof)\b", t):
            signals.add("phone")
    if re.search(r"[a-z0-9._%+-]+\s*(@|\(at\))\s*[a-z0-9.-]+\s*(\.|point)\s*[a-z]{2,}", t):
        signals.add("email")
    if re.search(r"\b(whats?app|wa\.me)\b", t):
        signals.add("whatsapp")
    if re.search(r"\b(facebook|instagram|insta|telegram|tiktok|snap)\b", t):
        signals.add("social")
    if re.search(r"\b(paie|payer|paiement|envoie|envoyer)\b.{0,30}\b(direct|hors|en dehors|cash|espèces)\b", t):
        signals.add("off_platform_payment")
    return {"flagged": len(signals) > 0, "signals": list(signals)}
