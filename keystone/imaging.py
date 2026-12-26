"""Image loading and hashing. Sources are read, never rewritten."""

from __future__ import annotations

import hashlib
from pathlib import Path

import numpy as np
from numpy.typing import NDArray
from PIL import Image, ImageOps

RGB = NDArray[np.uint8]
Gray = NDArray[np.float32]
Mask = NDArray[np.bool_]


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def pixel_sha256(image: RGB) -> str:
    """Hash of the decoded pixels, independent of the container format."""
    header = f"{image.shape[1]}x{image.shape[0]}:".encode()
    return hashlib.sha256(header + np.ascontiguousarray(image).tobytes()).hexdigest()


def load_rgb(path: Path) -> RGB:
    """Decode to 8-bit RGB with EXIF orientation applied to the working copy."""
    with Image.open(path) as opened:
        return np.asarray(ImageOps.exif_transpose(opened).convert("RGB"), dtype=np.uint8)


def load_mask(path: Path, shape: tuple[int, int]) -> Mask:
    """Load a free-region mask: True where the model may write.

    Uses the alpha channel when present, luminance otherwise; any value at or
    above mid-grey counts as free. The mask must match the source dimensions.
    """
    with Image.open(path) as opened:
        channel = opened.getchannel("A") if "A" in opened.getbands() else opened.convert("L")
        mask = np.asarray(channel, dtype=np.uint8) >= 128
    if mask.shape != shape:
        raise ValueError(
            f"mask is {mask.shape[1]}x{mask.shape[0]}, source is {shape[1]}x{shape[0]}"
        )
    return mask


def to_gray(image: RGB) -> Gray:
    """Rec. 601 luma as float32."""
    weights = np.array([0.299, 0.587, 0.114], dtype=np.float32)
    return (image.astype(np.float32) @ weights).astype(np.float32)


def save_png(image: RGB, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(image, mode="RGB").save(path, format="PNG")
