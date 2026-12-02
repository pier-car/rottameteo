"""Applica le migrazioni SQL pendenti in `migrations/`, in ordine, una sola volta ciascuna.

Uso: python scripts/migrate.py
Richiede DATABASE_URL (connessione Neon). Nessuna dipendenza da Alembic: lo schema è
piccolo e cambia di rado (ARCHITECTURE.md §3), file .sql numerati bastano ed evitano
un livello di indirezione in più.
"""

from __future__ import annotations

import asyncio
import re
import sys
from pathlib import Path

import asyncpg

from app.config import get_settings

MIGRATIONS_DIR = Path(__file__).resolve().parent.parent / "migrations"


def _asyncpg_url(database_url: str) -> str:
    return re.sub(r"^postgresql\+asyncpg://", "postgresql://", database_url)


async def apply_pending() -> None:
    settings = get_settings()
    if not settings.database_url:
        print("DATABASE_URL non impostata.", file=sys.stderr)
        raise SystemExit(1)

    conn = await asyncpg.connect(_asyncpg_url(settings.database_url))
    try:
        await conn.execute(
            """
            CREATE TABLE IF NOT EXISTS schema_migrations (
                filename   TEXT PRIMARY KEY,
                applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
            """
        )
        applied_rows = await conn.fetch("SELECT filename FROM schema_migrations")
        applied = {row["filename"] for row in applied_rows}

        pending = sorted(p for p in MIGRATIONS_DIR.glob("*.sql") if p.name not in applied)
        if not pending:
            print("Nessuna migrazione da applicare.")
            return

        for path in pending:
            print(f"Applico {path.name} ...")
            sql = path.read_text(encoding="utf-8")
            async with conn.transaction():
                await conn.execute(sql)
                await conn.execute(
                    "INSERT INTO schema_migrations (filename) VALUES ($1)", path.name
                )
            print(f"  OK {path.name}")
    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(apply_pending())
