"""Tests for the 3 new KWABO features:
1. Finance CSV export (/api/admin/finance/export)
2. Member suspension (/api/admin/users/{uid}/suspend)
3. Dispute thread messaging (/api/orders/{id}/dispute, /dispute/messages)
"""
import os
import pytest
import requests

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")


def _hdrs(auth):
    return {"Authorization": f"Bearer {auth['token']}", "Content-Type": "application/json"}


# ------------ Feature 1: Finance CSV export ------------

class TestFinanceCsvExport:
    def test_export_requires_auth(self):
        r = requests.get(f"{BASE_URL}/api/admin/finance/export")
        assert r.status_code in (401, 403), r.text

    def test_export_forbidden_for_normal_user(self, api_client, koffi_auth):
        r = api_client.get(f"{BASE_URL}/api/admin/finance/export", headers=_hdrs(koffi_auth))
        assert r.status_code == 403, r.text

    def test_export_as_admin_returns_csv(self, api_client, admin_auth):
        r = api_client.get(f"{BASE_URL}/api/admin/finance/export", headers=_hdrs(admin_auth))
        assert r.status_code == 200, r.text
        ctype = r.headers.get("content-type", "")
        assert "text/csv" in ctype, f"Expected CSV, got {ctype}"
        text = r.text
        first_line = text.splitlines()[0] if text else ""
        assert first_line == "type,id,order_id,beneficiaire,montant_fcfa,methode,statut,date", \
            f"Unexpected header: {first_line!r}"

    def test_export_writes_audit_entry(self, api_client, admin_auth):
        # Trigger export then check latest audit entries
        r = api_client.get(f"{BASE_URL}/api/admin/finance/export", headers=_hdrs(admin_auth))
        assert r.status_code == 200
        a = api_client.get(f"{BASE_URL}/api/admin/audit", headers=_hdrs(admin_auth))
        if a.status_code == 404:
            pytest.skip("No audit endpoint available in this build")
        assert a.status_code == 200, a.text
        rows = a.json() if isinstance(a.json(), list) else a.json().get("items") or a.json().get("audit") or []
        assert any((e.get("action") == "finance.export") for e in rows), \
            "Expected finance.export audit entry"


# ------------ Feature 2: Member suspension ------------

AFI_ID = "seed_afi"


@pytest.fixture
def restore_afi(api_client, admin_auth):
    """Always reactivate Afi at teardown to keep data clean."""
    yield
    api_client.post(f"{BASE_URL}/api/admin/users/{AFI_ID}/suspend",
                    json={"suspended": False}, headers=_hdrs(admin_auth))


class TestMemberSuspension:
    def test_cannot_suspend_admin(self, api_client, admin_auth):
        # find admin user_id
        team = api_client.get(f"{BASE_URL}/api/admin/team", headers=_hdrs(admin_auth))
        assert team.status_code == 200, team.text
        admin_id = None
        for u in team.json():
            if u.get("email") == "admin@kwabo.bj":
                admin_id = u["user_id"]
                break
        assert admin_id, "Admin not found in team listing"
        r = api_client.post(f"{BASE_URL}/api/admin/users/{admin_id}/suspend",
                            json={"suspended": True, "reason": "test"},
                            headers=_hdrs(admin_auth))
        assert r.status_code == 400, r.text

    def test_suspend_hides_listings_and_reactivate_restores(self, api_client, admin_auth,
                                                            afi_auth, koffi_auth, restore_afi):
        # 1. Count Afi's visible listings before suspension
        before = api_client.get(f"{BASE_URL}/api/listings").json()
        afi_before = [l for l in before if l.get("seller_id") == AFI_ID]
        assert len(afi_before) > 0, "Expected some Afi listings in seed"
        sample_lid = afi_before[0]["listing_id"]

        # 2. Suspend Afi
        s = api_client.post(f"{BASE_URL}/api/admin/users/{AFI_ID}/suspend",
                            json={"suspended": True, "reason": "test suspension"},
                            headers=_hdrs(admin_auth))
        assert s.status_code == 200, s.text
        assert s.json().get("suspended") is True

        # 3. Public listings should hide Afi's
        after = api_client.get(f"{BASE_URL}/api/listings").json()
        afi_after = [l for l in after if l.get("seller_id") == AFI_ID]
        assert len(afi_after) == 0, "Afi listings must be hidden when suspended"

        # 4. Public GET /listings/{id} returns 404
        pub = api_client.get(f"{BASE_URL}/api/listings/{sample_lid}")
        assert pub.status_code == 404, pub.text

        # 5. Seller themselves can still see it
        own = api_client.get(f"{BASE_URL}/api/listings/{sample_lid}", headers=_hdrs(afi_auth))
        assert own.status_code == 200, own.text

        # 6. Staff can still see it
        staff = api_client.get(f"{BASE_URL}/api/listings/{sample_lid}", headers=_hdrs(admin_auth))
        assert staff.status_code == 200, staff.text

        # 7. public_user includes 'suspended' flag -> via /sellers/{id}
        sellers = api_client.get(f"{BASE_URL}/api/sellers/{AFI_ID}")
        assert sellers.status_code == 200, sellers.text
        assert sellers.json().get("suspended") is True

        # 8. Suspended user blocked (403) from POST /api/listings
        payload = {
            "title": "TEST suspended seller listing", "category": "mode", "subcategory": "femme",
            "brand": "", "model": "", "price": 1000, "original_price": None,
            "city": "Cotonou", "hood": "", "condition": "used", "grade": None, "note": "",
            "delivery_modes": ["hand"], "delivery_fee": 0, "attributes": {},
            "description": "test", "quantity": 1, "photos": [],
        }
        bl = api_client.post(f"{BASE_URL}/api/listings", json=payload, headers=_hdrs(afi_auth))
        assert bl.status_code == 403, f"Expected 403, got {bl.status_code}: {bl.text}"

        # 9. Reactivate
        r = api_client.post(f"{BASE_URL}/api/admin/users/{AFI_ID}/suspend",
                            json={"suspended": False}, headers=_hdrs(admin_auth))
        assert r.status_code == 200
        assert r.json().get("suspended") is False

        # 10. Listings visible again
        back = api_client.get(f"{BASE_URL}/api/listings").json()
        afi_back = [l for l in back if l.get("seller_id") == AFI_ID]
        assert len(afi_back) == len(afi_before), "Listings must be restored after reactivation"


# ------------ Feature 3: Dispute thread messaging ------------

def _create_disputed_order(api_client, koffi_auth, afi_auth):
    """Create a DISPUTED order: koffi buys from afi, pays, afi ships, koffi disputes."""
    # Pick an unsold Afi listing
    listings = api_client.get(f"{BASE_URL}/api/listings").json()
    afi_listings = [l for l in listings if l.get("seller_id") == "seed_afi" and not l.get("sold")]
    assert afi_listings, "No unsold Afi listings available"
    lid = afi_listings[0]["listing_id"]

    # Create order
    order_body = {
        "listing_id": lid,
        "delivery_mode": "hand",
        "payment_method": "mtn",
        "address": None,
    }
    r = api_client.post(f"{BASE_URL}/api/orders", json=order_body, headers=_hdrs(koffi_auth))
    assert r.status_code in (200, 201), f"Order create: {r.status_code} {r.text}"
    oid = r.json()["order_id"]

    # Pay
    p = api_client.post(f"{BASE_URL}/api/orders/{oid}/pay", headers=_hdrs(koffi_auth))
    assert p.status_code == 200, p.text

    # Seller ships
    t = api_client.post(f"{BASE_URL}/api/orders/{oid}/transition",
                        json={"to": "SHIPPED"}, headers=_hdrs(afi_auth))
    assert t.status_code == 200, t.text

    # Buyer disputes
    d = api_client.post(f"{BASE_URL}/api/orders/{oid}/dispute",
                        json={"reason": "TEST: article non conforme"},
                        headers=_hdrs(koffi_auth))
    assert d.status_code == 200, d.text
    return oid


class TestDisputeThread:
    @pytest.fixture(scope="class")
    def disputed_oid(self, api_client, koffi_auth, afi_auth, admin_auth):
        oid = _create_disputed_order(api_client, koffi_auth, afi_auth)
        yield oid
        # Cleanup: resolve dispute (release funds to seller)
        api_client.post(f"{BASE_URL}/api/admin/orders/{oid}/resolve",
                        json={"decision": "release"}, headers=_hdrs(admin_auth))

    def test_get_dispute_as_buyer(self, api_client, koffi_auth, disputed_oid):
        r = api_client.get(f"{BASE_URL}/api/orders/{disputed_oid}/dispute",
                           headers=_hdrs(koffi_auth))
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["my_role"] == "buyer"
        assert "order" in data and "reason" in data and "messages" in data
        assert data["reason"] and "TEST" in data["reason"]
        assert isinstance(data["messages"], list)
        assert "seller_contested" in data

    def test_get_dispute_as_seller(self, api_client, afi_auth, disputed_oid):
        r = api_client.get(f"{BASE_URL}/api/orders/{disputed_oid}/dispute",
                           headers=_hdrs(afi_auth))
        assert r.status_code == 200, r.text
        assert r.json()["my_role"] == "seller"

    def test_get_dispute_as_staff(self, api_client, admin_auth, disputed_oid):
        r = api_client.get(f"{BASE_URL}/api/orders/{disputed_oid}/dispute",
                           headers=_hdrs(admin_auth))
        assert r.status_code == 200, r.text
        assert r.json()["my_role"] == "kwabo"

    def test_get_dispute_other_user_404(self, api_client, disputed_oid):
        # Register a random fresh user and try
        import uuid
        suffix = uuid.uuid4().hex[:8]
        reg = api_client.post(f"{BASE_URL}/api/auth/register", json={
            "email": f"TEST_outsider_{suffix}@kwabo.bj",
            "password": "testpass1234",
            "name": "TEST Outsider",
        })
        assert reg.status_code in (200, 201), reg.text
        token = reg.json()["token"]
        r = api_client.get(f"{BASE_URL}/api/orders/{disputed_oid}/dispute",
                           headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 404, r.text

    def test_post_empty_message_400(self, api_client, koffi_auth, disputed_oid):
        r = api_client.post(f"{BASE_URL}/api/orders/{disputed_oid}/dispute/messages",
                            json={"text": "   "}, headers=_hdrs(koffi_auth))
        assert r.status_code == 400, r.text

    def test_post_message_buyer_role(self, api_client, koffi_auth, disputed_oid):
        r = api_client.post(f"{BASE_URL}/api/orders/{disputed_oid}/dispute/messages",
                            json={"text": "TEST buyer message"},
                            headers=_hdrs(koffi_auth))
        assert r.status_code == 200, r.text
        msg = r.json()
        assert msg["role"] == "buyer"
        assert msg["text"] == "TEST buyer message"

    def test_post_message_seller_role(self, api_client, afi_auth, disputed_oid):
        r = api_client.post(f"{BASE_URL}/api/orders/{disputed_oid}/dispute/messages",
                            json={"text": "TEST seller reply"},
                            headers=_hdrs(afi_auth))
        assert r.status_code == 200, r.text
        assert r.json()["role"] == "seller"

    def test_post_message_staff_role(self, api_client, admin_auth, disputed_oid):
        r = api_client.post(f"{BASE_URL}/api/orders/{disputed_oid}/dispute/messages",
                            json={"text": "TEST KWABO team"},
                            headers=_hdrs(admin_auth))
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["role"] == "kwabo"
        assert body.get("sender_name") == "KWABO"

    def test_messages_appear_in_thread(self, api_client, koffi_auth, disputed_oid):
        r = api_client.get(f"{BASE_URL}/api/orders/{disputed_oid}/dispute",
                           headers=_hdrs(koffi_auth))
        assert r.status_code == 200
        texts = [m["text"] for m in r.json()["messages"]]
        assert "TEST buyer message" in texts
        assert "TEST seller reply" in texts
        assert "TEST KWABO team" in texts
        roles = {m["role"] for m in r.json()["messages"]}
        assert {"buyer", "seller", "kwabo"}.issubset(roles)
