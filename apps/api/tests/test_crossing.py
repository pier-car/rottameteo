from datetime import UTC, datetime, timedelta

import pytest

from app.crossing import evaluate_crossing, orient_checkpoints

DEPARTURE = datetime(2026, 12, 4, 20, 0, tzinfo=UTC)


def _rows():
    # Porto Torres -> Genova, as stored: origin to destination.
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


def _series(checkpoints, *, hs=1.0, tp=6.0, wave_dir=0.0, start=None, hours=48):
    start = start or DEPARTURE - timedelta(hours=2)
    rows = {}
    for cp in checkpoints:
        rows[cp.source_id] = [
            {
                "valid_time": start + timedelta(hours=h),
                "wave_height": hs,
                "wave_height_min": hs - 0.2,
                "wave_height_max": hs + 0.2,
                "wave_peak_period": tp,
                "wave_direction": wave_dir,
                "swell_wave_height": hs / 2,
                "wind_speed_10m": 37.04,  # km/h = 20 kn
                "wind_gusts_10m": 55.56,  # 30 kn
                "wind_direction_10m": 270.0,
                "sea_surface_temperature": 15.0,
                "confidence": "alta",
                "confidence_reason": "modelli concordi",
            }
            for h in range(hours)
        ]
    return rows


def test_forward_keeps_order_and_distances():
    cps = orient_checkpoints(_rows(), "forward")
    assert [c.name for c in cps] == [
        "Rada Porto Torres",
        "Mar di Sardegna",
        "Ovest Calvi",
        "Rada Genova",
    ]
    assert [c.cumulative_nm for c in cps] == [0.0, 45.0, 105.0, 213.0]
    assert [c.seq for c in cps] == [0, 1, 2, 3]


def test_reverse_walks_the_corridor_backwards_with_distance_from_the_new_origin():
    cps = orient_checkpoints(_rows(), "reverse")
    assert [c.name for c in cps] == [
        "Rada Genova",
        "Ovest Calvi",
        "Mar di Sardegna",
        "Rada Porto Torres",
    ]
    assert [c.cumulative_nm for c in cps] == [0.0, 108.0, 168.0, 213.0]
    assert [c.seq for c in cps] == [0, 1, 2, 3]


def test_reverse_heading_points_south_not_north():
    forward = evaluate_crossing(orient_checkpoints(_rows(), "forward"), {}, DEPARTURE, 660)
    reverse = evaluate_crossing(orient_checkpoints(_rows(), "reverse"), {}, DEPARTURE, 660)
    # Forward leaves Porto Torres heading roughly north; reverse leaves Genova heading south.
    assert (
        forward["legs"][0]["true_heading_deg"] < 30 or forward["legs"][0]["true_heading_deg"] > 330
    )
    assert 150 < reverse["legs"][0]["true_heading_deg"] < 210


def test_eta_is_proportional_to_distance_from_the_departure_port():
    cps = orient_checkpoints(_rows(), "reverse")
    result = evaluate_crossing(cps, {}, DEPARTURE, 660)
    etas = [datetime.fromisoformat(leg["eta"]) for leg in result["legs"]]
    assert etas[0] == DEPARTURE
    assert etas[-1] == DEPARTURE + timedelta(minutes=660)
    assert etas == sorted(etas)


def test_calm_sea_is_comfortable_and_converts_wind_to_knots():
    cps = orient_checkpoints(_rows(), "forward")
    result = evaluate_crossing(cps, _series(cps, hs=0.3), DEPARTURE, 660)
    assert result["complete"]
    assert result["worst_leg"]["comfort_level"] == 1
    leg = result["legs"][1]
    assert leg["wind_speed_kn"] == pytest.approx(20.0, abs=0.1)
    assert leg["wind_gusts_kn"] == pytest.approx(30.0, abs=0.1)
    assert leg["sea_surface_temperature"] == pytest.approx(15.0)
    assert result["confidence"] == "alta"


def test_rough_beam_sea_is_flagged_and_names_the_worst_leg():
    cps = orient_checkpoints(_rows(), "forward")
    series = _series(cps, hs=2.2, tp=5.0, wave_dir=90.0)  # heading ~north: sea on the beam
    result = evaluate_crossing(cps, series, DEPARTURE, 660)
    assert result["worst_leg"]["comfort_level"] >= 4
    assert result["worst_leg"]["hs_eff"] >= 2.2


def test_lowest_confidence_wins():
    cps = orient_checkpoints(_rows(), "forward")
    series = _series(cps)
    for row in series[cps[2].source_id]:
        row["confidence"] = "bassa"
        row["confidence_reason"] = "orizzonte lungo"
    result = evaluate_crossing(cps, series, DEPARTURE, 660)
    assert result["confidence"] == "bassa"
    assert result["confidence_reason"] == "orizzonte lungo"


def test_departure_beyond_forecast_horizon_is_incomplete_not_extrapolated():
    cps = orient_checkpoints(_rows(), "forward")
    series = _series(cps, hours=12)  # data ends ~10h after DEPARTURE
    late = DEPARTURE + timedelta(hours=30)
    result = evaluate_crossing(cps, series, late, 660)
    assert not result["complete"]
    assert result["worst_leg"] is None
    assert all(leg["wave_height"] is None for leg in result["legs"])


def test_missing_checkpoint_series_means_no_verdict_for_that_leg():
    cps = orient_checkpoints(_rows(), "forward")
    series = _series(cps)
    del series[cps[1].source_id]
    result = evaluate_crossing(cps, series, DEPARTURE, 660)
    assert not result["complete"]
    assert "comfort_level" not in result["legs"][1]


def test_interpolates_directions_across_north_and_includes_arrival():
    cps = orient_checkpoints(_rows(), "forward")
    series = _series(cps)
    for field in ("wave_direction", "wind_direction_10m"):
        series[1][2][field], series[1][3][field] = 350, 10
    for row in series[4]:
        row["wave_height"] = 4
    res = evaluate_crossing(cps, series, DEPARTURE + timedelta(minutes=30), 660)
    assert res["legs"][0]["wave_direction"] == 0
    assert res["legs"][0]["wind_direction"] == 0
    assert res["worst_leg"]["seq"] == 3
    assert res["complete"]


def test_missing_hour_or_zero_period_does_not_create_a_verdict():
    cps = orient_checkpoints(_rows(), "forward")
    series = _series(cps)
    del series[1][2]
    series[4][13]["wave_peak_period"] = 0
    res = evaluate_crossing(cps, series, DEPARTURE, 660)
    assert not res["complete"]
    assert res["legs"][0]["wave_height"] is None
    assert "comfort_level" not in res["legs"][-1]
