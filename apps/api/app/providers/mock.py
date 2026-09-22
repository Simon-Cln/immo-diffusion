from __future__ import annotations

import asyncio
import hashlib
import random
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageEnhance, ImageFont, ImageOps

from .base import EditRequest, EditResult


class MockImageEditor:
    name = "mock"
    model = "mock-survey-v2"

    def __init__(self, fixture_dir: Path):
        self.fixture_dir = fixture_dir

    async def generate(self, request: EditRequest) -> EditResult:
        await asyncio.sleep(0.15)
        request.output_path.parent.mkdir(parents=True, exist_ok=True)

        source_bytes = request.source_path.read_bytes()
        source_hash = hashlib.sha256(source_bytes).hexdigest()
        strength = max(0.0, min(1.0, float(request.parameters.get("transformation_strength", 0.35))))
        style = str(request.parameters.get("style", "contemporary"))
        intent = str(request.parameters.get("intent", "projection"))
        rng = random.Random(f"{request.seed}:{style}:{intent}:{request.workflow}:{source_hash}")

        with Image.open(request.source_path) as opened:
            source = ImageOps.exif_transpose(opened).convert("RGB")
            original_size = source.size
            # The mock is deliberately diagrammatic: it alters the real upload without
            # pretending to be a photorealistic model output.
            rendered = ImageEnhance.Color(source).enhance(0.86 + strength * 0.12)
            channel_shift = request.seed % 255 + 1
            red, green, blue = rendered.split()
            rendered = Image.merge("RGB", (red.point([value ^ channel_shift for value in range(256)]), green, blue))
            overlay = Image.new("RGBA", original_size, (0, 0, 0, 0))
            draw = ImageDraw.Draw(overlay, "RGBA")
            width, height = original_size
            accent = (112, 183, 206)
            ink = (11, 44, 56)

            horizon = int(height * (0.54 + rng.uniform(-0.03, 0.03)))
            inset = max(12, int(min(width, height) * 0.035))
            draw.polygon(
                [(inset, height - inset), (width - inset, height - inset), (int(width * 0.84), horizon), (int(width * 0.18), horizon)],
                fill=(*accent, int(36 + strength * 72)),
                outline=(*accent, 230),
                width=max(2, int(min(width, height) * 0.004)),
            )

            unit = max(8, int(min(width, height) * 0.035))
            for index in range(4):
                block_width = rng.randint(unit * 3, unit * 5)
                block_height = rng.randint(unit, unit * 2)
                x = rng.randint(inset * 2, max(inset * 2, width - block_width - inset * 2))
                y = rng.randint(max(horizon, height - unit * 6), max(horizon, height - block_height - inset * 2))
                draw.rectangle(
                    (x, y, x + block_width, y + block_height),
                    fill=(*ink, 34 + int(strength * 42)),
                    outline=(*ink, 190),
                    width=max(1, unit // 10),
                )
                if index % 2 == 0:
                    draw.line((x, y, x + block_width, y + block_height), fill=(*accent, 210), width=max(1, unit // 12))

            label_height = max(28, int(height * 0.075))
            draw.rectangle((0, height - label_height, width, height), fill=(*ink, 232))
            try:
                font = ImageFont.truetype("DejaVuSans.ttf", max(11, int(label_height * 0.31)))
            except OSError:
                font = ImageFont.load_default()
            draw.text(
                (max(12, width // 45), height - label_height // 2),
                f"APERCU SIMULE / MOCK / SEED {request.seed}",
                fill="white",
                font=font,
                anchor="lm",
            )
            rendered = Image.alpha_composite(rendered.convert("RGBA"), overlay).convert("RGB")
            if request.edit_mask_path:
                with Image.open(request.edit_mask_path) as opened_mask:
                    mask = opened_mask.convert("L")
                    if mask.size != original_size:
                        raise RuntimeError("Manual mask dimensions do not match the source")
                    rendered = Image.composite(rendered, source, mask)
            if rendered.size != original_size:
                raise RuntimeError("Mock renderer changed source dimensions")
            rendered.save(request.output_path, format="PNG", optimize=False)

        output_hash = hashlib.sha256(request.output_path.read_bytes()).hexdigest()
        if output_hash == source_hash:
            request.output_path.unlink(missing_ok=True)
            raise RuntimeError("Mock renderer produced an identical output")

        return EditResult(
            output_path=request.output_path,
            provider=self.name,
            model=self.model,
            seed=request.seed,
            metadata={
                "simulated": True,
                "disclosure": "Aperçu simulé mock — ce rendu n'est pas une génération photoréaliste.",
                "provenance": {
                    "provider": self.name,
                    "model": self.model,
                    "renderer": "pillow-survey-composite-v2",
                    "workflow": request.workflow,
                    "source_sha256": source_hash,
                    "output_sha256": output_hash,
                    "style": style,
                    "intent": intent,
                    "transformation_strength": strength,
                    "seed": request.seed,
                },
            },
        )


class MockVisionProvider:
    async def analyse(self, image_path: Path) -> dict[str, Any]:
        await asyncio.sleep(0.05)
        return {
            "room_type": "living_room",
            "image_quality": "good",
            "lighting": "natural_soft",
            "camera_angle": "wide_front_view",
            "structural_elements": ["walls", "window", "fireplace", "radiator", "parquet_floor"],
            "modifiable_elements": ["empty_floor_area", "furniture", "lighting"],
            "risk_factors": ["large_window", "reflective_floor"],
            "provider": "mock",
            "simulated": True,
            "disclosure": "Analyse conceptuelle simulée — aucun modèle de vision n'a été exécuté.",
        }


class MockSegmentationProvider:
    async def segment(self, image_path: Path, concepts: list[str]) -> list[dict[str, Any]]:
        await asyncio.sleep(0.05)
        preserve = {"wall", "walls", "floor", "window", "door", "radiator", "fireplace", "ceiling"}
        return [
            {
                "concept": concept,
                "instance_id": f"{concept.replace(' ', '_')}_01",
                "mask_path": f"masks/{concept.replace(' ', '_')}_01.png",
                "action": "preserve" if concept.lower() in preserve else "edit",
                "editable": concept.lower() not in preserve,
            }
            for concept in concepts
        ]
