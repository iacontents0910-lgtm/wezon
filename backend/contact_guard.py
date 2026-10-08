"""KWABO anti-circumvention engine (server-side).

Message -> normalisation -> detectors (phone, e-mail, URL, handles, external platforms, contact requests,
payment bypass, home address) -> context-aware risk score -> decision:
ALLOWED | REVIEW_REQUIRED | BLOCKED | USER_SUSPENDED.
Official KWABO data (prices, order/listing ids, receipt codes, document references) is neutralised first."""
import re
import unicodedata

# ---------------------------------------------------------------- normalisation
UNITS = {"zero": 0, "un": 1, "une": 1, "deux": 2, "trois": 3, "quatre": 4, "cinq": 5, "six": 6, "sept": 7,
         "huit": 8, "neuf": 9, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "seven": 7, "eight": 8, "nine": 9}
TEENS = {"dix": 10, "onze": 11, "douze": 12, "treize": 13, "quatorze": 14, "quinze": 15, "seize": 16, "ten": 10}
TENS = {"vingt": 20, "trente": 30, "quarante": 40, "cinquante": 50, "soixante": 60}


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


OFFICIAL = [
    re.compile(r"\b(ord|lst|usr|cnv|msg|ofr|pay|dsp|dcl|doc|rpt|rcd|mod)_[a-z0-9]+\b"),
    re.compile(r"\bkwb-[a-z]+-\d{8}-[a-z0-9]+\b"),
    # amounts: 250 000 FCFA, 1.500.000 F, 45000 xof, 300k
    re.compile(r"\d[\d\s.,']*\s*(fcfa|f\s?cfa|cfa|xof|francs?|frs?|f)\b"),
    re.compile(r"\b\d{1,4}\s?(k|mille|millions?|go|gb|mo|tb|to|mah|w|v|cm|mm|kg|g|l|ml|km|ans?|mois|jours?|h|min|pouces?|\"|%)\b"),
]


def words_to_digits(text: str) -> str:
    """'zero un soixante six trente et un' -> '0 1 66 31' (only number words are touched)."""
    toks = re.split(r"(\W+)", text)
    out, i = [], 0
    words = [t for t in toks]
    while i < len(words):
        w = words[i]
        lw = w.lower()
        nxt = lambda k: next((words[j].lower() for j in range(k, len(words)) if words[j].strip(" -")), "")
        if lw in TENS or lw == "quatre" and nxt(i + 1) in ("vingt", "vingts"):
            val = 80 if lw == "quatre" and nxt(i + 1) in ("vingt", "vingts") else TENS.get(lw, 0)
            j = i + 1
            if val == 80:  # skip 'vingt'
                while j < len(words) and not words[j].strip(" -"):
                    j += 1
                j += 1
            # optional 'et' + unit / teen
            k = j
            while k < len(words) and not words[k].strip(" -"):
                k += 1
            if k < len(words) and words[k].lower() == "et":
                k += 1
                while k < len(words) and not words[k].strip(" -"):
                    k += 1
            nw = words[k].lower() if k < len(words) else ""
            if nw in TEENS and val in (60, 80):
                val += TEENS[nw]
                j = k + 1
            elif nw in UNITS and UNITS[nw] > 0:
                val += UNITS[nw]
                j = k + 1
            out.append(f" {val:02d} ")
            i = j
            continue
        if lw in TEENS:
            out.append(f" {TEENS[lw]} ")
        elif lw in UNITS:
            out.append(f" {UNITS[lw]} ")
        else:
            out.append(w)
        i += 1
    return "".join(out)


def normalise(text: str) -> str:
    t = strip_accents((text or "").lower())
    t = t.replace("\ufe0f", "").replace("\u20e3", "")  # keycap emojis 0️⃣ -> 0
    for rx in OFFICIAL:
        t = rx.sub(" ", t)
    # digit look-alikes inside digit-heavy tokens: O1 66 3l 81 -> 01 66 31 81
    def fix(m):
        tok = m.group(0)
        digits = sum(ch.isdigit() for ch in tok)
        if digits and digits >= len(tok) / 2:
            return tok.translate(str.maketrans({"o": "0", "l": "1", "i": "1", "s": "5", "b": "8"}))
        return tok
    t = re.sub(r"[a-z0-9]{2,}", fix, t)
    return words_to_digits(t)


def compact_letters(text: str) -> str:
    t = strip_accents((text or "").lower()).translate(str.maketrans({"0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "@": "a", "$": "s", "7": "t"}))
    return re.sub(r"[^a-z]", "", t)


# ---------------------------------------------------------------- detectors
PHONE_RX = re.compile(r"(?:\+|00)?\d(?:[\s.\-_/()*•·|,;:~]*\d){7,14}")
EMAIL_RX = re.compile(r"[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}")
EMAIL_OBF_RX = re.compile(r"[a-z0-9._-]{2,}\s*[\(\[\{]?\s*(at|arobase|arobaz|arrobase|a commercial)\s*[\)\]\}]?\s*[a-z0-9-]{2,}\s*[\(\[\{]?\s*(dot|point|\.)\s*[\)\]\}]?\s*(com|fr|net|org|bj|io|me|co)\b")
MAIL_PROVIDERS = re.compile(r"\b(gmail|g mail|yahoo|hotmail|outlook|icloud|live\.fr|proton ?mail)\b")
URL_RX = re.compile(r"(https?\s*:\s*/\s*/|www\s*\.)\S+")
SHORT_RX = re.compile(r"\b(bit\s*\.\s*ly|t\s*\.\s*me|wa\s*\.\s*me|tinyurl|goo\s*\.\s*gl|cutt\s*\.\s*ly|chat\s*\.\s*whatsapp|m\s*\.\s*me|fb\s*\.\s*me|zoom\s*\.\s*us|meet\s*\.\s*google|teams\s*\.\s*microsoft|linktr\s*\.\s*ee|is\s*\.\s*gd|ow\s*\.\s*ly|rb\s*\.\s*gy)\b")
DOMAIN_RX = re.compile(r"\b[a-z0-9-]{2,}\s?(\.|\(dot\)|\[dot\]|\sdot\s|\spoint\s)\s?(com|net|org|bj|fr|me|io|ly|gl|co|app|link|info|biz|africa|site|online|store|shop|xyz)\b")
HANDLE_RX = re.compile(r"(?<![a-z0-9._%+-])@[a-z0-9_.]{3,30}")
STRONG_PLATFORMS = ["whatsapp", "whatsap", "watsapp", "watsap", "wathsapp", "whatapp", "watsapy", "telegram", "telegrame",
                    "skype", "facebook", "messenger", "instagram", "snapchat", "tiktok", "viber", "wechat"]
WEAK_PLATFORM_RX = re.compile(r"\b(wa|wtsp|whats|tg|fb|insta|ig|snap|signal|imo|zoom|meet|teams|google meet|gmeet|discord|linkedin|twitter|x\.com|jumia|coinafrique|afrimarket|leboncoin)\b")
INTENT_RX = re.compile(
    r"\b(ecri[st]?|ecrivez|ecrire|contacte[rz]?|joins|joindre|joignez|ajoute[rz]?|appelle[rz]?|appel|bipe[rz]?|"
    r"retrouve[rz]?|continu(er|ons|e)|on se parle|parlons|discut(er|ons)|passe[rz]? (sur|par)|viens|venez|"
    r"envoie[rz]?|inbox|dm|mp|en prive|mon (numero|num|contact|compte|pseudo|id|identifiant|lien|profil|nom)|"
    r"ton (numero|num|contact|whatsapp|mail|email|adresse|compte|pseudo))\b")
ASK_CONTACT_RX = re.compile(r"\b(donne|envoie|passe|file|laisse|ecris|communique)[sz]?[- ]?(moi|nous)?\s+(ton|ta|votre|tes|vos)\s+(numero|num|contact|tel|telephone|mail|e ?mail|adresse|whatsapp|localisation|position)")
MY_CONTACT_RX = re.compile(r"\b(mon|notre)\s+(numero|num|tel|telephone|contact|mail|e ?mail|whatsapp)\s+(c'?est|est|:|=|->)")
CALL_ME_RX = re.compile(r"\b(appelle[- ]?moi|appelez[- ]?moi|bipe[- ]?moi|fais[- ]?moi (un )?(appel|bip|flash)|call me|text me)\b")
BYPASS_RX = re.compile(r"\b((hors|sans passer par|en dehors de|evite[rz]?)\s+(kwabo|l'?app\w*|la plateforme|le site)|"
                       r"(regl|pai|pay|paie|regle)\w*\s+(directement|en direct|entre nous|cash|en liquide|par momo direct)|"
                       r"on (regle|fait) (ca|ça)? ?(directement|entre nous|en direct))")
ADDRESS_SELF_RX = re.compile(r"\b(j'?habite|mon domicile|ma maison|chez moi|mon adresse|notre adresse|ma residence|mon quartier exact)\b")
ADDRESS_DETAIL_RX = re.compile(r"\b(rue|von|parcelle|lot|carre|maison|immeuble|appartement|porte)\s*(n[o°]?\.?\s*)?\d+")
ASK_ADDRESS_RX = re.compile(r"\b(ton|ta|votre) adresse (perso|personnelle|exacte|de domicile)|\bou (tu habites|habites[- ]tu|vous habitez)\b")

LABELS = {
    "phone": "Numéro de téléphone", "email": "Adresse e-mail", "url": "Lien externe", "handle": "Identifiant externe",
    "platform": "Messagerie / réseau externe", "contact_request": "Demande de coordonnées",
    "payment_bypass": "Contournement du paiement", "address": "Adresse personnelle",
}


def analyse(text: str) -> dict:
    raw = (text or "")[:4000]
    norm = normalise(raw)
    low = strip_accents(raw.lower())
    comp = compact_letters(raw)
    findings: dict = {}

    def hit(kind, score):
        findings[kind] = max(findings.get(kind, 0), score)

    for m in PHONE_RX.finditer(norm):
        digits = re.sub(r"\D", "", m.group(0))
        if 8 <= len(digits) <= 15:
            hit("phone", 0.95)
    if EMAIL_RX.search(low) or EMAIL_OBF_RX.search(low):
        hit("email", 0.95)
    if URL_RX.search(low) or SHORT_RX.search(low):
        hit("url", 0.92)
    elif DOMAIN_RX.search(low):
        hit("url", 0.85)
    handle = bool(HANDLE_RX.search(low)) and "email" not in findings
    intent = bool(INTENT_RX.search(low)) or any(p + "moi" in comp for p in STRONG_PLATFORMS)
    strong = any(p in comp for p in STRONG_PLATFORMS)
    weak = bool(WEAK_PLATFORM_RX.search(low))
    if strong or weak:
        base = 0.6 if strong else 0.35
        if intent:
            base = 0.88 if strong else 0.78
        if handle or "phone" in findings:
            base = 0.95
        hit("platform", base)
    if handle:
        hit("handle", 0.88 if (strong or weak or intent) else 0.6)
    if MAIL_PROVIDERS.search(low):
        hit("email", 0.85 if intent else 0.55)
    if ASK_CONTACT_RX.search(low):
        hit("contact_request", 0.78)
    if MY_CONTACT_RX.search(low):
        hit("contact_request", 0.82)
    if CALL_ME_RX.search(low):
        hit("contact_request", 0.72)
    if BYPASS_RX.search(low):
        hit("payment_bypass", 0.82)
    if ADDRESS_SELF_RX.search(low) or ASK_ADDRESS_RX.search(low):
        hit("address", 0.85 if ADDRESS_DETAIL_RX.search(low) else 0.6)
    elif ADDRESS_DETAIL_RX.search(low) and re.search(r"\b(viens|venez|passe[rz]?|chez|habite)\b", low):
        hit("address", 0.75)

    score = max(findings.values()) if findings else 0.0
    kinds = set()
    if "platform" in findings:
        if any(p in comp for p in ("whatsapp", "whatsap", "watsapp", "watsap", "wathsapp", "whatapp", "telegram", "skype", "messenger", "viber", "wechat")) \
                or re.search(r"\b(wa|wtsp|whats|tg|signal|imo|discord)\b", low):
            kinds.add("messaging")
        if re.search(r"\b(zoom|meet|teams|google meet|gmeet)\b", low):
            kinds.add("video")
        if any(p in comp for p in ("facebook", "instagram", "snapchat", "tiktok")) or re.search(r"\b(fb|insta|ig|snap|linkedin|twitter|x\.com)\b", low):
            kinds.add("social")
        if re.search(r"\b(jumia|coinafrique|afrimarket|leboncoin)\b", low):
            kinds.add("link")
        if not kinds:
            kinds.add("messaging")
    strong_hits = [k for k, v in findings.items() if v >= 0.5]
    if len(strong_hits) >= 2:
        score = min(1.0, score + 0.1)
    if score >= 0.85:
        decision = "BLOCKED"
    elif score >= 0.7:
        decision = "BLOCKED_WARNING"  # not sent; becomes a confirmed attempt if repeated
    elif score >= 0.5:
        decision = "REVIEW_REQUIRED"  # sent, queued for moderator review
    else:
        decision = "ALLOWED"
    types = sorted(findings, key=lambda k: -findings[k])
    return {"score": round(score, 2), "decision": decision, "types": types, "platform_kinds": sorted(kinds),
            "labels": [LABELS[k] for k in types], "findings": findings}
