"""Criterion: Change admin email/password with reauth.

Exercises /api/admin/change-password reauth logic against the REAL seeded admin
account (there is no sign-up for a throwaway admin). The test always restores
the original password in a `finally`, and additionally re-asserts login with the
original credentials at the end so a failed restore is caught as a test failure
rather than silently leaving the environment broken.
"""

import os

import httpx
import pytest

BASE = os.environ.get("BACKEND_URL", "http://localhost:8001") + "/api"
EMAIL = os.environ.get("ADMIN_TEST_EMAIL") or os.environ.get("ADMIN_EMAIL", "")
PASSWORD = os.environ.get("ADMIN_TEST_PASSWORD") or os.environ.get("ADMIN_PASSWORD", "")
TEMP_PASSWORD = "Tscheck-Temp-Pw9"


@pytest.fixture
def admin():
    if not EMAIL or not PASSWORD:
        pytest.skip("admin credentials not configured")
    c = httpx.Client(base_url=BASE, timeout=30)
    r = c.post("/admin/login", json={"email": EMAIL, "password": PASSWORD})
    assert r.status_code == 200, r.text
    yield c
    c.close()


def test_wrong_current_password_rejected(admin: httpx.Client):
    r = admin.post("/admin/change-password", json={"currentPassword": "definitely-wrong", "newPassword": "Whatever123"})
    assert r.status_code == 403, r.text
    # account must be unchanged — original credentials still work
    check = httpx.post(f"{BASE}/admin/login", json={"email": EMAIL, "password": PASSWORD})
    assert check.status_code == 200, check.text


def test_correct_current_password_changes_and_is_restored(admin: httpx.Client):
    try:
        r = admin.post("/admin/change-password", json={"currentPassword": PASSWORD, "newPassword": TEMP_PASSWORD})
        assert r.status_code == 200, r.text

        # old password no longer works
        old_login = httpx.post(f"{BASE}/admin/login", json={"email": EMAIL, "password": PASSWORD})
        assert old_login.status_code == 401, old_login.text

        # new password works
        new_login = httpx.post(f"{BASE}/admin/login", json={"email": EMAIL, "password": TEMP_PASSWORD})
        assert new_login.status_code == 200, new_login.text
        new_client = httpx.Client(base_url=BASE, timeout=30, cookies=new_login.cookies)

        restore = new_client.post("/admin/change-password", json={"currentPassword": TEMP_PASSWORD, "newPassword": PASSWORD})
        assert restore.status_code == 200, restore.text
        new_client.close()
    finally:
        # belt-and-braces: if restore above didn't run, try once more from a fresh login
        probe = httpx.post(f"{BASE}/admin/login", json={"email": EMAIL, "password": PASSWORD})
        if probe.status_code != 200:
            temp_login = httpx.post(f"{BASE}/admin/login", json={"email": EMAIL, "password": TEMP_PASSWORD})
            if temp_login.status_code == 200:
                c2 = httpx.Client(base_url=BASE, timeout=30, cookies=temp_login.cookies)
                c2.post("/admin/change-password", json={"currentPassword": TEMP_PASSWORD, "newPassword": PASSWORD})
                c2.close()

    final_check = httpx.post(f"{BASE}/admin/login", json={"email": EMAIL, "password": PASSWORD})
    assert final_check.status_code == 200, "FAILED TO RESTORE original admin password"


def test_change_password_requires_auth():
    r = httpx.post(f"{BASE}/admin/change-password", json={"currentPassword": "x", "newPassword": "Whatever123"})
    assert r.status_code == 401
