"""Locks: structural elements recorded on the source photograph."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

Point = tuple[float, float]


@dataclass(frozen=True)
class Segment:
    """A straight edge, e.g. a wall corner or a skirting line."""

    id: str
    p0: Point
    p1: Point
    group: str | None = None  # segments sharing a group meet at one vanishing point


@dataclass(frozen=True)
class Outline:
    """An axis-aligned opening or fixture: left, top, right, bottom in source pixels."""

    id: str
    box: tuple[float, float, float, float]

    def sides(self) -> list[Segment]:
        left, top, right, bottom = self.box
        return [
            Segment(f"{self.id}.left", (left, top), (left, bottom)),
            Segment(f"{self.id}.top", (left, top), (right, top)),
            Segment(f"{self.id}.right", (right, top), (right, bottom)),
            Segment(f"{self.id}.bottom", (left, bottom), (right, bottom)),
        ]


@dataclass(frozen=True)
class ConstraintSet:
    segments: list[Segment] = field(default_factory=list)
    outlines: list[Outline] = field(default_factory=list)

    @staticmethod
    def from_json(path: Path) -> ConstraintSet:
        data: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
        segments = [
            Segment(s["id"], _point(s["p0"]), _point(s["p1"]), s.get("group"))
            for s in data.get("segments", [])
        ]
        outlines = [Outline(o["id"], _box(o["box"])) for o in data.get("outlines", [])]
        ids = [s.id for s in segments] + [o.id for o in outlines]
        if len(ids) != len(set(ids)):
            raise ValueError("lock ids must be unique")
        return ConstraintSet(segments, outlines)

    def to_dict(self) -> dict[str, Any]:
        return {
            "segments": [
                {"id": s.id, "p0": list(s.p0), "p1": list(s.p1), "group": s.group}
                for s in self.segments
            ],
            "outlines": [{"id": o.id, "box": list(o.box)} for o in self.outlines],
        }


def _point(raw: Any) -> Point:
    x, y = raw
    return float(x), float(y)


def _box(raw: Any) -> tuple[float, float, float, float]:
    left, top, right, bottom = (float(v) for v in raw)
    if right <= left or bottom <= top:
        raise ValueError("outline box must be left, top, right, bottom with positive size")
    return left, top, right, bottom
