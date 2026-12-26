import numpy as np
import pytest

from keystone.compose import compose
from keystone.locks import ConstraintSet, Outline, Segment
from keystone.verify import run_checks
from keystone.verify.checks import FAIL, HIDDEN, PASS, UNMEASURED
from tests.conftest import BOX, HEIGHT, WIDTH, scene

LOCKS = ConstraintSet(outlines=[Outline("window", BOX)])


def _by_id(checks):
    return {c.id: c for c in checks}


def test_unchanged_pair_passes_every_check(source):
    free = np.zeros((HEIGHT, WIDTH), dtype=bool)
    free[200:, :] = True
    checks = _by_id(run_checks(source, source.copy(), free, LOCKS))
    assert checks["outside-mask"].value == 0
    assert checks["outside-mask"].status == PASS
    assert checks["window"].status == PASS
    assert checks["window.iou"].value == pytest.approx(1.0, abs=0.005)
    assert checks["seam"].value == 0


def test_shifted_opening_fails_with_the_right_magnitude(source):
    checks = _by_id(run_checks(source, scene(dx=3.0), locks=LOCKS))
    window = checks["window"]
    assert window.status == FAIL
    assert window.value == pytest.approx(3.0, abs=0.2)
    assert window.detail["side_shift"]["left"] == pytest.approx(-3.0, abs=0.2)
    assert abs(window.detail["side_shift"]["top"]) < 0.2
    assert checks["window.iou"].status == FAIL


def test_subpixel_shift_stays_within_tolerance(source):
    checks = _by_id(run_checks(source, scene(dx=0.4), locks=LOCKS))
    assert checks["window"].status == PASS
    assert checks["window"].value == pytest.approx(0.4, abs=0.2)


def test_composed_result_reports_zero_pixels_outside(source):
    free = np.zeros((HEIGHT, WIDTH), dtype=bool)
    free[190:, :] = True
    result = compose(source, np.full_like(source, 30), free)
    checks = _by_id(run_checks(source, result, free, LOCKS))
    assert checks["outside-mask"].value == 0
    assert checks["window"].status == PASS
    assert checks["seam"].status == FAIL  # a hard paste leaves a visible seam


def test_uncomposed_edit_is_caught_outside_the_mask(source):
    free = np.zeros((HEIGHT, WIDTH), dtype=bool)
    free[190:, :] = True
    result = source.copy()
    result[5:8, 5:8] = 0
    check = _by_id(run_checks(source, result, free))["outside-mask"]
    assert check.value == 9
    assert check.status == FAIL


def test_vanishing_point_of_converging_lines():
    # Two edges that meet at (160, 40): the left and right sides of a wedge.
    apex = (160.0, 40.0)
    canvas = np.full((HEIGHT, WIDTH), 200, dtype=np.uint8)
    import cv2

    cv2.fillPoly(canvas, [np.array([[160, 40], [60, 230], [260, 230]], dtype=np.int32)], 60)
    canvas = cv2.GaussianBlur(canvas, (0, 0), 1.2)
    image = np.repeat(canvas[..., None], 3, axis=2)
    locks = ConstraintSet(
        segments=[
            Segment("a", (139.0, 80.0), (81.0, 190.0), group="left"),
            Segment("b", (181.0, 80.0), (239.0, 190.0), group="left"),
        ]
    )
    same = _by_id(run_checks(image, image.copy(), locks=locks))
    assert same["vp.left"].status == PASS
    assert same["vp.left"].value == pytest.approx(0.0, abs=0.1)

    shifted = cv2.warpAffine(
        image,
        np.array([[1, 0, 6.0], [0, 1, 0]], dtype=np.float32),
        (WIDTH, HEIGHT),
        borderMode=cv2.BORDER_REPLICATE,
    )
    moved = _by_id(run_checks(image, shifted, locks=locks))["vp.left"]
    expected = np.degrees(np.arctan2(6.0, WIDTH))  # small-angle value near the centre
    assert moved.value == pytest.approx(expected, rel=0.35)
    assert moved.status == FAIL
    assert apex[0] == 160.0


def test_lock_on_a_blank_wall_is_unmeasured(source):
    locks = ConstraintSet(segments=[Segment("blank", (20.0, 20.0), (20.0, 120.0))])
    check = _by_id(run_checks(source, source.copy(), locks=locks))["blank"]
    assert check.status == UNMEASURED
    assert check.value is None


def test_erased_opening_fails_as_missing(source):
    erased = np.full_like(source, 200)
    check = _by_id(run_checks(source, erased, locks=LOCKS))["window"]
    assert check.status == FAIL
    assert check.value is None
    assert set(check.detail["side_state"].values()) == {"missing"}


def test_opening_hidden_by_an_object_is_occluded(source):
    hidden = source.copy()
    rng = np.random.default_rng(3)
    hidden[40:200, 80:240] = rng.integers(0, 255, size=(160, 160, 3), dtype=np.uint8)
    check = _by_id(run_checks(source, hidden, locks=LOCKS))["window"]
    assert check.status == HIDDEN
    assert check.value is None
