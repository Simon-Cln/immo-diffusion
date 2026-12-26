"""Pixel composition: the mechanism behind the outside-mask invariant (ADR 0002)."""

from __future__ import annotations

import numpy as np

from keystone.imaging import RGB, Mask


class InvariantViolation(RuntimeError):
    """Raised when a result differs from its source outside the free region."""


def compose(source: RGB, generated: RGB, free: Mask) -> RGB:
    """Keep generated pixels inside the free region and source pixels elsewhere."""
    if source.shape != generated.shape:
        raise ValueError("source and generated images differ in size")
    if free.shape != source.shape[:2]:
        raise ValueError("mask and source differ in size")
    return np.where(free[..., None], generated, source).astype(np.uint8)


def changed_outside(source: RGB, result: RGB, free: Mask) -> int:
    """Number of pixels outside the free region that differ from the source."""
    if source.shape != result.shape:
        raise ValueError("source and result differ in size")
    differs = np.any(source != result, axis=-1)
    return int(np.count_nonzero(differs & ~free))


def assert_invariant(source: RGB, result: RGB, free: Mask) -> None:
    count = changed_outside(source, result, free)
    if count:
        raise InvariantViolation(f"{count} pixel(s) changed outside the free region")
