"""Partenze e arrivi reali su due tracce AIS vere (Open Waters AIS, 5-6 dicembre 2026)."""

import json
from datetime import datetime
from pathlib import Path

from app.observed import Port, TrackPoint, crossings

PT = Port("Porto Torres", 40.8398, 8.4034)
GE = Port("Genova", 44.4068, 8.9080)
FIX = Path(__file__).parent / "fixtures"


def load(name: str) -> list[TrackPoint]:
    t = json.loads((FIX / name).read_text())
    p = t["properties"]
    return [
        TrackPoint(datetime.fromisoformat(ts.replace("Z", "+00:00")), lat, lon, s)
        for (lon, lat), ts, s in zip(
            t["geometry"]["coordinates"], p["times"], p["sog"], strict=True
        )
    ]


def test_porto_torres_genova():
    (c,) = crossings(load("track247186700.json"), PT, GE)
    assert c.origin is PT and c.destination is GE
    # Ormeggiata a Porto Torres fino alle 20:42 italiane, in porto a Genova alle 08:05.
    assert c.departed_at.strftime("%Y-%m-%dT%H:%M") == "2026-12-05T19:42"
    assert c.arrived_at.strftime("%Y-%m-%dT%H:%M") == "2026-12-06T07:05"
    assert 600 <= c.duration_min <= 720


def test_genova_porto_torres():
    (c,) = crossings(load("track247132400.json"), GE, PT)
    assert c.origin is GE and c.destination is PT
    assert 600 <= c.duration_min <= 720


def test_no_crossing_without_arrival():
    track = load("track247186700.json")
    # Tagliata a metà mare: nessuna traversata completa.
    half = [p for p in track if p.lat < 42.5]
    assert crossings(half, PT, GE) == []
