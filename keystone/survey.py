"""Survey: find straight edges on a photograph that can serve as locks.

This is the automatic first pass. It proposes long, well-contrasted segments;
it does not know which ones belong to the structure of the room.
"""

from __future__ import annotations

import cv2
import numpy as np

from keystone.imaging import Gray
from keystone.locks import ConstraintSet, Segment

MIN_LENGTH_SHARE = 0.08  # of the shorter image side
MARGIN = 20  # pixels kept clear of the image border, for the sampling window
MIN_SEPARATION = 12.0  # pixels between the midpoints of two kept segments


def detect_segments(gray: Gray, limit: int = 24) -> list[Segment]:
    """The longest line segments of the image, at most `limit`, spread over it."""
    height, width = gray.shape
    detector = cv2.createLineSegmentDetector(cv2.LSD_REFINE_STD)
    lines = detector.detect(np.clip(gray, 0, 255).astype(np.uint8))[0]
    if lines is None:
        return []
    min_length = MIN_LENGTH_SHARE * min(height, width)
    candidates: list[tuple[float, tuple[float, float, float, float]]] = []
    for x0, y0, x1, y1 in lines.reshape(-1, 4):
        length = float(np.hypot(x1 - x0, y1 - y0))
        inside = all(
            MARGIN <= x <= width - MARGIN and MARGIN <= y <= height - MARGIN
            for x, y in ((x0, y0), (x1, y1))
        )
        if length >= min_length and inside:
            candidates.append((length, (float(x0), float(y0), float(x1), float(y1))))
    candidates.sort(reverse=True)
    kept: list[tuple[float, float, float, float]] = []
    for _, line in candidates:
        mid = ((line[0] + line[2]) / 2, (line[1] + line[3]) / 2)
        if all(
            np.hypot(mid[0] - (k[0] + k[2]) / 2, mid[1] - (k[1] + k[3]) / 2) >= MIN_SEPARATION
            for k in kept
        ):
            kept.append(line)
        if len(kept) == limit:
            break
    return [
        Segment(f"auto-{index:02d}", (x0, y0), (x1, y1))
        for index, (x0, y0, x1, y1) in enumerate(kept)
    ]


def survey(gray: Gray, limit: int = 24) -> ConstraintSet:
    return ConstraintSet(segments=detect_segments(gray, limit))
