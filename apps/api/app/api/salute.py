"""GET /salute — pubblico, ARCHITECTURE.md §10.

Un servizio che si presenta come affidabile deve poter essere controllato
dall'esterno: età dell'ultimo refresh riuscito per fonte, non solo "200 OK".
"""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session

router = APIRouter()


@router.get("/salute")
async def salute(session: AsyncSession = Depends(get_session)) -> dict:
    # Se DATABASE_URL non è configurata, get_session() non arriva nemmeno a questo
    # punto: l'eccezione è intercettata dall'exception handler globale in app.main
    # (503, non un 500 opaco — ARCHITECTURE.md §12).
    last_run = await session.execute(
        text(
            """
            SELECT id, status, started_at, finished_at
            FROM refresh_run
            ORDER BY started_at DESC
            LIMIT 1
            """
        )
    )
    row = last_run.mappings().first()
    source_rows = []
    if row is not None:
        sources = await session.execute(
            text(
                """
                SELECT fs.code, rsr.status, rsr.run_time
                FROM refresh_source_result rsr
                JOIN forecast_source fs ON fs.id = rsr.source_id
                WHERE rsr.run_id = :run_id
                """
            ),
            {"run_id": row["id"]},
        )
        source_rows = [dict(r) for r in sources.mappings().all()]

    # Lo stato riportato è quello reale dell'ultimo run (ok | partial | failed |
    # running), non "ok" semplicemente perché una riga esiste: altrimenti un job
    # che fallisce per giorni di fila resterebbe invisibile a un monitor esterno.
    return {
        "status": row["status"] if row else "no_data",
        "checked_at": datetime.now(UTC).isoformat(),
        "last_refresh": dict(row) if row else None,
        "sources": source_rows,
    }
