import numpy as np
import pytest

from keystone.compose import InvariantViolation, assert_invariant, changed_outside, compose


def _mask(shape: tuple[int, int]) -> np.ndarray:
    free = np.zeros(shape, dtype=bool)
    free[100:200, 50:150] = True
    return free


def test_compose_keeps_source_outside_and_generated_inside(source):
    generated = np.full_like(source, 7)
    free = _mask(source.shape[:2])
    result = compose(source, generated, free)
    assert np.array_equal(result[~free], source[~free])
    assert np.array_equal(result[free], generated[free])
    assert changed_outside(source, result, free) == 0
    assert_invariant(source, result, free)


def test_one_changed_pixel_outside_is_counted(source):
    free = _mask(source.shape[:2])
    result = source.copy()
    result[10, 10, 1] ^= 1
    assert changed_outside(source, result, free) == 1
    with pytest.raises(InvariantViolation):
        assert_invariant(source, result, free)


def test_changes_inside_the_free_region_are_not_counted(source):
    free = _mask(source.shape[:2])
    result = source.copy()
    result[150, 100] = (1, 2, 3)
    assert changed_outside(source, result, free) == 0


def test_size_mismatch_is_rejected(source):
    with pytest.raises(ValueError):
        compose(source, source[:-1], _mask(source.shape[:2]))
