"""Combinazione pesata delle fonti e classificazione della confidenza —
ARCHITECTURE.md §2.2 (API_RESEARCH) e §7.2 (ARCHITECTURE).

Le soglie di accordo fra modelli (<0.15 / 0.15-0.30 / >0.30) sono quelle scritte nel
documento. Le soglie di orizzonte e di skill storica NON sono specificate a quel
livello di precisione nel documento (solo il fatto qualitativo: l'errore cresce con
l'orizzonte, +19...25% di scatter a 5 giorni) — qui sono rese operative con valori
scelti da chi scrive questo modulo, non misurati: regolabili senza toccare il resto
se la pratica mostrasse soglie migliori.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from statistics import fmean

CONFIDENCE_ORDER = ["bassa", "media", "alta"]

# Interpretazione operativa (non nel documento): oltre 5 giorni l'errore è noto
# peggiorare sensibilmente (+19-25% di scatter index, API_RESEARCH.md §2.1);
# oltre 7 giorni la previsione è "indicativa" per esplicita scelta di prodotto (§9).
HORIZON_MEDIA_CAP_HOURS = 120
HORIZON_BASSA_CAP_HOURS = 168

# Con il mare quasi calmo la dispersione relativa esplode senza significare nulla:
# 0,1 m vs 0,3 m è il 100% ma per chi viaggia è lo stesso mare. Il rapporto si calcola
# quindi su almeno questa altezza di riferimento.
MIN_REFERENCE_HS_M = 1.0

# Idem: 0.30 m è presa come "sensibilmente sopra" il range di RMSE misurato in Fase 0
# (0.21-0.227 m sul Mediterraneo occidentale, API_RESEARCH.md §2.1), non un valore
# dato dal documento.
SKILL_RMSE_DEGRADED_THRESHOLD_M = 0.30


@dataclass(frozen=True)
class EnsembleResult:
    mean: float
    sd: float
    minimum: float
    maximum: float
    sources_used: list[str]


def weighted_combine(values: dict[str, float], weights: dict[str, float]) -> EnsembleResult | None:
    """Media pesata, pesi rinormalizzati sulle sole fonti disponibili (§7.2).

    `values` contiene solo le fonti con quality='ok' per questo checkpoint/ora:
    il chiamante filtra prima di passarle qui.
    """
    usable = {code: v for code, v in values.items() if code in weights and v is not None}
    if not usable:
        return None

    total_weight = sum(weights[code] for code in usable)
    if total_weight <= 0:
        return None

    codes = sorted(usable)  # ordine stabile fra mean e variance
    mean = fmean([usable[c] for c in codes], weights=[weights[c] for c in codes])

    norm_weights = {code: weights[code] / total_weight for code in codes}
    variance = sum(norm_weights[code] * (usable[code] - mean) ** 2 for code in codes)
    sd = variance**0.5

    return EnsembleResult(
        mean=mean,
        sd=sd,
        minimum=min(usable.values()),
        maximum=max(usable.values()),
        sources_used=codes,
    )


def weighted_scalar(values: dict[str, float | None], weights: dict[str, float]) -> float | None:
    """Media pesata di una variabile qualsiasi sulle fonti che la forniscono."""
    usable = {c: v for c, v in values.items() if v is not None and weights.get(c, 0) > 0}
    if not usable:
        return None
    return fmean(list(usable.values()), weights=[weights[c] for c in usable])


def weighted_direction(values: dict[str, float | None], weights: dict[str, float]) -> float | None:
    """Media pesata circolare in gradi: la media aritmetica di 350° e 10° darebbe 180°."""
    usable = {c: v for c, v in values.items() if v is not None and weights.get(c, 0) > 0}
    if not usable:
        return None
    x = sum(weights[c] * math.cos(math.radians(v)) for c, v in usable.items())
    y = sum(weights[c] * math.sin(math.radians(v)) for c, v in usable.items())
    if abs(x) < 1e-9 and abs(y) < 1e-9:
        return None  # direzioni opposte che si annullano: nessuna direzione credibile
    return math.degrees(math.atan2(y, x)) % 360


def _downgrade(confidence: str) -> str:
    idx = CONFIDENCE_ORDER.index(confidence)
    return CONFIDENCE_ORDER[max(0, idx - 1)]


def classify_confidence(
    mean: float,
    sd: float,
    source_count: int,
    horizon_hours: float,
    skill_rmse: float | None = None,
) -> tuple[str, str]:
    """Ritorna (confidence, motivo in italiano — mostrato all'utente, non solo loggato)."""
    agreement_ratio = sd / max(mean, MIN_REFERENCE_HS_M)
    if agreement_ratio < 0.15:
        confidence = "alta"
    elif agreement_ratio <= 0.30:
        confidence = "media"
    else:
        confidence = "bassa"
    spread = f"{sd:.1f}".replace(".", ",")  # testo mostrato in italiano
    reasons = [f"i modelli differiscono di circa {spread} m sull'altezza d'onda"]

    if source_count <= 1:
        if confidence == "alta":
            confidence = "media"
        reasons.append("una sola fonte disponibile")

    if horizon_hours > HORIZON_BASSA_CAP_HOURS:
        confidence = "bassa"
        reasons.append(f"orizzonte di previsione oltre {HORIZON_BASSA_CAP_HOURS} ore")
    elif horizon_hours > HORIZON_MEDIA_CAP_HOURS and confidence == "alta":
        confidence = "media"
        reasons.append(f"orizzonte di previsione oltre {HORIZON_MEDIA_CAP_HOURS} ore")

    if skill_rmse is not None and skill_rmse > SKILL_RMSE_DEGRADED_THRESHOLD_M:
        confidence = _downgrade(confidence)
        reasons.append(f"errore storico su questo corridoio sopra la norma ({skill_rmse:.2f} m)")

    return confidence, "; ".join(reasons)
