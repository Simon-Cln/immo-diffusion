from __future__ import annotations

import asyncio
import hashlib
from pathlib import Path

import pytest
from PIL import Image, ImageOps

from app.providers.base import EditRequest
from app.providers.mock import MockImageEditor, MockSegmentationProvider, MockVisionProvider


def test_mock_analysis_is_explicitly_simulated_without_quality_scores():
    analysis = asyncio.run(MockVisionProvider().analyse(Path("room.jpg")))
    masks = asyncio.run(MockSegmentationProvider().segment(Path("room.jpg"), ["wall", "sofa"]))
    assert analysis["room_type"] == "living_room"
    assert analysis["simulated"] is True
    assert "score" not in analysis
    assert "recommendation" not in analysis
    assert masks[0]["editable"] is False
    assert masks[1]["editable"] is True


@pytest.mark.parametrize(("extension", "image_format", "size"), [
    ("jpg", "JPEG", (713, 421)),
    ("png", "PNG", (527, 389)),
    ("webp", "WEBP", (619, 457)),
])
def test_mock_renderer_is_distinct_deterministic_and_preserves_dimensions(
    tmp_path: Path, extension: str, image_format: str, size: tuple[int, int],
):
    source = tmp_path / f"arbitrary-upload.{extension}"
    Image.new("RGB", size, "#d8cfbf").save(source, image_format)

    def request(output: Path, seed: int = 1847) -> EditRequest:
        return EditRequest(
            source_path=source,
            output_path=output,
            prompt="furnish in warm style",
            workflow="empty-room",
            seed=seed,
            parameters={"style": "warm", "intent": "furnish_empty_room", "transformation_strength": 0.35},
        )

    editor = MockImageEditor(tmp_path)
    first = asyncio.run(editor.generate(request(tmp_path / "first.png")))
    second = asyncio.run(editor.generate(request(tmp_path / "second.png")))
    third = asyncio.run(editor.generate(request(tmp_path / "third.png", 1848)))

    source_hash = hashlib.sha256(source.read_bytes()).hexdigest()
    first_hash = hashlib.sha256(first.output_path.read_bytes()).hexdigest()
    second_hash = hashlib.sha256(second.output_path.read_bytes()).hexdigest()
    assert first_hash != source_hash
    assert first_hash == second_hash
    assert first_hash != hashlib.sha256(third.output_path.read_bytes()).hexdigest()
    assert Image.open(first.output_path).size == size
    assert first.metadata["simulated"] is True
    assert first.metadata["provenance"]["source_sha256"] == source_hash
    assert first.metadata["provenance"]["output_sha256"] == first_hash


def test_mock_renderer_respects_manual_mask_at_pixel_level(tmp_path: Path):
    source = tmp_path / "source.png"
    mask = tmp_path / "mask.png"
    Image.new("RGB", (480, 360), "#d8cfbf").save(source, "PNG")
    mask_image = Image.new("L", (480, 360), 0)
    mask_image.paste(255, (80, 180, 400, 340))
    mask_image.save(mask, "PNG")
    output = tmp_path / "masked.png"
    result = asyncio.run(MockImageEditor(tmp_path).generate(EditRequest(
        source_path=source,
        output_path=output,
        edit_mask_path=mask,
        prompt="furnish",
        workflow="empty-room",
        seed=91,
        parameters={"style": "warm", "intent": "furnish", "transformation_strength": 0.35},
    )))

    with Image.open(source) as source_opened, Image.open(result.output_path) as output_opened:
        original = source_opened.convert("RGB")
        rendered = output_opened.convert("RGB")
        assert rendered.getpixel((20, 20)) == original.getpixel((20, 20))
        assert rendered.getpixel((240, 250)) != original.getpixel((240, 250))
        for y in range(original.height):
            for x in range(original.width):
                if mask_image.getpixel((x, y)) == 0:
                    assert rendered.getpixel((x, y)) == original.getpixel((x, y))


def test_mock_renderer_applies_phone_exif_orientation(tmp_path: Path):
    source = tmp_path / "phone.jpg"
    image = Image.new("RGB", (421, 713), "#d8cfbf")
    exif = Image.Exif()
    exif[274] = 6
    image.save(source, "JPEG", exif=exif)
    output = tmp_path / "phone-output.png"

    asyncio.run(MockImageEditor(tmp_path).generate(EditRequest(
        source_path=source,
        output_path=output,
        prompt="renovate",
        workflow="renovation",
        seed=7,
        parameters={"style": "warm", "intent": "renovate", "transformation_strength": 0.35},
    )))

    with Image.open(source) as opened:
        expected_size = ImageOps.exif_transpose(opened).size
    with Image.open(output) as rendered:
        assert rendered.size == expected_size == (713, 421)
