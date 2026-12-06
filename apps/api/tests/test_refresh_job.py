from datetime import UTC, datetime, timedelta

import httpx
import pytest

from app.jobs.refresh_forecasts import _fetch_open_meteo_model, _validate_series

T0 = datetime(2026, 12, 14, 20, 0, tzinfo=UTC)


def _series_at(hours: list[int], rows: list[dict]) -> dict[datetime, dict]:
    return {T0 + timedelta(hours=h): row for h, row in zip(hours, rows, strict=True)}


def test_validate_series_accepts_a_plausible_series():
    series = _series_at(
        [0, 1],
        [
            {
                "wave_height": 1.2,
                "wave_period": 6.0,
                "wave_peak_period": 7.5,
                "wave_direction": 280,
                "swell_wave_height": 1.0,
                "wind_wave_height": 0.5,
            },
            {
                "wave_height": 1.3,
                "wave_period": 6.0,
                "wave_peak_period": 7.5,
                "wave_direction": 280,
                "swell_wave_height": 1.0,
                "wind_wave_height": 0.5,
            },
        ],
    )
    result = _validate_series(series)
    for quality, findings in result.values():
        assert quality == "ok"
        assert findings == []


def test_validate_series_rejects_impossible_wave_height():
    series = _series_at(
        [0],
        [{"wave_height": 25.0, "wave_period": 6.0, "wave_peak_period": 7.0, "wave_direction": 10}],
    )
    quality, findings = next(iter(_validate_series(series).values()))
    assert quality == "rejected"
    assert any(f.rule == "range_wave_height" for f in findings)


def test_validate_series_flags_swell_far_above_total():
    series = _series_at(
        [0],
        [
            {
                "wave_height": 1.0,
                "wave_period": 6.0,
                "wave_peak_period": 7.0,
                "wave_direction": 10,
                "swell_wave_height": 3.0,
            }
        ],
    )
    quality, findings = next(iter(_validate_series(series).values()))
    assert quality == "suspect"
    assert any(f.rule == "swell_gt_total" for f in findings)


def test_validate_series_flags_sst_out_of_range():
    series = _series_at([0], [{"wave_height": 1.0, "sea_surface_temperature": 2.0}])
    quality, findings = next(iter(_validate_series(series).values()))
    assert quality == "suspect"
    assert any(f.rule == "range_sst" for f in findings)


def test_validate_series_flags_wind_direction_out_of_range():
    series = _series_at([0], [{"wave_height": 1.0, "wind_direction_10m": 720}])
    quality, findings = next(iter(_validate_series(series).values()))
    assert quality == "rejected"
    assert any(f.rule == "range_wind_direction_10m" for f in findings)


def test_validate_series_flags_hourly_jump_against_previous_hour():
    series = _series_at([0, 1], [{"wave_height": 1.0}, {"wave_height": 3.0}])
    results = _validate_series(series)
    times = sorted(results)
    assert results[times[0]][0] == "ok"  # nessun'ora precedente da confrontare
    assert results[times[1]][0] == "suspect"
    assert any(f.rule == "jump_1h" for f in results[times[1]][1])


def test_validate_series_rejects_entire_series_when_wave_height_all_null():
    """all_null va controllato sull'INTERA serie, non ora per ora: una singola
    ora nulla in una serie altrimenti valida non deve far scattare la regola."""
    series = _series_at([0, 1], [{"wave_height": None}, {"wave_height": None}])
    results = _validate_series(series)
    for quality, findings in results.values():
        assert quality == "rejected"
        assert any(f.rule == "all_null" for f in findings)


def test_validate_series_single_null_hour_in_otherwise_valid_series_is_not_all_null():
    series = _series_at([0, 1], [{"wave_height": None}, {"wave_height": 1.2}])
    results = _validate_series(series)
    assert not any(f.rule == "all_null" for _q, findings in results.values() for f in findings)


@pytest.mark.network
async def test_fetch_open_meteo_model_returns_series_for_real_checkpoints():
    """Integra fetch_marine + fetch_wind come fa il job, contro l'API reale."""
    checkpoints = [
        {"id": 1, "lat": 42.3, "lon": 8.1},  # mare aperto, dalla rotta di riferimento
        {"id": 2, "lat": 41.6, "lon": 8.25},
    ]
    async with httpx.AsyncClient() as client:
        result = await _fetch_open_meteo_model(client, "ecmwf_wam", checkpoints)

    assert set(result.keys()) == {1, 2}
    for series in result.values():
        assert series
        first_time = next(iter(series))
        assert isinstance(first_time, datetime)
        assert first_time.tzinfo == UTC
        row = series[first_time]
        assert "wave_height" in row
        assert "wind_speed_10m" in row


def test_cmems_times_are_converted_from_numpy_datetime64():
    """Ogni run falliva con AttributeError: i tempi xarray arrivano come datetime64."""
    import numpy as np
    import xarray as xr

    from app.sources.cmems import extract_checkpoints

    times = np.array(["2026-12-06T00:00", "2026-12-06T01:00"], dtype="datetime64[ns]")
    ds = xr.Dataset(
        {"VHM0": (("time", "latitude", "longitude"), np.full((2, 2, 2), 1.2))},
        coords={"time": times, "latitude": [41.0, 41.1], "longitude": [8.2, 8.3]},
    )
    [series] = extract_checkpoints(ds, [("cp", 41.04, 8.26)])
    assert series.valid_times[1] == datetime(2026, 12, 6, 1, tzinfo=UTC)
    assert series.values["wave_height"] == [1.2, 1.2]
