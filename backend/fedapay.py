"""FedaPay Mobile Money integration (MTN MoMo / Moov Money, Benin).
Active only when FEDAPAY_SECRET_KEY is configured; otherwise the app keeps
the simulated payment flow. Keys are sandbox first, then live.
"""
import os
import logging

import httpx

logger = logging.getLogger("kwabo.fedapay")


def _base() -> str:
    env = (os.environ.get("FEDAPAY_ENV") or "sandbox").strip()
    return "https://api.fedapay.com/v1" if env == "live" else "https://sandbox-api.fedapay.com/v1"


def secret() -> str:
    return (os.environ.get("FEDAPAY_SECRET_KEY") or "").strip()


def enabled() -> bool:
    return bool(secret())


def _headers() -> dict:
    return {"Authorization": f"Bearer {secret()}", "Content-Type": "application/json"}


async def create_transaction(order: dict, buyer: dict) -> dict:
    """Create a FedaPay transaction + payment token. Returns {transaction_id, payment_url}."""
    public_api = (os.environ.get("PUBLIC_API_URL") or "").rstrip("/")
    phone = "".join(ch for ch in (buyer.get("phone") or "") if ch.isdigit()) or "0"
    names = (buyer.get("name") or "Client KWABO").split(" ", 1)
    payload = {
        "description": f"KWABO commande {order['order_id']}",
        "amount": int(order["breakdown"]["buyerTotal"]),
        "currency": {"iso": "XOF"},
        "callback_url": f"{public_api}/api/webhooks/fedapay/return",
        "custom_metadata": {"order_id": order["order_id"]},
        "customer": {
            "firstname": names[0],
            "lastname": names[1] if len(names) > 1 else names[0],
            "email": buyer.get("email") or f"{buyer['user_id']}@kwabo.bj",
            "phone_number": {"number": int(phone), "country": "bj"},
        },
    }
    async with httpx.AsyncClient(timeout=25) as c:
        r = await c.post(f"{_base()}/transactions", headers=_headers(), json=payload)
        r.raise_for_status()
        tx = r.json().get("v1/transaction") or r.json().get("transaction") or r.json()
        tx_id = tx.get("id")
        t = await c.post(f"{_base()}/transactions/{tx_id}/token", headers=_headers())
        t.raise_for_status()
        token = t.json()
    return {"transaction_id": tx_id, "payment_url": token.get("url"), "reference": tx.get("reference")}


async def get_transaction(tx_id) -> dict:
    async with httpx.AsyncClient(timeout=25) as c:
        r = await c.get(f"{_base()}/transactions/{tx_id}", headers=_headers())
        r.raise_for_status()
        data = r.json()
    return data.get("v1/transaction") or data.get("transaction") or data


def verify_signature(raw: bytes, signature: str) -> bool:
    """Best-effort signature verification using fedapay-connector if present.
    Payment is always re-confirmed by fetching the transaction from FedaPay, so
    this is defense-in-depth rather than the sole guarantee."""
    secret_hook = (os.environ.get("FEDAPAY_WEBHOOK_SECRET") or "").strip()
    if not secret_hook:
        return True
    try:
        from fedapay_connector import FedapayConnector  # type: ignore
        FedapayConnector().verify_signature(raw, signature)
        return True
    except ImportError:
        logger.warning("fedapay-connector not installed; relying on API re-fetch only")
        return True
    except Exception as e:
        logger.error("FedaPay signature verification failed: %s", e)
        return False
