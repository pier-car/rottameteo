"""Popola porti, corridoi, checkpoint, rotte, compagnie e fonti — una sola volta,
ripetibile (ogni INSERT usa ON CONFLICT DO NOTHING/UPDATE sulla chiave naturale).

Uso: python scripts/seed_db.py

Per ogni checkpoint ri-esegue la validazione di Livello 1 contro Open-Meteo (come
`scripts/validate_waypoints.py`) e salva snap/elevazione reali in `served_geom`/
`snap_km`/`is_approximate` — non si inventano quei valori, si misurano di nuovo.
"""

from __future__ import annotations

import asyncio
from datetime import date

import httpx
from sqlalchemy import text

from app.db import session_scope
from app.geo import haversine_km, haversine_nm
from app.route_data import COMPANIES, CORRIDORS_META, PORTS
from app.seed_data import CORRIDORS
from app.sources.open_meteo import fetch_marine, marine_point, validate_checkpoint

PLANS = [
    # code, name, horizon_hours, max_routes, alerts, model_compare, api_access
    ("free", "Free", 48, None, False, False, False),
    ("pro", "Pro", 240, None, True, True, False),
    ("api", "API", 240, None, True, True, True),
]

FORECAST_SOURCES = [
    # code, provider, model_name, attribution, horizon_hours, grid_km, cycles_per_day
    (
        "cmems_medwav",
        "Copernicus Marine Service",
        "MEDSEA_ANALYSISFORECAST_WAV_006_017 (Med-WAV, WAM Cycle 6)",
        "Generated using E.U. Copernicus Marine Service Information",
        240,
        4.6,
        2,
    ),
    (
        "om_ecmwf_wam",
        "Open-Meteo / ECMWF",
        "ecmwf_wam",
        "Weather data by Open-Meteo.com (CC BY 4.0), source ECMWF",
        372,
        9.0,
        4,
    ),
    (
        "om_mfwam",
        "Open-Meteo / Météo-France",
        "meteofrance_wave (MFWAM)",
        "Weather data by Open-Meteo.com (CC BY 4.0), source Météo-France",
        240,
        8.0,
        2,
    ),
    (
        "om_dwd_ewam",
        "Open-Meteo / DWD",
        "dwd_ewam",
        "Weather data by Open-Meteo.com (CC BY 4.0), source DWD",
        92,
        5.0,
        2,
    ),
]

HOURLY_VARS = ["wave_height", "swell_wave_height", "wind_wave_height", "sea_surface_temperature"]


async def seed_plans(session) -> None:
    for code, name, horizon, max_routes, alerts, compare, api in PLANS:
        await session.execute(
            text(
                """
                INSERT INTO plan (code, name, horizon_hours, max_routes, alerts_enabled,
                                   model_compare, api_access)
                VALUES (:code, :name, :horizon, :max_routes, :alerts, :compare, :api)
                ON CONFLICT (code) DO NOTHING
                """
            ),
            {
                "code": code,
                "name": name,
                "horizon": horizon,
                "max_routes": max_routes,
                "alerts": alerts,
                "compare": compare,
                "api": api,
            },
        )


async def seed_companies(session) -> None:
    for slug, name in COMPANIES.items():
        await session.execute(
            text("INSERT INTO company (slug, name) VALUES (:slug, :name) ON CONFLICT DO NOTHING"),
            {"slug": slug, "name": name},
        )


async def seed_ports(session) -> dict[str, int]:
    ids = {}
    for slug, p in PORTS.items():
        row = await session.execute(
            text(
                """
                INSERT INTO port (slug, name, country_code, un_locode, geom)
                VALUES (:slug, :name, :cc, :locode, ST_GeogFromText(:wkt))
                ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
                RETURNING id
                """
            ),
            {
                "slug": slug,
                "name": p.name,
                "cc": p.country_code,
                "locode": p.un_locode,
                "wkt": f"POINT({p.lon} {p.lat})",
            },
        )
        ids[slug] = row.scalar_one()
    return ids


async def validated_checkpoints(client: httpx.AsyncClient, corridor_slug: str) -> list[dict]:
    """Ri-valida ogni checkpoint contro Open-Meteo (Livello 1, API_RESEARCH.md §1.1)
    e ritorna le righe pronte per l'INSERT, con cumulative_nm calcolata dalla
    geometria reale, non da una distanza pubblicata."""
    points = CORRIDORS[corridor_slug]
    request_points = [marine_point(p.name, p.lat, p.lon) for p in points]
    served = await fetch_marine(client, request_points, HOURLY_VARS, forecast_days=1)

    rows = []
    cumulative = 0.0
    for i, (point, weather) in enumerate(zip(points, served, strict=True)):
        if i > 0:
            prev = points[i - 1]
            cumulative += haversine_nm(prev.lat, prev.lon, point.lat, point.lon)
        v = validate_checkpoint(weather)
        if not v.is_valid:
            raise ValueError(f"Campione marino non valido per {point.name}: {v}")
        # Per chi viaggia conta la distanza dal passaggio della nave alla cella,
        # inclusa la distanza tra la rada e il riferimento offshore.
        distance = haversine_km(point.lat, point.lon, weather.served_lat, weather.served_lon)
        rows.append(
            {
                "seq": i,
                "name": point.name,
                "lat": point.lat,
                "lon": point.lon,
                "cumulative_nm": round(cumulative, 1),
                "served_lat": weather.served_lat,
                "served_lon": weather.served_lon,
                "snap_km": round(distance, 2),
                "is_approximate": distance > 5.0,
            }
        )
    return rows


async def seed_corridor(session, client: httpx.AsyncClient, slug: str) -> tuple[int, float]:
    rows = await validated_checkpoints(client, slug)
    distance_nm = rows[-1]["cumulative_nm"]
    linestring = "LINESTRING(" + ", ".join(f"{r['lon']} {r['lat']}" for r in rows) + ")"
    meta = CORRIDORS_META[slug]

    corridor_row = await session.execute(
        text(
            """
            INSERT INTO corridor (slug, geom, distance_nm, sea_areas, geometry_source)
            VALUES (:slug, ST_GeogFromText(:wkt), :distance_nm, :sea_areas, 'manual')
            ON CONFLICT (slug) DO UPDATE SET
                geom = EXCLUDED.geom, distance_nm = EXCLUDED.distance_nm,
                sea_areas = EXCLUDED.sea_areas
            RETURNING id
            """
        ),
        {
            "slug": slug,
            "wkt": linestring,
            "distance_nm": distance_nm,
            "sea_areas": meta.sea_areas,
        },
    )
    corridor_id = corridor_row.scalar_one()

    await session.execute(
        text("DELETE FROM checkpoint WHERE corridor_id = :id"), {"id": corridor_id}
    )
    for r in rows:
        await session.execute(
            text(
                """
                INSERT INTO checkpoint
                    (corridor_id, seq, name, geom, cumulative_nm, served_geom, snap_km,
                     is_approximate, validated_at)
                VALUES
                    (:corridor_id, :seq, :name, ST_GeogFromText(:wkt), :cumulative_nm,
                     ST_GeogFromText(:served_wkt), :snap_km, :is_approximate, now())
                """
            ),
            {
                "corridor_id": corridor_id,
                "seq": r["seq"],
                "name": r["name"],
                "wkt": f"POINT({r['lon']} {r['lat']})",
                "cumulative_nm": r["cumulative_nm"],
                "served_wkt": f"POINT({r['served_lon']} {r['served_lat']})",
                "snap_km": r["snap_km"],
                "is_approximate": r["is_approximate"],
            },
        )
    return corridor_id, distance_nm


async def seed_routes(session, corridor_id: int, slug: str, port_ids: dict[str, int]) -> None:
    meta = CORRIDORS_META[slug]
    origin = PORTS[meta.origin_port]
    dest = PORTS[meta.dest_port]

    directions = [
        (slug, meta.origin_port, meta.dest_port, "forward", f"{origin.name} → {dest.name}"),
        (
            f"{meta.dest_port}-{meta.origin_port}",
            meta.dest_port,
            meta.origin_port,
            "reverse",
            f"{dest.name} → {origin.name}",
        ),
    ]
    for route_slug, origin_slug, dest_slug, direction, display_name in directions:
        route_row = await session.execute(
            text(
                """
                INSERT INTO route
                    (slug, corridor_id, origin_port_id, dest_port_id, direction, display_name)
                VALUES (:slug, :corridor_id, :origin_id, :dest_id, :direction, :display_name)
                ON CONFLICT (slug) DO UPDATE SET display_name = EXCLUDED.display_name
                RETURNING id
                """
            ),
            {
                "slug": route_slug,
                "corridor_id": corridor_id,
                "origin_id": port_ids[origin_slug],
                "dest_id": port_ids[dest_slug],
                "direction": direction,
                "display_name": display_name,
            },
        )
        route_id = route_row.scalar_one()

        for svc in meta.companies:
            await session.execute(
                text(
                    """
                    INSERT INTO route_company
                        (route_id, company_id, typical_duration_min, season_start, season_end)
                    VALUES
                        (:route_id, (SELECT id FROM company WHERE slug = :company_slug),
                         :duration, :season_start, :season_end)
                    ON CONFLICT (route_id, company_id) DO UPDATE SET
                        typical_duration_min = EXCLUDED.typical_duration_min
                    """
                ),
                {
                    "route_id": route_id,
                    "company_slug": svc.company_slug,
                    "duration": svc.typical_duration_min,
                    "season_start": date.fromisoformat(svc.season_start)
                    if svc.season_start
                    else None,
                    "season_end": date.fromisoformat(svc.season_end) if svc.season_end else None,
                },
            )


async def seed_forecast_sources(session) -> None:
    for code, provider, model_name, attribution, horizon, grid_km, cycles in FORECAST_SOURCES:
        await session.execute(
            text(
                """
                INSERT INTO forecast_source
                    (code, provider, model_name, attribution, horizon_hours, grid_km,
                     cycles_per_day)
                VALUES (:code, :provider, :model_name, :attribution, :horizon, :grid_km, :cycles)
                ON CONFLICT (code) DO UPDATE SET
                    provider = EXCLUDED.provider, model_name = EXCLUDED.model_name,
                    attribution = EXCLUDED.attribution, horizon_hours = EXCLUDED.horizon_hours,
                    grid_km = EXCLUDED.grid_km, cycles_per_day = EXCLUDED.cycles_per_day
                """
            ),
            {
                "code": code,
                "provider": provider,
                "model_name": model_name,
                "attribution": attribution,
                "horizon": horizon,
                "grid_km": grid_km,
                "cycles": cycles,
            },
        )


async def main() -> None:
    async with session_scope() as session:
        await seed_plans(session)
        await seed_companies(session)
        await seed_forecast_sources(session)
        port_ids = await seed_ports(session)
        await session.commit()

        async with httpx.AsyncClient() as client:
            for slug in CORRIDORS:
                print(f"Seeding {slug} ...")
                corridor_id, distance_nm = await seed_corridor(session, client, slug)
                await seed_routes(session, corridor_id, slug, port_ids)
                await session.commit()
                print(f"  OK {slug}: {distance_nm} nm, corridor_id={corridor_id}")


if __name__ == "__main__":
    asyncio.run(main())
