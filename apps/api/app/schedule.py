"""Orari di linea delle compagnie: corse ricorrenti lette da app/data/orari.json.

Nessun orario è inventato: il file contiene solo ciò che è stato copiato dalle tabelle
pubblicate dalle compagnie. Se per una rotta non ci sono corse, l'API restituisce una
lista vuota e il sito lo dichiara, senza fingere un orario.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo

ROME = ZoneInfo("Europe/Rome")
DATA_FILE = Path(__file__).parent / "data" / "orari.json"


@dataclass(frozen=True)
class Service:
    route: str
    company: str
    ship: str | None
    days: tuple[int, ...]
    departure: time
    duration_min: int | None
    valid_from: date | None
    valid_to: date | None
    source: str | None


def _date(v: str | None) -> date | None:
    return date.fromisoformat(v) if v else None


@lru_cache
def load_services(path: Path = DATA_FILE) -> tuple[Service, ...]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    out = []
    for c in raw.get("corse", []):
        out.append(
            Service(
                route=c["rotta"],
                company=c["compagnia"],
                ship=c.get("nave"),
                days=tuple(c.get("giorni", range(7))),
                departure=time.fromisoformat(c["partenza"]),
                duration_min=c.get("durata_min"),
                valid_from=_date(c.get("valido_dal")),
                valid_to=_date(c.get("valido_al")),
                source=c.get("fonte"),
            )
        )
    return tuple(out)


def upcoming_sailings(
    services: tuple[Service, ...], route: str, now: datetime, days: int
) -> list[tuple[Service, datetime]]:
    """Partenze (UTC) delle corse della rotta tra ora e `days` giorni, in ordine."""
    now_local = now.astimezone(ROME)
    end = now + timedelta(days=days)
    found: list[tuple[Service, datetime]] = []
    for offset in range(days + 2):
        day = (now_local + timedelta(days=offset)).date()
        for s in services:
            if s.route != route or day.weekday() not in s.days:
                continue
            if (s.valid_from and day < s.valid_from) or (s.valid_to and day > s.valid_to):
                continue
            dep = datetime.combine(day, s.departure, tzinfo=ROME).astimezone(UTC)
            if now <= dep <= end:
                found.append((s, dep))
    found.sort(key=lambda p: p[1])
    return found
