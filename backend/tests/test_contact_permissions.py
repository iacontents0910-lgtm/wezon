"""KWABO — Order-scoped contact-sharing permissions (new feature).

Covers:
- Phone in conversation WITHOUT order -> 423 CHAT_SUSPENDED, then admin lift.
- Paid order -> phone in conversation -> 403 CONTACT_BLOCKED with request_permission True + order_id, NO suspension.
- POST /orders/{oid}/contact-permissions edge cases (short justif, empty cats, duplicate pending, non-party 404).
- GET /orders/{oid}/contact-permissions and GET /conversations/{cid}/contact-permission.
- Admin tabs pending/active/history + risk_incidents + search.
- Moderator approving EMAIL -> 403; admin EMAIL without reason -> 400; admin approve PHONE+MEETING_POINT -> PARTIALLY_APPROVED ~72h.
- Non-staff hitting admin routes -> 403; audit log entries.
- After approval: phone message passes (200); WhatsApp/email/payment-bypass blocked; phone in another conversation still blocked.
- Receipt confirmation expires the permission; phone blocked again.
- PATCH /admin/settings contact_permission_hours=24 -> new permission expires ~24h; restore to 72.
- Revoke works; cleanup.
"""
import os
import time
import uuid
from datetime import datetime, timezone

import pytest
import requests

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
TIMEOUT = 60


def hdr(auth):
    return {"Authorization": f"Bearer {auth['token']}"}


def jh(auth):
    return {"Authorization": f"Bearer {auth['token']}", "Content-Type": "application/json"}


def _lift_all(api_client, admin_auth, uid):
    """Clear any active suspension for a user by direct admin update (idempotent)."""
    rows = api_client.get(f"{BASE_URL}/api/admin/security/attempts", headers=hdr(admin_auth), timeout=TIMEOUT).json()
    for r in rows:
        if r.get("user_id") == uid and r.get("user_suspended_until"):
            api_client.post(f"{BASE_URL}/api/admin/security/attempts/{r['attempt_id']}/action",
                            json={"action": "lift"}, headers=jh(admin_auth), timeout=TIMEOUT)
            break


def _uid(auth):
    return auth["user"]["user_id"]


# Shared state across classes (we run serial — see pytest.ini note).
_state = {}


# ----------------------------------------------------------------- Fixtures ---
@pytest.fixture(scope="module")
def ctx(api_client, admin_auth, afi_auth, koffi_auth):
    r = api_client.post(f"{BASE_URL}/api/auth/login",
                        json={"email": "mariam@kwabo.bj", "password": "kwabo1234"}, timeout=TIMEOUT)
    assert r.status_code == 200, r.text
    return {"admin": admin_auth, "afi": afi_auth, "koffi": koffi_auth, "mariam": r.json()}


@pytest.fixture(scope="module")
def _approved_listing(api_client, ctx):
    """Fresh approved listing by afi — reused across tests."""
    body = {
        "title": f"TEST_CP_{uuid.uuid4().hex[:6]}", "category": "mode", "subcategory": "mode",
        "brand": "x", "model": "y", "price": 10000, "city": "Cotonou", "condition": "neuf",
        "description": "produit", "delivery_modes": ["hand"], "photos": [],
        "declarations": {"ownership": True, "responsibility": True, "legality": True},
    }
    r = api_client.post(f"{BASE_URL}/api/listings", json=body, headers=jh(ctx["afi"]), timeout=TIMEOUT)
    assert r.status_code == 200, r.text
    lst = r.json()
    rm = api_client.post(f"{BASE_URL}/api/admin/listings/{lst['listing_id']}/moderate",
                         json={"decision": "approve"}, headers=jh(ctx["admin"]), timeout=TIMEOUT)
    assert rm.status_code == 200
    return lst


@pytest.fixture(scope="module")
def _no_order_listing(api_client, ctx):
    """Separate listing used ONLY to test the WITHOUT-order suspension path."""
    body = {
        "title": f"TEST_CPNO_{uuid.uuid4().hex[:6]}", "category": "mode", "subcategory": "mode",
        "brand": "x", "model": "y", "price": 10000, "city": "Cotonou", "condition": "neuf",
        "description": "sans commande", "delivery_modes": ["hand"], "photos": [],
        "declarations": {"ownership": True, "responsibility": True, "legality": True},
    }
    r = api_client.post(f"{BASE_URL}/api/listings", json=body, headers=jh(ctx["afi"]), timeout=TIMEOUT)
    assert r.status_code == 200
    lst = r.json()
    rm = api_client.post(f"{BASE_URL}/api/admin/listings/{lst['listing_id']}/moderate",
                         json={"decision": "approve"}, headers=jh(ctx["admin"]), timeout=TIMEOUT)
    assert rm.status_code == 200
    return lst


@pytest.fixture(scope="module")
def paid_order(api_client, ctx, _approved_listing):
    """koffi orders + pays (simulated)."""
    _lift_all(api_client, ctx["admin"], _uid(ctx["koffi"]))
    # Create conversation first (so we have a stable cid)
    rc = api_client.post(f"{BASE_URL}/api/conversations",
                         json={"listing_id": _approved_listing["listing_id"]},
                         headers=jh(ctx["koffi"]), timeout=TIMEOUT)
    assert rc.status_code == 200, rc.text
    cid = rc.json()["conversation_id"]
    r = api_client.post(f"{BASE_URL}/api/orders",
                        json={"listing_id": _approved_listing["listing_id"], "delivery_mode": "hand", "payment_method": "mtn"},
                        headers=jh(ctx["koffi"]), timeout=TIMEOUT)
    assert r.status_code == 200, r.text
    oid = r.json()["order_id"]
    rp = api_client.post(f"{BASE_URL}/api/orders/{oid}/pay", headers=jh(ctx["koffi"]), timeout=TIMEOUT)
    assert rp.status_code == 200, rp.text
    return {"oid": oid, "cid": cid, "listing": _approved_listing}


# ===================================== 1. Phone without order -> suspension ===
class TestPhoneWithoutOrder:
    def test_phone_without_order_suspends(self, api_client, ctx, _no_order_listing):
        # Fresh conversation unrelated to any paid order; koffi starts conversation
        _lift_all(api_client, ctx["admin"], _uid(ctx["koffi"]))
        r = api_client.post(f"{BASE_URL}/api/conversations",
                            json={"listing_id": _no_order_listing["listing_id"]},
                            headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        assert r.status_code == 200, r.text
        cid = r.json()["conversation_id"]

        # Phone number — strong hit, BLOCKED => USER_SUSPENDED path -> 423
        rm = api_client.post(f"{BASE_URL}/api/conversations/{cid}/messages",
                             json={"text": "Appelle-moi au 01 66 31 81 92."},
                             headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        assert rm.status_code == 423, f"expected 423 CHAT_SUSPENDED, got {rm.status_code} {rm.text}"
        detail = rm.json()["detail"]
        assert detail.get("code") == "CHAT_SUSPENDED"

        # Chat-status confirms suspension
        st = api_client.get(f"{BASE_URL}/api/me/chat-status", headers=hdr(ctx["koffi"]), timeout=TIMEOUT).json()
        assert st["suspended"] is True

        # Admin lifts
        _lift_all(api_client, ctx["admin"], _uid(ctx["koffi"]))
        st = api_client.get(f"{BASE_URL}/api/me/chat-status", headers=hdr(ctx["koffi"]), timeout=TIMEOUT).json()
        assert st["suspended"] is False


# ===================================== 2. Phone with paid order -> 403 (no sanction) =
class TestPhoneWithOrder:
    def test_phone_with_order_blocked_no_sanction(self, api_client, ctx, paid_order):
        _lift_all(api_client, ctx["admin"], _uid(ctx["koffi"]))
        rm = api_client.post(f"{BASE_URL}/api/conversations/{paid_order['cid']}/messages",
                             json={"text": "Appelle-moi au 01 66 31 81 92."},
                             headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        assert rm.status_code == 403, rm.text
        d = rm.json()["detail"]
        assert d.get("code") == "CONTACT_BLOCKED"
        assert d.get("request_permission") is True
        assert d.get("order_id") == paid_order["oid"]

        # Chat NOT suspended
        st = api_client.get(f"{BASE_URL}/api/me/chat-status", headers=hdr(ctx["koffi"]), timeout=TIMEOUT).json()
        assert st["suspended"] is False


# ===================================== 3. Permission request endpoints ========
class TestRequestEndpoints:
    def test_request_edge_cases_and_create(self, api_client, ctx, paid_order):
        oid = paid_order["oid"]
        # Short justification -> 400
        r = api_client.post(f"{BASE_URL}/api/orders/{oid}/contact-permissions",
                            json={"categories": ["PHONE"], "justification": "court"},
                            headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        assert r.status_code == 400, r.text

        # Empty categories -> 400
        r = api_client.post(f"{BASE_URL}/api/orders/{oid}/contact-permissions",
                            json={"categories": [], "justification": "justification suffisamment longue"},
                            headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        assert r.status_code == 400

        # Non-party -> 404
        r = api_client.post(f"{BASE_URL}/api/orders/{oid}/contact-permissions",
                            json={"categories": ["PHONE"], "justification": "justification suffisamment longue"},
                            headers=jh(ctx["mariam"]), timeout=TIMEOUT)
        assert r.status_code == 404

        # Valid request
        r = api_client.post(f"{BASE_URL}/api/orders/{oid}/contact-permissions",
                            json={"categories": ["PHONE", "MEETING_POINT"],
                                  "justification": "Rendez-vous samedi au marche Dantokpa"},
                            headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        assert r.status_code == 200, r.text
        p = r.json()
        assert p["status"] == "PENDING"
        assert set(p["requested"]) == {"PHONE", "MEETING_POINT"}
        _state["pid"] = p["permission_id"]

        # Duplicate pending -> 400
        r2 = api_client.post(f"{BASE_URL}/api/orders/{oid}/contact-permissions",
                             json={"categories": ["PHONE"], "justification": "autre justification longue"},
                             headers=jh(ctx["afi"]), timeout=TIMEOUT)
        assert r2.status_code == 400

    def test_get_order_and_conversation_permission(self, api_client, ctx, paid_order):
        r1 = api_client.get(f"{BASE_URL}/api/orders/{paid_order['oid']}/contact-permissions",
                            headers=hdr(ctx["koffi"]), timeout=TIMEOUT)
        assert r1.status_code == 200
        v1 = r1.json()
        assert v1["pending"] is not None and v1["pending"]["status"] == "PENDING"

        r2 = api_client.get(f"{BASE_URL}/api/conversations/{paid_order['cid']}/contact-permission",
                            headers=hdr(ctx["afi"]), timeout=TIMEOUT)
        assert r2.status_code == 200
        assert r2.json()["pending"]["status"] == "PENDING"


# ===================================== 4. Admin tabs + decide + role gating ===
class TestAdminDecide:
    def test_non_staff_cannot_list(self, api_client, ctx):
        r = api_client.get(f"{BASE_URL}/api/admin/contact-permissions", headers=hdr(ctx["koffi"]), timeout=TIMEOUT)
        assert r.status_code == 403

    def test_pending_tab_shows_request(self, api_client, ctx, paid_order):
        r = api_client.get(f"{BASE_URL}/api/admin/contact-permissions?tab=pending",
                           headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        assert r.status_code == 200
        rows = r.json()
        ids = [p["permission_id"] for p in rows]
        assert _state["pid"] in ids
        row = next(p for p in rows if p["permission_id"] == _state["pid"])
        assert "risk_incidents" in row
        assert row["order_status"] in ("FUNDS_HELD", "SELLER_NOTIFIED", "ORDER_PROCESSING", "SHIPPED",
                                       "DELIVERED", "AWAITING_RECEIPT_CONFIRMATION")

        # Search filter
        r2 = api_client.get(f"{BASE_URL}/api/admin/contact-permissions?tab=pending&q={paid_order['oid'][-6:]}",
                            headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        assert r2.status_code == 200
        assert any(p["permission_id"] == _state["pid"] for p in r2.json())

    def test_moderator_cannot_grant_email(self, api_client, ctx):
        # Promote mariam to moderator
        r = api_client.post(f"{BASE_URL}/api/admin/team/assign",
                            json={"email": "mariam@kwabo.bj", "role": "moderator"},
                            headers=jh(ctx["admin"]), timeout=TIMEOUT)
        assert r.status_code == 200, r.text
        # Re-login mariam to refresh token role
        rl = api_client.post(f"{BASE_URL}/api/auth/login",
                             json={"email": "mariam@kwabo.bj", "password": "kwabo1234"}, timeout=TIMEOUT)
        assert rl.status_code == 200
        mod = rl.json()
        assert mod["user"]["role"] == "moderator"

        rd = api_client.post(f"{BASE_URL}/api/admin/contact-permissions/{_state['pid']}/decide",
                             json={"decision": "approve", "categories": ["EMAIL"], "reason": "test"},
                             headers=jh(mod), timeout=TIMEOUT)
        assert rd.status_code == 403, rd.text

        # Restore
        api_client.post(f"{BASE_URL}/api/admin/team/assign",
                        json={"email": "mariam@kwabo.bj", "role": "user"},
                        headers=jh(ctx["admin"]), timeout=TIMEOUT)

    def test_admin_email_without_reason_rejected(self, api_client, ctx):
        rd = api_client.post(f"{BASE_URL}/api/admin/contact-permissions/{_state['pid']}/decide",
                             json={"decision": "approve", "categories": ["EMAIL"]},
                             headers=jh(ctx["admin"]), timeout=TIMEOUT)
        assert rd.status_code == 400, rd.text

    def test_admin_approve_phone_only(self, api_client, ctx, paid_order):
        rd = api_client.post(f"{BASE_URL}/api/admin/contact-permissions/{_state['pid']}/decide",
                             json={"decision": "approve", "categories": ["PHONE", "MEETING_POINT"]},
                             headers=jh(ctx["admin"]), timeout=TIMEOUT)
        assert rd.status_code == 200, rd.text
        assert rd.json()["status"] in ("APPROVED", "PARTIALLY_APPROVED")

        # View permission
        r = api_client.get(f"{BASE_URL}/api/orders/{paid_order['oid']}/contact-permissions",
                           headers=hdr(ctx["koffi"]), timeout=TIMEOUT).json()
        active = r["active"]
        assert active is not None and set(active["granted"]) == {"PHONE", "MEETING_POINT"}
        # ~72h expiry
        exp = datetime.fromisoformat(active["expires_at"])
        hours = (exp - datetime.now(timezone.utc)).total_seconds() / 3600
        assert 70 < hours < 74, f"expected ~72h, got {hours}"


# ===================================== 5. After approval: message rules =======
class TestPostApprovalRules:
    def test_phone_allowed_in_this_conversation(self, api_client, ctx, paid_order):
        rm = api_client.post(f"{BASE_URL}/api/conversations/{paid_order['cid']}/messages",
                             json={"text": "Mon numero : 01 66 31 81 92, retrouve-moi au point."},
                             headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        assert rm.status_code == 200, rm.text

    def test_whatsapp_still_blocked(self, api_client, ctx, paid_order):
        rm = api_client.post(f"{BASE_URL}/api/conversations/{paid_order['cid']}/messages",
                             json={"text": "Ecris-moi sur WhatsApp"},
                             headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        assert rm.status_code == 403, rm.text

    def test_email_still_blocked(self, api_client, ctx, paid_order):
        rm = api_client.post(f"{BASE_URL}/api/conversations/{paid_order['cid']}/messages",
                             json={"text": "jean.dupont@gmail.com"},
                             headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        assert rm.status_code == 403, rm.text

    def test_payment_bypass_still_blocked(self, api_client, ctx, paid_order):
        rm = api_client.post(f"{BASE_URL}/api/conversations/{paid_order['cid']}/messages",
                             json={"text": "on regle directement hors kwabo"},
                             headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        # Payment bypass bypasses the order-permission branch and always blocks.
        # If the user accumulated prior strikes, the engine may escalate to 423.
        assert rm.status_code in (403, 423), rm.text
        if rm.status_code == 423:
            _lift_all(api_client, ctx["admin"], _uid(ctx["koffi"]))

    def test_phone_in_other_conversation_still_blocked(self, api_client, ctx, _no_order_listing):
        # Separate conversation on different listing has no permission
        r = api_client.post(f"{BASE_URL}/api/conversations",
                            json={"listing_id": _no_order_listing["listing_id"]},
                            headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        assert r.status_code == 200
        cid2 = r.json()["conversation_id"]
        rm = api_client.post(f"{BASE_URL}/api/conversations/{cid2}/messages",
                             json={"text": "Mon numero 01 66 31 81 92."},
                             headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        # Either BLOCKED or CHAT_SUSPENDED — the key is that it's NOT 200.
        assert rm.status_code in (403, 423), rm.text
        if rm.status_code == 423:
            _lift_all(api_client, ctx["admin"], _uid(ctx["koffi"]))


# ===================================== 6. Receipt confirmation expires it =====
class TestReceiptExpires:
    def test_receipt_confirmed_expires_permission(self, api_client, ctx, paid_order):
        oid = paid_order["oid"]
        # Seller ships
        rt = api_client.post(f"{BASE_URL}/api/orders/{oid}/transition",
                             json={"to": "SHIPPED"}, headers=jh(ctx["afi"]), timeout=TIMEOUT)
        assert rt.status_code == 200, rt.text

        # Buyer fetches receipt code, seller submits
        rb = api_client.get(f"{BASE_URL}/api/orders/{oid}", headers=hdr(ctx["koffi"]), timeout=TIMEOUT).json()
        code = rb["receipt_code"]
        rc = api_client.post(f"{BASE_URL}/api/orders/{oid}/receipt-code",
                             json={"code": code}, headers=jh(ctx["afi"]), timeout=TIMEOUT)
        assert rc.status_code == 200, rc.text

        # Permission -> EXPIRED on next sweep (triggered by GET)
        v = api_client.get(f"{BASE_URL}/api/orders/{oid}/contact-permissions",
                           headers=hdr(ctx["koffi"]), timeout=TIMEOUT).json()
        assert v["active"] is None
        assert v["last"]["status"] in ("EXPIRED", "REVOKED")

        # Phone message now blocked again — order no longer in REQUEST_STAGES, so NO request_permission
        rm = api_client.post(f"{BASE_URL}/api/conversations/{paid_order['cid']}/messages",
                             json={"text": "Appelle au 01 66 31 81 92."},
                             headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        assert rm.status_code in (403, 423), rm.text
        if rm.status_code == 423:
            _lift_all(api_client, ctx["admin"], _uid(ctx["koffi"]))


# ===================================== 7. Settings contact_permission_hours ===
class TestSettingsHours:
    def test_hours_setting_applied_and_restored(self, api_client, ctx):
        # Change to 24
        r = api_client.patch(f"{BASE_URL}/api/admin/settings",
                             json={"contact_permission_hours": 24},
                             headers=jh(ctx["admin"]), timeout=TIMEOUT)
        assert r.status_code == 200, r.text
        assert r.json()["contact_permission_hours"] == 24

        # New listing + order + permission to validate 24h expiry
        body = {
            "title": f"TEST_CPH_{uuid.uuid4().hex[:6]}", "category": "mode", "subcategory": "mode",
            "brand": "x", "model": "y", "price": 10000, "city": "Cotonou", "condition": "neuf",
            "description": "produit", "delivery_modes": ["hand"], "photos": [],
            "declarations": {"ownership": True, "responsibility": True, "legality": True},
        }
        lst = api_client.post(f"{BASE_URL}/api/listings", json=body, headers=jh(ctx["afi"]), timeout=TIMEOUT).json()
        api_client.post(f"{BASE_URL}/api/admin/listings/{lst['listing_id']}/moderate",
                        json={"decision": "approve"}, headers=jh(ctx["admin"]), timeout=TIMEOUT)

        _lift_all(api_client, ctx["admin"], _uid(ctx["koffi"]))
        o = api_client.post(f"{BASE_URL}/api/orders",
                            json={"listing_id": lst["listing_id"], "delivery_mode": "hand", "payment_method": "mtn"},
                            headers=jh(ctx["koffi"]), timeout=TIMEOUT).json()
        api_client.post(f"{BASE_URL}/api/orders/{o['order_id']}/pay",
                        headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        pr = api_client.post(f"{BASE_URL}/api/orders/{o['order_id']}/contact-permissions",
                             json={"categories": ["PHONE"],
                                   "justification": "test duree parametre 24 heures"},
                             headers=jh(ctx["koffi"]), timeout=TIMEOUT).json()
        pid = pr["permission_id"]
        rd = api_client.post(f"{BASE_URL}/api/admin/contact-permissions/{pid}/decide",
                             json={"decision": "approve", "categories": ["PHONE"]},
                             headers=jh(ctx["admin"]), timeout=TIMEOUT)
        assert rd.status_code == 200

        active = api_client.get(f"{BASE_URL}/api/orders/{o['order_id']}/contact-permissions",
                                headers=hdr(ctx["koffi"]), timeout=TIMEOUT).json()["active"]
        hours = (datetime.fromisoformat(active["expires_at"]) - datetime.now(timezone.utc)).total_seconds() / 3600
        assert 22 < hours < 26, f"expected ~24h, got {hours}"

        # Revoke works
        rv = api_client.post(f"{BASE_URL}/api/admin/contact-permissions/{pid}/revoke",
                             json={"reason": "test"}, headers=jh(ctx["admin"]), timeout=TIMEOUT)
        assert rv.status_code == 200

        # Empty revoke reason -> 400
        # (make a new permission to revoke-fail against)
        pr2 = api_client.post(f"{BASE_URL}/api/orders/{o['order_id']}/contact-permissions",
                              json={"categories": ["PHONE"], "justification": "deuxieme demande apres revoke"},
                              headers=jh(ctx["koffi"]), timeout=TIMEOUT).json()
        api_client.post(f"{BASE_URL}/api/admin/contact-permissions/{pr2['permission_id']}/decide",
                        json={"decision": "approve", "categories": ["PHONE"]},
                        headers=jh(ctx["admin"]), timeout=TIMEOUT)
        rv2 = api_client.post(f"{BASE_URL}/api/admin/contact-permissions/{pr2['permission_id']}/revoke",
                              json={"reason": "   "}, headers=jh(ctx["admin"]), timeout=TIMEOUT)
        assert rv2.status_code == 400

        # Restore 72h
        rs = api_client.patch(f"{BASE_URL}/api/admin/settings",
                              json={"contact_permission_hours": 72},
                              headers=jh(ctx["admin"]), timeout=TIMEOUT)
        assert rs.status_code == 200
        assert rs.json()["contact_permission_hours"] == 72


# ===================================== 8. Reject path =========================
class TestRejectPath:
    def test_reject_decision(self, api_client, ctx):
        # Fresh listing + order + request
        body = {
            "title": f"TEST_CPREJ_{uuid.uuid4().hex[:6]}", "category": "mode", "subcategory": "mode",
            "brand": "x", "model": "y", "price": 10000, "city": "Cotonou", "condition": "neuf",
            "description": "produit", "delivery_modes": ["hand"], "photos": [],
            "declarations": {"ownership": True, "responsibility": True, "legality": True},
        }
        lst = api_client.post(f"{BASE_URL}/api/listings", json=body, headers=jh(ctx["afi"]), timeout=TIMEOUT).json()
        api_client.post(f"{BASE_URL}/api/admin/listings/{lst['listing_id']}/moderate",
                        json={"decision": "approve"}, headers=jh(ctx["admin"]), timeout=TIMEOUT)
        o = api_client.post(f"{BASE_URL}/api/orders",
                            json={"listing_id": lst["listing_id"], "delivery_mode": "hand", "payment_method": "mtn"},
                            headers=jh(ctx["koffi"]), timeout=TIMEOUT).json()
        api_client.post(f"{BASE_URL}/api/orders/{o['order_id']}/pay",
                        headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        pr = api_client.post(f"{BASE_URL}/api/orders/{o['order_id']}/contact-permissions",
                             json={"categories": ["PHONE"],
                                   "justification": "demande qui sera refusee par KWABO"},
                             headers=jh(ctx["koffi"]), timeout=TIMEOUT).json()
        rd = api_client.post(f"{BASE_URL}/api/admin/contact-permissions/{pr['permission_id']}/decide",
                             json={"decision": "reject", "reason": "pas necessaire"},
                             headers=jh(ctx["admin"]), timeout=TIMEOUT)
        assert rd.status_code == 200
        assert rd.json()["status"] == "REJECTED"


# ===================================== 9. Audit log ===========================
class TestAuditLog:
    def test_audit_entries_exist(self, api_client, ctx):
        r = api_client.get(f"{BASE_URL}/api/admin/audit?table=contact_permissions",
                           headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        assert r.status_code == 200
        rows = r.json()
        actions = {row.get("action") for row in rows}
        # At least request + a decision + a revoke should be audited by the end of the suite
        assert any(a and a.startswith("contact_permission.") for a in actions), actions
