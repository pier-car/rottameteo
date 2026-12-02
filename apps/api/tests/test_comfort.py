from hypothesis import given
from hypothesis import strategies as st

from app.comfort import (
    angle_factor,
    comfort_label,
    comfort_level,
    douglas_grade,
    douglas_label,
    effective_wave_height,
    relative_angle,
    steepness_factor,
)

# Confini esatti della scala Douglas, API_RESEARCH.md §2.3.
DOUGLAS_BOUNDARIES = [0.0, 0.10, 0.50, 1.25, 2.50, 4.00, 6.00, 9.00, 14.00]


def test_douglas_boundaries_coverage():
    expected = [0, 1, 2, 3, 4, 5, 6, 7, 8]
    for hs, grade in zip(DOUGLAS_BOUNDARIES, expected, strict=True):
        assert douglas_grade(hs) == grade
    assert douglas_grade(14.01) == 9
    assert douglas_grade(50.0) == 9


def test_douglas_label_roundtrip():
    for grade in range(10):
        label = douglas_label(grade)
        assert isinstance(label, str) and label


@given(st.floats(min_value=0, max_value=100, allow_nan=False))
def test_douglas_grade_monotonic(hs):
    grade = douglas_grade(hs)
    grade_plus = douglas_grade(hs + 0.001)
    assert grade_plus >= grade


@given(st.floats(min_value=0, max_value=5, allow_nan=False))
def test_comfort_level_monotonic(hs_eff):
    level = comfort_level(hs_eff)
    level_plus = comfort_level(hs_eff + 0.001)
    assert level_plus >= level


def test_comfort_level_boundaries():
    # Confermate dall'utente il 2026-12-02: soglie invariate rispetto alla proposta.
    assert comfort_level(0.50) == 1
    assert comfort_level(0.51) == 2
    assert comfort_level(1.25) == 2
    assert comfort_level(1.26) == 3
    assert comfort_level(2.00) == 3
    assert comfort_level(2.01) == 4
    assert comfort_level(3.00) == 4
    assert comfort_level(3.01) == 5


def test_comfort_label_roundtrip():
    for level in range(1, 6):
        assert isinstance(comfort_label(level), str)


def test_angle_factor_traverso_is_worst():
    assert angle_factor(90) == 1.00
    assert angle_factor(0) < angle_factor(90)
    assert angle_factor(180) < angle_factor(90)


def test_relative_angle_normalizes_to_0_180():
    assert relative_angle(10, 350) == 20
    assert relative_angle(0, 180) == 180
    assert relative_angle(90, 90) == 0


def test_reference_case_mare_corto_al_traverso_e_impegnativa():
    """Caso di riferimento ARCHITECTURE.md §6, confermato dall'utente il 2026-12-02:
    mare corto al traverso, Hs=2m, Tp=7s, theta=100° -> livello 4 "Impegnativa"."""
    hs_eff = effective_wave_height(hs_m=2.0, tp_s=7, theta_deg=100)
    assert round(hs_eff, 2) == 2.33
    assert comfort_level(hs_eff) == 4
    assert comfort_label(comfort_level(hs_eff)) == "Impegnativa"


def test_reference_case_swell_lungo_in_poppa_e_movimentata():
    """Stesso Douglas (Hs=2m) ma swell lungo in poppa: livello 3 "Movimentata"."""
    hs_eff = effective_wave_height(hs_m=2.0, tp_s=13, theta_deg=170)
    assert round(hs_eff, 2) == 1.32
    assert comfort_level(hs_eff) == 3


def test_steepness_factor_is_clamped():
    assert steepness_factor(0.0, 20) == 0.85  # mare piatto: clamp al minimo
    assert steepness_factor(10, 1) == 1.25  # mare assurdamente ripido: clamp al massimo
