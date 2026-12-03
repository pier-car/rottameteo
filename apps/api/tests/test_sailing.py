from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from app.geo import haversine_nm, initial_bearing_deg
from app.sailing import CheckpointGeometry, build_crossing_timeline, interpolate_series


def _porto_torres_genova_geometry() -> list[CheckpointGeometry]:
    """Checkpoint reali, con cumulative_nm calcolata via haversine (come in Fase 0)."""
    raw = [
        ("Rada Porto Torres", 40.87, 8.40),
        ("Nord Asinara", 41.15, 8.28),
        ("Mar di Sardegna", 41.60, 8.25),
        ("Ovest Capo Rosso (Corsica)", 42.10, 8.25),
        ("Ovest Calvi", 42.60, 8.35),
        ("Mar Ligure sud", 43.10, 8.50),
        ("Mar Ligure centro", 43.60, 8.65),
        ("Avvicinamento Liguria", 44.05, 8.80),
        ("Rada Genova", 44.35, 8.90),
    ]
    geoms = []
    cumulative = 0.0
    for i, (name, lat, lon) in enumerate(raw):
        if i > 0:
            prev = raw[i - 1]
            cumulative += haversine_nm(prev[1], prev[2], lat, lon)
        geoms.append(
            CheckpointGeometry(seq=i, name=name, lat=lat, lon=lon, cumulative_nm=cumulative)
        )
    return geoms


def test_eta_at_departure_and_arrival():
    geoms = _porto_torres_genova_geometry()
    departure = datetime(2026, 12, 14, 20, 0, tzinfo=UTC)
    timeline = build_crossing_timeline(geoms, departure, duration_minutes=11 * 60)

    assert timeline[0].eta == departure
    assert timeline[-1].eta == departure + timedelta(hours=11)
    # Monotonia: ogni checkpoint successivo arriva dopo il precedente.
    for a, b in zip(timeline, timeline[1:], strict=False):
        assert b.eta > a.eta


def test_total_distance_matches_published_215nm_within_tolerance():
    geoms = _porto_torres_genova_geometry()
    total_nm = geoms[-1].cumulative_nm
    # API_RESEARCH.md §4.2: 213 nm calcolate vs 215 nm pubblicate, scarto 0.9%.
    assert abs(total_nm - 215) / 215 < 0.02


def test_last_checkpoint_has_no_heading():
    geoms = _porto_torres_genova_geometry()
    timeline = build_crossing_timeline(geoms, datetime(2026, 1, 1, tzinfo=UTC), 600)
    assert timeline[-1].true_heading_deg is None
    assert all(c.true_heading_deg is not None for c in timeline[:-1])


def test_heading_roughly_north_leaving_porto_torres():
    # Da Porto Torres a Nord Asinara si sale quasi dritti a nord.
    bearing = initial_bearing_deg(40.87, 8.40, 41.15, 8.28)
    assert 340 <= bearing <= 360 or 0 <= bearing <= 20


def test_build_crossing_timeline_requires_at_least_two_checkpoints():
    with pytest.raises(ValueError):
        build_crossing_timeline(
            [CheckpointGeometry(0, "solo", 40.0, 8.0, 0.0)],
            datetime(2026, 1, 1, tzinfo=UTC),
            60,
        )


def test_interpolate_series_linear_midpoint():
    t0 = datetime(2026, 1, 1, 0, 0, tzinfo=UTC)
    t1 = datetime(2026, 1, 1, 2, 0, tzinfo=UTC)
    series = [(t0, 1.0), (t1, 3.0)]
    mid = t0 + timedelta(hours=1)
    assert interpolate_series(series, mid) == pytest.approx(2.0)


def test_interpolate_series_clamps_outside_range():
    t0 = datetime(2026, 1, 1, 0, 0, tzinfo=UTC)
    t1 = datetime(2026, 1, 1, 2, 0, tzinfo=UTC)
    series = [(t0, 1.0), (t1, 3.0)]
    assert interpolate_series(series, t0 - timedelta(hours=5)) == 1.0
    assert interpolate_series(series, t1 + timedelta(hours=5)) == 3.0


def test_interpolate_series_empty_returns_none():
    assert interpolate_series([], datetime(2026, 1, 1, tzinfo=UTC)) is None


def test_build_crossing_timeline_accepts_decimal_cumulative_nm():
    """Postgres NUMERIC arriva da asyncpg come decimal.Decimal, non float —
    timedelta * Decimal non è supportato. Scoperto girando contro un Neon reale
    (app/api/rotte.py), corretto qui perché sailing.py non deve rompersi di nuovo
    se un futuro chiamante passasse un Decimal senza saperlo."""
    geoms = [
        CheckpointGeometry(0, "a", 40.0, 8.0, Decimal("0.0")),
        CheckpointGeometry(1, "b", 41.0, 8.0, Decimal("60.0")),
    ]
    timeline = build_crossing_timeline(geoms, datetime(2026, 1, 1, tzinfo=UTC), 120)
    assert timeline[1].eta == datetime(2026, 1, 1, 2, 0, tzinfo=UTC)


def test_interpolate_series_accepts_decimal_values():
    t0 = datetime(2026, 1, 1, 0, 0, tzinfo=UTC)
    t1 = datetime(2026, 1, 1, 2, 0, tzinfo=UTC)
    series = [(t0, Decimal("1.0")), (t1, Decimal("3.0"))]
    mid = t0 + timedelta(hours=1)
    assert interpolate_series(series, mid) == pytest.approx(2.0)
