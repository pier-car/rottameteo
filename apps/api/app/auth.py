"""Validazione delle sessioni di Better Auth (apps/web/lib/auth.ts) dal lato FastAPI.

Niente libreria di auth lato Python: Better Auth vive in Node e scrive le sue
sessioni nella stessa Postgres (apps/api/migrations/0002_better_auth_schema.sql).
Qui si legge il cookie di sessione e si verifica la firma con lo stesso schema
di better-call/better-auth 1.7.29 (node_modules/better-call/dist/crypto.mjs,
node_modules/better-call/dist/context.mjs — letti direttamente dal pacchetto
installato, non ricostruiti a memoria):

  cookie = urlencode(f"{token}.{signature}")
  signature = base64standard(HMAC-SHA256(secret, token.encode("utf-8")))

Il valore firmato è esattamente `session.token`, la colonna che sta in Postgres:
per autenticare basta verificare la firma e poi interrogare la tabella.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
from datetime import UTC, datetime
from urllib.parse import unquote

from fastapi import Cookie, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db import get_session


def _verify_and_extract_token(raw_cookie_value: str, secret: str) -> str | None:
    """Ritorna il session token se la firma è valida, altrimenti None."""
    decoded = unquote(raw_cookie_value)
    sep = decoded.rfind(".")
    if sep < 1:
        return None
    token, signature_b64 = decoded[:sep], decoded[sep + 1 :]
    try:
        signature = base64.b64decode(signature_b64)
    except Exception:  # noqa: BLE001 - firma malformata, non un bug nostro
        return None
    expected = hmac.new(secret.encode("utf-8"), token.encode("utf-8"), hashlib.sha256).digest()
    if not hmac.compare_digest(signature, expected):
        return None
    return token


async def get_current_user_id(
    session: AsyncSession = Depends(get_session),
    secure_cookie: str | None = Cookie(default=None, alias="__Secure-bdr.session_token"),
    plain_cookie: str | None = Cookie(default=None, alias="bdr.session_token"),
) -> str:
    """Dependency FastAPI: 401 se non autenticato o sessione scaduta."""
    settings = get_settings()
    if not settings.better_auth_secret:
        raise HTTPException(status_code=503, detail="auth non configurata (BETTER_AUTH_SECRET)")

    raw_cookie = secure_cookie or plain_cookie
    if raw_cookie is None:
        raise HTTPException(status_code=401, detail="non autenticato")

    token = _verify_and_extract_token(raw_cookie, settings.better_auth_secret)
    if token is None:
        raise HTTPException(status_code=401, detail="sessione non valida")

    result = await session.execute(
        text('SELECT "userId", "expiresAt" FROM "session" WHERE token = :token'),
        {"token": token},
    )
    row = result.mappings().first()
    if row is None or row["expiresAt"] < datetime.now(UTC):
        raise HTTPException(status_code=401, detail="sessione scaduta")

    return row["userId"]
