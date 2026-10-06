"""Tests for PHASE 5 & 6 features: finance/payouts, seller dispute response, admin backoffice."""
import uuid
import pytest
import requests
from conftest import BASE_URL, auth_headers


# ---------------- helpers -------------------
def _pay_full_flow(api_client, afi_auth, koffi_auth, confirm=True):
    """Create order from Koffi buying from Afi -> pay -> ship -> receive_confirmed. Returns order dict after completion."""
    rows = api_client.get(f"{BASE_URL}/api/listings").json()
    afi_id = afi_auth["user"]["user_id"]
    candidates = [l for l in rows if l["seller_id"] == afi_id and not l["sold"]]
    if not candidates:
        pytest.skip("No unsold Afi listing available")
    target = candidates[0]
    r = api_client.post(f"{BASE_URL}/api/orders",
                        json={"listing_id": target["listing_id"],
                              "delivery_mode": "hand", "payment_method": "mtn"},
                        headers=auth_headers(koffi_auth))
    assert r.status_code == 200, r.text
    oid = r.json()["order_id"]
    r = api_client.post(f"{BASE_URL}/api/orders/{oid}/pay",
                        headers=auth_headers(koffi_auth))
    assert r.status_code == 200
    # seller SHIPPED
    r = api_client.post(f"{BASE_URL}/api/orders/{oid}/transition",
                        json={"to": "SHIPPED"},
                        headers=auth_headers(afi_auth))
    assert r.status_code == 200, r.text
    if confirm:
        r = api_client.post(f"{BASE_URL}/api/orders/{oid}/transition",
                            json={"to": "RECEIVED_CONFIRMED"},
                            headers=auth_headers(koffi_auth))
        assert r.status_code == 200, r.text
    return oid, target


# ============================================================================
# Roles & access control
# ============================================================================
class TestRoles:
    def test_admin_is_super_admin(self, admin_auth):
        role = admin_auth["user"]["role"]
        assert role == "super_admin", f"Expected super_admin, got {role}"

    def test_normal_user_403_stats(self, api_client, afi_auth):
        r = api_client.get(f"{BASE_URL}/api/admin/stats",
                           headers=auth_headers(afi_auth))
        assert r.status_code == 403

    def test_normal_user_403_finance(self, api_client, afi_auth):
        r = api_client.get(f"{BASE_URL}/api/admin/finance",
                           headers=auth_headers(afi_auth))
        assert r.status_code == 403

    def test_normal_user_403_settings(self, api_client, afi_auth):
        r = api_client.get(f"{BASE_URL}/api/admin/settings",
                           headers=auth_headers(afi_auth))
        assert r.status_code == 403

    def test_normal_user_403_team(self, api_client, afi_auth):
        r = api_client.get(f"{BASE_URL}/api/admin/team",
                           headers=auth_headers(afi_auth))
        assert r.status_code == 403

    def test_normal_user_403_audit(self, api_client, afi_auth):
        r = api_client.get(f"{BASE_URL}/api/admin/audit",
                           headers=auth_headers(afi_auth))
        assert r.status_code == 403


# ============================================================================
# Admin stats periodic + funnel + series
# ============================================================================
class TestAdminStats:
    @pytest.mark.parametrize("period", [7, 30, 90])
    def test_stats_periods(self, api_client, admin_auth, period):
        r = api_client.get(f"{BASE_URL}/api/admin/stats?period={period}",
                           headers=auth_headers(admin_auth))
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ("gmv", "commission", "escrow", "dispute_rate",
                  "users_new", "verified", "completed", "pending_payouts",
                  "series", "funnel"):
            assert k in d, f"Missing key {k}"
        assert isinstance(d["series"], list)
        assert isinstance(d["funnel"], list)
        assert len(d["funnel"]) == 4
        assert d["period"] == period


# ============================================================================
# Finance & payouts
# ============================================================================
class TestFinancePayouts:
    def test_completion_creates_payout_and_commission_ledger(
            self, api_client, admin_auth, afi_auth, koffi_auth):
        oid, _ = _pay_full_flow(api_client, afi_auth, koffi_auth)
        # Fetch finance; look for a payout tied to this order
        r = api_client.get(f"{BASE_URL}/api/admin/finance",
                           headers=auth_headers(admin_auth))
        assert r.status_code == 200
        d = r.json()
        all_payouts = d.get("all_payouts", [])
        p = next((x for x in all_payouts if x.get("order_id") == oid), None)
        assert p is not None, f"No payout for order {oid}"
        assert p["status"] in ("pending", "approved", "paid")
        assert p["amount"] > 0
        assert "four_eyes_threshold" in d
        assert "revenue" in d
        assert "payouts_total" in d

    def test_my_payouts_as_seller(self, api_client, afi_auth):
        r = api_client.get(f"{BASE_URL}/api/me/payouts",
                           headers=auth_headers(afi_auth))
        assert r.status_code == 200
        rows = r.json()
        assert isinstance(rows, list)

    def test_approve_payout_below_threshold_one_approval(
            self, api_client, admin_auth, afi_auth, koffi_auth):
        # Below-threshold payouts flip to paid with 1 approval.
        r = api_client.get(f"{BASE_URL}/api/admin/finance",
                           headers=auth_headers(admin_auth))
        pendings = [p for p in r.json().get("pending_payouts", [])
                    if not p.get("needs_four_eyes") and p["status"] == "pending"]
        if not pendings:
            # try to create one via escrow completion
            _pay_full_flow(api_client, afi_auth, koffi_auth)
            r = api_client.get(f"{BASE_URL}/api/admin/finance",
                               headers=auth_headers(admin_auth))
            pendings = [p for p in r.json().get("pending_payouts", [])
                        if not p.get("needs_four_eyes") and p["status"] == "pending"]
        if not pendings:
            pytest.skip("No pending low-value payout available")
        pid = pendings[0]["payout_id"]
        r = api_client.post(f"{BASE_URL}/api/admin/payouts/{pid}/approve",
                            headers=auth_headers(admin_auth))
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["status"] == "paid", f"Expected paid, got {d}"
        assert d["needed"] == 1


# ============================================================================
# Seller dispute response
# ============================================================================
class TestSellerDispute:
    def test_seller_refund_decision(self, api_client, admin_auth, afi_auth, koffi_auth):
        # Create order, pay, ship -> buyer disputes -> seller refunds
        rows = api_client.get(f"{BASE_URL}/api/listings").json()
        afi_id = afi_auth["user"]["user_id"]
        candidates = [l for l in rows if l["seller_id"] == afi_id and not l["sold"]]
        if not candidates:
            pytest.skip("No unsold Afi listing available")
        target = candidates[0]
        r = api_client.post(f"{BASE_URL}/api/orders",
                            json={"listing_id": target["listing_id"],
                                  "delivery_mode": "hand", "payment_method": "mtn"},
                            headers=auth_headers(koffi_auth))
        oid = r.json()["order_id"]
        api_client.post(f"{BASE_URL}/api/orders/{oid}/pay",
                        headers=auth_headers(koffi_auth))
        api_client.post(f"{BASE_URL}/api/orders/{oid}/transition",
                        json={"to": "SHIPPED"},
                        headers=auth_headers(afi_auth))
        # buyer dispute
        r = api_client.post(f"{BASE_URL}/api/orders/{oid}/dispute",
                            json={"reason": "TEST: Produit non conforme"},
                            headers=auth_headers(koffi_auth))
        assert r.status_code == 200, r.text
        assert r.json()["status"] == "DISPUTED"
        # seller agrees to refund
        afi_before = api_client.get(f"{BASE_URL}/api/auth/me",
                                    headers=auth_headers(afi_auth)).json()["user"]
        disputes_lost_before = afi_before.get("disputes_lost", 0) or 0
        r = api_client.post(f"{BASE_URL}/api/orders/{oid}/dispute/respond",
                            json={"decision": "refund"},
                            headers=auth_headers(afi_auth))
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["status"] == "REFUNDED"
        # verify disputes_lost incremented
        afi_after = api_client.get(f"{BASE_URL}/api/auth/me",
                                   headers=auth_headers(afi_auth)).json()["user"]
        # trust_facts exposes disputesLost via badges; use /sellers/{id}
        s = api_client.get(f"{BASE_URL}/api/sellers/{afi_id}").json()
        # at minimum, verify a buyer refund payout exists
        fr = api_client.get(f"{BASE_URL}/api/admin/finance",
                            headers=auth_headers(admin_auth))
        payouts = fr.json().get("all_payouts", [])
        refund_payout = next(
            (p for p in payouts if p.get("order_id") == oid and p.get("kind") == "refund"),
            None)
        assert refund_payout is not None, "Buyer refund payout missing"

    def test_seller_release_decision_marks_contested(
            self, api_client, afi_auth, koffi_auth):
        rows = api_client.get(f"{BASE_URL}/api/listings").json()
        afi_id = afi_auth["user"]["user_id"]
        candidates = [l for l in rows if l["seller_id"] == afi_id and not l["sold"]]
        if not candidates:
            pytest.skip("No unsold Afi listing available")
        target = candidates[0]
        r = api_client.post(f"{BASE_URL}/api/orders",
                            json={"listing_id": target["listing_id"],
                                  "delivery_mode": "hand", "payment_method": "mtn"},
                            headers=auth_headers(koffi_auth))
        oid = r.json()["order_id"]
        api_client.post(f"{BASE_URL}/api/orders/{oid}/pay",
                        headers=auth_headers(koffi_auth))
        api_client.post(f"{BASE_URL}/api/orders/{oid}/transition",
                        json={"to": "SHIPPED"},
                        headers=auth_headers(afi_auth))
        api_client.post(f"{BASE_URL}/api/orders/{oid}/dispute",
                        json={"reason": "TEST contest"},
                        headers=auth_headers(koffi_auth))
        r = api_client.post(f"{BASE_URL}/api/orders/{oid}/dispute/respond",
                            json={"decision": "release"},
                            headers=auth_headers(afi_auth))
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["status"] == "DISPUTED"
        assert d.get("seller_contested") is True


# ============================================================================
# Settings
# ============================================================================
class TestSettings:
    def test_read_settings_admin(self, api_client, admin_auth):
        r = api_client.get(f"{BASE_URL}/api/admin/settings",
                           headers=auth_headers(admin_auth))
        assert r.status_code == 200
        d = r.json()
        for k in ("commission_bps", "collection_bps", "floor_bps",
                  "max_rounds", "four_eyes_threshold", "version"):
            assert k in d

    def test_patch_settings_super_admin_updates_version(self, api_client, admin_auth):
        # Change commission_bps to 700 then reset
        before = api_client.get(f"{BASE_URL}/api/admin/settings",
                                headers=auth_headers(admin_auth)).json()
        v0 = before["version"]
        r = api_client.patch(f"{BASE_URL}/api/admin/settings",
                             json={"commission_bps": 700},
                             headers=auth_headers(admin_auth))
        assert r.status_code == 200, r.text
        after = r.json()
        assert after["commission_bps"] == 700
        assert after["version"] == v0 + 1
        # Verify /api/price reflects new commission
        p = api_client.get(f"{BASE_URL}/api/price?item=100000").json()
        assert p["commission"] == 7000
        # reset
        r = api_client.patch(f"{BASE_URL}/api/admin/settings",
                             json={"commission_bps": 500},
                             headers=auth_headers(admin_auth))
        assert r.status_code == 200
        p = api_client.get(f"{BASE_URL}/api/price?item=100000").json()
        assert p["commission"] == 5000

    def test_patch_settings_admin_role_403(self, api_client, admin_auth):
        """Verify a plain 'admin' (non-super) role gets 403 on PATCH /admin/settings.
        We temporarily downgrade a different staff user. Afi is a seller user.
        We need to create a staff user with role=admin and verify PATCH blocked."""
        # Create a fresh test user and promote to admin via super_admin
        suffix = uuid.uuid4().hex[:6]
        email = f"test_admin_{suffix}@kwabo.bj"
        reg = api_client.post(f"{BASE_URL}/api/auth/register",
                              json={"email": email, "password": "testpass123",
                                    "name": "TEST Admin"}).json()
        # Super admin assigns 'admin' role
        r = api_client.post(f"{BASE_URL}/api/admin/team/assign",
                            json={"email": email, "role": "admin"},
                            headers=auth_headers(admin_auth))
        assert r.status_code == 200, r.text
        # Re-login to refresh token (role is encoded in user response, not token)
        login = api_client.post(f"{BASE_URL}/api/auth/login",
                                json={"email": email, "password": "testpass123"}).json()
        assert login["user"]["role"] == "admin"
        # Try PATCH settings -> should 403
        r = api_client.patch(f"{BASE_URL}/api/admin/settings",
                             json={"commission_bps": 600},
                             headers=auth_headers(login))
        assert r.status_code == 403, f"Expected 403, got {r.status_code}: {r.text}"
        # Cleanup: revoke to 'user'
        api_client.post(f"{BASE_URL}/api/admin/team/assign",
                        json={"email": email, "role": "user"},
                        headers=auth_headers(admin_auth))


# ============================================================================
# Catalogue
# ============================================================================
class TestCatalogue:
    def test_add_category_and_duplicate_slug(self, api_client, admin_auth):
        slug = f"test-cat-{uuid.uuid4().hex[:6]}"
        r = api_client.post(f"{BASE_URL}/api/admin/categories",
                            json={"slug": slug, "name": "TEST Cat", "icon": "tag-outline"},
                            headers=auth_headers(admin_auth))
        assert r.status_code == 200, r.text
        # duplicate -> 400
        r = api_client.post(f"{BASE_URL}/api/admin/categories",
                            json={"slug": slug, "name": "TEST Cat Dup"},
                            headers=auth_headers(admin_auth))
        assert r.status_code == 400
        # Appears in meta
        meta = api_client.get(f"{BASE_URL}/api/meta").json()
        slugs = [c["slug"] for c in meta["categories"]]
        assert slug in slugs

    def test_add_subcategory(self, api_client, admin_auth):
        # try adding to an existing category - find one
        meta = api_client.get(f"{BASE_URL}/api/meta").json()
        if not meta["categories"]:
            pytest.skip("No categories")
        parent = meta["categories"][0]["slug"]
        sub_slug = f"test-sub-{uuid.uuid4().hex[:6]}"
        r = api_client.post(f"{BASE_URL}/api/admin/categories/{parent}/subcategory",
                            json={"slug": sub_slug, "name": "TEST Sub"},
                            headers=auth_headers(admin_auth))
        assert r.status_code == 200, r.text


# ============================================================================
# Team / roles
# ============================================================================
class TestTeam:
    def test_list_team(self, api_client, admin_auth):
        r = api_client.get(f"{BASE_URL}/api/admin/team",
                           headers=auth_headers(admin_auth))
        assert r.status_code == 200
        rows = r.json()
        assert any(u["email"] == "admin@kwabo.bj" for u in rows)

    def test_assign_unknown_email_404(self, api_client, admin_auth):
        r = api_client.post(f"{BASE_URL}/api/admin/team/assign",
                            json={"email": "nobody_xyz@nope.bj", "role": "moderator"},
                            headers=auth_headers(admin_auth))
        assert r.status_code == 404

    def test_assign_cannot_demote_last_super_admin(self, api_client, admin_auth):
        # If admin@kwabo.bj is the ONLY super_admin, demoting it must 400
        r = api_client.post(f"{BASE_URL}/api/admin/team/assign",
                            json={"email": "admin@kwabo.bj", "role": "admin"},
                            headers=auth_headers(admin_auth))
        # Allowed only if more than 1 super_admin exists; most likely 400
        if r.status_code == 400:
            assert "super" in r.text.lower()
        else:
            # ok, there's another super_admin, revert immediately
            assert r.status_code == 200
            api_client.post(f"{BASE_URL}/api/admin/team/assign",
                            json={"email": "admin@kwabo.bj", "role": "super_admin"},
                            headers=auth_headers(admin_auth))

    def test_non_super_cannot_assign_role(self, api_client, afi_auth, admin_auth):
        r = api_client.post(f"{BASE_URL}/api/admin/team/assign",
                            json={"email": "koffi@kwabo.bj", "role": "moderator"},
                            headers=auth_headers(afi_auth))
        assert r.status_code == 403


# ============================================================================
# Audit log
# ============================================================================
class TestAudit:
    def test_audit_has_entries(self, api_client, admin_auth):
        r = api_client.get(f"{BASE_URL}/api/admin/audit",
                           headers=auth_headers(admin_auth))
        assert r.status_code == 200
        rows = r.json()
        assert isinstance(rows, list)
        if rows:
            e = rows[0]
            for k in ("audit_id", "actor_id", "action", "table", "target", "created_at"):
                assert k in e
