"""Pure crossing evaluation: from checkpoint rows and ensemble series to per-leg verdicts.

Kept free of I/O so the same code serves /traversata (one departure) and /partenze
(many departures) and can be unit-tested without a database.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from app.comfort import (
    comfort_label,
    comfort_level,
    douglas_grade,
    douglas_label,
    effective_wave_height,
    relative_angle,
)
from app.sailing import CheckpointGeometry, build_crossing_timeline

KMH_PER_KNOT = 1.852

# A forecast row further than this from the ETA is not evidence about that ETA:
# interpolate_series() clamps to the nearest edge, which would silently show the last
# available hour for departures beyond the forecast horizon.
MAX_EDGE_GAP = timedelta(hours=1)

CONFIDENCE_RANK = {"bassa": 0, "media": 1, "alta": 2}

# Ensemble columns that are interpolated linearly at the ETA of each checkpoint.
_INTERPOLATED = (
    "wave_height",
    "wave_height_min",
    "wave_height_max",
    "wave_peak_period",
    "wave_direction",
    "swell_wave_height",
    "wind_speed_10m",
    "wind_gusts_10m",
    "wind_direction_10m",
    "sea_surface_temperature",
)


@dataclass(frozen=True)
class OrientedCheckpoint:
    seq: int
    name: str
    lat: float
    lon: float
    cumulative_nm: float
    is_approximate: bool
    source_id: int  # checkpoint.id, the key of the ensemble series


def orient_checkpoints(
    rows: Sequence[Mapping[str, Any]], direction: str
) -> list[OrientedCheckpoint]:
    """Checkpoints in the order the ship sails them.

    A corridor is stored once, origin to destination. The reverse route reuses it, so its
    checkpoints must be walked backwards with distance measured from the other end —
    otherwise ETAs, headings (and therefore the comfort verdict) describe the wrong way.
    """
    ordered = sorted(rows, key=lambda r: r["seq"])
    if not ordered:
        return []
    total = float(ordered[-1]["cumulative_nm"])
    if direction == "reverse":
        ordered = list(reversed(ordered))
        distances = [total - float(r["cumulative_nm"]) for r in ordered]
    else:
        distances = [float(r["cumulative_nm"]) for r in ordered]
    return [
        OrientedCheckpoint(
            seq=i,
            name=r["name"],
            lat=float(r["lat"]),
            lon=float(r["lon"]),
            cumulative_nm=round(d, 1),
            is_approximate=bool(r.get("is_approximate", False)),
            source_id=r["id"],
        )
        for i, (r, d) in enumerate(zip(ordered, distances, strict=True))
    ]


def _interp(rows: Sequence[Mapping[str, Any]], field: str, eta: datetime) -> float | None:
    if not rows:
        return None
    # Same hourly coverage and direction convention as the public website.
    left = right = None
    for row in rows:
        if row["valid_time"] <= eta:
            left = row
        if row["valid_time"] >= eta:
            right = row
            break
    if left is None or right is None or left is right:
        edge = left or right
        if edge is None or abs(edge["valid_time"] - eta) > MAX_EDGE_GAP:
            return None
        return float(edge[field]) if edge.get(field) is not None else None
    span = right["valid_time"] - left["valid_time"]
    if span > MAX_EDGE_GAP or left.get(field) is None or right.get(field) is None:
        return None
    a, b = float(left[field]), float(right[field])
    fraction = (eta - left["valid_time"]) / span
    if field in {"wave_direction", "wind_direction_10m"}:
        return (a + ((b - a + 180) % 360 - 180) * fraction) % 360
    return a + (b - a) * fraction


def _nearest(rows: Sequence[Mapping[str, Any]], eta: datetime) -> Mapping[str, Any] | None:
    if not rows:
        return None
    best = min(rows, key=lambda r: abs((r["valid_time"] - eta).total_seconds()))
    if abs(best["valid_time"] - eta) > MAX_EDGE_GAP:
        return None
    return best


def evaluate_crossing(
    checkpoints: Sequence[OrientedCheckpoint],
    series_by_checkpoint: Mapping[int, Sequence[Mapping[str, Any]]],
    departure: datetime,
    duration_min: int,
) -> dict[str, Any]:
    """Per-checkpoint conditions at ETA, the worst leg and the overall confidence.

    `series_by_checkpoint` maps checkpoint.id to ensemble rows sorted by valid_time.
    """
    geometries = [
        CheckpointGeometry(c.seq, c.name, c.lat, c.lon, c.cumulative_nm) for c in checkpoints
    ]
    timeline = build_crossing_timeline(geometries, departure, duration_min)
    by_seq = {c.seq: c for c in checkpoints}

    legs: list[dict[str, Any]] = []
    worst: dict[str, Any] | None = None
    highest = -1.0
    lowest_confidence: tuple[str, str] | None = None

    for crossing in timeline:
        cp = by_seq[crossing.seq]
        rows = series_by_checkpoint.get(cp.source_id, [])
        values = {field: _interp(rows, field, crossing.eta) for field in _INTERPOLATED}

        heading = crossing.true_heading_deg
        if heading is None:
            heading = timeline[-2].true_heading_deg
        leg: dict[str, Any] = {
            "seq": crossing.seq,
            "name": crossing.name,
            "lat": cp.lat,
            "lon": cp.lon,
            "is_approximate": cp.is_approximate,
            "cumulative_nm": crossing.cumulative_nm,
            "eta": crossing.eta.isoformat(),
            "true_heading_deg": heading,
            "wave_height": values["wave_height"],
            "wave_height_min": values["wave_height_min"],
            "wave_height_max": values["wave_height_max"],
            "wave_peak_period": values["wave_peak_period"],
            "wave_direction": values["wave_direction"],
            "swell_wave_height": values["swell_wave_height"],
            "wind_speed_kn": _to_knots(values["wind_speed_10m"]),
            "wind_gusts_kn": _to_knots(values["wind_gusts_10m"]),
            "wind_direction": values["wind_direction_10m"],
            "sea_surface_temperature": values["sea_surface_temperature"],
        }

        hs = values["wave_height"]
        if hs is not None:
            grade = douglas_grade(max(hs, 0.0))
            leg["douglas_grade"] = grade
            leg["douglas_label"] = douglas_label(grade)

        nearest = _nearest(rows, crossing.eta)
        if nearest is not None:
            leg["confidence"] = nearest["confidence"]
            leg["confidence_reason"] = nearest["confidence_reason"]
            rank = CONFIDENCE_RANK.get(nearest["confidence"], 0)
            if lowest_confidence is None or rank < CONFIDENCE_RANK[lowest_confidence[0]]:
                lowest_confidence = (nearest["confidence"], nearest["confidence_reason"])

        tp = values["wave_peak_period"]
        wave_dir = values["wave_direction"]
        if (
            hs is not None
            and tp is not None
            and tp > 0
            and wave_dir is not None
            and heading is not None
        ):
            theta = relative_angle(wave_dir, heading)
            hs_eff = effective_wave_height(max(hs, 0.0), tp, theta)
            level = comfort_level(hs_eff)
            leg["comfort_level"] = level
            leg["comfort_label"] = comfort_label(level)
            leg["hs_eff"] = round(hs_eff, 2)
            if hs_eff > highest:
                highest = hs_eff
                worst = leg
        legs.append(leg)

    complete = all("comfort_level" in leg for leg in legs)
    return {
        "legs": legs,
        "worst_leg": worst,
        # At arrival we use the incoming leg, as on the public web page.
        "complete": complete,
        "confidence": lowest_confidence[0] if lowest_confidence else None,
        "confidence_reason": lowest_confidence[1] if lowest_confidence else None,
    }


def _to_knots(kmh: float | None) -> float | None:
    # Open-Meteo Forecast serves wind in km/h by default; the site speaks knots.
    return None if kmh is None else round(kmh / KMH_PER_KNOT, 1)
