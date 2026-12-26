import pytest

from keystone.imaging import to_gray
from keystone.locks import Segment
from keystone.verify.drift import measure, moved
from tests.conftest import BOX, scene

LEFT, TOP, RIGHT, BOTTOM = BOX
# Left side of the opening, drawn top to bottom: its normal points to -x.
LEFT_SIDE = Segment("left", (LEFT, TOP + 10), (LEFT, BOTTOM - 10))
TOP_SIDE = Segment("top", (LEFT + 10, TOP), (RIGHT - 10, TOP))


def test_identical_images_have_no_drift(source):
    gray = to_gray(source)
    drift = measure(gray, gray, LEFT_SIDE)
    assert drift.measured
    assert abs(drift.shift) < 0.02


@pytest.mark.parametrize("dx", [-3.0, -1.0, -0.4, 0.3, 0.5, 1.0, 2.5, 5.0])
def test_horizontal_shift_is_recovered_to_a_fifth_of_a_pixel(source, dx):
    drift = measure(to_gray(source), to_gray(scene(dx=dx)), LEFT_SIDE)
    assert drift.measured
    # The normal of LEFT_SIDE points to -x, so a move to +x is a negative shift.
    assert drift.shift == pytest.approx(-dx, abs=0.2)


@pytest.mark.parametrize("dy", [-2.0, 0.6, 3.0])
def test_vertical_shift_is_recovered_on_a_horizontal_edge(source, dy):
    drift = measure(to_gray(source), to_gray(scene(dy=dy)), TOP_SIDE)
    assert drift.shift == pytest.approx(dy, abs=0.2)


def test_shift_along_the_edge_is_invisible(source):
    drift = measure(to_gray(source), to_gray(scene(dy=3.0)), LEFT_SIDE)
    assert abs(drift.shift) < 0.2


def test_flat_area_is_reported_as_unmeasurable(source):
    flat = Segment("wall", (20.0, 20.0), (20.0, 100.0))
    drift = measure(to_gray(source), to_gray(source), flat)
    assert not drift.measured
    assert drift.reason == "no visible edge in the source"


def test_removed_edge_is_reported_as_lost(source):
    erased = source.copy()
    erased[:] = 200
    drift = measure(to_gray(source), to_gray(erased), LEFT_SIDE)
    assert not drift.measured
    assert drift.reason == "edge not found in the result"


def test_moved_end_points_follow_the_shift(source):
    drift = measure(to_gray(source), to_gray(scene(dx=2.0)), LEFT_SIDE)
    p0, p1 = moved(LEFT_SIDE, drift)
    assert p0[0] == pytest.approx(LEFT + 2.0, abs=0.2)
    assert p1[0] == pytest.approx(LEFT + 2.0, abs=0.2)
