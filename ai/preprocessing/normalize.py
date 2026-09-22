from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageOps


@dataclass(frozen=True)
class ImageVersions:
    original: Path
    working: Path
    preview: Path
    mask_resolution: Path
    generation_resolution: Path


def normalize_image(original: Path, output_root: Path) -> ImageVersions:
    """Create non-destructive, EXIF-oriented RGB derivatives from an immutable original."""
    paths = ImageVersions(
        original=original,
        working=output_root / "working" / f"{original.stem}.webp",
        preview=output_root / "previews" / f"{original.stem}.webp",
        mask_resolution=output_root / "working" / f"{original.stem}-mask.webp",
        generation_resolution=output_root / "working" / f"{original.stem}-generation.webp",
    )
    with Image.open(original) as opened:
        image = ImageOps.exif_transpose(opened).convert("RGB")
        _save_contained(image, paths.working, 2400, 92)
        _save_contained(image, paths.preview, 1280, 86)
        _save_contained(image, paths.mask_resolution, 1024, 90)
        _save_contained(image, paths.generation_resolution, 1536, 94)
    return paths


def _save_contained(image: Image.Image, target: Path, longest_edge: int, quality: int) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    derived = image.copy()
    derived.thumbnail((longest_edge, longest_edge), Image.Resampling.LANCZOS)
    derived.save(target, "WEBP", quality=quality, method=6, exif=b"")
