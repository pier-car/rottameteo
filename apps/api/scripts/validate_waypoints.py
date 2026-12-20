"""Validazione Livello 1 dei checkpoint — ARCHITECTURE.md §7.1.

Promosso dal probe di Fase 0 (era `scripts/validate_waypoints.py` nella radice del
repo): stessa logica, ora appoggiata a `app.seed_data` e `app.sources.open_meteo` così
non c'è una seconda copia dei checkpoint da tenere sincronizzata con il seed del
database. Rieseguibile con:

    python scripts/validate_waypoints.py

Promosso anche a test in `tests/test_checkpoints.py` (marcato `network`, per CI
schedulata — non per ogni commit: dipende da Open-Meteo).
"""

from __future__ import annotations

import asyncio

import httpx

from app.geo import haversine_km, haversine_nm
from app.seed_data import CORRIDORS
from app.sources.open_meteo import fetch_marine, marine_point, validate_checkpoint

HOURLY_VARS = ["wave_height", "swell_wave_height", "wind_wave_height", "sea_surface_temperature"]


async def check_corridor(client: httpx.AsyncClient, slug: str) -> bool:
    points = CORRIDORS[slug]
    request_points = [marine_point(p.name, p.lat, p.lon) for p in points]
    try:
        served = await fetch_marine(client, request_points, HOURLY_VARS, forecast_days=1)
    except Exception as exc:  # noqa: BLE001 - script diagnostico
        print(f"\n## {slug}\n  CALL FAILED: {exc}")
        return False

    total_nm = sum(
        haversine_nm(points[i].lat, points[i].lon, points[i + 1].lat, points[i + 1].lon)
        for i in range(len(points) - 1)
    )
    print(f"\n## {slug} — {len(points)} checkpoint, {total_nm:.0f} nm")

    all_ok = True
    for point, weather in zip(points, served, strict=True):
        v = validate_checkpoint(weather)
        all_ok &= v.is_valid
        distance = haversine_km(point.lat, point.lon, weather.served_lat, weather.served_lon)
        flag = "OK " if v.is_valid else "!! "
        wh = weather.hourly.get("wave_height", [None] * 13)[12]
        print(
            f"  {flag}{point.name:<28} "
            f"req=({weather.requested_lat:.3f},{weather.requested_lon:.3f}) "
            f"snap={v.snap_km:5.1f}km rotta-cella={distance:.1f}km elev={v.elevation} Hs={wh}m"
            + (f"  TUTTO-NULL:{v.all_null_series}" if v.all_null_series else "")
        )
    return all_ok


async def main() -> int:
    async with httpx.AsyncClient() as client:
        results = [await check_corridor(client, slug) for slug in CORRIDORS]
    return 0 if all(results) else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
