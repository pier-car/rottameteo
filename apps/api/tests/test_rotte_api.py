"""HTTP-level tests of /traversata and /partenze with the DB loaders replaced by fixtures.

The SQL itself is not exercised here (no Postgres in CI); everything after it is.
"""

from datetime import UTC, datetime, timedelta

import httpx
import pytest

from app.api import rotte
from app.crossing import orient_checkpoints
from app.db import get_session
from app.main import app


def _rows():
    raw = [
        (1, "Rada Porto Torres", 40.87, 8.40, 0.0),
        (2, "Mar di Sardegna", 41.60, 8.25, 45.0),
        (3, "Ovest Calvi", 42.60, 8.35, 105.0),
        (4, "Rada Genova", 44.35, 8.90, 213.0),
    ]
    return [
        {"id": i, "seq": n, "name": name, "lat": lat, "lon": lon, "cumulative_nm": nm}
        for n, (i, name, lat, lon, nm) in enumerate(raw)
    ]


@pytest.fixture
def client(monkeypatch):
    now = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)
    route = {
        "id": 1,
        "slug": "genova-porto-torres",
        "display_name": "Genova → Porto Torres",
        "direction": "reverse",
        "corridor_id": 1,
        "duration_min": 660,
    }
    checkpoints = orient_checkpoints(_rows(), "reverse")
    series = {
        cp.source_id: [
            {
                "valid_time": now - timedelta(hours=3) + timedelta(hours=h),
                "wave_height": 0.8,
                "wave_height_min": 0.6,
                "wave_height_max": 1.0,
                "wave_peak_period": 5.0,
                "wave_direction": 200.0,
                "swell_wave_height": 0.3,
                "wind_speed_10m": 20.0,
                "wind_gusts_10m": 30.0,
                "wind_direction_10m": 250.0,
                "sea_surface_temperature": 16.0,
                "confidence": "media",
                "confidence_reason": "orizzonte medio",
                "computed_at": now,
            }
            for h in range(24 * 5)
        ]
        for cp in checkpoints
    }

    async def load_route(session, slug):
        return route

    async def load_checkpoints(session, r):
        return checkpoints

    async def load_series(session, cps):
        return series, now

    monkeypatch.setattr(rotte, "_load_route", load_route)
    monkeypatch.setattr(rotte, "_load_checkpoints", load_checkpoints)
    monkeypatch.setattr(rotte, "_load_series", load_series)
    app.dependency_overrides[get_session] = lambda: None
    yield httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
    app.dependency_overrides.clear()


async def test_traversata_exposes_all_site_fields(client):
    departure = (datetime.now(UTC) + timedelta(hours=2)).isoformat()
    async with client as c:
        res = await c.get(
            "/api/v1/rotte/genova-porto-torres/traversata", params={"partenza": departure}
        )
    assert res.status_code == 200
    body = res.json()
    assert body["complete"] is True
    assert body["confidence"] == "media"
    assert body["worst_leg"]["comfort_label"]
    first = body["legs"][0]
    assert first["name"] == "Rada Genova"
    for key in ("wind_speed_kn", "wind_gusts_kn", "sea_surface_temperature", "douglas_grade"):
        assert first[key] is not None


async def test_partenze_lists_three_hourly_departures_with_verdict(client):
    async with client as c:
        res = await c.get("/api/v1/rotte/genova-porto-torres/partenze", params={"giorni": 2})
    assert res.status_code == 200
    deps = res.json()["departures"]
    assert len(deps) >= 8
    times = [datetime.fromisoformat(d["departure"]) for d in deps]
    assert all(b - a == timedelta(hours=3) for a, b in zip(times, times[1:], strict=False))
    assert all(t.hour % 3 == 0 for t in times)
    assert all(d["comfort_level"] in range(1, 6) for d in deps)


async def test_unlisted_route_is_404(client):
    async with client as c:
        res = await c.get("/api/v1/rotte/olbia-civitavecchia/partenze")
    assert res.status_code == 404


def test_cors_allows_apex_and_www_but_not_localhost_in_production():
    from app.main import _allowed_origins

    assert _allowed_origins("https://bollettinodirotta.it") == [
        "https://bollettinodirotta.it",
        "https://www.bollettinodirotta.it",
    ]
    assert _allowed_origins("https://www.bollettinodirotta.it/") == [
        "https://bollettinodirotta.it",
        "https://www.bollettinodirotta.it",
    ]
    assert _allowed_origins("http://localhost:3000") == ["http://localhost:3000"]


async def test_orari_empty_schedule_is_declared_not_invented(client, monkeypatch):
    monkeypatch.setattr(rotte, "load_services", lambda: ())
    async with client as c:
        res = await c.get("/api/v1/rotte/genova-porto-torres/orari")
    assert res.status_code == 200
    assert res.json() == {
        "route_slug": "genova-porto-torres",
        "updated_at": None,
        "sailings": [],
        "has_schedule": False,
    }


async def test_orari_evaluates_scheduled_sailings(client, monkeypatch):
    from datetime import time

    from app.schedule import Service

    svc = Service(
        "genova-porto-torres",
        "Compagnia X",
        "Nave Y",
        tuple(range(7)),
        time(20, 0),
        None,
        None,
        None,
        "tabella di prova",
    )
    monkeypatch.setattr(rotte, "load_services", lambda: (svc,))
    async with client as c:
        res = await c.get("/api/v1/rotte/genova-porto-torres/orari", params={"giorni": 2})
    body = res.json()
    assert body["has_schedule"] is True
    assert len(body["sailings"]) >= 1
    first = body["sailings"][0]
    assert first["company"] == "Compagnia X" and first["ship"] == "Nave Y"
    assert first["duration_min"] == 660
    assert first["comfort_level"] in range(1, 6)
    assert datetime.fromisoformat(first["departure"]).astimezone().tzinfo is not None
