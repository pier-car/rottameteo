"""GET /api/v1/rotte, /api/v1/rotte/{slug}, /traversata, /partenze.

ARCHITECTURE.md §10. Il backend legge solo da Postgres (§1②): nessuna chiamata a
Open-Meteo o CMEMS qui, solo query sui dati già materializzati dal job di refresh.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.comfort import COMFORT_INDEX_VERSION
from app.config import get_settings
from app.crossing import OrientedCheckpoint, evaluate_crossing, orient_checkpoints
from app.db import get_session
from app.schedule import load_services, upcoming_sailings

router = APIRouter(prefix="/api/v1")

# /partenze: one candidate departure every 3 hours, from the next slot to the end of the
# forecast horizon (capped). Computed on request from the same rows as /traversata.
DEPARTURE_STEP = timedelta(hours=3)
MAX_DEPARTURE_DAYS = 10


def _public_filter(slug: str) -> None:
    allowed = get_settings().public_route_slug_list
    if allowed and slug not in allowed:
        raise HTTPException(status_code=404, detail="rotta non trovata")


@router.get("/rotte")
async def list_rotte(session: AsyncSession = Depends(get_session)) -> list[dict]:
    allowed = get_settings().public_route_slug_list
    result = await session.execute(
        text(
            """
            -- ::float8: le colonne NUMERIC arrivano come Decimal da asyncpg, che
            -- FastAPI serializza come stringa JSON, non numero (rotto per il
            -- frontend, che si aspetta un number) — scoperto girando contro Neon.
            SELECT r.slug, r.display_name, r.direction,
                   po.name AS origin_name, pd.name AS dest_name,
                   c.distance_nm::float8 AS distance_nm
            FROM route r
            JOIN port po ON po.id = r.origin_port_id
            JOIN port pd ON pd.id = r.dest_port_id
            JOIN corridor c ON c.id = r.corridor_id
            WHERE r.active
              AND (cardinality(CAST(:allowed AS text[])) = 0
                   OR r.slug = ANY(CAST(:allowed AS text[])))
            ORDER BY r.direction, r.slug
            """
        ),
        {"allowed": allowed},
    )
    return [dict(row) for row in result.mappings().all()]


async def _load_route(session: AsyncSession, slug: str):
    row = await session.execute(
        text(
            """
            SELECT r.id, r.slug, r.display_name, r.direction, r.corridor_id,
                   po.name AS origin_name, pd.name AS dest_name,
                   c.distance_nm::float8 AS distance_nm, c.geometry_source,
                   (SELECT typical_duration_min FROM route_company rc
                    WHERE rc.route_id = r.id ORDER BY typical_duration_min LIMIT 1) AS duration_min
            FROM route r
            JOIN port po ON po.id = r.origin_port_id
            JOIN port pd ON pd.id = r.dest_port_id
            JOIN corridor c ON c.id = r.corridor_id
            WHERE r.slug = :slug AND r.active
            """
        ),
        {"slug": slug},
    )
    route = row.mappings().first()
    if route is None:
        raise HTTPException(status_code=404, detail="rotta non trovata")
    return route


async def _load_checkpoints(session: AsyncSession, route) -> list[OrientedCheckpoint]:
    rows = await session.execute(
        text(
            """
            SELECT id, seq, name, cumulative_nm::float8 AS cumulative_nm, is_approximate,
                   ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon
            FROM checkpoint
            WHERE corridor_id = :corridor_id AND active
            ORDER BY seq
            """
        ),
        {"corridor_id": route["corridor_id"]},
    )
    return orient_checkpoints([dict(r) for r in rows.mappings().all()], route["direction"])


async def _load_series(session: AsyncSession, checkpoints: list[OrientedCheckpoint]):
    """One query for every checkpoint of the route (hot path, ARCHITECTURE.md §8.2)."""
    result = await session.execute(
        text(
            """
            -- ::float8: senza il cast sono Decimal, e l'interpolazione fa aritmetica
            -- con float — Decimal * float alza TypeError.
            SELECT checkpoint_id, valid_time,
                   wave_height::float8 AS wave_height,
                   wave_height_min::float8 AS wave_height_min,
                   wave_height_max::float8 AS wave_height_max,
                   wave_peak_period::float8 AS wave_peak_period,
                   wave_direction::float8 AS wave_direction,
                   swell_wave_height::float8 AS swell_wave_height,
                   wind_speed_10m::float8 AS wind_speed_10m,
                   wind_gusts_10m::float8 AS wind_gusts_10m,
                   wind_direction_10m::float8 AS wind_direction_10m,
                   sea_surface_temperature::float8 AS sea_surface_temperature,
                   confidence, confidence_reason, computed_at
            FROM forecast_ensemble
            WHERE checkpoint_id = ANY(:checkpoint_ids)
            ORDER BY valid_time
            """
        ),
        {"checkpoint_ids": [c.source_id for c in checkpoints]},
    )
    series: dict[int, list[dict]] = {}
    updated_at: datetime | None = None
    for r in result.mappings().all():
        row = dict(r)
        series.setdefault(row["checkpoint_id"], []).append(row)
        if updated_at is None or row["computed_at"] > updated_at:
            updated_at = row["computed_at"]
    return series, updated_at


@router.get("/rotte/{slug}")
async def get_rotta(slug: str, session: AsyncSession = Depends(get_session)) -> dict:
    _public_filter(slug)
    route = await _load_route(session, slug)
    checkpoints = await _load_checkpoints(session, route)

    companies = await session.execute(
        text(
            """
            SELECT c.name, rc.typical_duration_min, rc.season_start, rc.season_end
            FROM route_company rc
            JOIN company c ON c.id = rc.company_id
            WHERE rc.route_id = :route_id
            """
        ),
        {"route_id": route["id"]},
    )
    opposite = await session.execute(
        text(
            """
            SELECT slug, display_name FROM route
            WHERE corridor_id = :corridor_id AND id <> :route_id AND active
            """
        ),
        {"corridor_id": route["corridor_id"], "route_id": route["id"]},
    )
    opposite_row = opposite.mappings().first()
    if opposite_row is not None:
        allowed = get_settings().public_route_slug_list
        if allowed and opposite_row["slug"] not in allowed:
            opposite_row = None

    return {
        "slug": route["slug"],
        "display_name": route["display_name"],
        "direction": route["direction"],
        "origin_name": route["origin_name"],
        "dest_name": route["dest_name"],
        "distance_nm": route["distance_nm"],
        "geometry_source": route["geometry_source"],
        "checkpoints": [
            {
                "seq": c.seq,
                "name": c.name,
                "cumulative_nm": c.cumulative_nm,
                "is_approximate": c.is_approximate,
                "lat": c.lat,
                "lon": c.lon,
            }
            for c in checkpoints
        ],
        "companies": [dict(c) for c in companies.mappings().all()],
        "opposite": dict(opposite_row) if opposite_row else None,
    }


def _ensure_utc(value: datetime) -> datetime:
    # A client sending "2026-12-14T20:00:00" without offset must not break comparisons
    # with the TIMESTAMPTZ columns: assume UTC, like the rest of the API.
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value


@router.get("/rotte/{slug}/traversata")
async def get_traversata(
    slug: str,
    partenza: datetime = Query(..., description="ISO8601, es. 2026-12-14T20:00:00Z"),
    session: AsyncSession = Depends(get_session),
) -> dict:
    """La timeline di ARCHITECTURE.md §5: ETA per checkpoint, non l'ora di partenza
    per tutti. Si calcola a richiesta — non si materializza."""
    _public_filter(slug)
    departure = _ensure_utc(partenza)
    route = await _load_route(session, slug)
    if route["duration_min"] is None:
        raise HTTPException(status_code=422, detail="nessuna durata tipica nota per questa rotta")
    checkpoints = await _load_checkpoints(session, route)
    if len(checkpoints) < 2:
        raise HTTPException(status_code=422, detail="corridoio senza checkpoint sufficienti")

    series, updated_at = await _load_series(session, checkpoints)
    result = evaluate_crossing(checkpoints, series, departure, route["duration_min"])

    return {
        "route_slug": route["slug"],
        "display_name": route["display_name"],
        "departure": departure.isoformat(),
        "duration_min": route["duration_min"],
        "arrival": (departure + timedelta(minutes=route["duration_min"])).isoformat(),
        "comfort_index_version": COMFORT_INDEX_VERSION,
        "updated_at": updated_at.isoformat() if updated_at else None,
        "worst_leg": result["worst_leg"],
        "confidence": result["confidence"],
        "confidence_reason": result["confidence_reason"],
        "complete": result["complete"],
        "legs": result["legs"],
    }


@router.get("/rotte/{slug}/partenze")
async def get_partenze(
    slug: str,
    giorni: int = Query(7, ge=1, le=MAX_DEPARTURE_DAYS),
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Quando conviene partire: il verdetto peggiore di ogni partenza candidata, una ogni
    3 ore, finché la previsione copre tutta la traversata."""
    _public_filter(slug)
    route = await _load_route(session, slug)
    if route["duration_min"] is None:
        raise HTTPException(status_code=422, detail="nessuna durata tipica nota per questa rotta")
    checkpoints = await _load_checkpoints(session, route)
    if len(checkpoints) < 2:
        raise HTTPException(status_code=422, detail="corridoio senza checkpoint sufficienti")

    series, updated_at = await _load_series(session, checkpoints)

    now = datetime.now(UTC)
    start = now.replace(minute=0, second=0, microsecond=0)
    start += DEPARTURE_STEP - timedelta(hours=start.hour % 3)
    end = now + timedelta(days=giorni)

    departures = []
    t = start
    while t <= end:
        result = evaluate_crossing(checkpoints, series, t, route["duration_min"])
        worst = result["worst_leg"]
        # A departure counts only when the whole crossing is covered by forecast data:
        # a partial verdict would hide the part of the route we know nothing about.
        if result["complete"] and worst is not None:
            departures.append(
                {
                    "departure": t.isoformat(),
                    "comfort_level": worst["comfort_level"],
                    "comfort_label": worst["comfort_label"],
                    "hs_eff": worst["hs_eff"],
                    "worst_name": worst["name"],
                    "confidence": result["confidence"],
                }
            )
        t += DEPARTURE_STEP

    return {
        "route_slug": route["slug"],
        "display_name": route["display_name"],
        "duration_min": route["duration_min"],
        "comfort_index_version": COMFORT_INDEX_VERSION,
        "updated_at": updated_at.isoformat() if updated_at else None,
        "departures": departures,
    }


@router.get("/rotte/{slug}/orari")
async def get_orari(
    slug: str,
    giorni: int = Query(7, ge=1, le=MAX_DEPARTURE_DAYS),
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Le corse di linea delle compagnie nei prossimi giorni, ciascuna con il verdetto.

    Una corsa compare con il verdetto solo se la previsione copre tutta la traversata."""
    _public_filter(slug)
    route = await _load_route(session, slug)
    services = load_services()
    now = datetime.now(UTC)
    sailings = upcoming_sailings(services, slug, now, giorni)
    if not sailings:
        return {
            "route_slug": slug,
            "updated_at": None,
            "sailings": [],
            "has_schedule": any(s.route == slug for s in services),
        }
    checkpoints = await _load_checkpoints(session, route)
    series, updated_at = await _load_series(session, checkpoints)
    out = []
    for service, dep in sailings:
        duration = service.duration_min or route["duration_min"]
        item = {
            "company": service.company,
            "ship": service.ship,
            "departure": dep.isoformat(),
            "duration_min": duration,
            "source": service.source,
        }
        if duration and len(checkpoints) >= 2:
            result = evaluate_crossing(checkpoints, series, dep, duration)
            worst = result["worst_leg"]
            if result["complete"] and worst is not None:
                item.update(
                    comfort_level=worst["comfort_level"],
                    comfort_label=worst["comfort_label"],
                    hs_eff=worst["hs_eff"],
                    worst_name=worst["name"],
                    confidence=result["confidence"],
                )
        out.append(item)
    return {
        "route_slug": slug,
        "updated_at": updated_at.isoformat() if updated_at else None,
        "sailings": out,
        "has_schedule": True,
    }
