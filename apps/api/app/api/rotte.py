"""GET /api/v1/rotte, /api/v1/rotte/{slug}, /api/v1/rotte/{slug}/traversata.

ARCHITECTURE.md §10. Il backend legge solo da Postgres (§1②): nessuna chiamata a
Open-Meteo o CMEMS qui, solo query sui dati già materializzati dal job di refresh.
"""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.comfort import (
    COMFORT_INDEX_VERSION,
    comfort_label,
    comfort_level,
    effective_wave_height,
    relative_angle,
)
from app.db import get_session
from app.sailing import CheckpointGeometry, build_crossing_timeline, interpolate_series

router = APIRouter(prefix="/api/v1")


@router.get("/rotte")
async def list_rotte(session: AsyncSession = Depends(get_session)) -> list[dict]:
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
            ORDER BY r.slug
            """
        )
    )
    return [dict(row) for row in result.mappings().all()]


@router.get("/rotte/{slug}")
async def get_rotta(slug: str, session: AsyncSession = Depends(get_session)) -> dict:
    route_row = await session.execute(
        text(
            """
            SELECT r.slug, r.display_name, r.direction, r.corridor_id,
                   po.name AS origin_name, pd.name AS dest_name,
                   c.distance_nm::float8 AS distance_nm, c.geometry_source
            FROM route r
            JOIN port po ON po.id = r.origin_port_id
            JOIN port pd ON pd.id = r.dest_port_id
            JOIN corridor c ON c.id = r.corridor_id
            WHERE r.slug = :slug AND r.active
            """
        ),
        {"slug": slug},
    )
    route = route_row.mappings().first()
    if route is None:
        raise HTTPException(status_code=404, detail="rotta non trovata")

    checkpoints = await session.execute(
        text(
            """
            SELECT seq, name, cumulative_nm::float8 AS cumulative_nm, is_approximate,
                   ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon
            FROM checkpoint
            WHERE corridor_id = :corridor_id AND active
            ORDER BY seq
            """
        ),
        {"corridor_id": route["corridor_id"]},
    )
    companies = await session.execute(
        text(
            """
            SELECT c.name, rc.typical_duration_min, rc.season_start, rc.season_end
            FROM route_company rc
            JOIN company c ON c.id = rc.company_id
            JOIN route r ON r.id = rc.route_id
            WHERE r.slug = :slug
            """
        ),
        {"slug": slug},
    )

    return {
        **dict(route),
        "checkpoints": [dict(c) for c in checkpoints.mappings().all()],
        "companies": [dict(c) for c in companies.mappings().all()],
    }


@router.get("/rotte/{slug}/traversata")
async def get_traversata(
    slug: str,
    partenza: datetime = Query(..., description="ISO8601, es. 2026-12-14T20:00:00Z"),
    session: AsyncSession = Depends(get_session),
) -> dict:
    """La timeline di ARCHITECTURE.md §5: ETA per checkpoint, non l'ora di partenza
    per tutti. Si calcola a richiesta — non si materializza (§5, ultimo paragrafo)."""
    if partenza.tzinfo is None:
        # Un client che manda "2026-12-14T20:00:00" senza offset non deve rompere
        # il confronto con le colonne TIMESTAMPTZ più sotto: si assume UTC,
        # coerentemente con il resto dell'API (ARCHITECTURE.md usa sempre UTC).
        partenza = partenza.replace(tzinfo=UTC)

    route_row = await session.execute(
        text(
            """
            SELECT r.id, r.slug, r.display_name, r.corridor_id,
                   (SELECT typical_duration_min FROM route_company rc
                    WHERE rc.route_id = r.id ORDER BY typical_duration_min LIMIT 1) AS duration_min
            FROM route r WHERE r.slug = :slug AND r.active
            """
        ),
        {"slug": slug},
    )
    route = route_row.mappings().first()
    if route is None:
        raise HTTPException(status_code=404, detail="rotta non trovata")
    if route["duration_min"] is None:
        raise HTTPException(status_code=422, detail="nessuna durata tipica nota per questa rotta")

    checkpoint_rows = await session.execute(
        text(
            """
            SELECT id, seq, name, cumulative_nm,
                   ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon
            FROM checkpoint
            WHERE corridor_id = :corridor_id AND active
            ORDER BY seq
            """
        ),
        {"corridor_id": route["corridor_id"]},
    )
    rows = checkpoint_rows.mappings().all()
    if len(rows) < 2:
        raise HTTPException(status_code=422, detail="corridoio senza checkpoint sufficienti")

    geometries = [
        CheckpointGeometry(
            seq=r["seq"],
            name=r["name"],
            lat=r["lat"],
            lon=r["lon"],
            # cumulative_nm è NUMERIC in Postgres: asyncpg lo mappa a Decimal, e
            # timedelta * Decimal non è supportato (scoperto girando il job contro
            # Neon per la prima volta, nessun test con dati sintetici lo rivelava).
            cumulative_nm=float(r["cumulative_nm"]),
        )
        for r in rows
    ]
    timeline = build_crossing_timeline(geometries, partenza, route["duration_min"])
    checkpoint_id_by_seq = {r["seq"]: r["id"] for r in rows}

    # Una query per tutti i checkpoint della rotta, non una per checkpoint: questo
    # endpoint è un hot path lato utente (§8.2), non il job di refresh.
    ensemble_rows = await session.execute(
        text(
            """
            -- ::float8: senza il cast sono Decimal, e interpolate_series() fa
            -- aritmetica con float (frac) — Decimal * float alza TypeError, stessa
            -- classe di bug di cumulative_nm sopra.
            SELECT checkpoint_id, valid_time,
                   wave_height::float8 AS wave_height,
                   wave_peak_period::float8 AS wave_peak_period,
                   wave_direction::float8 AS wave_direction,
                   douglas_grade, confidence, confidence_reason, sources_used
            FROM forecast_ensemble
            WHERE checkpoint_id = ANY(:checkpoint_ids)
            ORDER BY valid_time
            """
        ),
        {"checkpoint_ids": list(checkpoint_id_by_seq.values())},
    )
    series_by_checkpoint: dict[int, list] = {}
    for r in ensemble_rows.mappings().all():
        series_by_checkpoint.setdefault(r["checkpoint_id"], []).append(r)

    legs = []
    worst = None
    for crossing in timeline:
        checkpoint_id = checkpoint_id_by_seq[crossing.seq]
        series = series_by_checkpoint.get(checkpoint_id, [])

        def _series(field: str, rows=series) -> list[tuple]:
            return [(r["valid_time"], r[field]) for r in rows]

        hs = interpolate_series(_series("wave_height"), crossing.eta)
        tp = interpolate_series(_series("wave_peak_period"), crossing.eta)
        wave_dir = interpolate_series(_series("wave_direction"), crossing.eta)

        leg: dict = {
            "seq": crossing.seq,
            "name": crossing.name,
            "cumulative_nm": crossing.cumulative_nm,
            "eta": crossing.eta.isoformat(),
            "true_heading_deg": crossing.true_heading_deg,
            "wave_height": hs,
            "wave_peak_period": tp,
            "wave_direction": wave_dir,
        }

        heading = crossing.true_heading_deg
        if hs is not None and tp is not None and wave_dir is not None and heading is not None:
            theta = relative_angle(wave_dir, heading)
            hs_eff = effective_wave_height(hs, tp, theta)
            level = comfort_level(hs_eff)
            leg["comfort_level"] = level
            leg["comfort_label"] = comfort_label(level)
            leg["hs_eff"] = round(hs_eff, 2)
            if worst is None or level > worst["comfort_level"]:
                worst = leg

        legs.append(leg)

    return {
        "route_slug": route["slug"],
        "display_name": route["display_name"],
        "departure": partenza.isoformat(),
        "duration_min": route["duration_min"],
        "comfort_index_version": COMFORT_INDEX_VERSION,
        "worst_leg": worst,
        "legs": legs,
    }
