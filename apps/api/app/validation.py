"""Livello 2 — plausibilità fisica di ogni valore, a ogni refresh (ARCHITECTURE.md §7.1).

Ogni regola ritorna l'azione da registrare in `data_anomaly`: `rejected` esclude il
valore dall'ensemble, `flagged` lo tiene ma lo segnala, `accepted` nessun problema.
La tolleranza del 5% sulle identità swell/wind-wave non è pigrizia: le componenti
sono calcolate con arrotondamenti diversi e un'uguaglianza esatta produrrebbe falsi
positivi continui (nota originale in ARCHITECTURE.md §7.1).
"""

from __future__ import annotations

from dataclasses import dataclass

Action = str  # "accepted" | "flagged" | "rejected"


@dataclass(frozen=True)
class AnomalyFinding:
    rule: str
    severity: str  # "info" | "warning" | "error"
    action: Action
    observed: dict
    expected: dict


def check_range_wave_height(hs: float | None) -> AnomalyFinding | None:
    if hs is None:
        return None
    if not (0 <= hs <= 15):
        return AnomalyFinding(
            "range_wave_height", "error", "rejected", {"wave_height": hs}, {"min": 0, "max": 15}
        )
    return None


def check_range_period(period: float | None, field: str = "wave_period") -> AnomalyFinding | None:
    if period is None:
        return None
    if not (1 <= period <= 25):
        return AnomalyFinding(
            f"range_{field}", "error", "rejected", {field: period}, {"min": 1, "max": 25}
        )
    return None


def check_range_sst(sst: float | None) -> AnomalyFinding | None:
    if sst is None:
        return None
    if not (5 <= sst <= 32):
        return AnomalyFinding(
            "range_sst",
            "warning",
            "flagged",
            {"sea_surface_temperature": sst},
            {"min": 5, "max": 32},
        )
    return None


def check_range_direction(direction: float | None, field: str) -> AnomalyFinding | None:
    if direction is None:
        return None
    if not (0 <= direction <= 360):
        return AnomalyFinding(
            f"range_{field}", "error", "rejected", {field: direction}, {"min": 0, "max": 360}
        )
    return None


def check_component_not_exceeding_total(
    component: float | None, total: float | None, rule: str, tolerance: float = 1.05
) -> AnomalyFinding | None:
    """swell_gt_total / windwave_gt_total: è un'identità fisica, tolleranza 5%."""
    if component is None or total is None:
        return None
    if component > total * tolerance:
        return AnomalyFinding(
            rule, "warning", "flagged", {"component": component}, {"max": total * tolerance}
        )
    return None


def check_hourly_jump(previous_hs: float | None, current_hs: float | None) -> AnomalyFinding | None:
    """jump_1h: mai scartato in silenzio, solo segnalato."""
    if previous_hs is None or current_hs is None:
        return None
    if abs(current_hs - previous_hs) > 1.5:
        return AnomalyFinding(
            "jump_1h",
            "warning",
            "flagged",
            {"delta": current_hs - previous_hs},
            {"max_abs_delta": 1.5},
        )
    return None


def check_all_null(series: list[float | None]) -> AnomalyFinding | None:
    if series and all(v is None for v in series):
        return AnomalyFinding("all_null", "error", "rejected", {}, {})
    return None


def worst_action(findings: list[AnomalyFinding | None]) -> Action:
    """`rejected` prevale su `flagged`, che prevale su `accepted`."""
    actions = {f.action for f in findings if f is not None}
    if "rejected" in actions:
        return "rejected"
    if "flagged" in actions:
        return "flagged"
    return "accepted"
