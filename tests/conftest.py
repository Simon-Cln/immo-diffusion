"""Synthetic scenes with known answers."""

from __future__ import annotations

import cv2
import numpy as np
import pytest

from keystone.imaging import RGB

WIDTH, HEIGHT = 320, 240
BOX = (100.0, 60.0, 220.0, 180.0)  # left, top, right, bottom


def scene(dx: float = 0.0, dy: float = 0.0) -> RGB:
    """A light wall with a dark, softly edged opening, optionally translated."""
    canvas = np.full((HEIGHT, WIDTH), 200, dtype=np.float32)
    left, top, right, bottom = (int(v) for v in BOX)
    canvas[top:bottom, left:right] = 60
    canvas = cv2.GaussianBlur(canvas, (0, 0), 1.2)
    if dx or dy:
        shift = np.array([[1, 0, dx], [0, 1, dy]], dtype=np.float32)
        canvas = cv2.warpAffine(
            canvas, shift, (WIDTH, HEIGHT), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE
        )
    return np.repeat(np.clip(canvas, 0, 255).astype(np.uint8)[..., None], 3, axis=2)


@pytest.fixture
def source() -> RGB:
    return scene()
