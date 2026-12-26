"""Run records: plain files that are sufficient to inspect and reproduce a run (ADR 0003)."""

from __future__ import annotations

import json
from dataclasses import asdict
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from keystone import __version__
from keystone.imaging import RGB, file_sha256, pixel_sha256
from keystone.locks import ConstraintSet
from keystone.verify.checks import FAIL, HIDDEN, PASS, UNMEASURED, Check, Tolerances


def describe(path: Path, image: RGB) -> dict[str, Any]:
    return {
        "file": path.name,
        "file_sha256": file_sha256(path),
        "pixel_sha256": pixel_sha256(image),
        "width": int(image.shape[1]),
        "height": int(image.shape[0]),
    }


def summarise(checks: list[Check]) -> dict[str, int]:
    return {
        status: sum(c.status == status for c in checks)
        for status in (PASS, FAIL, HIDDEN, UNMEASURED)
    }


def write_verification(
    out_dir: Path,
    *,
    source: dict[str, Any],
    result: dict[str, Any],
    mask: dict[str, Any] | None,
    locks: ConstraintSet | None,
    tolerances: Tolerances,
    checks: list[Check],
) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    record = {
        "kind": "verification",
        "keystone_version": __version__,
        "created": datetime.now(UTC).isoformat(timespec="seconds"),
        "source": source,
        "result": result,
        "mask": mask,
        "locks": locks.to_dict() if locks else None,
        "tolerances": asdict(tolerances),
        "summary": summarise(checks),
        "checks": [c.to_dict() for c in checks],
    }
    path = out_dir / "record.json"
    path.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    return path
