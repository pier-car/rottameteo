"""GET /api/v1/accuratezza — pubblico, ARCHITECTURE.md §10.

Pubblicare i propri RMSE è il tipo di cosa che nessun concorrente fa."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session

router = APIRouter(prefix="/api/v1")


@router.get("/accuratezza")
async def get_accuratezza(session: AsyncSession = Depends(get_session)) -> list[dict]:
    result = await session.execute(
        text(
            """
            -- ::float8: NUMERIC arriva come Decimal da asyncpg e si serializza come
            -- stringa, non numero (ARCHITECTURE.md §10 pubblica questi dati: devono
            -- essere numeri utilizzabili, non testo).
            SELECT fs.code AS source_code, c.slug AS corridor_slug, s.lead_hours,
                   s.period_start, s.period_end, s.n_samples,
                   s.rmse::float8 AS rmse, s.bias::float8 AS bias,
                   s.scatter_index::float8 AS scatter_index
            FROM skill_score s
            JOIN forecast_source fs ON fs.id = s.source_id
            LEFT JOIN corridor c ON c.id = s.corridor_id
            ORDER BY s.period_end DESC, fs.code
            """
        )
    )
    return [dict(row) for row in result.mappings().all()]
