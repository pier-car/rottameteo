"""Connessione async a Postgres (Neon) — il frontend non parla mai con le fonti esterne,
il backend non parla mai con CMEMS/Open-Meteo a runtime: legge solo da qui (ARCHITECTURE.md §1).
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from functools import lru_cache
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.config import get_settings


class DatabaseNotConfigured(RuntimeError):
    """DATABASE_URL non è impostata: nessun engine da creare."""


@lru_cache
def get_engine() -> AsyncEngine:
    """Un solo engine per processo: corretto per uvicorn (un solo event loop per
    tutta la vita del processo). Un test async che cambia event loop fra una
    chiamata e l'altra (lo scope di default di pytest-asyncio è per-funzione)
    otterrebbe un engine legato a un loop chiuso — se un giorno si scrivono test
    che toccano un Postgres reale, chiamare `get_engine.cache_clear()` e
    `_session_factory.cache_clear()` fra un test e l'altro, o usare uno scope di
    loop di sessione/modulo per quei test.
    """
    url = get_settings().database_url
    if not url:
        raise DatabaseNotConfigured("DATABASE_URL non impostata")
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+asyncpg://", 1)
    elif url.startswith("postgresql://") and "+asyncpg" not in url:
        url = url.replace("postgresql://", "postgresql+asyncpg://", 1)

    # Neon aggiunge sslmode/channel_binding alla connection string (convenzioni
    # libpq): il dialetto asyncpg di SQLAlchemy li passa pari pari come kwargs a
    # asyncpg.connect(), che non li conosce e alza TypeError. Si tolgono dall'URL
    # e si chiede la stessa cosa (TLS) nel modo che asyncpg capisce, sotto —
    # solo se era stato richiesto, per non forzare TLS su un Postgres locale.
    parts = urlsplit(url)
    params = dict(parse_qsl(parts.query))
    wants_tls = params.pop("sslmode", "disable") != "disable"
    params.pop("channel_binding", None)
    url = urlunsplit(parts._replace(query=urlencode(params)))

    connect_args = {"ssl": True} if wants_tls else {}
    return create_async_engine(url, pool_pre_ping=True, connect_args=connect_args)


@lru_cache
def _session_factory() -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(get_engine(), expire_on_commit=False)


async def get_session() -> AsyncIterator[AsyncSession]:
    """Dependency FastAPI."""
    async with _session_factory()() as session:
        yield session


@asynccontextmanager
async def session_scope() -> AsyncIterator[AsyncSession]:
    """Per codice fuori dalla dependency injection di FastAPI (job, script)."""
    async with _session_factory()() as session:
        yield session
