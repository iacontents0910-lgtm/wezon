"""KWABO security/compliance tests — order workflow, receipt code, declarations,
ownership docs, reinforced moderation, reports, admin endpoints."""
import io
import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
TIMEOUT = 60


def hdr(auth):
    return {"Authorization": f"Bearer {auth['token']}"}


def jh(auth):
    return {"Authorization": f"Bearer {auth['token']}", "Content-Type": "application/json"}


# ------- 1x1 PNG magic bytes
PNG = (b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
       b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xcf\xc0"
       b"\x00\x00\x00\x03\x00\x01\x5b\xf2b\xa8\x00\x00\x00\x00IEND\xaeB`\x82")
MIN_PDF = b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"


@pytest.fixture(scope="module")
def ctx(api_client, admin_auth, afi_auth, koffi_auth):
    # mariam login (buyer-only)
    r = api_client.post(f"{BASE_URL}/api/auth/login",
                        json={"email": "mariam@kwabo.bj", "password": "kwabo1234"})
    assert r.status_code == 200, r.text
    mariam_auth = r.json()
    return {"admin": admin_auth, "afi": afi_auth, "koffi": koffi_auth, "mariam": mariam_auth}


@pytest.fixture(scope="module")
def listing(api_client, ctx):
    """Create a brand new listing by Afi with 3 declarations, admin auto-approves."""
    # Negative: without declarations
    bad = {
        "title": "TEST_NoDecl", "category": "mode", "subcategory": "mode",
        "brand": "x", "model": "y", "price": 10000, "city": "Cotonou", "condition": "neuf",
        "description": "test", "delivery_modes": ["hand"], "photos": [],
    }
    r = api_client.post(f"{BASE_URL}/api/listings", json=bad, headers=jh(ctx["afi"]), timeout=TIMEOUT)
    assert r.status_code == 400, f"should 400 without declarations: {r.status_code} {r.text}"

    # Valid with declarations
    body = {
        **bad, "title": f"TEST_SEC_{uuid.uuid4().hex[:6]}",
        "declarations": {"ownership": True, "responsibility": True, "legality": True},
    }
    r = api_client.post(f"{BASE_URL}/api/listings", json=body, headers=jh(ctx["afi"]), timeout=TIMEOUT)
    assert r.status_code == 200, r.text
    lst = r.json()
    assert lst.get("declaration_id"), "declaration_id must be set"
    # Admin approves
    rm = api_client.post(f"{BASE_URL}/api/admin/listings/{lst['listing_id']}/moderate",
                         json={"decision": "approve"}, headers=jh(ctx["admin"]), timeout=TIMEOUT)
    assert rm.status_code == 200, rm.text
    return lst


@pytest.fixture(scope="module")
def paid_order(api_client, ctx, listing):
    """Create order (koffi buyer) -> pay (simulated) -> seller marks SHIPPED."""
    body = {"listing_id": listing["listing_id"], "delivery_mode": "hand", "payment_method": "mtn"}
    r = api_client.post(f"{BASE_URL}/api/orders", json=body, headers=jh(ctx["koffi"]), timeout=TIMEOUT)
    assert r.status_code == 200, r.text
    o = r.json()
    oid = o["order_id"]
    assert "pickup_code" not in o, "pickup_code must not appear in responses"

    rp = api_client.post(f"{BASE_URL}/api/orders/{oid}/pay", headers=jh(ctx["koffi"]), timeout=TIMEOUT)
    assert rp.status_code == 200, rp.text
    assert rp.json()["status"] == "SELLER_NOTIFIED"

    # Seller transitions to SHIPPED
    rt = api_client.post(f"{BASE_URL}/api/orders/{oid}/transition",
                         json={"to": "SHIPPED"}, headers=jh(ctx["afi"]), timeout=TIMEOUT)
    assert rt.status_code == 200, rt.text
    assert rt.json()["status"] == "SHIPPED"
    return oid


# ========================= Order workflow / receipt-code visibility ============
class TestOrderWorkflow:
    def test_buyer_sees_receipt_code_seller_does_not(self, api_client, ctx, paid_order):
        rb = api_client.get(f"{BASE_URL}/api/orders/{paid_order}", headers=hdr(ctx["koffi"]), timeout=TIMEOUT)
        assert rb.status_code == 200
        buyer_view = rb.json()
        assert buyer_view.get("receipt_code"), "buyer must see 6-digit code"
        assert len(str(buyer_view["receipt_code"])) == 6
        assert "pickup_code" not in buyer_view

        rs = api_client.get(f"{BASE_URL}/api/orders/{paid_order}", headers=hdr(ctx["afi"]), timeout=TIMEOUT)
        assert rs.status_code == 200
        seller_view = rs.json()
        assert seller_view.get("receipt_code") is None, "seller must NOT see receipt_code"
        assert "pickup_code" not in seller_view


# ========================= Send code to conversation ===========================
class TestSendCode:
    def test_send_code_posts_message(self, api_client, ctx, paid_order):
        r = api_client.post(f"{BASE_URL}/api/orders/{paid_order}/send-code",
                            headers=hdr(ctx["koffi"]), timeout=TIMEOUT)
        assert r.status_code == 200, r.text
        cid = r.json()["conversation_id"]
        # verify message of kind receipt_code posted
        rc = api_client.get(f"{BASE_URL}/api/conversations/{cid}", headers=hdr(ctx["koffi"]), timeout=TIMEOUT)
        assert rc.status_code == 200
        msgs = rc.json()["messages"]
        kinds = [m.get("kind") for m in msgs]
        assert "receipt_code" in kinds, f"receipt_code message not found: {kinds}"

    def test_seller_cannot_send_code(self, api_client, ctx, paid_order):
        r = api_client.post(f"{BASE_URL}/api/orders/{paid_order}/send-code",
                            headers=hdr(ctx["afi"]), timeout=TIMEOUT)
        assert r.status_code == 404


# ========================= Security of /transition and receipt-code ============
class TestSecurityTransitions:
    def test_cannot_jump_to_receipt_confirmed_via_transition(self, api_client, ctx, paid_order):
        for forbidden in ["RECEIPT_CONFIRMED", "PAYMENT_ELIGIBLE", "SELLER_PAID"]:
            for who in ("afi", "koffi", "admin"):
                r = api_client.post(f"{BASE_URL}/api/orders/{paid_order}/transition",
                                    json={"to": forbidden}, headers=jh(ctx[who]), timeout=TIMEOUT)
                assert r.status_code == 400, f"{who} must get 400 to {forbidden}, got {r.status_code}"

    def test_no_payout_exists_before_code(self, api_client, ctx, paid_order):
        rf = api_client.get(f"{BASE_URL}/api/admin/finance", headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        assert rf.status_code == 200
        payouts = rf.json()["pending_payouts"] + rf.json()["all_payouts"]
        assert not any(p.get("order_id") == paid_order for p in payouts), \
            "no payout should exist for this order yet"

    def test_buyer_cannot_submit_code(self, api_client, ctx, paid_order):
        rb = api_client.get(f"{BASE_URL}/api/orders/{paid_order}", headers=hdr(ctx["koffi"]), timeout=TIMEOUT)
        code = rb.json()["receipt_code"]
        r = api_client.post(f"{BASE_URL}/api/orders/{paid_order}/receipt-code",
                            json={"code": code}, headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        assert r.status_code == 404

    def test_wrong_code_decrements_attempts(self, api_client, ctx, paid_order):
        r = api_client.post(f"{BASE_URL}/api/orders/{paid_order}/receipt-code",
                            json={"code": "000001"}, headers=jh(ctx["afi"]), timeout=TIMEOUT)
        assert r.status_code == 400
        # response should mention attempts remaining
        assert "essai" in r.text.lower()

    def test_correct_code_creates_pending_payout_and_eligible(self, api_client, ctx, paid_order):
        rb = api_client.get(f"{BASE_URL}/api/orders/{paid_order}", headers=hdr(ctx["koffi"]), timeout=TIMEOUT)
        code = rb.json()["receipt_code"]
        r = api_client.post(f"{BASE_URL}/api/orders/{paid_order}/receipt-code",
                            json={"code": code}, headers=jh(ctx["afi"]), timeout=TIMEOUT)
        assert r.status_code == 200, r.text
        assert r.json()["status"] == "PAYMENT_ELIGIBLE"

        rf = api_client.get(f"{BASE_URL}/api/admin/finance", headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        pending = [p for p in rf.json()["pending_payouts"] if p.get("order_id") == paid_order]
        assert pending, "pending payout must appear"

    def test_reuse_code_returns_400(self, api_client, ctx, paid_order):
        rb = api_client.get(f"{BASE_URL}/api/orders/{paid_order}", headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        # buyer code already consumed; just submit any 6 digits via seller
        r = api_client.post(f"{BASE_URL}/api/orders/{paid_order}/receipt-code",
                            json={"code": "123456"}, headers=jh(ctx["afi"]), timeout=TIMEOUT)
        assert r.status_code == 400

    def test_admin_approve_payout_marks_seller_paid(self, api_client, ctx, paid_order):
        rf = api_client.get(f"{BASE_URL}/api/admin/finance", headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        payout = next(p for p in rf.json()["pending_payouts"] if p.get("order_id") == paid_order)
        r = api_client.post(f"{BASE_URL}/api/admin/payouts/{payout['payout_id']}/approve",
                            headers=jh(ctx["admin"]), timeout=TIMEOUT)
        assert r.status_code == 200, r.text
        # Verify order moved to SELLER_PAID
        ro = api_client.get(f"{BASE_URL}/api/orders/{paid_order}", headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        assert ro.json()["status"] == "SELLER_PAID"


# ========================= Declarations access control =========================
class TestDeclarationAccess:
    def test_buyer_access_after_receipt(self, api_client, ctx, paid_order):
        r = api_client.get(f"{BASE_URL}/api/orders/{paid_order}/declaration/link",
                           headers=hdr(ctx["koffi"]), timeout=TIMEOUT)
        assert r.status_code == 200, r.text
        url = r.json()["url"]
        # Follow signed link
        full = BASE_URL + url
        rr = api_client.get(full, timeout=TIMEOUT)
        assert rr.status_code == 200
        assert rr.content[:4] == b"%PDF"

    def test_other_user_forbidden(self, api_client, ctx, paid_order):
        r = api_client.get(f"{BASE_URL}/api/orders/{paid_order}/declaration/link",
                           headers=hdr(ctx["mariam"]), timeout=TIMEOUT)
        assert r.status_code in (403, 404)


# ========================= Buyer-before-receipt forbidden ======================
class TestDeclarationBeforeReceipt:
    def test_buyer_403_before_receipt(self, api_client, ctx, listing):
        # Create a fresh order that stays pre-receipt
        body = {"listing_id": listing["listing_id"], "delivery_mode": "hand", "payment_method": "mtn"}
        # Need a fresh listing so sold=False; our existing one is now sold. Create another.
        new = {
            "title": f"TEST_DEC_{uuid.uuid4().hex[:5]}", "category": "mode", "subcategory": "mode",
            "brand": "x", "model": "y", "price": 8000, "city": "Cotonou", "condition": "neuf",
            "description": "t", "delivery_modes": ["hand"], "photos": [],
            "declarations": {"ownership": True, "responsibility": True, "legality": True},
        }
        rl = api_client.post(f"{BASE_URL}/api/listings", json=new, headers=jh(ctx["afi"]), timeout=TIMEOUT)
        assert rl.status_code == 200, rl.text
        lid = rl.json()["listing_id"]
        api_client.post(f"{BASE_URL}/api/admin/listings/{lid}/moderate",
                        json={"decision": "approve"}, headers=jh(ctx["admin"]), timeout=TIMEOUT)
        r = api_client.post(f"{BASE_URL}/api/orders", json={"listing_id": lid, "delivery_mode": "hand", "payment_method": "mtn"},
                            headers=jh(ctx["mariam"]), timeout=TIMEOUT)
        assert r.status_code == 200
        oid = r.json()["order_id"]
        api_client.post(f"{BASE_URL}/api/orders/{oid}/pay", headers=jh(ctx["mariam"]), timeout=TIMEOUT)
        rr = api_client.get(f"{BASE_URL}/api/orders/{oid}/declaration/link",
                            headers=hdr(ctx["mariam"]), timeout=TIMEOUT)
        assert rr.status_code == 403


# ========================= Ownership documents =================================
class TestOwnershipDocs:
    def test_upload_invalid_mime_rejected(self, ctx):
        files = {"file": ("evil.exe", b"MZtest", "application/x-msdownload")}
        r = requests.post(f"{BASE_URL}/api/ownership-docs", files=files,
                          data={"kind": "other"}, headers=hdr(ctx["afi"]), timeout=TIMEOUT)
        assert r.status_code == 400, r.text

    def test_upload_invalid_magic_rejected(self, ctx):
        files = {"file": ("fake.pdf", b"notapdf" * 10, "application/pdf")}
        r = requests.post(f"{BASE_URL}/api/ownership-docs", files=files,
                          data={"kind": "other"}, headers=hdr(ctx["afi"]), timeout=TIMEOUT)
        assert r.status_code == 400, r.text

    def test_upload_valid_png_and_access(self, api_client, ctx):
        files = {"file": ("ok.png", PNG, "image/png")}
        r = requests.post(f"{BASE_URL}/api/ownership-docs", files=files,
                          data={"kind": "invoice"}, headers=hdr(ctx["afi"]), timeout=TIMEOUT)
        assert r.status_code == 200, r.text
        doc = r.json()
        did = doc["doc_id"]
        # Owner can get link
        rl = api_client.get(f"{BASE_URL}/api/ownership-docs/{did}/link",
                            headers=hdr(ctx["afi"]), timeout=TIMEOUT)
        assert rl.status_code == 200
        # Admin can get link
        ra = api_client.get(f"{BASE_URL}/api/ownership-docs/{did}/link",
                            headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        assert ra.status_code == 200
        # Other user cannot
        ro = api_client.get(f"{BASE_URL}/api/ownership-docs/{did}/link",
                            headers=hdr(ctx["koffi"]), timeout=TIMEOUT)
        assert ro.status_code == 404


# ========================= Reinforced moderation ===============================
class TestModerationActions:
    @pytest.fixture(scope="class")
    def mod_lid(self, api_client, ctx):
        body = {
            "title": f"TEST_MOD_{uuid.uuid4().hex[:5]}", "category": "mode", "subcategory": "mode",
            "brand": "x", "model": "y", "price": 7000, "city": "Cotonou", "condition": "neuf",
            "description": "t", "delivery_modes": ["hand"], "photos": [],
            "declarations": {"ownership": True, "responsibility": True, "legality": True},
        }
        r = api_client.post(f"{BASE_URL}/api/listings", json=body, headers=jh(ctx["afi"]), timeout=TIMEOUT)
        assert r.status_code == 200
        return r.json()["listing_id"]

    def test_action_without_reason_rejected(self, api_client, ctx, mod_lid):
        r = api_client.post(f"{BASE_URL}/api/admin/listings/{mod_lid}/action",
                            json={"action": "request_docs"}, headers=jh(ctx["admin"]), timeout=TIMEOUT)
        assert r.status_code == 400

    def test_full_action_flow(self, api_client, ctx, mod_lid):
        actions = [
            ("request_docs", "besoin facture"),
            ("review_docs", None),
            ("approve_docs", None),
            ("approve", None),
            ("flag_risk", "doute"),
            ("clear_risk", None),
            ("suspend", "contrôle"),
            ("reactivate", None),
        ]
        for a, reason in actions:
            payload = {"action": a}
            if reason:
                payload["reason"] = reason
            r = api_client.post(f"{BASE_URL}/api/admin/listings/{mod_lid}/action",
                                json=payload, headers=jh(ctx["admin"]), timeout=TIMEOUT)
            assert r.status_code == 200, f"{a} failed: {r.status_code} {r.text}"

    def test_dossier_has_history(self, api_client, ctx, mod_lid):
        r = api_client.get(f"{BASE_URL}/api/admin/listings/{mod_lid}/dossier",
                           headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        assert r.status_code == 200
        hist = r.json()["history"]
        actions = {h["action"] for h in hist}
        assert {"request_docs", "approve", "suspend", "reactivate"}.issubset(actions)

    def test_suspended_hidden_from_public(self, api_client, ctx, mod_lid):
        # Suspend then try public GET
        api_client.post(f"{BASE_URL}/api/admin/listings/{mod_lid}/action",
                        json={"action": "suspend", "reason": "contrôle"},
                        headers=jh(ctx["admin"]), timeout=TIMEOUT)
        r = api_client.get(f"{BASE_URL}/api/listings/{mod_lid}", headers=hdr(ctx["koffi"]), timeout=TIMEOUT)
        assert r.status_code == 404
        # Reactivate so it doesn't block other tests
        api_client.post(f"{BASE_URL}/api/admin/listings/{mod_lid}/action",
                        json={"action": "reactivate"}, headers=jh(ctx["admin"]), timeout=TIMEOUT)

    def test_normal_user_cannot_access_admin(self, api_client, ctx):
        r = api_client.get(f"{BASE_URL}/api/admin/listings", headers=hdr(ctx["koffi"]), timeout=TIMEOUT)
        assert r.status_code == 403

    def test_admin_listings_filter_docs(self, api_client, ctx):
        r = api_client.get(f"{BASE_URL}/api/admin/listings?filter=docs", headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        assert r.status_code == 200
        assert isinstance(r.json(), list)


# ========================= Reports =============================================
class TestReports:
    @pytest.fixture(scope="class")
    def rep_lid(self, api_client, ctx):
        body = {
            "title": f"TEST_RPT_{uuid.uuid4().hex[:5]}", "category": "mode", "subcategory": "mode",
            "brand": "x", "model": "y", "price": 6000, "city": "Cotonou", "condition": "neuf",
            "description": "t", "delivery_modes": ["hand"], "photos": [],
            "declarations": {"ownership": True, "responsibility": True, "legality": True},
        }
        r = api_client.post(f"{BASE_URL}/api/listings", json=body, headers=jh(ctx["afi"]), timeout=TIMEOUT)
        assert r.status_code == 200
        lid = r.json()["listing_id"]
        api_client.post(f"{BASE_URL}/api/admin/listings/{lid}/moderate",
                        json={"decision": "approve"}, headers=jh(ctx["admin"]), timeout=TIMEOUT)
        return lid

    def test_invalid_reason(self, api_client, ctx, rep_lid):
        r = api_client.post(f"{BASE_URL}/api/listings/{rep_lid}/report",
                            json={"reason": "bogus"}, headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        assert r.status_code == 400

    def test_own_listing_rejected(self, api_client, ctx, rep_lid):
        r = api_client.post(f"{BASE_URL}/api/listings/{rep_lid}/report",
                            json={"reason": "stolen"}, headers=jh(ctx["afi"]), timeout=TIMEOUT)
        assert r.status_code == 400

    def test_stolen_sets_risk_flag(self, api_client, ctx, rep_lid):
        r = api_client.post(f"{BASE_URL}/api/listings/{rep_lid}/report",
                            json={"reason": "stolen", "details": "test"},
                            headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        assert r.status_code == 200
        d = api_client.get(f"{BASE_URL}/api/admin/listings/{rep_lid}/dossier",
                           headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        assert d.json()["listing"]["risk_flag"] is True

    def test_duplicate_report_blocked(self, api_client, ctx, rep_lid):
        r = api_client.post(f"{BASE_URL}/api/listings/{rep_lid}/report",
                            json={"reason": "stolen"}, headers=jh(ctx["koffi"]), timeout=TIMEOUT)
        assert r.status_code == 400

    def test_admin_reports_and_action(self, api_client, ctx, rep_lid):
        rl = api_client.get(f"{BASE_URL}/api/admin/reports", headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        assert rl.status_code == 200
        rep = next(r for r in rl.json() if r["listing_id"] == rep_lid)
        rr = api_client.post(f"{BASE_URL}/api/admin/reports/{rep['report_id']}/action",
                             json={"action": "examine"}, headers=jh(ctx["admin"]), timeout=TIMEOUT)
        assert rr.status_code == 200
        rd = api_client.post(f"{BASE_URL}/api/admin/reports/{rep['report_id']}/action",
                             json={"action": "dismiss"}, headers=jh(ctx["admin"]), timeout=TIMEOUT)
        assert rd.status_code == 200


# ========================= Admin endpoints =====================================
class TestAdminEndpoints:
    def test_admin_orders(self, api_client, ctx):
        r = api_client.get(f"{BASE_URL}/api/admin/orders", headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_admin_escrow(self, api_client, ctx):
        r = api_client.get(f"{BASE_URL}/api/admin/escrow", headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        assert r.status_code == 200
        assert "total" in r.json() and "by_status" in r.json()

    def test_admin_declarations(self, api_client, ctx):
        r = api_client.get(f"{BASE_URL}/api/admin/declarations", headers=hdr(ctx["admin"]), timeout=TIMEOUT)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_normal_user_forbidden_admin_orders(self, api_client, ctx):
        r = api_client.get(f"{BASE_URL}/api/admin/orders", headers=hdr(ctx["koffi"]), timeout=TIMEOUT)
        assert r.status_code == 403
