"""Aggiorna i punti di un corridoio già nel database dopo una modifica a seed_data.py.

Uso: python scripts/update_corridor.py porto-torres-genova

Stessa validazione del seed (ogni punto controllato contro Open-Meteo), ma i checkpoint
si aggiornano sul posto, con gli stessi id: rotte, compagnie e utenti non si toccano. Le
previsioni calcolate sui punti vecchi si cancellano; il refresh successivo le rifà.
"""

from __future__ import annotations

import asyncio
import sys

import httpx
from seed_db import validated_checkpoints
from sqlalchemy import text

from app.db import session_scope


async def update(slug: str) -> None:
    async with httpx.AsyncClient() as client:
        rows = await validated_checkpoints(client, slug)

    async with session_scope() as session:
        corridor_id = (
            await session.execute(text("SELECT id FROM corridor WHERE slug = :s"), {"s": slug})
        ).scalar_one_or_none()
        if corridor_id is None:
            raise SystemExit(f"Corridoio {slug} non trovato: usa scripts/seed_db.py")

        existing = (
            await session.execute(
                text("SELECT id, seq FROM checkpoint WHERE corridor_id = :c ORDER BY seq"),
                {"c": corridor_id},
            )
        ).all()
        if [r.seq for r in existing] != [r["seq"] for r in rows]:
            raise SystemExit(
                f"{slug}: {len(existing)} punti nel database, {len(rows)} in seed_data.py. "
                "Questo script aggiorna solo a parità di punti."
            )
        ids = [r.id for r in existing]

        for table in ("forecast", "forecast_ensemble", "data_anomaly"):
            await session.execute(
                text(f"DELETE FROM {table} WHERE checkpoint_id = ANY(:ids)"), {"ids": ids}
            )

        for r in rows:
            await session.execute(
                text(
                    """
                    UPDATE checkpoint SET
                        name = :name,
                        geom = ST_GeogFromText(:wkt),
                        cumulative_nm = :cumulative_nm,
                        served_geom = ST_GeogFromText(:served_wkt),
                        snap_km = :snap_km,
                        is_approximate = :is_approximate,
                        validated_at = now()
                    WHERE corridor_id = :corridor_id AND seq = :seq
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

        linestring = "LINESTRING(" + ", ".join(f"{r['lon']} {r['lat']}" for r in rows) + ")"
        await session.execute(
            text(
                "UPDATE corridor SET geom = ST_GeogFromText(:wkt), distance_nm = :d WHERE id = :id"
            ),
            {"wkt": linestring, "d": rows[-1]["cumulative_nm"], "id": corridor_id},
        )
        await session.commit()

    for r in rows:
        flag = "  (approssimato)" if r["is_approximate"] else ""
        print(f"  {r['seq']} {r['name']}: {r['lat']}, {r['lon']} snap {r['snap_km']} km{flag}")
    print(f"OK {slug}: {rows[-1]['cumulative_nm']} miglia")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Uso: python scripts/update_corridor.py <slug del corridoio>")
    asyncio.run(update(sys.argv[1]))
