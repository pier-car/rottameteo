"""Esegue il job di refresh (ARCHITECTURE.md §4). Gira da GitHub Actions (.github/workflows/refresh.yml).

Uso: python scripts/run_refresh.py
Richiede DATABASE_URL con lo schema applicato (scripts/migrate.py) e, per la
fonte CMEMS, COPERNICUSMARINE_SERVICE_USERNAME/_PASSWORD — senza queste ultime
il run procede comunque sulle sole fonti Open-Meteo (isolamento per fonte, §4.2).
"""

from __future__ import annotations

import asyncio
import logging

from app.jobs.refresh_forecasts import run_refresh


async def main() -> None:
    logging.basicConfig(level=logging.INFO)
    run_id = await run_refresh(trigger="cron")
    print(f"refresh_run completato: id={run_id}")


if __name__ == "__main__":
    asyncio.run(main())
