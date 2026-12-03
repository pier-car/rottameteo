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

from dataclasses import dataclass
from statistics import fmean

CONFIDENCE_ORDER = ["bassa", "media", "alta"]

# Interpretazione operativa (non nel documento): oltre 5 giorni l'errore è noto
# peggiorare sensibilmente (+19-25% di scatter index, API_RESEARCH.md §2.1);
# oltre 7 giorni la previsione è "indicativa" per esplicita scelta di prodotto (§9).
HORIZON_MEDIA_CAP_HOURS = 120
HORIZON_BASSA_CAP_HOURS = 168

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
    agreement_ratio = sd / mean if mean else 0.0
    if agreement_ratio < 0.15:
        confidence = "alta"
    elif agreement_ratio <= 0.30:
        confidence = "media"
    else:
        confidence = "bassa"
    reasons = [f"accordo fra modelli: dispersione {agreement_ratio:.0%} della media"]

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
