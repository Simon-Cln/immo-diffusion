"""Generic image-similarity measures, used as baselines for the structural checks."""

from __future__ import annotations

import cv2
import numpy as np

from keystone.imaging import Gray


def psnr(a: Gray, b: Gray) -> float:
    """Peak signal-to-noise ratio in dB; infinite for identical images."""
    mse = float(np.mean((a - b) ** 2))
    return float("inf") if mse == 0 else float(10 * np.log10(255.0**2 / mse))


def ssim(a: Gray, b: Gray) -> float:
    """Mean structural similarity (Wang et al., 2004), Gaussian window of sigma 1.5."""
    c1, c2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2

    def blur(image: np.ndarray) -> np.ndarray:
        return np.asarray(cv2.GaussianBlur(image, (11, 11), 1.5))

    mu_a, mu_b = blur(a), blur(b)
    var_a = blur(a * a) - mu_a * mu_a
    var_b = blur(b * b) - mu_b * mu_b
    cov = blur(a * b) - mu_a * mu_b
    score = ((2 * mu_a * mu_b + c1) * (2 * cov + c2)) / (
        (mu_a * mu_a + mu_b * mu_b + c1) * (var_a + var_b + c2)
    )
    return float(score.mean())


def auc(negatives: list[float], positives: list[float]) -> float | None:
    """Probability that a positive scores higher than a negative (ties count half)."""
    if not negatives or not positives:
        return None
    values = np.array(negatives + positives, dtype=np.float64)
    order = values.argsort(kind="mergesort")
    ranks = np.empty(len(values))
    ranks[order] = np.arange(1, len(values) + 1)
    for value in np.unique(values):
        tied = values == value
        ranks[tied] = ranks[tied].mean()
    positive_ranks = ranks[len(negatives) :].sum()
    n_neg, n_pos = len(negatives), len(positives)
    return float((positive_ranks - n_pos * (n_pos + 1) / 2) / (n_neg * n_pos))
