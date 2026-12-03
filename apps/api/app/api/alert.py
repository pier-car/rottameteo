"""POST /api/v1/alert — ARCHITECTURE.md §10, autenticato via Better Auth (app/auth.py).

GET e DELETE non sono nella lista di §10 ma sono il minimo perché un utente possa
vedere e rimuovere le proprie regole — senza, l'endpoint di creazione sarebbe
inutilizzabile da un'interfaccia reale.
"""

from __future__ import annotations

from datetime import date, time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user_id
from app.db import get_session

router = APIRouter(prefix="/api/v1")


class AlertRuleIn(BaseModel):
    route_slug: str
    departure_date: date | None = None
    departure_time: time | None = None
    threshold_douglas: int | None = Field(default=None, ge=0, le=9)
    threshold_comfort: int | None = Field(default=None, ge=1, le=5)
    channel: Literal["email", "push"]


@router.get("/alert")
async def list_alerts(
    user_id: str = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_session),
) -> list[dict]:
    result = await session.execute(
        text(
            """
            SELECT ar.id, r.slug AS route_slug, r.display_name, ar.departure_date,
                   ar.departure_time, ar.threshold_douglas, ar.threshold_comfort,
                   ar.channel, ar.active, ar.last_fired_at, ar.created_at
            FROM alert_rule ar
            JOIN route r ON r.id = ar.route_id
            WHERE ar.user_id = :user_id
            ORDER BY ar.created_at DESC
            """
        ),
        {"user_id": user_id},
    )
    return [dict(row) for row in result.mappings().all()]


@router.post("/alert", status_code=201)
async def create_alert(
    payload: AlertRuleIn,
    user_id: str = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_session),
) -> dict:
    if payload.threshold_douglas is None and payload.threshold_comfort is None:
        raise HTTPException(status_code=422, detail="serve almeno una soglia")

    route_row = await session.execute(
        text("SELECT id, display_name FROM route WHERE slug = :slug AND active"),
        {"slug": payload.route_slug},
    )
    route = route_row.mappings().first()
    if route is None:
        raise HTTPException(status_code=404, detail="rotta non trovata")

    result = await session.execute(
        text(
            """
            INSERT INTO alert_rule
                (user_id, route_id, departure_date, departure_time,
                 threshold_douglas, threshold_comfort, channel)
            VALUES (:user_id, :route_id, :departure_date, :departure_time,
                    :threshold_douglas, :threshold_comfort, :channel)
            RETURNING id, active, last_fired_at, created_at
            """
        ),
        {
            "user_id": user_id,
            "route_id": route["id"],
            "departure_date": payload.departure_date,
            "departure_time": payload.departure_time,
            "threshold_douglas": payload.threshold_douglas,
            "threshold_comfort": payload.threshold_comfort,
            "channel": payload.channel,
        },
    )
    await session.commit()
    row = result.mappings().first()
    # Stessa forma di GET /alert: il frontend prepende questa risposta alla lista
    # senza ricaricare (apps/web/app/account/page.tsx), display_name/active/
    # last_fired_at devono esserci o il rendering mostra "undefined".
    return {
        "id": row["id"],
        "display_name": route["display_name"],
        "active": row["active"],
        "last_fired_at": row["last_fired_at"],
        "created_at": row["created_at"],
        **payload.model_dump(),
    }


@router.delete("/alert/{alert_id}", status_code=204)
async def delete_alert(
    alert_id: int,
    user_id: str = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_session),
) -> None:
    result = await session.execute(
        text("DELETE FROM alert_rule WHERE id = :id AND user_id = :user_id"),
        {"id": alert_id, "user_id": user_id},
    )
    await session.commit()
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="regola non trovata")
