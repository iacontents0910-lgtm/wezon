"""Emergent-managed Resend transactional email for WEZON (order confirmation + shipping)."""
import os, re, ipaddress, logging, httpx
from html import escape
from html.parser import HTMLParser
from urllib.parse import urlparse
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")
logger = logging.getLogger("wezon.email")

EMAIL_BASE_URL = "https://integrations.emergentagent.com"
EMAIL_KEY = os.environ.get("EMERGENT_EMAIL_KEY", "")
EMAIL_FROM_NAME = os.environ.get("EMAIL_FROM_NAME", "WEZON")
EMAIL_REPLY_TO = os.environ.get("EMAIL_REPLY_TO")

_SHORTENERS = ("bit.ly", "tinyurl.com", "t.co", "is.gd", "cutt.ly", "goo.gl", "rebrand.ly")
_CRED_ASK = ("reply with your password", "reply with the code", "send your password", "cvv",
             "send us your password", "enter your password below", "confirm your card number",
             "your full card number", "seed phrase", "recovery phrase", "verify your card",
             "social security number", "confirm your bank details")
_HOSTISH = re.compile(r"\b(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,})", re.I)


def _host_ok(host):
    if not host or "xn--" in host:
        return False
    try:
        ipaddress.ip_address(host)
        return False
    except ValueError:
        pass
    return not any(host == s or host.endswith("." + s) for s in _SHORTENERS)


def _same_site(shown, real):
    return shown == real or real.endswith("." + shown) or shown.endswith("." + real)


class _EmailScan(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags, self.urls, self.anchors = set(), [], []
        self._href, self._text = None, []

    def handle_starttag(self, tag, attrs):
        self.tags.add(tag.lower())
        self.urls += [v for k, v in attrs if k.lower() in ("href", "src") and v]
        if tag.lower() == "a":
            self._href = dict((k.lower(), v) for k, v in attrs).get("href")
            self._text = []

    def handle_data(self, data):
        if self._href is not None:
            self._text.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "a" and self._href is not None:
            self.anchors.append((self._href, "".join(self._text)))
            self._href, self._text = None, []


def _assert_safe_email(subject, html):
    scan = _EmailScan(); scan.feed(html)
    if scan.tags & {"form", "input", "textarea", "select"}:
        raise ValueError("No forms or input fields in email (G2)")
    body = f"{subject}\n{html}".lower()
    for p in _CRED_ASK:
        if p in body:
            raise ValueError(f"Email asks for credentials: {p!r} (G2)")
    for url in scan.urls:
        low = url.strip().lower()
        if low.startswith(("mailto:", "tel:", "cid:", "#")):
            continue
        if not low.startswith("https://"):
            raise ValueError(f"Email links must be absolute https: {url!r} (G3)")
        host = urlparse(low).hostname or ""
        if not _host_ok(host) or urlparse(low).username is not None:
            raise ValueError(f"Unsafe URL: {url!r} (G3)")
    for href, text in scan.anchors:
        real = urlparse(href.strip().lower()).hostname or ""
        if not real:
            continue
        for m in _HOSTISH.finditer(text):
            if not _same_site(m.group(1).lower(), real):
                raise ValueError(f"Anchor text {m.group(1)!r} != host {real!r} (G3)")


async def send_email(*, to, subject, html):
    if not EMAIL_KEY:
        logger.warning("EMERGENT_EMAIL_KEY missing — skipping email")
        return None
    _assert_safe_email(subject, html)
    payload = {"to": [to], "subject": subject, "html": html, "from_name": EMAIL_FROM_NAME}
    if EMAIL_REPLY_TO:
        payload["contact_email"] = EMAIL_REPLY_TO
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(f"{EMAIL_BASE_URL}/api/v1/email/send",
                                 headers={"X-Email-Key": EMAIL_KEY}, json=payload)
    resp.raise_for_status()
    return resp.json().get("id")


def _shell(inner):
    return (f'<table role="presentation" width="100%" style="background:#0b0a0c;padding:0;margin:0">'
            f'<tr><td align="center" style="padding:28px 12px">'
            f'<table role="presentation" width="560" style="max-width:560px;background:#141216;'
            f'border:1px solid rgba(201,162,75,0.32);border-radius:14px;overflow:hidden;'
            f'font-family:Arial,Helvetica,sans-serif;color:#f4efe4">'
            f'<tr><td style="background:linear-gradient(120deg,#3d0f19,#141216);padding:26px 30px">'
            f'<div style="font-size:22px;letter-spacing:3px;color:#e8cd82;font-weight:bold">✦ WEZON</div>'
            f'<div style="font-size:11px;color:#948d84;letter-spacing:2px;text-transform:uppercase">Maison multi-univers</div>'
            f'</td></tr>'
            f'<tr><td style="padding:30px">{inner}</td></tr>'
            f'<tr><td style="padding:18px 30px;border-top:1px solid rgba(201,162,75,0.16);font-size:11px;color:#5c5750">'
            f'Envoyé par {escape(EMAIL_FROM_NAME)}. Nous ne vous demandons jamais votre mot de passe ni vos informations de carte par e-mail.'
            f'</td></tr></table></td></tr></table>')


def _items_rows(order):
    rows = ""
    for it in order.get("items", []):
        rows += (f'<tr><td style="padding:8px 0;font-size:13px;color:#f4efe4">{escape(str(it.get("name","")))}'
                 f'<span style="color:#948d84"> · {escape(str(it.get("variant") or ""))} × {it.get("qty",1)}</span></td>'
                 f'<td align="right" style="padding:8px 0;font-size:13px;color:#e8cd82">'
                 f'{(it.get("price",0)*it.get("qty",1)):.2f} €</td></tr>')
    return rows


def order_confirmation_html(order):
    a = order.get("address", {})
    inner = (f'<p style="font-size:15px">Bonjour {escape(a.get("first_name",""))}, merci pour votre commande !</p>'
             f'<p style="color:#948d84;font-size:13px">Votre commande <strong style="color:#e8cd82">#{escape(order.get("order_number",""))}</strong> '
             f'est confirmée et en préparation.</p>'
             f'<table role="presentation" width="100%" style="margin:18px 0;border-top:1px solid rgba(201,162,75,0.16)">'
             f'{_items_rows(order)}'
             f'<tr><td style="padding-top:12px;border-top:1px solid rgba(201,162,75,0.16);font-size:15px">Total</td>'
             f'<td align="right" style="padding-top:12px;border-top:1px solid rgba(201,162,75,0.16);font-size:15px;color:#e8cd82"><strong>{order.get("total",0):.2f} €</strong></td></tr></table>'
             f'<p style="color:#948d84;font-size:13px">Adresse de livraison :<br>{escape(a.get("address",""))}, {escape(a.get("zip",""))} {escape(a.get("city",""))}, {escape(a.get("country",""))}</p>'
             f'<p style="font-size:13px">Vous pouvez suivre votre colis avec le numéro <strong style="color:#e8cd82">{escape(order.get("order_number",""))}</strong> depuis la page « Suivre ma commande ».</p>')
    return _shell(inner)


def shipping_update_html(order):
    a = order.get("address", {})
    status = order.get("status", "")
    msg = {
        "expédiée": "Bonne nouvelle — votre commande vient d'être expédiée ! 📦",
        "livrée": "Votre commande a été livrée. Merci de votre confiance ✨",
        "annulée": "Votre commande a été annulée. Contactez-nous pour toute question.",
    }.get(status, f"Le statut de votre commande est maintenant : {status}.")
    inner = (f'<p style="font-size:15px">Bonjour {escape(a.get("first_name",""))},</p>'
             f'<p style="font-size:14px">{escape(msg)}</p>'
             f'<p style="color:#948d84;font-size:13px">Commande <strong style="color:#e8cd82">#{escape(order.get("order_number",""))}</strong> — statut : '
             f'<strong style="color:#e8cd82">{escape(status)}</strong>.</p>'
             f'<p style="font-size:13px">Suivez votre colis avec le numéro <strong style="color:#e8cd82">{escape(order.get("order_number",""))}</strong> sur la page « Suivre ma commande ».</p>')
    return _shell(inner)
