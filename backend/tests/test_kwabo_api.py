"""End-to-end regression test suite for KWABO backend APIs."""
import os
import time
import uuid
import pytest
import requests
from conftest import BASE_URL, auth_headers


# ------------------------------------------------------------------ Health & Meta
class TestHealth:
    def test_root(self, api_client):
        r = api_client.get(f"{BASE_URL}/api/")
        assert r.status_code == 200
        assert r.json().get("app") == "KWABO"

    def test_meta(self, api_client):
        r = api_client.get(f"{BASE_URL}/api/meta")
        assert r.status_code == 200
        d = r.json()
        assert len(d["cities"]) >= 1
        assert len(d["categories"]) >= 1
        assert "commissionBps" in d["settings"]

    def test_price(self, api_client):
        r = api_client.get(f"{BASE_URL}/api/price?item=100000&delivery=0&quantity=1")
        assert r.status_code == 200
        d = r.json()
        assert d["itemsSubtotal"] == 100000
        assert d["commission"] == 5000  # 5%
        assert d["buyerTotal"] > 100000  # includes MoMo fees


# ------------------------------------------------------------------ Auth
class TestAuth:
    def test_login_admin(self, admin_auth):
        # Phase 5/6: admin@kwabo.bj is now super_admin
        assert admin_auth["user"]["role"] in ("admin", "super_admin")
        assert admin_auth["token"]

    def test_login_afi(self, afi_auth):
        assert afi_auth["user"]["identity_verified"] is True

    def test_login_wrong_password(self, api_client):
        r = api_client.post(f"{BASE_URL}/api/auth/login",
                            json={"email": "admin@kwabo.bj", "password": "wrong"})
        assert r.status_code == 401

    def test_me(self, api_client, afi_auth):
        r = api_client.get(f"{BASE_URL}/api/auth/me", headers=auth_headers(afi_auth))
        assert r.status_code == 200
        assert r.json()["user"]["email"] == "afi@kwabo.bj"

    def test_me_unauth(self, api_client):
        r = api_client.get(f"{BASE_URL}/api/auth/me")
        assert r.status_code == 401

    def test_register_and_phone_otp(self, api_client):
        suffix = uuid.uuid4().hex[:8]
        email = f"test_buyer_{suffix}@kwabo.bj"
        r = api_client.post(f"{BASE_URL}/api/auth/register",
                            json={"email": email, "password": "testpass123",
                                  "name": "Test Buyer"})
        assert r.status_code == 200, r.text
        auth = r.json()
        assert auth["user"]["email"].lower() == email.lower()

        # Phone OTP flow
        phone = f"229{int(time.time())}"[:11]
        r = api_client.post(f"{BASE_URL}/api/auth/phone/request", json={"phone": phone})
        assert r.status_code == 200
        code = r.json().get("dev_code")
        assert code and len(code) == 6
        r = api_client.post(f"{BASE_URL}/api/auth/phone/verify",
                            json={"phone": phone, "code": code, "name": "TEST OTP"})
        assert r.status_code == 200
        assert r.json()["user"]["phone_verified"] is True


# ------------------------------------------------------------------ Listings
class TestListings:
    def test_list_approved(self, api_client):
        r = api_client.get(f"{BASE_URL}/api/listings")
        assert r.status_code == 200
        rows = r.json()
        assert len(rows) >= 1
        for l in rows:
            assert l["status"] == "approved"
            assert l["sold"] is False

    def test_filter_search(self, api_client):
        r = api_client.get(f"{BASE_URL}/api/listings?q=iphone&sort=prix_asc")
        assert r.status_code == 200

    def test_detail_similar(self, api_client):
        rows = api_client.get(f"{BASE_URL}/api/listings").json()
        lid = rows[0]["listing_id"]
        r = api_client.get(f"{BASE_URL}/api/listings/{lid}")
        assert r.status_code == 200
        d = r.json()
        assert d["seller"] is not None
        assert "similar" in d

    def test_create_pending(self, api_client, afi_auth):
        meta = api_client.get(f"{BASE_URL}/api/meta").json()
        city = meta["cities"][0]
        cat = meta["categories"][0]
        payload = {
            "title": "TEST Listing autoremove",
            "category": cat["slug"] if isinstance(cat, dict) else cat,
            "subcategory": "",
            "brand": "TEST", "model": "T1",
            "price": 50000, "city": city, "hood": "",
            "condition": "comme-neuf",
            "description": "TEST listing for pytest - safe to remove",
            "delivery_modes": ["hand"], "attributes": {}, "photos": [], "quantity": 1,
        }
        r = api_client.post(f"{BASE_URL}/api/listings", json=payload,
                            headers=auth_headers(afi_auth))
        assert r.status_code in (200, 403), r.text
        if r.status_code == 200:
            d = r.json()
            assert d["status"] == "pending"


# ------------------------------------------------------------------ Favorites / Follow
class TestFavoritesFollow:
    def test_toggle_favorite(self, api_client, koffi_auth):
        rows = api_client.get(f"{BASE_URL}/api/listings").json()
        # pick listing not belonging to koffi
        target = next(l for l in rows if l["seller_id"] != koffi_auth["user"]["user_id"])
        lid = target["listing_id"]
        r = api_client.post(f"{BASE_URL}/api/listings/{lid}/favorite",
                            headers=auth_headers(koffi_auth))
        assert r.status_code == 200
        first = r.json()["is_favorite"]
        # verify via /me/favorites
        r2 = api_client.get(f"{BASE_URL}/api/me/favorites",
                            headers=auth_headers(koffi_auth))
        assert r2.status_code == 200
        # toggle back
        api_client.post(f"{BASE_URL}/api/listings/{lid}/favorite",
                        headers=auth_headers(koffi_auth))

    def test_toggle_follow(self, api_client, koffi_auth, afi_auth):
        sid = afi_auth["user"]["user_id"]
        r = api_client.post(f"{BASE_URL}/api/sellers/{sid}/follow",
                            headers=auth_headers(koffi_auth))
        assert r.status_code == 200
        assert "is_following" in r.json()
        # toggle back
        api_client.post(f"{BASE_URL}/api/sellers/{sid}/follow",
                        headers=auth_headers(koffi_auth))


# ------------------------------------------------------------------ Chat / Offers
@pytest.fixture(scope="module")
def chat_fixture(api_client, afi_auth, koffi_auth):
    """Fresh buyer starts a chat on one of Afi's listings (ensures idempotency)."""
    suffix = uuid.uuid4().hex[:6]
    reg = api_client.post(f"{BASE_URL}/api/auth/register",
                          json={"email": f"test_chat_{suffix}@kwabo.bj",
                                "password": "testpass123",
                                "name": "Chat Buyer"}).json()
    buyer_auth = reg
    rows = api_client.get(f"{BASE_URL}/api/listings").json()
    afi_id = afi_auth["user"]["user_id"]
    target = next((l for l in rows if l["seller_id"] == afi_id and not l["sold"]), None)
    if not target:
        # fallback: fetch all afi listings regardless of status via sellers endpoint
        sresp = api_client.get(f"{BASE_URL}/api/sellers/{afi_id}").json()
        target = next((l for l in sresp.get("listings", []) if not l.get("sold")), None)
    if not target:
        pytest.skip("No unsold Afi listing available for chat_fixture")
    r = api_client.post(f"{BASE_URL}/api/conversations",
                        json={"listing_id": target["listing_id"]},
                        headers=auth_headers(buyer_auth))
    assert r.status_code == 200, r.text
    return {"conv": r.json(), "listing": target, "buyer_auth": buyer_auth}


class TestChat:
    def test_create_and_list(self, api_client, koffi_auth, chat_fixture):
        r = api_client.get(f"{BASE_URL}/api/conversations",
                           headers=auth_headers(chat_fixture["buyer_auth"]))
        assert r.status_code == 200
        assert len(r.json()) >= 1

    def test_get_detail(self, api_client, koffi_auth, chat_fixture):
        cid = chat_fixture["conv"]["conversation_id"]
        r = api_client.get(f"{BASE_URL}/api/conversations/{cid}",
                           headers=auth_headers(chat_fixture["buyer_auth"]))
        assert r.status_code == 200
        d = r.json()
        assert "messages" in d
        assert "negotiation" in d

    def test_send_message_with_phone_warning(self, api_client, koffi_auth, chat_fixture):
        cid = chat_fixture["conv"]["conversation_id"]
        r = api_client.post(f"{BASE_URL}/api/conversations/{cid}/messages",
                            json={"text": "appelle moi au 97123456 whatsapp"},
                            headers=auth_headers(chat_fixture["buyer_auth"]))
        assert r.status_code == 200
        d = r.json()
        assert d.get("warning"), f"Expected warning, got: {d}"

    def test_offer_floor_rejection(self, api_client, koffi_auth, chat_fixture):
        cid = chat_fixture["conv"]["conversation_id"]
        price = chat_fixture["listing"]["price"]
        # below 50% floor
        r = api_client.post(f"{BASE_URL}/api/conversations/{cid}/offers",
                            json={"amount": int(price * 0.3)},
                            headers=auth_headers(chat_fixture["buyer_auth"]))
        assert r.status_code == 400

        # must be strictly less than price
        r = api_client.post(f"{BASE_URL}/api/conversations/{cid}/offers",
                            json={"amount": price},
                            headers=auth_headers(chat_fixture["buyer_auth"]))
        assert r.status_code == 400

    def test_offer_accept_flow(self, api_client, koffi_auth, afi_auth, chat_fixture):
        cid = chat_fixture["conv"]["conversation_id"]
        price = chat_fixture["listing"]["price"]
        amount = int(price * 0.9)
        r = api_client.post(f"{BASE_URL}/api/conversations/{cid}/offers",
                            json={"amount": amount},
                            headers=auth_headers(chat_fixture["buyer_auth"]))
        assert r.status_code == 200, r.text
        oid = r.json()["offer_id"]
        # seller accepts
        r = api_client.post(f"{BASE_URL}/api/offers/{oid}/respond",
                            json={"action": "accept"},
                            headers=auth_headers(afi_auth))
        assert r.status_code == 200
        assert r.json()["status"] == "accepted"


# ------------------------------------------------------------------ Orders / Escrow
@pytest.fixture(scope="module")
def order_fixture(api_client, afi_auth, koffi_auth):
    rows = api_client.get(f"{BASE_URL}/api/listings").json()
    afi_id = afi_auth["user"]["user_id"]
    # pick an afi listing not yet sold (not used in chat_fixture if possible)
    candidates = [l for l in rows if l["seller_id"] == afi_id and not l["sold"]]
    target = candidates[-1]  # take last one to avoid overlap with chat fixture
    r = api_client.post(f"{BASE_URL}/api/orders",
                        json={"listing_id": target["listing_id"],
                              "delivery_mode": "hand", "payment_method": "mtn"},
                        headers=auth_headers(koffi_auth))
    assert r.status_code == 200, r.text
    return {"order": r.json(), "listing": target}


class TestOrders:
    def test_create_order(self, order_fixture):
        o = order_fixture["order"]
        assert o["status"] == "PAYMENT_PENDING"
        assert o["breakdown"]["buyerTotal"] > 0

    def test_pay_escrow_flow(self, api_client, koffi_auth, order_fixture):
        oid = order_fixture["order"]["order_id"]
        r = api_client.post(f"{BASE_URL}/api/orders/{oid}/pay",
                            headers=auth_headers(koffi_auth))
        assert r.status_code == 200
        d = r.json()
        assert d["status"] == "SELLER_NOTIFIED"
        # listing marked sold
        lid = order_fixture["listing"]["listing_id"]
        lr = api_client.get(f"{BASE_URL}/api/listings/{lid}")
        assert lr.json()["sold"] is True

    def test_seller_ship_and_buyer_confirm(self, api_client, afi_auth, koffi_auth, order_fixture):
        oid = order_fixture["order"]["order_id"]
        # seller SHIPPED
        r = api_client.post(f"{BASE_URL}/api/orders/{oid}/transition",
                            json={"to": "SHIPPED"},
                            headers=auth_headers(afi_auth))
        assert r.status_code == 200, r.text
        assert r.json()["status"] == "SHIPPED"
        # buyer confirm reception -> auto-release
        r = api_client.post(f"{BASE_URL}/api/orders/{oid}/transition",
                            json={"to": "RECEIVED_CONFIRMED"},
                            headers=auth_headers(koffi_auth))
        assert r.status_code == 200
        assert r.json()["status"] == "COMPLETED"

    def test_rate_after_completed(self, api_client, koffi_auth, order_fixture):
        oid = order_fixture["order"]["order_id"]
        r = api_client.post(f"{BASE_URL}/api/orders/{oid}/rate",
                            json={"rating": 5, "comment": "TEST great"},
                            headers=auth_headers(koffi_auth))
        assert r.status_code == 200

    def test_my_purchases(self, api_client, koffi_auth):
        r = api_client.get(f"{BASE_URL}/api/me/purchases",
                           headers=auth_headers(koffi_auth))
        assert r.status_code == 200
        assert len(r.json()) >= 1

    def test_my_sales(self, api_client, afi_auth):
        r = api_client.get(f"{BASE_URL}/api/me/sales",
                           headers=auth_headers(afi_auth))
        assert r.status_code == 200
        assert len(r.json()) >= 1


# ------------------------------------------------------------------ Notifications
class TestNotifications:
    def test_list(self, api_client, afi_auth):
        r = api_client.get(f"{BASE_URL}/api/notifications",
                           headers=auth_headers(afi_auth))
        assert r.status_code == 200
        assert "notifications" in r.json()

    def test_mark_read(self, api_client, afi_auth):
        r = api_client.post(f"{BASE_URL}/api/notifications/read",
                            headers=auth_headers(afi_auth))
        assert r.status_code == 200


# ------------------------------------------------------------------ KYC + Profile
class TestKycProfile:
    def test_patch_me(self, api_client, koffi_auth):
        r = api_client.patch(f"{BASE_URL}/api/me",
                             json={"name": "Koffi TEST", "city": "Cotonou"},
                             headers=auth_headers(koffi_auth))
        assert r.status_code == 200
        assert r.json()["user"]["profile_complete"] is True

    def test_kyc(self, api_client, koffi_auth):
        r = api_client.post(f"{BASE_URL}/api/me/kyc",
                            headers=auth_headers(koffi_auth))
        assert r.status_code == 200
        assert r.json()["user"]["identity_verified"] is True


# ------------------------------------------------------------------ Admin
class TestAdmin:
    def test_stats(self, api_client, admin_auth):
        r = api_client.get(f"{BASE_URL}/api/admin/stats",
                           headers=auth_headers(admin_auth))
        assert r.status_code == 200
        for k in ("gmv", "commission", "escrow", "users", "listings"):
            assert k in r.json()

    def test_non_admin_blocked(self, api_client, koffi_auth):
        r = api_client.get(f"{BASE_URL}/api/admin/stats",
                           headers=auth_headers(koffi_auth))
        assert r.status_code == 403

    def test_moderation_list(self, api_client, admin_auth):
        r = api_client.get(f"{BASE_URL}/api/admin/moderation",
                           headers=auth_headers(admin_auth))
        assert r.status_code == 200

    def test_moderate_approve(self, api_client, admin_auth):
        rows = api_client.get(f"{BASE_URL}/api/admin/moderation",
                              headers=auth_headers(admin_auth)).json()
        if not rows:
            pytest.skip("No pending listings to moderate")
        lid = rows[0]["listing_id"]
        r = api_client.post(f"{BASE_URL}/api/admin/listings/{lid}/moderate",
                            json={"decision": "approve"},
                            headers=auth_headers(admin_auth))
        assert r.status_code == 200
        assert r.json()["status"] == "approved"

    def test_disputes_list(self, api_client, admin_auth):
        r = api_client.get(f"{BASE_URL}/api/admin/disputes",
                           headers=auth_headers(admin_auth))
        assert r.status_code == 200


# ------------------------------------------------------------------ Upload
class TestUpload:
    def test_upload_image(self, afi_auth):
        files = {"file": ("test.jpg", b"\xff\xd8\xff\xe0fakejpeg", "image/jpeg")}
        headers = {"Authorization": f"Bearer {afi_auth['token']}"}
        r = requests.post(f"{BASE_URL}/api/upload", files=files, headers=headers,
                          timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d.get("path") and d.get("url")
        # fetch back
        r2 = requests.get(f"{BASE_URL}{d['url']}", timeout=30)
        assert r2.status_code == 200
