"""Checks: one comparison between source and result, with a tolerance and a status."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any

import cv2
import numpy as np

from keystone.compose import changed_outside
from keystone.imaging import RGB, Gray, Mask, to_gray
from keystone.locks import ConstraintSet, Outline, Point, Segment
from keystone.verify.drift import MISSING, NO_EDGE, OCCLUDED, Drift, measure, moved

PASS, FAIL, UNMEASURED, HIDDEN = "pass", "fail", "unmeasured", "occluded"

_REASON = {
    NO_EDGE: "no visible edge in the source",
    MISSING: "edge present in the source is absent from the result",
    OCCLUDED: "edge hidden by other content, or altered beyond recognition",
}
_STATUS = {NO_EDGE: UNMEASURED, MISSING: FAIL, OCCLUDED: HIDDEN}


def _not_measured(drift: Drift) -> tuple[str, dict[str, Any]]:
    return _STATUS[drift.state], {
        "reason": _REASON[drift.state],
        "matched_share": round(drift.coverage, 2),
    }


@dataclass(frozen=True)
class Tolerances:
    """Provisional defaults. They are calibrated against the noise floor in milestone M2."""

    edge_drift_px: float = 1.0
    outline_iou: float = 0.98
    vanishing_point_deg: float = 0.5
    seam_added_gradient: float = 2.0


@dataclass(frozen=True)
class Check:
    id: str
    family: str
    value: float | None
    unit: str
    tolerance: float
    status: str
    noise_floor: float | None = None  # not calibrated before milestone M2
    detail: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _status(value: float, tolerance: float, *, higher_is_better: bool = False) -> str:
    ok = value >= tolerance if higher_is_better else value <= tolerance
    return PASS if ok else FAIL


def check_outside_mask(source: RGB, result: RGB, free: Mask) -> Check:
    count = changed_outside(source, result, free)
    frozen = int(np.count_nonzero(~free))
    return Check(
        "outside-mask",
        "outside-mask identity",
        float(count),
        "px",
        0.0,
        _status(count, 0.0),
        noise_floor=0.0,  # exact by construction, not an estimate
        detail={"frozen_pixels": frozen, "frozen_share": frozen / free.size},
    )


def check_segment(source: Gray, result: Gray, segment: Segment, tol: Tolerances) -> Check:
    drift = measure(source, result, segment)
    if not drift.measured:
        status, detail = _not_measured(drift)
        return Check(segment.id, "edge drift", None, "px", tol.edge_drift_px, status, detail=detail)
    value = abs(drift.shift)
    return Check(
        segment.id,
        "edge drift",
        round(value, 3),
        "px",
        tol.edge_drift_px,
        _status(value, tol.edge_drift_px),
        detail={"signed_shift": round(drift.shift, 3), "matched_share": round(drift.coverage, 2)},
    )


def _iou(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> float:
    width = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    height = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = width * height
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / union if union > 0 else 0.0


def check_outline(source: Gray, result: Gray, outline: Outline, tol: Tolerances) -> list[Check]:
    """Edge drift of each side of an opening, and the IoU of the box they imply."""
    sides = outline.sides()
    drifts = [measure(source, result, side) for side in sides]
    names = [side.id.rsplit(".", 1)[1] for side in sides]
    detail: dict[str, Any] = {
        "side_shift": {
            n: (round(d.shift, 3) if d.measured else None)
            for n, d in zip(names, drifts, strict=True)
        },
        "side_state": {n: d.state for n, d in zip(names, drifts, strict=True)},
    }
    tolerance = tol.edge_drift_px
    measured = [abs(d.shift) for d in drifts if d.measured]
    if any(d.state == MISSING for d in drifts):
        detail["reason"] = _REASON[MISSING]
        return [Check(outline.id, "opening integrity", None, "px", tolerance, FAIL, detail=detail)]
    if not measured:
        status = HIDDEN if any(d.state == OCCLUDED for d in drifts) else UNMEASURED
        return [
            Check(outline.id, "opening integrity", None, "px", tolerance, status, detail=detail)
        ]
    worst = max(measured)
    checks = [
        Check(
            outline.id,
            "opening integrity",
            round(worst, 3),
            "px",
            tolerance,
            _status(worst, tolerance),
            detail=detail,
        )
    ]
    if all(d.measured for d in drifts):
        left, top, right, bottom = outline.box
        # Side normals: left points to -x, top to +y, right to -x, bottom to +y.
        found = (
            left - drifts[0].shift,
            top + drifts[1].shift,
            right - drifts[2].shift,
            bottom + drifts[3].shift,
        )
        iou = _iou(outline.box, found)
        checks.append(
            Check(
                f"{outline.id}.iou",
                "opening integrity",
                round(iou, 4),
                "ratio",
                tol.outline_iou,
                _status(iou, tol.outline_iou, higher_is_better=True),
            )
        )
    return checks


def _intersection(lines: list[tuple[Point, Point]]) -> np.ndarray | None:
    """Least-squares meeting point of a set of lines, or None when they are parallel."""
    a = np.zeros((2, 2))
    b = np.zeros(2)
    for p0, p1 in lines:
        d = np.array([p1[0] - p0[0], p1[1] - p0[1]], dtype=np.float64)
        d /= np.linalg.norm(d)
        proj = np.eye(2) - np.outer(d, d)
        a += proj
        b += proj @ np.array(p0, dtype=np.float64)
    if np.linalg.cond(a) > 1e8:
        return None
    return np.asarray(np.linalg.solve(a, b))


def check_vanishing_points(
    segments: list[Segment], drifts: dict[str, Drift], shape: tuple[int, int], tol: Tolerances
) -> list[Check]:
    """Angular displacement of each vanishing point defined by a group of segments.

    Angles are taken between viewing rays from the image centre, assuming a focal
    length equal to the longer image side. The assumption is recorded with the check.
    """
    height, width = shape
    centre = np.array([width / 2, height / 2])
    focal = float(max(width, height))
    groups: dict[str, list[Segment]] = {}
    for segment in segments:
        if segment.group:
            groups.setdefault(segment.group, []).append(segment)
    checks: list[Check] = []
    for name, members in sorted(groups.items()):
        check_id = f"vp.{name}"
        tolerance = tol.vanishing_point_deg
        if len(members) < 2:
            continue
        if not all(drifts[m.id].measured for m in members):
            checks.append(
                Check(
                    check_id,
                    "vanishing point",
                    None,
                    "deg",
                    tolerance,
                    UNMEASURED,
                    detail={"reason": "a segment of the group could not be measured"},
                )
            )
            continue
        before = _intersection([(m.p0, m.p1) for m in members])
        after = _intersection([moved(m, drifts[m.id]) for m in members])
        if before is None or after is None:
            checks.append(
                Check(
                    check_id,
                    "vanishing point",
                    None,
                    "deg",
                    tolerance,
                    UNMEASURED,
                    detail={"reason": "segments of the group are parallel"},
                )
            )
            continue
        ray_a = np.append(before - centre, focal)
        ray_b = np.append(after - centre, focal)
        cosine = float(ray_a @ ray_b / (np.linalg.norm(ray_a) * np.linalg.norm(ray_b)))
        angle = float(np.degrees(np.arccos(np.clip(cosine, -1.0, 1.0))))
        checks.append(
            Check(
                check_id,
                "vanishing point",
                round(angle, 3),
                "deg",
                tolerance,
                _status(angle, tolerance),
                detail={"assumed_focal_px": focal, "segments": len(members)},
            )
        )
    return checks


def check_seam(source: Gray, result: Gray, free: Mask, tol: Tolerances) -> Check | None:
    """Gradient added along the free-region boundary, in grey levels per pixel.

    A ratio would be undefined where the source is flat on the boundary, which is
    the common case for a wall or a floor, so the check reports the mean increase
    of gradient magnitude instead.
    """
    kernel = np.ones((3, 3), np.uint8)
    mask = free.astype(np.uint8)
    ring = (cv2.dilate(mask, kernel) - cv2.erode(mask, kernel)).astype(bool)
    if not ring.any():
        return None

    def magnitude(gray: Gray) -> np.ndarray:
        gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3) / 8.0
        gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3) / 8.0
        return np.asarray(np.hypot(gx, gy)[ring])

    added = float(np.maximum(magnitude(result) - magnitude(source), 0.0).mean())
    return Check(
        "seam",
        "seam",
        round(added, 3),
        "grey/px",
        tol.seam_added_gradient,
        _status(added, tol.seam_added_gradient),
        detail={"boundary_pixels": int(ring.sum())},
    )


def run_checks(
    source: RGB,
    result: RGB,
    free: Mask | None = None,
    locks: ConstraintSet | None = None,
    tolerances: Tolerances | None = None,
) -> list[Check]:
    """All checks that the given inputs allow."""
    if source.shape != result.shape:
        raise ValueError("source and result differ in size")
    tol = tolerances or Tolerances()
    gray_a, gray_b = to_gray(source), to_gray(result)
    checks: list[Check] = []
    if free is not None:
        checks.append(check_outside_mask(source, result, free))
        seam = check_seam(gray_a, gray_b, free, tol)
        if seam:
            checks.append(seam)
    if locks is not None:
        drifts: dict[str, Drift] = {}
        for segment in locks.segments:
            checks.append(check_segment(gray_a, gray_b, segment, tol))
            drifts[segment.id] = measure(gray_a, gray_b, segment)
        for outline in locks.outlines:
            checks.extend(check_outline(gray_a, gray_b, outline, tol))
        checks.extend(check_vanishing_points(locks.segments, drifts, source.shape[:2], tol))
    return checks
