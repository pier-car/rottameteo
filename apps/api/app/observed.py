"""Partenze e arrivi reali dei traghetti, ricavati dalle tracce AIS: logica pura, senza rete.

Una nave è "in porto" quando è entro `PORT_RADIUS_NM` dal porto e quasi ferma. Una traversata
va dall'ultimo punto in porto alla partenza al primo punto in porto all'arrivo: con tracce a un
punto ogni 5 minuti, partenza e arrivo sono giusti entro qualche minuto.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import datetime

PORT_RADIUS_NM = 2.5
STOPPED_KN = 2.0
MIN_CROSSING_MIN = 150
MAX_CROSSING_MIN = 36 * 60


@dataclass(frozen=True)
class Port:
    name: str
    lat: float
    lon: float


@dataclass(frozen=True)
class TrackPoint:
    time: datetime
    lat: float
    lon: float
    sog: float | None


@dataclass(frozen=True)
class Crossing:
    origin: Port
    destination: Port
    departed_at: datetime
    arrived_at: datetime

    @property
    def duration_min(self) -> int:
        return round((self.arrived_at - self.departed_at).total_seconds() / 60)


def distance_nm(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    lat0 = math.radians((lat1 + lat2) / 2)
    return math.hypot((lat2 - lat1) * 60, (lon2 - lon1) * 60 * math.cos(lat0))


def _in_port(p: TrackPoint, port: Port) -> bool:
    near = distance_nm(p.lat, p.lon, port.lat, port.lon) <= PORT_RADIUS_NM
    return near and (p.sog is None or p.sog < STOPPED_KN)


def _visits(track: list[TrackPoint], port: Port) -> list[tuple[int, int]]:
    """Intervalli [primo, ultimo] di indici in cui la nave è ferma in quel porto."""
    out: list[tuple[int, int]] = []
    start: int | None = None
    for i, p in enumerate(track):
        inside = _in_port(p, port)
        if inside and start is None:
            start = i
        elif not inside and start is not None:
            out.append((start, i - 1))
            start = None
    if start is not None:
        out.append((start, len(track) - 1))
    return out


def crossings(track: list[TrackPoint], a: Port, b: Port) -> list[Crossing]:
    """Le traversate complete fra `a` e `b`, nei due versi, in ordine di tempo."""
    stops = sorted(
        [(*v, a) for v in _visits(track, a)] + [(*v, b) for v in _visits(track, b)],
        key=lambda s: s[0],
    )
    out: list[Crossing] = []
    for (_, last_here, here), (first_there, _, there) in zip(stops, stops[1:], strict=False):
        if here is there or first_there <= last_here:
            continue
        dep, arr = track[last_here].time, track[first_there].time
        minutes = (arr - dep).total_seconds() / 60
        if not MIN_CROSSING_MIN <= minutes <= MAX_CROSSING_MIN:
            continue
        out.append(Crossing(origin=here, destination=there, departed_at=dep, arrived_at=arr))
    return out
