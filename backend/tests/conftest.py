import os
import pytest
import requests

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")


@pytest.fixture(scope="session")
def base_url():
    return BASE_URL


@pytest.fixture(scope="session")
def api_client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def _login(api_client, email, password):
    r = api_client.post(f"{BASE_URL}/api/auth/login",
                        json={"email": email, "password": password})
    assert r.status_code == 200, f"Login failed for {email}: {r.text}"
    return r.json()


@pytest.fixture(scope="session")
def admin_auth(api_client):
    return _login(api_client, "admin@kwabo.bj", "admin1234")


@pytest.fixture(scope="session")
def afi_auth(api_client):
    return _login(api_client, "afi@kwabo.bj", "kwabo1234")


@pytest.fixture(scope="session")
def koffi_auth(api_client):
    return _login(api_client, "koffi@kwabo.bj", "kwabo1234")


def auth_headers(auth):
    return {"Authorization": f"Bearer {auth['token']}",
            "Content-Type": "application/json"}
