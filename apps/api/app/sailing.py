"""Dalla rotta ai checkpoint cronometrati — ARCHITECTURE.md §5.

Una traversata non si materializza: si calcola a richiesta (join + interpolazione
lineare) e si mette in cache lato chiamante. Qui vivono solo le funzioni pure.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta

from app.geo import initial_bearing_deg


@dataclass(frozen=True)
class CheckpointGeometry:
    seq: int
    name: str
    lat: float
    lon: float
    cumulative_nm: float


@dataclass(frozen=True)
class CheckpointCrossing:
    seq: int
    name: str
    lat: float
    lon: float
    cumulative_nm: float
    eta: datetime
    true_heading_deg: float | None  # None sull'ultimo checkpoint: non c'è una tratta successiva


def build_crossing_timeline(
    checkpoints: list[CheckpointGeometry],
    departure: datetime,
    duration_minutes: int,
) -> list[CheckpointCrossing]:
    """ETA(i) = partenza + durata_tipica · (cumulative_nm(i) / distanza_totale)."""
    if len(checkpoints) < 2:
        raise ValueError("una traversata richiede almeno due checkpoint")
    ordered = sorted(checkpoints, key=lambda c: c.seq)
    total_nm = ordered[-1].cumulative_nm
    if total_nm <= 0:
        raise ValueError("distanza totale della rotta deve essere positiva")
    duration = timedelta(minutes=duration_minutes)

    bearings: list[float | None] = []
    for i, cp in enumerate(ordered):
        if i == len(ordered) - 1:
            bearings.append(None)
        else:
            nxt = ordered[i + 1]
            bearings.append(initial_bearing_deg(cp.lat, cp.lon, nxt.lat, nxt.lon))

    crossings = []
    for cp, heading in zip(ordered, bearings, strict=True):
        # float(): un chiamante potrebbe passare un valore letto da una colonna
        # NUMERIC di Postgres (asyncpg -> decimal.Decimal), e timedelta non sa
        # moltiplicare per un Decimal — scoperto girando contro un database reale.
        fraction = float(cp.cumulative_nm) / float(total_nm)
        eta = departure + duration * fraction
        crossings.append(
            CheckpointCrossing(
                seq=cp.seq,
                name=cp.name,
                lat=cp.lat,
                lon=cp.lon,
                cumulative_nm=cp.cumulative_nm,
                eta=eta,
                true_heading_deg=heading,
            )
        )
    return crossings


def interpolate_series(series: list[tuple[datetime, float]], target: datetime) -> float | None:
    """Interpolazione lineare di una serie oraria al tempo `target`.

    Fuori dall'intervallo copre il bordo più vicino (nessuna estrapolazione).
    Serie vuota o con buchi attorno a `target` → None: niente di inventato.
    """
    if not series:
        return None
    ordered = sorted(series, key=lambda p: p[0])
    if target <= ordered[0][0]:
        return ordered[0][1]
    if target >= ordered[-1][0]:
        return ordered[-1][1]
    for (t0, v0), (t1, v1) in zip(ordered, ordered[1:], strict=False):
        if t0 <= target <= t1:
            if v0 is None or v1 is None:
                return None
            span = (t1 - t0).total_seconds()
            if span == 0:
                return float(v0)
            frac = (target - t0).total_seconds() / span
            return float(v0) + (float(v1) - float(v0)) * frac
    return None
