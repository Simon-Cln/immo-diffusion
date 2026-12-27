import numpy as np
import pytest

from keystone.baselines import auc, psnr, ssim
from keystone.imaging import to_gray
from tests.conftest import scene


def test_identical_images_score_perfectly(source):
    gray = to_gray(source)
    assert psnr(gray, gray) == float("inf")
    assert ssim(gray, gray) == pytest.approx(1.0)


def test_scores_fall_as_the_shift_grows(source):
    gray = to_gray(source)
    small, large = to_gray(scene(dx=1.0)), to_gray(scene(dx=5.0))
    assert psnr(gray, small) > psnr(gray, large)
    assert 1.0 > ssim(gray, small) > ssim(gray, large)


def test_psnr_of_a_known_error():
    a = np.zeros((10, 10), dtype=np.float32)
    assert psnr(a, a + 255) == pytest.approx(0.0)


def test_auc_extremes_and_ties():
    assert auc([1, 2, 3], [4, 5, 6]) == 1.0
    assert auc([4, 5, 6], [1, 2, 3]) == 0.0
    assert auc([1, 1], [1, 1]) == 0.5
    assert auc([], [1.0]) is None
