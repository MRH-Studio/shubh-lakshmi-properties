"""Criterion: Property search & filtering.

Public /properties endpoint must honor type/status/purpose/city/min-max price/
bedrooms/sort query params against the seeded catalogue (SLP-* listings).
"""

import os

import httpx

BASE = os.environ.get("BACKEND_URL", "http://localhost:8001") + "/api"


def _ids(resp_json) -> set[str]:
    return {it["propertyId"] for it in resp_json["items"]}


def test_type_plot_returns_only_plot_listings():
    r = httpx.get(f"{BASE}/properties", params={"type": "plot"})
    assert r.status_code == 200, r.text
    ids = _ids(r.json())
    assert ids == {"SLP-P-001", "SLP-P-002"}, f"unexpected plot filter result: {ids}"


def test_type_house_returns_only_house_listings():
    r = httpx.get(f"{BASE}/properties", params={"type": "house"})
    assert r.status_code == 200, r.text
    ids = _ids(r.json())
    assert ids == {"SLP-H-001", "SLP-H-002"}, f"unexpected house filter result: {ids}"


def test_featured_filter_matches_seed_facts():
    r = httpx.get(f"{BASE}/properties", params={"featured": "true"})
    assert r.status_code == 200, r.text
    ids = _ids(r.json())
    assert ids == {"SLP-H-001", "SLP-P-001", "SLP-R-001", "SLP-C-001"}, ids


def test_min_max_price_narrows_results():
    all_r = httpx.get(f"{BASE}/properties", params={"type": "house"}).json()
    prices = [it["pricing"].get("price") for it in all_r["items"] if it["pricing"].get("price")]
    assert prices, "seed houses must carry a price for this check to be meaningful"
    lo = min(prices)
    r = httpx.get(f"{BASE}/properties", params={"type": "house", "minPrice": lo + 1})
    assert r.status_code == 200, r.text
    for it in r.json()["items"]:
        price = it["pricing"].get("price")
        if price is not None:
            assert price >= lo + 1


def test_sort_by_price_asc_is_ordered():
    r = httpx.get(f"{BASE}/properties", params={"sort": "price_asc", "pageSize": 50})
    assert r.status_code == 200, r.text
    prices = [it["pricing"].get("price") for it in r.json()["items"] if it["pricing"].get("price")]
    assert prices == sorted(prices)


def test_keyword_search_matches_property_id():
    r = httpx.get(f"{BASE}/properties", params={"q": "SLP-P-001"})
    assert r.status_code == 200, r.text
    ids = _ids(r.json())
    assert "SLP-P-001" in ids, ids


def test_invalid_type_returns_empty_not_error():
    r = httpx.get(f"{BASE}/properties", params={"type": "not-a-real-category"})
    assert r.status_code == 200, r.text
    assert r.json()["items"] == []
