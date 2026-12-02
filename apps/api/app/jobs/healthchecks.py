"""Dead man's switch — ARCHITECTURE.md §4.2, §12: il job deve segnalare attivamente
il successo; il silenzio è trattato da Healthchecks.io come guasto. Per questo
**non si pinga mai se il run non è andato bene** (nessuna chiamata qui sotto)."""

from __future__ import annotations

import httpx


async def ping_success(ping_url: str) -> None:
    if not ping_url:
        return
    async with httpx.AsyncClient() as client:
        await client.get(ping_url, timeout=10.0)


async def ping_failure(ping_url: str, message: str = "") -> None:
    if not ping_url:
        return
    async with httpx.AsyncClient() as client:
        await client.post(f"{ping_url}/fail", content=message[:10000], timeout=10.0)
