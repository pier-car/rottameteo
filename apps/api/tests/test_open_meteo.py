"""Test di parsing contro le stranezze osservate in Fase 0 (API_RESEARCH.md §1.1):
risposta oggetto vs array, modello non valido -> 400, punto a terra con dati non-null.
Nessuna chiamata di rete reale: risposte fissate con respx.
"""

import httpx
import pytest
import respx

from app.sources.open_meteo import (
    MARINE_URL,
    OpenMeteoModelError,
    OpenMeteoRequestPoint,
    fetch_marine,
    validate_checkpoint,
)


def _hourly(values):
    return {"time": [f"2026-12-14T{h:02d}:00" for h in range(len(values))], "wave_height": values}


@respx.mock
async def test_single_location_response_is_an_object_not_array():
    respx.get(MARINE_URL).mock(
        return_value=httpx.Response(
            200,
            json={
                "latitude": 40.95,
                "longitude": 8.37,
                "elevation": 0.0,
                "hourly": _hourly([0.4, 0.5, 0.6]),
            },
        )
    )
    async with httpx.AsyncClient() as client:
        result = await fetch_marine(
            client, [OpenMeteoRequestPoint("p1", 40.95, 8.37)], ["wave_height"], forecast_days=1
        )
    assert len(result) == 1
    assert result[0].hourly["wave_height"] == [0.4, 0.5, 0.6]


@respx.mock
async def test_multi_location_response_is_an_array():
    respx.get(MARINE_URL).mock(
        return_value=httpx.Response(
            200,
            json=[
                {"latitude": 40.95, "longitude": 8.37, "elevation": 0.0, "hourly": _hourly([0.4])},
                {"latitude": 41.6, "longitude": 8.25, "elevation": 0.0, "hourly": _hourly([0.5])},
            ],
        )
    )
    points = [OpenMeteoRequestPoint("p1", 40.95, 8.37), OpenMeteoRequestPoint("p2", 41.6, 8.25)]
    async with httpx.AsyncClient() as client:
        result = await fetch_marine(client, points, ["wave_height"], forecast_days=1)
    assert len(result) == 2
    assert result[0].requested_name == "p1"
    assert result[1].requested_name == "p2"


@respx.mock
async def test_invalid_model_raises_before_request_when_known_locally():
    async with httpx.AsyncClient() as client:
        with pytest.raises(OpenMeteoModelError):
            await fetch_marine(
                client,
                [OpenMeteoRequestPoint("p1", 40.95, 8.37)],
                ["wave_height"],
                models=["gfs_wave_025"],  # verificato 400 in Fase 0
            )


@respx.mock
async def test_server_400_is_wrapped_as_model_error():
    respx.get(MARINE_URL).mock(return_value=httpx.Response(400, text="Invalid value"))
    async with httpx.AsyncClient() as client:
        with pytest.raises(OpenMeteoModelError):
            await fetch_marine(
                client, [OpenMeteoRequestPoint("p1", 40.95, 8.37)], ["wave_height"], forecast_days=1
            )


def test_validate_checkpoint_catches_the_palermo_case():
    """Il caso insidioso di Fase 0: punto a terra, elevation non-zero, ma Hs non-null."""
    from app.sources.open_meteo import CheckpointWeather

    weather = CheckpointWeather(
        requested_name="Rada Palermo (originale)",
        requested_lat=38.17,
        requested_lon=13.33,
        served_lat=38.17,
        served_lon=13.33,
        elevation=49.0,
        snap_km=13.9,
        hourly={"wave_height": [0.66, 0.66, 0.66]},
        hourly_time=["t0", "t1", "t2"],
    )
    result = validate_checkpoint(weather)
    assert result.is_valid is False
    assert result.elevation_ok is False
    assert result.snap_ok is False  # 13.9 km >= 8 km


def test_validate_checkpoint_accepts_a_clean_sea_point():
    from app.sources.open_meteo import CheckpointWeather

    weather = CheckpointWeather(
        requested_name="Mare aperto",
        requested_lat=42.3,
        requested_lon=8.1,
        served_lat=42.3,
        served_lon=8.1,
        elevation=0.0,
        snap_km=0.0,
        hourly={"wave_height": [1.16, 1.20, 1.10]},
        hourly_time=["t0", "t1", "t2"],
    )
    result = validate_checkpoint(weather)
    assert result.is_valid is True


def test_validate_checkpoint_rejects_all_null_series():
    from app.sources.open_meteo import CheckpointWeather

    weather = CheckpointWeather(
        requested_name="Torino",
        requested_lat=45.07,
        requested_lon=7.68,
        served_lat=45.07,
        served_lon=7.68,
        elevation=256.0,
        snap_km=0.0,
        hourly={"wave_height": [None, None, None]},
        hourly_time=["t0", "t1", "t2"],
    )
    result = validate_checkpoint(weather)
    assert result.is_valid is False
    assert "wave_height" in result.all_null_series


def test_offshore_sampling_preserves_the_ship_position_and_has_a_bounded_offset():
    from app.geo import haversine_km
    from app.seed_data import CORRIDORS
    from app.sources.open_meteo import marine_point

    berth = CORRIDORS["porto-torres-genova"][0]
    assert (berth.lat, berth.lon) == (40.87, 8.4)
    for route in CORRIDORS.values():
        for i, cp in enumerate(route):
            sample = marine_point(cp.name, cp.lat, cp.lon)
            offset = haversine_km(cp.lat, cp.lon, sample.lat, sample.lon)
            assert offset <= 3.5
            if i > 0:
                assert offset == 0
