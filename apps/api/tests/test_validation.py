from app.validation import (
    check_all_null,
    check_component_not_exceeding_total,
    check_hourly_jump,
    check_range_direction,
    check_range_period,
    check_range_sst,
    check_range_wave_height,
    worst_action,
)


def test_range_wave_height_accepts_plausible_value():
    assert check_range_wave_height(2.3) is None


def test_range_wave_height_rejects_above_15m():
    finding = check_range_wave_height(20.0)
    assert finding is not None
    assert finding.action == "rejected"


def test_range_wave_height_none_is_not_a_finding():
    assert check_range_wave_height(None) is None


def test_range_period_rejects_outside_1_25s():
    assert check_range_period(0.5) is not None
    assert check_range_period(30) is not None
    assert check_range_period(7) is None


def test_range_sst_flags_not_rejects():
    """La SST fuori range è sospetta ma non impossibile come un'onda di 50 m: flagged."""
    finding = check_range_sst(2.0)
    assert finding is not None
    assert finding.action == "flagged"


def test_range_direction_rejects_outside_0_360():
    assert check_range_direction(400, "wave_direction") is not None
    assert check_range_direction(180, "wave_direction") is None


def test_swell_within_tolerance_of_total_is_accepted():
    # swell leggermente sopra Hs per arrotondamento: entro il 5% è accettato.
    assert check_component_not_exceeding_total(2.08, 2.0, "swell_gt_total") is None


def test_swell_clearly_above_total_is_flagged():
    finding = check_component_not_exceeding_total(3.0, 2.0, "swell_gt_total")
    assert finding is not None
    assert finding.action == "flagged"


def test_hourly_jump_within_1_5m_is_accepted():
    assert check_hourly_jump(1.0, 2.0) is None


def test_hourly_jump_above_1_5m_is_flagged_never_rejected():
    """Un salto sospetto si segnala, non si scarta in silenzio (ARCHITECTURE.md §7.1)."""
    finding = check_hourly_jump(1.0, 3.0)
    assert finding is not None
    assert finding.action == "flagged"


def test_all_null_series_is_rejected():
    finding = check_all_null([None, None, None])
    assert finding is not None
    assert finding.action == "rejected"


def test_all_null_empty_series_is_not_a_finding():
    assert check_all_null([]) is None


def test_worst_action_rejected_beats_flagged_beats_accepted():
    accepted = check_range_wave_height(2.0)
    flagged = check_hourly_jump(1.0, 3.0)
    rejected = check_all_null([None, None])
    assert worst_action([accepted, flagged, rejected]) == "rejected"
    assert worst_action([accepted, flagged]) == "flagged"
    assert worst_action([accepted, None]) == "accepted"
    assert worst_action([]) == "accepted"
