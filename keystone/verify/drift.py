"""Sub-pixel displacement of a straight edge between two images.

The edge is sampled along its normal in both images. The two gradient
profiles are aligned by normalised cross-correlation, refined with a parabola
around the best integer lag. Positive shifts point along the segment normal
(the direction of the segment rotated by +90 degrees in image coordinates).
"""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np
from numpy.typing import NDArray

from keystone.imaging import Gray
from keystone.locks import Point, Segment

SEARCH = 8  # largest displacement looked for, in pixels
WINDOW = 8  # half-width of the correlated window, in pixels
CHUNK = 24.0  # length of segment aggregated into one estimate, in pixels
MIN_CONTRAST = 2.0  # grey levels per pixel; below this an edge is not measurable
RELIABLE = 0.8  # correlation above which a chunk is taken as the same edge
MIN_COVERAGE = 0.5  # share of the edge that must be reliable for a measurement

MEASURED, NO_EDGE, MISSING, OCCLUDED = "measured", "no-edge", "missing", "occluded"


@dataclass(frozen=True)
class Estimate:
    position: float  # 0 at p0, 1 at p1
    shift: float  # pixels along the normal
    correlation: float


@dataclass(frozen=True)
class Drift:
    """Displacement of one segment.

    state is one of:
      measured  enough of the edge was found again in the result;
      no-edge   the source shows no contrast there, nothing to measure;
      missing   the result is flat where the source had an edge;
      occluded  the result has other content there (an inserted object,
                or an edge altered beyond recognition).
    """

    state: str
    estimates: list[Estimate]
    coverage: float = 0.0  # share of the edge's chunks that are reliable

    @property
    def measured(self) -> bool:
        return self.state == MEASURED

    @property
    def shift(self) -> float:
        """Median signed shift over the reliable part of the segment."""
        return float(np.median([e.shift for e in self.estimates]))

    def shift_at(self, position: float) -> float:
        """Shift at a position along the segment, from a linear fit."""
        if len(self.estimates) < 2:
            return self.shift
        xs = np.array([e.position for e in self.estimates])
        ys = np.array([e.shift for e in self.estimates])
        slope, intercept = np.polyfit(xs, ys, 1)
        return float(slope * position + intercept)


def normal(segment: Segment) -> Point:
    dx, dy = segment.p1[0] - segment.p0[0], segment.p1[1] - segment.p0[1]
    length = float(np.hypot(dx, dy))
    if length == 0:
        raise ValueError(f"segment {segment.id} has zero length")
    return -dy / length, dx / length


def moved(segment: Segment, drift: Drift) -> tuple[Point, Point]:
    """End points of the segment as found in the result image."""
    nx, ny = normal(segment)
    s0, s1 = drift.shift_at(0.0), drift.shift_at(1.0)
    return (
        (segment.p0[0] + s0 * nx, segment.p0[1] + s0 * ny),
        (segment.p1[0] + s1 * nx, segment.p1[1] + s1 * ny),
    )


def _profiles(gray: Gray, segment: Segment) -> tuple[NDArray[np.float32], NDArray[np.float32]]:
    """Gradient profiles across the segment, and the position of each along it."""
    (x0, y0), (x1, y1) = segment.p0, segment.p1
    length = float(np.hypot(x1 - x0, y1 - y0))
    count = max(2, int(length))
    along = np.linspace(0.02, 0.98, count, dtype=np.float32)
    half = SEARCH + WINDOW
    across = np.arange(-half, half + 1, dtype=np.float32)
    nx, ny = normal(segment)
    map_x = (x0 + along[:, None] * (x1 - x0) + across[None, :] * nx).astype(np.float32)
    map_y = (y0 + along[:, None] * (y1 - y0) + across[None, :] * ny).astype(np.float32)
    sampled = cv2.remap(gray, map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return np.gradient(sampled, axis=1).astype(np.float32), along


def _align(a: NDArray[np.float32], b: NDArray[np.float32]) -> tuple[float, float]:
    """Shift of profile b relative to profile a, and the correlation at that shift."""
    centre = len(a) // 2
    ref = a[centre - WINDOW : centre + WINDOW + 1]
    ref = ref - ref.mean()
    ref_norm = float(np.linalg.norm(ref))
    scores = np.zeros(2 * SEARCH + 1, dtype=np.float64)
    for index, lag in enumerate(range(-SEARCH, SEARCH + 1)):
        win = b[centre - WINDOW + lag : centre + WINDOW + 1 + lag]
        win = win - win.mean()
        denom = ref_norm * float(np.linalg.norm(win))
        scores[index] = float(ref @ win) / denom if denom > 1e-9 else 0.0
    best = int(np.argmax(scores))
    offset = 0.0
    if 0 < best < len(scores) - 1:
        left, mid, right = scores[best - 1], scores[best], scores[best + 1]
        curvature = left - 2 * mid + right
        if curvature < 0:
            offset = 0.5 * (left - right) / curvature
    return best - SEARCH + offset, float(scores[best])


def measure(source: Gray, result: Gray, segment: Segment) -> Drift:
    """Displacement of a locked segment between the source and the result."""
    grad_a, along = _profiles(source, segment)
    grad_b, _ = _profiles(result, segment)
    length = float(np.hypot(segment.p1[0] - segment.p0[0], segment.p1[1] - segment.p0[1]))
    chunks = max(1, int(length // CHUNK))
    estimates: list[Estimate] = []
    with_edge = flat_in_result = 0
    for rows in np.array_split(np.arange(len(along)), chunks):
        a, b = grad_a[rows].mean(axis=0), grad_b[rows].mean(axis=0)
        if float(np.abs(a).max()) < MIN_CONTRAST:
            continue
        with_edge += 1
        shift, correlation = _align(a, b)
        # The window slides over b only, so the interpolated peak is biased when the
        # profile is not symmetric. Aligning a with itself measures that bias.
        shift -= _align(a, a)[0]
        if correlation >= RELIABLE:
            estimates.append(Estimate(float(along[rows].mean()), shift, correlation))
        elif float(np.abs(b).max()) < MIN_CONTRAST:
            flat_in_result += 1
    if with_edge == 0:
        return Drift(NO_EDGE, [])
    coverage = len(estimates) / with_edge
    if coverage >= MIN_COVERAGE:
        return Drift(MEASURED, estimates, coverage)
    unreliable = with_edge - len(estimates)
    state = MISSING if flat_in_result > unreliable / 2 else OCCLUDED
    return Drift(state, estimates, coverage)
