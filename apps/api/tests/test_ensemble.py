import pytest

from app.ensemble import classify_confidence, weighted_combine

DEFAULT_WEIGHTS = {"cmems_medwav": 0.50, "om_ecmwf_wam": 0.30, "om_mfwam": 0.20}


def test_weighted_combine_matches_hand_computed_mean():
    values = {"cmems_medwav": 1.0, "om_ecmwf_wam": 2.0, "om_mfwam": 1.5}
    result = weighted_combine(values, DEFAULT_WEIGHTS)
    assert result is not None
    expected = 1.0 * 0.50 + 2.0 * 0.30 + 1.5 * 0.20
    assert result.mean == pytest.approx(expected)
    assert result.minimum == 1.0
    assert result.maximum == 2.0
    assert result.sources_used == ["cmems_medwav", "om_ecmwf_wam", "om_mfwam"]


def test_weighted_combine_renormalizes_when_a_source_is_missing():
    """Se una fonte manca, i pesi delle superstiti si rinormalizzano (§7.2)."""
    values = {"cmems_medwav": 1.0, "om_ecmwf_wam": 2.0}  # om_mfwam assente
    result = weighted_combine(values, DEFAULT_WEIGHTS)
    assert result is not None
    expected = (1.0 * 0.50 + 2.0 * 0.30) / (0.50 + 0.30)
    assert result.mean == pytest.approx(expected)
    assert result.sources_used == ["cmems_medwav", "om_ecmwf_wam"]


def test_weighted_combine_zero_agreement_has_zero_sd():
    result = weighted_combine({"cmems_medwav": 1.5}, DEFAULT_WEIGHTS)
    assert result is not None
    assert result.sd == 0.0


def test_weighted_combine_none_values_are_excluded():
    values = {"cmems_medwav": 1.0, "om_ecmwf_wam": None, "om_mfwam": 1.2}
    result = weighted_combine(values, DEFAULT_WEIGHTS)
    assert result is not None
    assert "om_ecmwf_wam" not in result.sources_used


def test_weighted_combine_no_usable_values_returns_none():
    assert weighted_combine({}, DEFAULT_WEIGHTS) is None
    assert weighted_combine({"unknown_source": 1.0}, DEFAULT_WEIGHTS) is None


def test_confidence_high_agreement_many_sources_short_horizon():
    confidence, reason = classify_confidence(
        mean=1.0, sd=0.05, source_count=3, horizon_hours=24
    )
    assert confidence == "alta"
    assert "accordo" in reason


def test_confidence_single_source_never_alta():
    confidence, _ = classify_confidence(mean=1.0, sd=0.0, source_count=1, horizon_hours=24)
    assert confidence == "media"


def test_confidence_degrades_with_disagreement():
    confidence, _ = classify_confidence(mean=1.0, sd=0.5, source_count=3, horizon_hours=24)
    assert confidence == "bassa"


def test_confidence_degrades_beyond_168h_regardless_of_agreement():
    confidence, reason = classify_confidence(
        mean=1.0, sd=0.01, source_count=3, horizon_hours=200
    )
    assert confidence == "bassa"
    assert "orizzonte" in reason


def test_confidence_caps_at_media_beyond_120h():
    confidence, _ = classify_confidence(mean=1.0, sd=0.01, source_count=3, horizon_hours=130)
    assert confidence == "media"


def test_confidence_downgraded_by_poor_historical_skill():
    baseline, _ = classify_confidence(mean=1.0, sd=0.05, source_count=3, horizon_hours=24)
    degraded, reason = classify_confidence(
        mean=1.0, sd=0.05, source_count=3, horizon_hours=24, skill_rmse=0.45
    )
    assert baseline == "alta"
    assert degraded == "media"
    assert "storico" in reason
