"""Stripe in modalità sandbox (ARCHITECTURE.md §9, §11): nessun pagamento vero finché
STRIPE_SECRET_KEY è una chiave `sk_test_...` e nessun piano è attivato manualmente.
Il checkout di prova accetta solo chiavi sandbox.
"""

from __future__ import annotations

import stripe
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user_id
from app.config import get_settings
from app.db import get_session

router = APIRouter(prefix="/api/v1/billing")


@router.post("/checkout")
async def create_checkout_session(
    user_id: str = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_session),
) -> dict:
    settings = get_settings()
    if not settings.stripe_secret_key or not settings.stripe_price_pro:
        raise HTTPException(status_code=503, detail="Stripe non configurato")

    if not settings.stripe_secret_key.startswith(("sk_test_", "rk_test_")):
        raise HTTPException(status_code=503, detail="checkout disponibile solo in modalità test")

    user_row = await session.execute(
        text('SELECT email FROM "user" WHERE id = :id'), {"id": user_id}
    )
    user = user_row.mappings().first()
    if user is None:
        raise HTTPException(status_code=404, detail="utente non trovato")

    existing = await session.execute(
        text("SELECT status FROM subscription WHERE user_id = :id"), {"id": user_id}
    )
    existing_row = existing.mappings().first()
    if existing_row is not None and existing_row["status"] == "active":
        raise HTTPException(status_code=409, detail="hai già un abbonamento attivo")

    checkout_session = await run_in_threadpool(
        stripe.checkout.Session.create,
        api_key=settings.stripe_secret_key,
        mode="subscription",
        line_items=[{"price": settings.stripe_price_pro, "quantity": 1}],
        customer_email=user["email"],
        client_reference_id=user_id,
        success_url=f"{settings.site_url}/account?checkout=success",
        cancel_url=f"{settings.site_url}/account?checkout=cancelled",
    )
    return {"url": checkout_session.url}


@router.post("/webhook", status_code=200)
async def stripe_webhook(request: Request, session: AsyncSession = Depends(get_session)) -> dict:
    settings = get_settings()
    if not settings.stripe_webhook_secret:
        raise HTTPException(status_code=503, detail="Stripe webhook non configurato")

    payload = await request.body()
    signature = request.headers.get("stripe-signature", "")
    try:
        event = await run_in_threadpool(
            stripe.Webhook.construct_event, payload, signature, settings.stripe_webhook_secret
        )
    except (ValueError, stripe.SignatureVerificationError) as exc:
        raise HTTPException(status_code=400, detail="firma non valida") from exc

    data = event["data"]["object"]

    if event["type"] == "checkout.session.completed":
        await session.execute(
            text(
                """
                INSERT INTO subscription
                    (user_id, plan_code, stripe_customer_id, stripe_subscription_id, status)
                VALUES (:user_id, 'pro', :customer_id, :subscription_id, 'active')
                ON CONFLICT (user_id) DO UPDATE SET
                    plan_code = 'pro',
                    stripe_customer_id = EXCLUDED.stripe_customer_id,
                    stripe_subscription_id = EXCLUDED.stripe_subscription_id,
                    status = 'active',
                    updated_at = now()
                """
            ),
            {
                "user_id": data["client_reference_id"],
                "customer_id": data["customer"],
                "subscription_id": data.get("subscription"),
            },
        )
        await session.commit()

    elif event["type"] in ("customer.subscription.updated", "customer.subscription.deleted"):
        # `data` è l'oggetto subscription di Stripe: il suo `status` reale
        # (active | past_due | unpaid | canceled | incomplete | trialing | ...),
        # non dedotto dal tipo di evento — un pagamento falluto manda "updated"
        # con status="past_due", non "active".
        status = data["status"]
        is_entitled = status in ("active", "trialing")
        await session.execute(
            text(
                """
                UPDATE subscription
                SET status = :status,
                    plan_code = CASE WHEN :is_entitled THEN 'pro' ELSE 'free' END,
                    current_period_end = to_timestamp(:period_end),
                    updated_at = now()
                WHERE stripe_subscription_id = :subscription_id
                """
            ),
            {
                "status": status,
                "is_entitled": is_entitled,
                "period_end": data.get("current_period_end"),
                "subscription_id": data["id"],
            },
        )
        await session.commit()

    return {"received": True}
