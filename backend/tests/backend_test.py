"""WEZON backend API tests."""
import os
import uuid
from pathlib import Path

import pytest
import requests
from dotenv import dotenv_values

frontend_env = dotenv_values("/app/frontend/.env")
BASE_URL = (os.environ.get("REACT_APP_BACKEND_URL") or frontend_env.get("REACT_APP_BACKEND_URL")).rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@wezon.com"
ADMIN_PASSWORD = "Admin@2026"


# ---------------- Fixtures ----------------
@pytest.fixture(scope="session")
def http():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def admin_token(http):
    r = http.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, f"Admin login failed: {r.status_code} {r.text}"
    data = r.json()
    assert data["user"]["role"] == "admin"
    return data["token"]


@pytest.fixture(scope="session")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}


@pytest.fixture(scope="session")
def customer(http):
    email = f"test_{uuid.uuid4().hex[:8]}@example.com"
    pw = "Client@2026"
    r = http.post(f"{API}/auth/register", json={"name": "TEST User", "email": email, "password": pw})
    assert r.status_code == 200, f"register failed {r.text}"
    return {"email": email, "password": pw, "token": r.json()["token"], "user": r.json()["user"]}


@pytest.fixture(scope="session")
def customer_headers(customer):
    return {"Authorization": f"Bearer {customer['token']}", "Content-Type": "application/json"}


# ---------------- Health & Catalog ----------------
class TestCatalog:
    def test_list_products(self, http):
        r = http.get(f"{API}/products")
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list) and len(data) > 0
        # badges array present
        assert "badges" in data[0]
        assert isinstance(data[0]["badges"], list)
        # no _id leaked
        assert "_id" not in data[0]

    def test_filters_endpoint(self, http):
        r = http.get(f"{API}/filters")
        assert r.status_code == 200
        f = r.json()
        assert "brands" in f and "colors" in f and "sizes" in f

    def test_filter_by_category_search_sort(self, http):
        r = http.get(f"{API}/products", params={"category": "mode", "sort": "price_asc"})
        assert r.status_code == 200
        prods = r.json()
        assert all(p["category"] == "mode" for p in prods)
        if len(prods) > 1:
            assert prods[0]["price"] <= prods[-1]["price"]

        r2 = http.get(f"{API}/products", params={"availability": "instock"})
        assert r2.status_code == 200
        assert all(p.get("stock", 0) > 0 for p in r2.json())

        r3 = http.get(f"{API}/products", params={"search": "a"})
        assert r3.status_code == 200

    def test_get_product_detail(self, http):
        prods = http.get(f"{API}/products").json()
        slug = prods[0]["slug"]
        r = http.get(f"{API}/products/{slug}")
        assert r.status_code == 200
        p = r.json()
        for key in ("variants", "reviews", "related", "complementary", "badges"):
            assert key in p, f"missing {key}"
        assert "options" in p["variants"] and "combinations" in p["variants"]

    def test_get_product_404(self, http):
        r = http.get(f"{API}/products/does-not-exist-xyz")
        assert r.status_code == 404

    def test_add_review_recomputes_rating(self, http):
        prods = http.get(f"{API}/products").json()
        slug = prods[0]["slug"]
        r = http.post(f"{API}/products/{slug}/reviews",
                      json={"author": "TEST Reviewer", "rating": 4, "comment": "TEST review"})
        assert r.status_code == 200
        assert r.json()["rating"] == 4
        # GET to verify persisted
        p = http.get(f"{API}/products/{slug}").json()
        assert any(rv["author"] == "TEST Reviewer" for rv in p["reviews"])


# ---------------- Auth ----------------
class TestAuth:
    def test_register_and_login_jwt(self, http):
        email = f"jwt_{uuid.uuid4().hex[:8]}@example.com"
        r = http.post(f"{API}/auth/register", json={"name": "TEST", "email": email, "password": "Passw0rd!"})
        assert r.status_code == 200
        token = r.json()["token"]
        assert isinstance(token, str) and len(token) > 20

        # login again with same creds
        r2 = http.post(f"{API}/auth/login", json={"email": email, "password": "Passw0rd!"})
        assert r2.status_code == 200

        # /auth/me
        r3 = http.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {r2.json()['token']}"})
        assert r3.status_code == 200
        assert r3.json()["email"] == email

    def test_login_invalid(self, http):
        r = http.post(f"{API}/auth/login", json={"email": "nope@example.com", "password": "x"})
        assert r.status_code == 401

    def test_duplicate_register(self, http, customer):
        r = http.post(f"{API}/auth/register",
                      json={"name": "dup", "email": customer["email"], "password": "xxx"})
        assert r.status_code == 400

    def test_admin_role(self, admin_token, http):
        r = http.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {admin_token}"})
        assert r.status_code == 200
        assert r.json()["role"] == "admin"

    def test_admin_endpoint_rejects_customer(self, http, customer_headers):
        r = http.get(f"{API}/admin/analytics", headers=customer_headers)
        assert r.status_code == 403

    def test_admin_endpoint_rejects_anon(self, http):
        r = http.get(f"{API}/admin/analytics")
        assert r.status_code == 401


# ---------------- Admin ----------------
class TestAdmin:
    def test_analytics(self, http, admin_headers):
        r = http.get(f"{API}/admin/analytics", headers=admin_headers)
        assert r.status_code == 200
        d = r.json()
        for k in ("kpis", "sales_series", "traffic_series", "category_sales",
                  "top_products", "traffic_sources", "low_stock"):
            assert k in d
        assert len(d["sales_series"]) == 14
        assert len(d["traffic_series"]) == 14

    def test_admin_orders_and_status_update(self, http, admin_headers):
        r = http.get(f"{API}/admin/orders", headers=admin_headers)
        assert r.status_code == 200
        orders = r.json()
        assert len(orders) > 0
        assert "address" in orders[0] and "first_name" in orders[0]["address"]
        oid = orders[0]["id"]
        r2 = http.put(f"{API}/admin/orders/{oid}/status", headers=admin_headers,
                      json={"status": "expédiée"})
        assert r2.status_code == 200
        assert r2.json()["status"] == "expédiée"
        assert len(r2.json()["timeline"]) >= 2

    def test_products_crud(self, http, admin_headers):
        name = f"TEST Prod {uuid.uuid4().hex[:6]}"
        payload = {"name": name, "category": "tech", "brand": "TEST", "price": 99.9,
                   "images": ["https://x/img.jpg"], "description": "desc", "stock": 10}
        r = http.post(f"{API}/admin/products", headers=admin_headers, json=payload)
        assert r.status_code == 200
        slug = r.json()["slug"]

        # GET to verify persistence
        r_get = http.get(f"{API}/products/{slug}")
        assert r_get.status_code == 200
        assert r_get.json()["name"] == name

        # UPDATE
        payload["price"] = 149.9
        r2 = http.put(f"{API}/admin/products/{slug}", headers=admin_headers, json=payload)
        assert r2.status_code == 200
        assert r2.json()["price"] == 149.9

        # DELETE
        r3 = http.delete(f"{API}/admin/products/{slug}", headers=admin_headers)
        assert r3.status_code == 200
        r4 = http.get(f"{API}/products/{slug}")
        assert r4.status_code == 404

    def test_dsers_import_preview_and_confirm(self, http, admin_headers):
        r = http.post(f"{API}/admin/import/preview", headers=admin_headers,
                      json={"url": "https://aliexpress.com/item/TEST"})
        assert r.status_code == 200
        preview = r.json()
        for k in ("name", "category", "price", "images", "variants"):
            assert k in preview

        r2 = http.post(f"{API}/admin/import/confirm", headers=admin_headers, json=preview)
        assert r2.status_code == 200
        slug = r2.json()["slug"]
        # cleanup
        http.delete(f"{API}/admin/products/{slug}", headers=admin_headers)


# ---------------- Orders ----------------
class TestOrders:
    def _order_payload(self, http):
        p = http.get(f"{API}/products").json()[0]
        return {
            "items": [{"product_id": p["slug"], "name": p["name"], "price": p["price"],
                       "qty": 1, "variant": "Or / M", "image": p["images"][0]}],
            "address": {"first_name": "TEST", "last_name": "User",
                        "email": "test@example.com", "phone": "+33600000000",
                        "address": "1 rue de test", "city": "Paris",
                        "zip": "75001", "country": "France"},
            "shipping_method": "standard", "shipping_cost": 0.0,
            "subtotal": p["price"], "total": p["price"], "promo": None,
        }

    def test_guest_order(self, http):
        r = http.post(f"{API}/orders", json=self._order_payload(http))
        assert r.status_code == 200
        d = r.json()
        assert d["order_number"].startswith("WZ-")
        assert d["user_id"] is None
        # track
        r2 = http.get(f"{API}/orders/track/{d['order_number']}")
        assert r2.status_code == 200

    def test_auth_order_awards_points(self, http, customer, customer_headers):
        me1 = http.get(f"{API}/auth/me", headers=customer_headers).json()
        payload = self._order_payload(http)
        r = http.post(f"{API}/orders", json=payload, headers=customer_headers)
        assert r.status_code == 200
        assert r.json()["user_id"] == customer["user"]["user_id"]

        me2 = http.get(f"{API}/auth/me", headers=customer_headers).json()
        assert me2["points"] > me1["points"]

        # my orders
        r2 = http.get(f"{API}/orders/mine", headers=customer_headers)
        assert r2.status_code == 200
        assert len(r2.json()) >= 1

    def test_track_404(self, http):
        r = http.get(f"{API}/orders/track/WZ-000000-nope")
        assert r.status_code == 404


# ---------------- Contact & Wishlist ----------------
class TestMisc:
    def test_contact(self, http):
        r = http.post(f"{API}/contact", json={"name": "TEST", "email": "test@example.com",
                                              "subject": "hello", "message": "TEST msg"})
        assert r.status_code == 200
        assert r.json()["ok"] is True

    def test_wishlist_toggle(self, http, customer_headers):
        prods = http.get(f"{API}/products").json()
        slug = prods[0]["slug"]
        r = http.post(f"{API}/wishlist/toggle", headers=customer_headers, json={"slug": slug})
        assert r.status_code == 200
        assert r.json()["added"] is True
        assert slug in r.json()["wishlist"]

        r2 = http.get(f"{API}/wishlist", headers=customer_headers)
        assert r2.status_code == 200
        assert any(p["slug"] == slug for p in r2.json())

        # toggle off
        r3 = http.post(f"{API}/wishlist/toggle", headers=customer_headers, json={"slug": slug})
        assert r3.json()["added"] is False

    def test_wishlist_requires_auth(self, http):
        r = http.get(f"{API}/wishlist")
        assert r.status_code == 401


# ---------------- Bundles / Packs ----------------
class TestBundles:
    def test_list_bundles(self, http):
        r = http.get(f"{API}/bundles")
        assert r.status_code == 200
        bundles = r.json()
        assert isinstance(bundles, list) and len(bundles) > 0
        b0 = bundles[0]
        for k in ("slug", "name", "products", "full_price", "price", "saving",
                  "rating", "reviews_count", "reviews"):
            assert k in b0, f"missing {k} in bundle"
        assert isinstance(b0["products"], list) and len(b0["products"]) >= 2
        assert b0["price"] < b0["full_price"]
        assert round(b0["full_price"] - b0["price"], 2) == b0["saving"]
        assert "_id" not in b0

    def test_get_bundle_detail(self, http):
        bundles = http.get(f"{API}/bundles").json()
        slug = bundles[0]["slug"]
        r = http.get(f"{API}/bundles/{slug}")
        assert r.status_code == 200
        b = r.json()
        assert b["slug"] == slug
        assert isinstance(b["reviews"], list)
        assert isinstance(b["rating"], (int, float))
        assert isinstance(b["reviews_count"], int)
        # products must be enriched (contain images, price, name)
        for p in b["products"]:
            for k in ("name", "price", "images", "slug"):
                assert k in p

    def test_get_bundle_404(self, http):
        r = http.get(f"{API}/bundles/does-not-exist-bundle-xyz")
        assert r.status_code == 404


# ---------------- NEW: Custom upsells on product ----------------
DATA_URL_PNG = (
    "data:image/png;base64,"
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
)


class TestCustomUpsells:
    def test_create_product_with_custom_upsells_and_retrieve(self, http, admin_headers):
        name = f"TEST CU Prod {uuid.uuid4().hex[:6]}"
        custom_upsells = [
            {
                "title": "Bonus Serum",
                "price": 29.9,
                "discount": 20,
                "description": "Court desc",
                "stock": 12,
                "colors": [{"label": "Or", "hex": "#d4af37"}, {"label": "Noir", "hex": "#000000"}],
                "images": [DATA_URL_PNG, DATA_URL_PNG],
            }
        ]
        payload = {
            "name": name, "category": "beaute", "brand": "TEST",
            "price": 59.9, "images": [DATA_URL_PNG],
            "description": "TEST", "stock": 5,
            "custom_upsells": custom_upsells,
        }
        r = http.post(f"{API}/admin/products", headers=admin_headers, json=payload)
        assert r.status_code == 200, r.text
        slug = r.json()["slug"]

        # GET product detail and check custom_upsells fully preserved
        r2 = http.get(f"{API}/products/{slug}")
        assert r2.status_code == 200
        p = r2.json()
        assert "custom_upsells" in p, "custom_upsells missing on PDP response"
        assert isinstance(p["custom_upsells"], list) and len(p["custom_upsells"]) == 1
        cu = p["custom_upsells"][0]
        assert cu["title"] == "Bonus Serum"
        assert cu["price"] == 29.9
        assert cu["discount"] == 20
        assert cu["stock"] == 12
        assert cu["description"] == "Court desc"
        assert isinstance(cu["colors"], list) and len(cu["colors"]) == 2
        assert cu["colors"][0]["label"] == "Or" and cu["colors"][0]["hex"] == "#d4af37"
        assert isinstance(cu["images"], list) and len(cu["images"]) == 2
        assert cu["images"][0].startswith("data:image/")

        # cleanup
        http.delete(f"{API}/admin/products/{slug}", headers=admin_headers)


# ---------------- NEW: Bundle custom price / images / colors / stock ----------------
class TestBundleCustomFields:
    def _seed_products(self, http, admin_headers):
        slugs = []
        for i in range(2):
            payload = {
                "name": f"TEST BundleProd {uuid.uuid4().hex[:6]}",
                "category": "mode", "brand": "TEST",
                "price": 40.0 + i, "images": [DATA_URL_PNG],
                "description": "TEST", "stock": 5,
            }
            r = http.post(f"{API}/admin/products", headers=admin_headers, json=payload)
            assert r.status_code == 200
            slugs.append(r.json()["slug"])
        return slugs

    def test_create_bundle_with_custom_fields_and_retrieve(self, http, admin_headers):
        prod_slugs = self._seed_products(http, admin_headers)
        try:
            body = {
                "name": f"TEST Bundle {uuid.uuid4().hex[:5]}",
                "description": "TEST bundle desc",
                "product_slugs": prod_slugs,
                "discount_pct": 15,
                "custom_price": 55.0,
                "stock": 7,
                "colors": [{"label": "Beige", "hex": "#f5f5dc"}],
                "images": [DATA_URL_PNG, DATA_URL_PNG],
                "active": True,
            }
            r = http.post(f"{API}/admin/bundles", headers=admin_headers, json=body)
            assert r.status_code == 200, r.text
            created = r.json()
            slug = created["slug"]

            # GET bundle detail: price should equal custom_price
            r2 = http.get(f"{API}/bundles/{slug}")
            assert r2.status_code == 200
            b = r2.json()
            assert b["price"] == 55.0, f"price {b['price']} != custom_price 55.0"
            assert b["stock"] == 7
            assert isinstance(b["colors"], list) and b["colors"][0]["label"] == "Beige"
            assert isinstance(b["images"], list) and len(b["images"]) == 2
            # cover image should equal first uploaded image
            assert b["image"] == b["images"][0]

            # PUT update: change custom_price and stock
            body["custom_price"] = 40.0
            body["stock"] = 3
            r3 = http.put(f"{API}/admin/bundles/{slug}", headers=admin_headers, json=body)
            assert r3.status_code == 200
            r4 = http.get(f"{API}/bundles/{slug}")
            assert r4.status_code == 200
            b2 = r4.json()
            assert b2["price"] == 40.0
            assert b2["stock"] == 3

            # cleanup bundle
            http.delete(f"{API}/admin/bundles/{slug}", headers=admin_headers)
        finally:
            for s in prod_slugs:
                http.delete(f"{API}/admin/products/{s}", headers=admin_headers)

    def test_bundle_without_custom_price_uses_discount(self, http, admin_headers):
        prod_slugs = self._seed_products(http, admin_headers)
        try:
            body = {
                "name": f"TEST Bundle NP {uuid.uuid4().hex[:5]}",
                "description": "no custom price",
                "product_slugs": prod_slugs,
                "discount_pct": 10,
                "custom_price": None,
                "stock": 2,
                "colors": [],
                "images": [],
                "active": True,
            }
            r = http.post(f"{API}/admin/bundles", headers=admin_headers, json=body)
            assert r.status_code == 200
            slug = r.json()["slug"]
            b = http.get(f"{API}/bundles/{slug}").json()
            # price = full * 0.9
            assert b["price"] == round(b["full_price"] * 0.9, 2)
            http.delete(f"{API}/admin/bundles/{slug}", headers=admin_headers)
        finally:
            for s in prod_slugs:
                http.delete(f"{API}/admin/products/{s}", headers=admin_headers)


# ---------------- Admin login smoke (bug fix regression) ----------------
class TestAdminLoginRegression:
    def test_admin_login_returns_admin_role(self, http):
        r = http.post(f"{API}/auth/login",
                      json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["user"]["email"] == ADMIN_EMAIL
        assert data["user"]["role"] == "admin"
        assert isinstance(data["token"], str) and len(data["token"]) > 20

    def test_admin_login_wrong_password(self, http):
        r = http.post(f"{API}/auth/login",
                      json={"email": ADMIN_EMAIL, "password": "wrong"})
        assert r.status_code == 401


# ---------------- Admin analytics range filter (non-destructive) ----------------
class TestAdminAnalyticsRange:
    def test_analytics_range_7_days(self, http, admin_headers):
        from datetime import date, timedelta
        end = date.today()
        start = end - timedelta(days=6)  # inclusive 7 days
        r = http.get(f"{API}/admin/analytics",
                     params={"from_date": start.isoformat(), "to_date": end.isoformat()},
                     headers=admin_headers)
        assert r.status_code == 200
        d = r.json()
        assert len(d["sales_series"]) == 7, f"expected 7 got {len(d['sales_series'])}"
        assert len(d["traffic_series"]) == 7
        assert "range" in d and d["range"]["from"] == start.isoformat() and d["range"]["to"] == end.isoformat()
        assert "reset" in d

    def test_analytics_range_reversed_dates_swapped(self, http, admin_headers):
        from datetime import date, timedelta
        end = date.today()
        start = end - timedelta(days=3)
        # Pass reversed
        r = http.get(f"{API}/admin/analytics",
                     params={"from_date": end.isoformat(), "to_date": start.isoformat()},
                     headers=admin_headers)
        assert r.status_code == 200
        d = r.json()
        assert len(d["sales_series"]) == 4  # 4-day span


# ---------------- Admin: new product with data-URL images + variants (non-destructive) ----------------
class TestAdminProductWithImagesAndVariants:
    """Simulates the admin 'Nouveau Produit' upload flow: multiple data-URL images + built variants."""

    def test_create_product_with_data_url_images_and_variants(self, http, admin_headers):
        # 1x1 red pixel PNG data URL (fake base64 payload — server just stores string)
        data_url_1 = (
            "data:image/png;base64,"
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
        )
        data_url_2 = data_url_1  # any second identical is fine
        variants = {
            "options": [
                {"name": "Couleur", "values": ["Rouge", "Bleu"]},
                {"name": "Taille", "values": ["S", "M"]},
            ],
            "combinations": [
                {"combo": "Rouge / S", "price": 49.9, "stock": 5},
                {"combo": "Rouge / M", "price": 49.9, "stock": 3},
                {"combo": "Bleu / S", "price": 49.9, "stock": 2},
                {"combo": "Bleu / M", "price": 49.9, "stock": 4},
            ],
        }
        name = f"TEST DataUrl Prod {uuid.uuid4().hex[:6]}"
        payload = {
            "name": name, "category": "mode", "brand": "TEST",
            "price": 49.9, "images": [data_url_1, data_url_2],
            "description": "TEST data-url product", "stock": 14, "variants": variants,
        }
        r = http.post(f"{API}/admin/products", headers=admin_headers, json=payload)
        assert r.status_code == 200, r.text
        created = r.json()
        slug = created["slug"]

        # GET to verify persistence of data-URL images + variants
        r2 = http.get(f"{API}/products/{slug}")
        assert r2.status_code == 200
        p = r2.json()
        assert p["name"] == name
        assert isinstance(p["images"], list) and len(p["images"]) == 2
        assert p["images"][0].startswith("data:image/"), "image data-URL not persisted verbatim"
        # variants persisted
        opts = p["variants"]["options"]
        assert any(o["name"] == "Couleur" and "Rouge" in o["values"] for o in opts)
        assert any(o["name"] == "Taille" and "M" in o["values"] for o in opts)
        assert len(p["variants"]["combinations"]) == 4

        # cleanup
        http.delete(f"{API}/admin/products/{slug}", headers=admin_headers)


# ---------------- DESTRUCTIVE: Reset analytics (MUST BE LAST) ----------------
class TestZZ_AdminAnalyticsReset:
    """Runs last on purpose — deletes all orders and flips settings.reset flag."""

    def test_reset_requires_admin(self, http, customer_headers):
        r = http.post(f"{API}/admin/analytics/reset", headers=customer_headers)
        assert r.status_code == 403

    def test_reset_requires_auth(self, http):
        r = http.post(f"{API}/admin/analytics/reset")
        assert r.status_code == 401

    def test_reset_zeroes_kpis(self, http, admin_headers):
        r = http.post(f"{API}/admin/analytics/reset", headers=admin_headers)
        assert r.status_code == 200
        assert r.json().get("ok") is True

        # Verify analytics now reports reset=true and zeroed KPIs
        r2 = http.get(f"{API}/admin/analytics", headers=admin_headers)
        assert r2.status_code == 200
        d = r2.json()
        assert d.get("reset") is True
        k = d["kpis"]
        assert k["revenue"] == 0, f"revenue not zero: {k['revenue']}"
        assert k["orders"] == 0, f"orders not zero: {k['orders']}"
        assert k["visits"] == 0, f"visits not zero: {k['visits']}"
        # all daily rows must be zero
        assert all(row["revenue"] == 0 and row["orders"] == 0 for row in d["sales_series"])
        assert all(row["visits"] == 0 for row in d["traffic_series"])

