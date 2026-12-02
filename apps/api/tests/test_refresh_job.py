from datetime import UTC, datetime

import httpx
import pytest

from app.jobs.refresh_forecasts import _fetch_open_meteo_model, _level2_quality


def test_level2_quality_accepts_plausible_row():
    row = {
        "wave_height": 1.2,
        "wave_period": 6.0,
        "wave_peak_period": 7.5,
        "wave_direction": 280,
        "swell_wave_height": 1.0,
        "wind_wave_height": 0.5,
    }
    quality, findings = _level2_quality(row)
    assert quality == "ok"
    assert findings == []


def test_level2_quality_rejects_impossible_wave_height():
    row = {"wave_height": 25.0, "wave_period": 6.0, "wave_peak_period": 7.0, "wave_direction": 10}
    quality, findings = _level2_quality(row)
    assert quality == "rejected"
    assert any(f.rule == "range_wave_height" for f in findings)


def test_level2_quality_flags_swell_far_above_total():
    row = {
        "wave_height": 1.0,
        "wave_period": 6.0,
        "wave_peak_period": 7.0,
        "wave_direction": 10,
        "swell_wave_height": 3.0,
    }
    quality, findings = _level2_quality(row)
    assert quality == "suspect"
    assert any(f.rule == "swell_gt_total" for f in findings)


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
