"""Registra le partenze e gli arrivi reali dei traghetti delle rotte pubblicate, dalle tracce
AIS di Open Waters (https://openwaters.io/ais/). Gira dopo il refresh delle previsioni.

Uso: python scripts/observe_sailings.py [--dry-run]

Guarda le navi passeggeri ferme in uno dei due porti, ne scarica la traccia delle ultime 48 ore
e salva ogni traversata completa (ora di partenza e di arrivo, nave). Si salvano solo questi
orari, non le posizioni. Con --dry-run stampa e non scrive nel database.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import sys
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.observed import Port, TrackPoint, crossings  # noqa: E402

BASE = os.environ.get("AIS_BASE_URL", "https://ais.openwaters.io")
TOKEN = os.environ.get("OPENWATERS_AIS_TOKEN")
HOURS = 48
MAX_SHIPS = 30

PORTO_TORRES = Port("Porto Torres", 40.8398, 8.4034)
GENOVA = Port("Genova", 44.4068, 8.9080)

# Rotte pubblicate: (porto di partenza, porto di arrivo) → slug della pagina.
ROUTES = {
    (PORTO_TORRES.name, GENOVA.name): "porto-torres-genova",
    (GENOVA.name, PORTO_TORRES.name): "genova-porto-torres",
}

SCHEMA = """
CREATE TABLE IF NOT EXISTS observed_sailing (
  id           SERIAL PRIMARY KEY,
  route_slug   TEXT NOT NULL,
  mmsi         INTEGER NOT NULL,
  ship_name    TEXT,
  departed_at  TIMESTAMPTZ NOT NULL,
  arrived_at   TIMESTAMPTZ NOT NULL,
  duration_min INTEGER NOT NULL,
  observed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS observed_sailing_route_dep
  ON observed_sailing (route_slug, departed_at DESC);
"""


def get(client: httpx.Client, path: str, **params: str) -> dict:
    last: Exception | None = None
    for attempt in range(3):
        try:
            r = client.get(f"{BASE}{path}", params=params, timeout=60)
            r.raise_for_status()
            return r.json()
        except Exception as error:  # rete o 429: si riprova con calma
            last = error
            time.sleep(2 + attempt * 3)
    raise RuntimeError(f"{path}: {last}")


def ships_near(client: httpx.Client, port: Port) -> dict[int, str]:
    r = 0.12
    data = get(
        client,
        "/v1/vessels",
        bbox=f"{port.lat - r:.4f},{port.lon - r:.4f},{port.lat + r:.4f},{port.lon + r:.4f}",
        type="60-69",
        max_age=f"{HOURS}h",
        max_age_moving=f"{HOURS}h",
    )
    out = {}
    for f in data.get("features", []):
        p = f["properties"]
        if p.get("kind", "vessel") == "vessel":
            out[int(p["mmsi"])] = (p.get("name") or "").strip()
    return out


def load_track(client: httpx.Client, mmsi: int, now: datetime) -> list[TrackPoint]:
    frm = (now - timedelta(hours=HOURS)).strftime("%Y-%m-%dT%H:%M:%SZ")
    t = get(client, f"/v1/vessels/{mmsi}/track", **{"from": frm, "interval": "5m", "limit": "1000"})
    g = t.get("geometry")
    if not g or g.get("type") != "LineString":
        return []
    p = t["properties"]
    sog = p.get("sog") or [None] * len(g["coordinates"])
    return [
        TrackPoint(datetime.fromisoformat(ts.replace("Z", "+00:00")), lat, lon, s)
        for (lon, lat), ts, s in zip(g["coordinates"], p["times"], sog, strict=True)
    ]


def observe(now: datetime) -> list[dict]:
    headers = {"User-Agent": "bollettino-di-rotta/1", "Accept": "application/geo+json"}
    if TOKEN:
        headers["Authorization"] = f"Bearer {TOKEN}"
    rows = []
    with httpx.Client(headers=headers) as client:
        names = {**ships_near(client, PORTO_TORRES), **ships_near(client, GENOVA)}
        print(f"navi passeggeri nei due porti: {len(names)}")
        for mmsi in list(names)[:MAX_SHIPS]:
            time.sleep(0.5)
            try:
                track = load_track(client, mmsi, now)
            except RuntimeError as error:
                print(f"  {names[mmsi] or mmsi}: traccia non disponibile ({error})")
                continue
            for c in crossings(track, PORTO_TORRES, GENOVA):
                slug = ROUTES[(c.origin.name, c.destination.name)]
                rows.append(
                    {
                        "route_slug": slug,
                        "mmsi": mmsi,
                        "ship_name": names[mmsi] or None,
                        "departed_at": c.departed_at,
                        "arrived_at": c.arrived_at,
                        "duration_min": c.duration_min,
                    }
                )
    return rows


async def save(rows: list[dict]) -> None:
    import asyncpg

    url = re.sub(r"^postgresql\+asyncpg://", "postgresql://", os.environ["DATABASE_URL"])
    conn = await asyncpg.connect(url)
    try:
        await conn.execute(SCHEMA)
        async with conn.transaction():
            for r in rows:
                # La stessa traversata vista in un giro precedente: si tiene la misura nuova.
                await conn.execute(
                    """DELETE FROM observed_sailing WHERE route_slug = $1 AND mmsi = $2
                       AND abs(extract(epoch FROM departed_at - $3)) < 3 * 3600""",
                    r["route_slug"],
                    r["mmsi"],
                    r["departed_at"],
                )
                await conn.execute(
                    """INSERT INTO observed_sailing
                       (route_slug, mmsi, ship_name, departed_at, arrived_at, duration_min)
                       VALUES ($1, $2, $3, $4, $5, $6)""",
                    r["route_slug"],
                    r["mmsi"],
                    r["ship_name"],
                    r["departed_at"],
                    r["arrived_at"],
                    r["duration_min"],
                )
    finally:
        await conn.close()


def main() -> None:
    dry = "--dry-run" in sys.argv
    rows = observe(datetime.now(UTC))
    for r in rows:
        print(
            "RESULT "
            + json.dumps(
                {
                    **r,
                    "departed_at": r["departed_at"].isoformat(),
                    "arrived_at": r["arrived_at"].isoformat(),
                },
                ensure_ascii=False,
            )
        )
    print(f"traversate complete: {len(rows)}")
    if not dry and rows:
        asyncio.run(save(rows))
        print("salvate")


if __name__ == "__main__":
    main()
