"""Validazione Livello 1 di TUTTI i checkpoint contro la griglia marina reale.

Promuove lo script di Fase 0 a test automatico (ARCHITECTURE.md §7.1, §4.3
`validate_checkpoints`). Marcato `network`: dipende da Open-Meteo, va in CI
schedulata (1x/mese) e non sulla suite rapida di ogni commit.

Esecuzione esplicita:  pytest -m network tests/test_checkpoints.py
"""

import httpx
import pytest

from app.seed_data import CORRIDORS
from app.sources.open_meteo import fetch_marine, marine_point, validate_checkpoint

pytestmark = pytest.mark.network

HOURLY_VARS = ["wave_height", "swell_wave_height", "wind_wave_height", "sea_surface_temperature"]


@pytest.mark.parametrize("slug", sorted(CORRIDORS))
async def test_marine_sampling_points_pass_level1_validation(slug):
    points = CORRIDORS[slug]
    request_points = [marine_point(p.name, p.lat, p.lon) for p in points]
    async with httpx.AsyncClient() as client:
        served = await fetch_marine(client, request_points, HOURLY_VARS, forecast_days=1)

    failures = []
    for point, weather in zip(points, served, strict=True):
        v = validate_checkpoint(weather)
        missing = set(HOURLY_VARS) - weather.hourly.keys()
        assert not missing, f"{point.name}: mancano {missing}"
        if not v.is_valid:
            failures.append((point.name, v))

    assert not failures, f"checkpoint non validi su {slug}: {failures}"
