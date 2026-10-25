"""Emergent managed transactional e-mail (Resend) — fixed server-side templates only."""
import os
import re
import ipaddress
import logging
from html import escape
from html.parser import HTMLParser
from urllib.parse import urlparse

import asyncio

import httpx

logger = logging.getLogger(__name__)

EMAIL_BASE_URL = "https://integrations.emergentagent.com"
EMAIL_KEY = os.environ.get("EMERGENT_EMAIL_KEY", "")
EMAIL_FROM_NAME = os.environ.get("EMAIL_FROM_NAME", "KWABO")
EMAIL_REPLY_TO = os.environ.get("EMAIL_REPLY_TO")


class EmailError(Exception):
    pass


_SHORTENERS = ("bit.ly", "tinyurl.com", "t.co", "is.gd", "cutt.ly", "goo.gl", "rebrand.ly")
_CRED_ASK = ("reply with your password", "reply with the code", "send your password", "cvv",
             "send us your password", "enter your password below", "confirm your card number",
             "your full card number", "seed phrase", "recovery phrase", "verify your card",
             "social security number", "confirm your bank details")
_HOSTISH = re.compile(r"\b(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,})", re.I)


def _host_ok(host: str) -> bool:
    if not host or "xn--" in host:
        return False
    try:
        ipaddress.ip_address(host)
        return False
    except ValueError:
        pass
    return not any(host == s or host.endswith("." + s) for s in _SHORTENERS)


def _same_site(shown: str, real: str) -> bool:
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


def _assert_safe_email(subject: str, html: str) -> None:
    scan = _EmailScan()
    scan.feed(html)
    if scan.tags & {"form", "input", "textarea", "select"}:
        raise ValueError("No forms or input fields in email (G2)")
    body = f"{subject}\n{html}".lower()
    for p in _CRED_ASK:
        if p in body:
            raise ValueError(f"Email asks the recipient for credentials: {p!r} (G2)")
    for url in scan.urls:
        low = url.strip().lower()
        if low.startswith(("mailto:", "tel:", "cid:", "#")):
            continue
        if not low.startswith("https://"):
            raise ValueError(f"Email links/assets must be absolute https: {url!r} (G3)")
        host = urlparse(low).hostname or ""
        if not _host_ok(host) or urlparse(low).username is not None:
            raise ValueError(f"Shortened, numeric-host or credential-bearing URL: {url!r} (G3)")
    for href, text in scan.anchors:
        real = urlparse(href.strip().lower()).hostname or ""
        if not real:
            continue
        for m in _HOSTISH.finditer(text):
            if not _same_site(m.group(1).lower(), real):
                raise ValueError(f"Anchor text {m.group(1)!r} ≠ real link host {real!r} (G3)")


async def send_email(*, to: str, subject: str, html: str) -> str:
    """Real send. Returns provider id or raises EmailError (never fakes success)."""
    _assert_safe_email(subject, html)
    payload = {"to": [to], "subject": subject, "html": html, "from_name": EMAIL_FROM_NAME}
    if EMAIL_REPLY_TO:
        payload["contact_email"] = EMAIL_REPLY_TO
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            for delay in (2, 5, 10, None):  # retry with backoff when the provider rate-limits
                resp = await client.post(f"{EMAIL_BASE_URL}/api/v1/email/send",
                                         headers={"X-Email-Key": EMAIL_KEY}, json=payload)
                if resp.status_code != 429 or delay is None:
                    break
                await asyncio.sleep(delay)
        if resp.status_code == 429:
            raise EmailError("Le service d'e-mail est momentanément saturé, réessayez dans quelques minutes")
        resp.raise_for_status()
        return resp.json().get("id") or ""
    except httpx.HTTPStatusError as e:
        try:
            j = e.response.json()
        except ValueError:
            j = {}
        code = j.get("code", "")
        if code in ("insufficient_credits", "integration_disabled", "daily_limit_reached"):
            logger.warning("Email paused: %s (%s): %s", code, e.response.status_code, j.get("message", ""))
            raise EmailError(f"Envoi d'e-mail suspendu ({code}) — {j.get('message', '').rstrip('.')}")
        logger.error("Email send failed: %s %s", e.response.status_code, e.response.text[:300])
        raise EmailError(f"Le fournisseur d'e-mail a refusé l'envoi (code {e.response.status_code})")
    except EmailError:
        raise
    except Exception as e:
        logger.error("Email send error: %s", e)
        raise EmailError("Envoi d'e-mail impossible pour le moment")


# ---------------------------------------------------------------- templates
def _wrap(title: str, inner: str) -> str:
    return ('<table role="presentation" width="100%" style="background:#F4F1EC"><tr><td style="padding:24px">'
            '<table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px">'
            '<tr><td style="background:#0A3D38;padding:20px 24px;border-radius:12px 12px 0 0;font-family:Arial,sans-serif;'
            'color:#ffffff;font-size:20px;font-weight:bold">KWABO</td></tr>'
            f'<tr><td style="padding:24px;font-family:Arial,sans-serif;color:#1d1d1d;font-size:15px;line-height:1.5">'
            f'<h2 style="margin:0 0 12px;font-size:18px;color:#0A3D38">{escape(title)}</h2>{inner}'
            '<p style="font-size:12px;color:#888;margin-top:24px">Envoyé par KWABO — DIGI MULTI SERVICES (DMS), Cotonou, Bénin. '
            'KWABO ne vous demandera jamais votre mot de passe ou vos codes par e-mail.</p></td></tr></table></td></tr></table>')


def _button(url: str, label: str) -> str:
    return (f'<p style="margin:20px 0"><a href="{escape(url)}" style="background:#D2603A;color:#ffffff;padding:12px 20px;'
            f'border-radius:8px;text-decoration:none;font-weight:bold">{escape(label)}</a></p>')


ROLE_FR = {"admin": "Administrateur", "moderator": "Modérateur", "finance": "Finance", "super_admin": "Super Admin"}


def invitation_email(role: str, url: str, inviter: str, message: str, expires_fr: str):
    msg = f'<p style="background:#F4F1EC;padding:12px;border-radius:8px">« {escape(message)} »</p>' if message else ""
    inner = (f"<p>{escape(inviter)} vous invite à rejoindre l'équipe KWABO avec le rôle "
             f"<strong>{escape(ROLE_FR.get(role, role))}</strong>.</p>{msg}"
             f"{_button(url, 'Créer mon compte')}"
             f"<p>Ce lien est personnel, à usage unique et valable 48 heures (jusqu'au {escape(expires_fr)}).</p>"
             "<p>Si vous n'attendiez pas cette invitation, ignorez simplement cet e-mail.</p>")
    return "Invitation à rejoindre l'équipe KWABO", _wrap("Vous êtes invité(e) dans l'équipe KWABO", inner)


def activation_email(url: str, expires_fr: str):
    inner = ("<p>Ce lien permet d'activer le compte Super Admin de la plateforme KWABO associé à cette adresse.</p>"
             f"{_button(url, 'Activer mon compte Super Admin')}"
             f"<p>Lien à usage unique, valable 48 heures (jusqu'au {escape(expires_fr)}). "
             "La double authentification sera configurée juste après.</p>"
             "<p>Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : rien ne sera activé.</p>")
    return "Activation du compte Super Admin KWABO", _wrap("Activation du compte Super Admin", inner)


def security_email(title: str, text: str):
    return f"KWABO — {title}", _wrap(title, f"<p>{escape(text)}</p><p>Si ce n'est pas vous, contactez immédiatement le Super Admin KWABO.</p>")
