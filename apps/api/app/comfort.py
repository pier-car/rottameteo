"""Scala Douglas e indice di navigabilità v1 — ARCHITECTURE.md §6.

L'indice è un'euristica non validata su dati di malessere reale: per questo è
versionato (COMFORT_INDEX_VERSION) e i valori grezzi (Hs, periodo, angolo) devono
restare visibili accanto al verdetto in ogni risposta dell'API, non solo il livello.

Confermato con l'utente il 2026-12-02: mare al traverso, Hs=2 m, periodo corto resta
"Impegnativa" (livello 4) — le soglie sotto non sono state cambiate rispetto alla
proposta originale.
"""

from __future__ import annotations

COMFORT_INDEX_VERSION = 1

# (limite_superiore_incluso, grado, denominazione) — limite_superiore=None per l'ultimo grado.
_DOUGLAS_SCALE: list[tuple[float | None, int, str]] = [
    (0.0, 0, "Calmo"),
    (0.10, 1, "Quasi calmo"),
    (0.50, 2, "Poco mosso"),
    (1.25, 3, "Mosso"),
    (2.50, 4, "Molto mosso"),
    (4.00, 5, "Agitato"),
    (6.00, 6, "Molto agitato"),
    (9.00, 7, "Grosso"),
    (14.00, 8, "Molto grosso"),
    (None, 9, "Tempestoso"),
]

# (limite_superiore_incluso, livello, etichetta) — confermate dall'utente, non cambiare
# senza una nuova conferma: sono il verdetto che l'utente legge.
_COMFORT_LEVELS: list[tuple[float | None, int, str]] = [
    (0.50, 1, "Tranquilla"),
    (1.25, 2, "Buona"),
    (2.00, 3, "Movimentata"),
    (3.00, 4, "Impegnativa"),
    (None, 5, "Da evitare"),
]


def douglas_grade(hs_m: float) -> int:
    """Grado della scala Douglas per un'altezza d'onda significativa in metri."""
    if hs_m < 0:
        raise ValueError("wave_height negativa")
    for upper, grade, _label in _DOUGLAS_SCALE:
        if upper is None or hs_m <= upper:
            return grade
    raise AssertionError("unreachable")  # pragma: no cover


def douglas_label(grade: int) -> str:
    for _upper, g, label in _DOUGLAS_SCALE:
        if g == grade:
            return label
    raise ValueError(f"grado Douglas sconosciuto: {grade}")


def angle_factor(theta_deg: float) -> float:
    """θ = differenza fra direzione d'onda e rotta vera, normalizzata 0-180°.

    60-120° = al traverso (rollio, il peggio); <30° = di prua (beccheggio);
    >150° = in poppa (il più mite).
    """
    theta = abs(theta_deg)
    if theta < 0 or theta > 180:
        raise ValueError("theta_deg deve essere normalizzato a 0-180")
    if theta < 30:
        return 0.75
    if theta <= 60:
        return 0.85
    if theta <= 120:
        return 1.00
    if theta <= 150:
        return 0.85
    return 0.70


def steepness_factor(hs_m: float, tp_s: float) -> float:
    """f_ripidezza = clamp(0.85 + 12·ripidezza, 0.85, 1.25), ripidezza = Hs/(1.56·Tp²)."""
    if tp_s <= 0:
        raise ValueError("wave_peak_period deve essere positivo")
    steepness = hs_m / (1.56 * tp_s**2)
    return min(max(0.85 + 12 * steepness, 0.85), 1.25)


def relative_angle(wave_direction_deg: float, true_heading_deg: float) -> float:
    """Differenza angolare onda/rotta normalizzata a 0-180°."""
    diff = abs(wave_direction_deg % 360 - true_heading_deg % 360)
    return min(diff, 360 - diff)


def effective_wave_height(hs_m: float, tp_s: float, theta_deg: float) -> float:
    """Hs_eff = Hs · f_angolo · f_ripidezza."""
    return hs_m * angle_factor(theta_deg) * steepness_factor(hs_m, tp_s)


def comfort_level(hs_eff_m: float) -> int:
    if hs_eff_m < 0:
        raise ValueError("Hs_eff negativa")
    for upper, level, _label in _COMFORT_LEVELS:
        if upper is None or hs_eff_m <= upper:
            return level
    raise AssertionError("unreachable")  # pragma: no cover


def comfort_label(level: int) -> str:
    for _upper, lv, label in _COMFORT_LEVELS:
        if lv == level:
            return label
    raise ValueError(f"livello di comfort sconosciuto: {level}")
