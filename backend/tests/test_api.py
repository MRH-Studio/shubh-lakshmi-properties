"""Live API tests (hit the running backend). Admin credentials come from env:
ADMIN_TEST_EMAIL / ADMIN_TEST_PASSWORD (defaults read from backend/.env)."""

import io
import os

import httpx
import pytest
from PIL import Image

BASE = os.environ.get("BACKEND_URL", "http://localhost:8001") + "/api"
EMAIL = os.environ.get("ADMIN_TEST_EMAIL") or os.environ.get("ADMIN_EMAIL", "")
PASSWORD = os.environ.get("ADMIN_TEST_PASSWORD") or os.environ.get("ADMIN_PASSWORD", "")


def _png(w=800, h=600) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (w, h), (139, 0, 0)).save(buf, "PNG")
    return buf.getvalue()


@pytest.fixture(scope="module")
def admin():
    if not EMAIL or not PASSWORD:
        pytest.skip("admin credentials not configured")
    c = httpx.Client(base_url=BASE, timeout=30)
    r = c.post("/admin/login", json={"email": EMAIL, "password": PASSWORD})
    assert r.status_code == 200, r.text
    yield c
    c.close()


def test_public_endpoints():
    assert httpx.get(f"{BASE}/health").json()["db"] is True
    s = httpx.get(f"{BASE}/settings").json()
    assert s["branding"]["businessName"]
    assert isinstance(httpx.get(f"{BASE}/categories").json(), list)
    assert "items" in httpx.get(f"{BASE}/properties").json()


@pytest.mark.parametrize("method,path", [
    ("GET", "/admin/properties"), ("POST", "/admin/properties"), ("GET", "/admin/settings"),
    ("PUT", "/admin/settings"), ("GET", "/admin/storage/stats"), ("GET", "/admin/enquiries"),
    ("POST", "/admin/change-password"), ("DELETE", "/admin/images/x"),
])
def test_admin_endpoints_reject_anonymous(method, path):
    r = httpx.request(method, f"{BASE}{path}", json={})
    assert r.status_code == 401


def test_nosql_operator_injection_rejected():
    r = httpx.post(f"{BASE}/admin/login", json={"email": {"$ne": ""}, "password": {"$ne": ""}})
    assert r.status_code == 422


def test_property_crud_and_images(admin: httpx.Client):
    r = admin.post("/admin/properties", json={"title": "TEST_ Pytest House", "categorySlug": "house", "purpose": "sale",
                                              "pricing": {"price": 1234567}, "location": {"city": "Testcity"}})
    assert r.status_code == 201, r.text
    pid = r.json()["propertyId"]
    try:
        up = admin.post(f"/admin/properties/{pid}/images", files=[("files", ("a.png", _png(), "image/png")), ("files", ("b.png", _png(), "image/png"))])
        assert up.status_code == 201 and len(up.json()) == 2
        first, second = up.json()
        assert first["isCover"] and not second["isCover"]
        # served from local storage
        img = httpx.get(f"{BASE}/media/{first['relPath']}")
        assert img.status_code == 200 and img.headers["content-type"].startswith("image/")
        # cover switch + alt text
        assert admin.patch(f"/admin/images/{second['id']}", json={"isCover": True, "alt": "Front view"}).status_code == 200
        prop = admin.get(f"/admin/properties/{pid}").json()
        covers = [i for i in prop["images"] if i["isCover"]]
        assert len(covers) == 1 and covers[0]["id"] == second["id"] and covers[0]["alt"] == "Front view"
        # fake image rejected by content sniffing
        bad = admin.post(f"/admin/properties/{pid}/images", files=[("files", ("x.jpg", b"<?php echo 1;", "image/jpeg"))])
        assert bad.status_code == 422
        # remove one image -> file gone
        assert admin.delete(f"/admin/images/{first['id']}").status_code == 204
        assert httpx.get(f"{BASE}/media/{first['relPath']}").status_code == 404
        # unpublish hides it publicly
        assert admin.patch(f"/admin/properties/{pid}/flags", json={"published": False}).status_code == 200
        assert httpx.get(f"{BASE}/properties/{pid}").status_code == 404
    finally:
        assert admin.delete(f"/admin/properties/{pid}").status_code == 204
    assert admin.get(f"/admin/properties/{pid}").status_code == 404


def test_plot_does_not_require_bedrooms_but_requires_area(admin: httpx.Client):
    r = admin.post("/admin/properties", json={"title": "TEST_ Plot", "categorySlug": "plot", "purpose": "sale"})
    assert r.status_code == 422
    r = admin.post("/admin/properties", json={"title": "TEST_ Plot", "categorySlug": "plot", "purpose": "sale", "specs": {"totalArea": 100, "areaUnit": "sqyd"}})
    assert r.status_code == 201
    admin.delete(f"/admin/properties/{r.json()['propertyId']}")


def test_settings_validation(admin: httpx.Client):
    assert admin.put("/admin/settings", json={"contact": {"emailPrimary": "not-an-email"}}).status_code == 422
    assert admin.put("/admin/settings", json={"theme": {"primary": "red", "secondary": "#D4AF37", "accent": "#22C55E", "background": "#FDFBF7"}}).status_code == 422
    assert admin.put("/admin/settings", json={"evil": 1}).status_code == 422
