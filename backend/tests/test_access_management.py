# Access management: unique Super Admin, TOTP 2FA, invitations (48h), revocation, admin read-only
import hashlib
import os
import secrets
import time
from datetime import datetime, timezone, timedelta

import pyotp
import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"
SA_EMAIL = "multiservicesdigi@gmail.com"
SA_PW = "SuperTest2026!"
SA_SECRET = open("/tmp/e2e_state.txt").read().splitlines()[0].strip()
EXPIRED_MSG = "Cette invitation a expiré. Veuillez contacter le Super Admin pour recevoir une nouvelle invitation."

_mc = MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))
db = _mc[os.environ.get("DB_NAME", "test_database")]


def totp_for(email, secret):
    """Return a TOTP code for a step not yet consumed (anti-replay aware), waiting if needed."""
    t = pyotp.TOTP(secret)
    for _ in range(70):
        u = db.users.find_one({"email": email}, {"totp_last_step": 1})
        last = (u or {}).get("totp_last_step", 0)
        cur = t.timecode(datetime.now(timezone.utc))
        for s in (cur, cur + 1):
            if s > last and (s == cur or time.time() % 30 > 25):
                return t.generate_otp(s)
        time.sleep(1)
    raise RuntimeError("no fresh TOTP window")


def H(tok):
    return {"Authorization": f"Bearer {tok}"}


def login(email, pw):
    return requests.post(f"{API}/auth/login", json={"email": email, "password": pw}, timeout=30)


@pytest.fixture(scope="module", autouse=True)
def _clear_fails():
    db.auth_failures.delete_many({})
    yield
    db.auth_failures.delete_many({})


@pytest.fixture(scope="module")
def sa_token():
    r = login(SA_EMAIL, SA_PW)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d.get("mfa_required") is True and d.get("challenge") and "token" not in d
    v = requests.post(f"{API}/auth/2fa/verify", json={"challenge": d["challenge"], "code": totp_for(SA_EMAIL, SA_SECRET)})
    assert v.status_code == 200, v.text
    assert v.json()["user"]["role"] == "super_admin"
    return v.json()["token"]


@pytest.fixture(scope="module")
def admin_token():
    r = login("admin@kwabo.bj", "admin1234")
    assert r.status_code == 200, r.text
    d = r.json()
    if d.get("mfa_required"):
        pytest.skip("admin has 2FA enabled")
    assert d["user"]["role"] == "admin"
    return d["token"]


# ---- 2FA login (Super Admin)
class TestSuperAdmin2FA:
    def test_login_returns_challenge_only(self):
        d = login(SA_EMAIL, SA_PW).json()
        assert d.get("mfa_required") is True and "token" not in d and "user" not in d

    def test_wrong_code_rejected(self):
        ch = login(SA_EMAIL, SA_PW).json()["challenge"]
        r = requests.post(f"{API}/auth/2fa/verify", json={"challenge": ch, "code": "000000"})
        assert r.status_code == 401
        db.auth_failures.delete_many({})

    def test_verify_and_replay(self, sa_token):
        me = requests.get(f"{API}/auth/me", headers=H(sa_token))
        assert me.status_code == 200 and me.json()["user"]["role"] == "super_admin"
        ch = login(SA_EMAIL, SA_PW).json()["challenge"]
        code = totp_for(SA_EMAIL, SA_SECRET)
        assert requests.post(f"{API}/auth/2fa/verify", json={"challenge": ch, "code": code}).status_code == 200
        ch2 = login(SA_EMAIL, SA_PW).json()["challenge"]
        r = requests.post(f"{API}/auth/2fa/verify", json={"challenge": ch2, "code": code})
        assert r.status_code == 401, f"replay accepted: {r.text}"
        db.auth_failures.delete_many({})

    def test_bad_challenge(self):
        r = requests.post(f"{API}/auth/2fa/verify", json={"challenge": "garbage", "code": "123456"})
        assert r.status_code == 401

    def test_super_cannot_disable_2fa(self, sa_token):
        r = requests.post(f"{API}/auth/2fa/disable", headers=H(sa_token), json={"password": SA_PW, "code": "123456"})
        assert r.status_code == 403


# ---- Admin (demoted) permissions
class TestAdminRole:
    @pytest.mark.parametrize("path", ["/admin/stats", "/admin/users", "/admin/settings", "/admin/moderation"])
    def test_admin_business_get(self, admin_token, path):
        r = requests.get(f"{API}{path}", headers=H(admin_token))
        assert r.status_code == 200, f"{path}: {r.status_code} {r.text[:200]}"

    def test_admin_settings_patch(self, admin_token):
        cur = requests.get(f"{API}/admin/settings", headers=H(admin_token)).json()
        r = requests.patch(f"{API}/admin/settings", headers=H(admin_token), json={"max_rounds": cur["max_rounds"]})
        assert r.status_code == 200, r.text

    def test_admin_forbidden_management(self, admin_token):
        uid = db.users.find_one({"email": "koffi@kwabo.bj"})["user_id"]
        calls = [("post", "/access/invitations", {"email": "delivered@resend.dev", "role": "moderator"}),
                 ("post", f"/access/members/{uid}/revoke", {"reason": "x"}),
                 ("post", f"/access/members/{uid}/role", {"role": "finance"})]
        for m, p, b in calls:
            r = getattr(requests, m)(f"{API}{p}", headers=H(admin_token), json=b)
            assert r.status_code == 403, f"{p}: {r.status_code}"

    def test_admin_read_only_lists(self, admin_token):
        m = requests.get(f"{API}/access/members", headers=H(admin_token))
        assert m.status_code == 200 and m.json()["can_manage"] is False and len(m.json()["members"]) >= 2
        assert "last_login_at" not in m.json()["members"][0]
        assert requests.get(f"{API}/access/invitations", headers=H(admin_token)).status_code == 200
        h = requests.get(f"{API}/access/history", headers=H(admin_token))
        assert h.status_code == 200
        assert all("ip" not in (r.get("after") or {}) for r in h.json() if isinstance(r.get("after"), dict))

    def test_normal_user_forbidden(self):
        tok = login("afi@kwabo.bj", "kwabo1234").json()["token"]
        assert requests.get(f"{API}/access/members", headers=H(tok)).status_code == 403


# ---- Invitations (real email to resend test address)
class TestInvitations:
    def test_invite_super_admin_role_rejected(self, sa_token):
        r = requests.post(f"{API}/access/invitations", headers=H(sa_token), json={"email": "delivered@resend.dev", "role": "super_admin"})
        assert r.status_code == 400

    def test_invite_resend_cancel(self, sa_token):
        r = requests.post(f"{API}/access/invitations", headers=H(sa_token), json={"email": "delivered@resend.dev", "role": "moderator"})
        assert r.status_code == 200, r.text
        inv = r.json()
        assert inv["email_status"] == "SENT" and inv["status"] == "PENDING" and inv["role"] == "moderator"
        old_hash = db.staff_invitations.find_one({"invitation_id": inv["invitation_id"]})["token_hash"]
        time.sleep(1)
        rs = requests.post(f"{API}/access/invitations/{inv['invitation_id']}/resend", headers=H(sa_token))
        assert rs.status_code == 200 and rs.json()["email_status"] == "SENT"
        assert rs.json()["expires_at"] > inv["expires_at"]
        assert db.staff_invitations.find_one({"invitation_id": inv["invitation_id"]})["token_hash"] != old_hash
        c = requests.post(f"{API}/access/invitations/{inv['invitation_id']}/cancel", headers=H(sa_token))
        assert c.status_code == 200
        lst = requests.get(f"{API}/access/invitations", headers=H(sa_token)).json()
        assert next(i for i in lst if i["invitation_id"] == inv["invitation_id"])["status"] == "CANCELLED"


# ---- Acceptance + revocation
@pytest.fixture(scope="module")
def db_invite():
    raw = secrets.token_urlsafe(24)
    email = f"qa.mod{secrets.token_hex(3)}@resend.dev"
    db.users.delete_many({"email": email})
    db.staff_invitations.insert_one({"invitation_id": f"inv_qa_{secrets.token_hex(3)}", "kind": "staff", "email": email,
                                     "role": "moderator", "message": "", "token_hash": hashlib.sha256(raw.encode()).hexdigest(),
                                     "status": "PENDING", "created_at": datetime.now(timezone.utc).isoformat(),
                                     "expires_at": (datetime.now(timezone.utc) + timedelta(hours=48)).isoformat(),
                                     "invited_by": None, "invited_by_name": "QA", "send_count": 0})
    yield {"raw": raw, "email": email}
    db.users.delete_many({"email": email})
    db.staff_invitations.delete_many({"email": email})


class TestAcceptAndRevoke:
    def test_info_and_accept(self, db_invite):
        info = requests.get(f"{API}/access/invitation", params={"token": db_invite["raw"]})
        assert info.status_code == 200 and info.json()["email"] == db_invite["email"] and info.json()["role"] == "moderator"
        weak = requests.post(f"{API}/access/invitation/accept", json={"token": db_invite["raw"], "name": "QA", "password": "abcdefghij"})
        assert weak.status_code == 400
        r = requests.post(f"{API}/access/invitation/accept",
                          json={"token": db_invite["raw"], "name": "QA Mod", "password": "QaModerator2026", "role": "super_admin"})
        assert r.status_code == 200, r.text
        assert r.json()["user"]["role"] == "moderator" and r.json().get("token")
        again = requests.post(f"{API}/access/invitation/accept", json={"token": db_invite["raw"], "name": "x", "password": "QaModerator2026"})
        assert again.status_code == 410
        db.auth_failures.delete_many({})

    def test_expired_invitation(self):
        raw = secrets.token_urlsafe(24)
        db.staff_invitations.insert_one({"invitation_id": "inv_qa_exp_" + secrets.token_hex(3), "kind": "staff",
                                         "email": "qa.exp@resend.dev", "role": "finance", "token_hash": hashlib.sha256(raw.encode()).hexdigest(),
                                         "status": "PENDING", "created_at": "2025-01-01T00:00:00+00:00",
                                         "expires_at": (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()})
        try:
            i = requests.get(f"{API}/access/invitation", params={"token": raw}).json()
            assert i["status"] == "EXPIRED" and i["message"] == EXPIRED_MSG
            a = requests.post(f"{API}/access/invitation/accept", json={"token": raw, "password": "QaFinance2026x"})
            assert a.status_code == 410 and a.json()["detail"] == EXPIRED_MSG
        finally:
            db.staff_invitations.delete_many({"email": "qa.exp@resend.dev"})
            db.auth_failures.delete_many({})

    def test_revoke_reactivate(self, sa_token, db_invite):
        mtok = login(db_invite["email"], "QaModerator2026").json()["token"]
        uid = db.users.find_one({"email": db_invite["email"]})["user_id"]
        assert requests.get(f"{API}/auth/me", headers=H(mtok)).status_code == 200
        bad = requests.post(f"{API}/access/members/{uid}/revoke", headers=H(sa_token), json={"reason": "QA", "code": "000000"})
        assert bad.status_code == 401
        r = requests.post(f"{API}/access/members/{uid}/revoke", headers=H(sa_token),
                          json={"reason": "QA test", "code": totp_for(SA_EMAIL, SA_SECRET)})
        assert r.status_code == 200, r.text
        assert requests.get(f"{API}/auth/me", headers=H(mtok)).status_code == 401
        assert login(db_invite["email"], "QaModerator2026").status_code == 403
        r2 = requests.post(f"{API}/access/members/{uid}/reactivate", headers=H(sa_token),
                           json={"reason": "QA", "code": totp_for(SA_EMAIL, SA_SECRET)})
        assert r2.status_code == 200, r2.text
        assert login(db_invite["email"], "QaModerator2026").status_code == 200
        db.auth_failures.delete_many({})

    def test_cannot_revoke_super(self, sa_token):
        sa_uid = db.users.find_one({"email": SA_EMAIL})["user_id"]
        r = requests.post(f"{API}/access/members/{sa_uid}/revoke", headers=H(sa_token), json={"reason": "x", "code": "1"})
        assert r.status_code == 403


# ---- Optional 2FA for admin: recovery codes single-use, rate limit
class TestAdminOptional2FA:
    def test_enable_recovery_disable(self):
        tok = login("admin@kwabo.bj", "admin1234").json()["token"]
        st = requests.post(f"{API}/auth/2fa/setup", headers=H(tok))
        assert st.status_code == 200 and st.json()["otpauth_uri"].startswith("otpauth://")
        secret = st.json()["secret"]
        cf = requests.post(f"{API}/auth/2fa/confirm", headers=H(tok), json={"code": pyotp.TOTP(secret).now()})
        assert cf.status_code == 200, cf.text
        codes = cf.json()["recovery_codes"]
        assert len(codes) == 10
        try:
            ch = login("admin@kwabo.bj", "admin1234").json()
            assert ch.get("mfa_required") is True
            v = requests.post(f"{API}/auth/2fa/verify", json={"challenge": ch["challenge"], "code": codes[0]})
            assert v.status_code == 200, v.text
            ch2 = login("admin@kwabo.bj", "admin1234").json()["challenge"]
            v2 = requests.post(f"{API}/auth/2fa/verify", json={"challenge": ch2, "code": codes[0]})
            assert v2.status_code == 401, "recovery code reused"
            # rate limit: 5 failures -> 429
            statuses = [requests.post(f"{API}/auth/2fa/verify", json={"challenge": ch2, "code": "111111"}).status_code
                        for _ in range(5)]
            assert statuses[-1] == 429 or requests.post(f"{API}/auth/2fa/verify",
                                                        json={"challenge": ch2, "code": "111111"}).status_code == 429
            db.auth_failures.delete_many({})
            tok2 = v.json()["token"]
        finally:
            db.auth_failures.delete_many({})
        d = requests.post(f"{API}/auth/2fa/disable", headers=H(tok2),
                          json={"password": "admin1234", "code": totp_for("admin@kwabo.bj", secret)})
        assert d.status_code == 200, d.text
        assert login("admin@kwabo.bj", "admin1234").json().get("token")


# ---- Regression
def test_regular_user_login_and_listings():
    r = login("afi@kwabo.bj", "kwabo1234")
    assert r.status_code == 200 and r.json().get("token") and r.json()["user"]["role"] == "user"
    ls = requests.get(f"{API}/listings")
    assert ls.status_code == 200
