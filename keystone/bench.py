"""Noise floor and injected perturbations for the edge-drift measurement (H1, H2).

For every image with a locks file, the source is translated by known amounts
and degraded by re-encoding, noise or blur. The drift measured on each locked
edge is compared with the displacement that was injected. Everything in the
report is computed here; nothing is typed by hand.
"""

from __future__ import annotations

import io
import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import Image

from keystone import __version__
from keystone.baselines import auc, psnr, ssim
from keystone.imaging import RGB, file_sha256, load_rgb, to_gray
from keystone.locks import ConstraintSet, Segment
from keystone.verify.drift import measure, normal

MAGNITUDES = (0.0, 0.25, 0.5, 1.0, 2.0, 4.0)  # pixels
DIRECTION = (math.cos(math.radians(30)), math.sin(math.radians(30)))  # moves both axes
CONDITIONS = ("clean", "jpeg-95", "jpeg-85", "jpeg-75", "jpeg-60", "noise-2", "blur-0.6")
GROSS = 0.5  # pixels; an error above this is counted as gross
SEED = 20261226


def translate(image: RGB, dx: float, dy: float) -> RGB:
    if dx == 0 and dy == 0:
        return image
    matrix = np.array([[1, 0, dx], [0, 1, dy]], dtype=np.float32)
    height, width = image.shape[:2]
    moved = cv2.warpAffine(
        image, matrix, (width, height), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE
    )
    return np.asarray(moved, dtype=np.uint8)


def degrade(image: RGB, condition: str, rng: np.random.Generator) -> RGB:
    kind, _, amount = condition.partition("-")
    if kind == "clean":
        return image
    if kind == "jpeg":
        buffer = io.BytesIO()
        Image.fromarray(image).save(buffer, format="JPEG", quality=int(amount))
        buffer.seek(0)
        return np.asarray(Image.open(buffer).convert("RGB"), dtype=np.uint8)
    if kind == "noise":
        noisy = image.astype(np.float32) + rng.normal(0.0, float(amount), image.shape)
        return np.clip(noisy, 0, 255).astype(np.uint8)
    if kind == "blur":
        return np.asarray(cv2.GaussianBlur(image, (0, 0), float(amount)), dtype=np.uint8)
    raise ValueError(f"unknown condition: {condition}")


@dataclass(frozen=True)
class Sample:
    image: str
    edge: str
    condition: str
    magnitude: float
    expected: float  # signed displacement along the edge normal
    state: str
    shift: float | None


def _edges(locks: ConstraintSet) -> list[Segment]:
    return [*locks.segments, *(side for outline in locks.outlines for side in outline.sides())]


@dataclass(frozen=True)
class Pair:
    """One perturbed copy of one image, scored by every measure."""

    image: str
    condition: str
    magnitude: float
    drift: float | None  # median absolute edge drift over the measured edges
    psnr: float
    ssim: float


def run_image(name: str, source: RGB, locks: ConstraintSet) -> tuple[list[Sample], list[Pair]]:
    rng = np.random.default_rng(SEED)
    gray = to_gray(source)
    samples: list[Sample] = []
    pairs: list[Pair] = []
    for magnitude in MAGNITUDES:
        dx, dy = magnitude * DIRECTION[0], magnitude * DIRECTION[1]
        moved = translate(source, dx, dy)
        for condition in CONDITIONS:
            perturbed = to_gray(degrade(moved, condition, rng))
            shifts: list[float] = []
            for edge in _edges(locks):
                nx, ny = normal(edge)
                drift = measure(gray, perturbed, edge)
                if drift.measured:
                    shifts.append(abs(drift.shift))
                samples.append(
                    Sample(
                        name,
                        edge.id,
                        condition,
                        magnitude,
                        nx * dx + ny * dy,
                        drift.state,
                        drift.shift if drift.measured else None,
                    )
                )
            pairs.append(
                Pair(
                    name,
                    condition,
                    magnitude,
                    float(np.median(shifts)) if shifts else None,
                    psnr(gray, perturbed),
                    ssim(gray, perturbed),
                )
            )
    return samples, pairs


def _auc(negatives: list[Pair], positives: list[Pair], field: str, sign: float) -> float | None:
    neg = [sign * getattr(p, field) for p in negatives if getattr(p, field) is not None]
    pos = [sign * getattr(p, field) for p in positives if getattr(p, field) is not None]
    value = auc(neg, pos)
    return None if value is None else round(value, 4)


def separation(pairs: list[Pair]) -> dict[str, Any]:
    """How well each measure tells a moved image from a merely degraded one.

    Negatives are degraded copies with no displacement; positives are copies
    displaced by one magnitude, under every condition. The area under the ROC
    curve is 1 when the measure always ranks a moved image above an unmoved
    one, and 0.5 when it cannot tell them apart.
    """
    negatives = [p for p in pairs if p.magnitude == 0 and p.condition != "clean"]
    result: dict[str, Any] = {}
    for magnitude in MAGNITUDES[1:]:
        positives = [p for p in pairs if p.magnitude == magnitude]
        result[f"{magnitude:g}"] = {
            "edge_drift": _auc(negatives, positives, "drift", 1.0),
            "psnr": _auc(negatives, positives, "psnr", -1.0),
            "ssim": _auc(negatives, positives, "ssim", -1.0),
        }
    return result


def _stats(values: list[float]) -> dict[str, float] | None:
    if not values:
        return None
    array = np.abs(np.array(values))
    return {
        "median": round(float(np.median(array)), 3),
        "p95": round(float(np.percentile(array, 95)), 3),
        "max": round(float(array.max()), 3),
    }


def summarise(samples: list[Sample], tolerance: float) -> dict[str, Any]:
    edges_with_contrast = [s for s in samples if s.state != "no-edge"]
    noise_floor: dict[str, Any] = {}
    for condition in CONDITIONS:
        still = [s for s in edges_with_contrast if s.condition == condition and s.magnitude == 0]
        measured = [s.shift for s in still if s.shift is not None]
        noise_floor[condition] = {
            "edges": len(still),
            "measured_share": round(len(measured) / len(still), 3) if still else None,
            "abs_drift_px": _stats(measured),
            "false_alarm_rate": round(sum(abs(v) > tolerance for v in measured) / len(measured), 3)
            if measured
            else None,
        }
    recovery: dict[str, Any] = {}
    for magnitude in MAGNITUDES[1:]:
        rows = [s for s in edges_with_contrast if s.magnitude == magnitude]
        errors = [s.shift - s.expected for s in rows if s.shift is not None]
        above = [s for s in rows if abs(s.expected) > tolerance and s.shift is not None]
        recovery[f"{magnitude:g}"] = {
            "edges": len(rows),
            "measured_share": round(len(errors) / len(rows), 3) if rows else None,
            "abs_error_px": _stats(errors),
            "gross_error_rate": round(sum(abs(e) > GROSS for e in errors) / len(errors), 4)
            if errors
            else None,
            "detected_above_tolerance": round(
                sum(abs(s.shift) > tolerance for s in above if s.shift is not None) / len(above), 3
            )
            if above
            else None,
        }
    return {"noise_floor": noise_floor, "recovery": recovery}


def _markdown(report: dict[str, Any]) -> str:
    lines = [
        "# Edge-drift measurement: noise floor and recovery",
        "",
        f"Generated by keystone {report['keystone_version']}. "
        f"{report['images']} image(s), {report['edges']} locked edge(s) with contrast. "
        f"Tolerance {report['tolerance_px']:g} px. Values are measured on the listed inputs.",
        "",
        "## Noise floor: no displacement injected",
        "",
        "| Condition | Edges | Measured | Median | p95 | Max | False alarms |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for condition, row in report["summary"]["noise_floor"].items():
        stats = row["abs_drift_px"] or {"median": "n/a", "p95": "n/a", "max": "n/a"}
        lines.append(
            f"| {condition} | {row['edges']} | {row['measured_share']} | {stats['median']} | "
            f"{stats['p95']} | {stats['max']} | {row['false_alarm_rate']} |"
        )
    lines += [
        "",
        "## Recovery: known translation injected, all conditions pooled",
        "",
        "| Injected (px) | Edges | Measured | Median error | p95 error | Max error "
        "| Gross | Detected |",
        "|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for magnitude, row in report["summary"]["recovery"].items():
        stats = row["abs_error_px"] or {"median": "n/a", "p95": "n/a", "max": "n/a"}
        detected = (
            "n/a" if row["detected_above_tolerance"] is None else row["detected_above_tolerance"]
        )
        lines.append(
            f"| {magnitude} | {row['edges']} | {row['measured_share']} | {stats['median']} | "
            f"{stats['p95']} | {stats['max']} | {row['gross_error_rate']} | {detected} |"
        )
    lines += [
        "",
        "## Telling a moved image from a degraded one",
        "",
        "Area under the ROC curve: unmoved but degraded copies against copies moved by the",
        "given amount. 1 is perfect separation, 0.5 is chance.",
        "",
        "| Injected (px) | Edge drift | PSNR | SSIM |",
        "|---:|---:|---:|---:|",
    ]
    for magnitude, row in report["separation_auc"].items():
        lines.append(f"| {magnitude} | {row['edge_drift']} | {row['psnr']} | {row['ssim']} |")
    lines += [
        "",
        'Drift and error are absolute values in source pixels. "Measured" is the share of edges',
        'found again in the perturbed image. "Detected" is the share of edges whose injected',
        "displacement along their normal exceeds the tolerance and whose measured drift does too.",
        f'"Gross" is the share of measured edges whose error exceeds {GROSS:g} px.',
        "The translation is applied along 30 degrees, so vertical edges move by 0.87 of the",
        "injected magnitude and horizontal edges by half of it.",
        "",
    ]
    return "\n".join(lines)


def run(dataset: Path, out_dir: Path, tolerance: float = 1.0) -> dict[str, Any]:
    """Run the benchmark over every sub-directory holding a source image and locks.json."""
    samples: list[Sample] = []
    pairs: list[Pair] = []
    inputs: list[dict[str, str]] = []
    for folder in sorted(p for p in dataset.iterdir() if p.is_dir()):
        locks_path = folder / "locks.json"
        sources = sorted(folder.glob("source.*"))
        if not locks_path.exists() or not sources:
            continue
        image_samples, image_pairs = run_image(
            folder.name, load_rgb(sources[0]), ConstraintSet.from_json(locks_path)
        )
        samples += image_samples
        pairs += image_pairs
        inputs.append({"name": folder.name, "source_sha256": file_sha256(sources[0])})
    if not inputs:
        raise ValueError(f"no image with a locks.json found under {dataset}")
    edges = len({(s.image, s.edge) for s in samples if s.state != "no-edge"})
    report = {
        "kind": "edge-drift-benchmark",
        "keystone_version": __version__,
        "seed": SEED,
        "tolerance_px": tolerance,
        "magnitudes_px": list(MAGNITUDES),
        "conditions": list(CONDITIONS),
        "images": len(inputs),
        "edges": edges,
        "inputs": inputs,
        "summary": summarise(samples, tolerance),
        "separation_auc": separation(pairs),
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    (out_dir / "report.md").write_text(_markdown(report), encoding="utf-8")
    return report
