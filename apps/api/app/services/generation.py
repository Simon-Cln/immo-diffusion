from __future__ import annotations

import asyncio
import base64
import hashlib
import io
import unicodedata
import uuid
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import settings
from app.domain.models import GenerationStatus
from app.providers.base import EditRequest
from app.providers.factory import image_editor, segmentation_provider, vision_provider
from app.repositories.database import Database


class GenerationService:
    def __init__(self, database: Database):
        self.db = database

    @staticmethod
    def choose_workflow(request: dict) -> str:
        intent = unicodedata.normalize("NFKD", str(request.get("intent", "")).casefold())
        intent = "".join(character for character in intent if not unicodedata.combining(character))
        if "renov" in intent:
            return "renovation"
        if "replace" in intent or "remplac" in intent:
            return "object-replacement"
        if request.get("parameters", {}).get("existing_furniture"):
            return "furnished-room"
        return "empty-room"

    def create(self, request: dict) -> dict:
        workflow = self.choose_workflow(request)
        editor = image_editor()
        return self.db.create_generation(
            request["project_id"],
            request,
            workflow,
            editor.name,
            getattr(editor, "model", "not-configured"),
        )

    @staticmethod
    def _normalised_image(path: Path) -> Image.Image:
        try:
            with Image.open(path) as opened:
                image = ImageOps.exif_transpose(opened).convert("RGB")
                image.load()
                return image
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise RuntimeError(f"Invalid image output: {path.name}") from exc

    @staticmethod
    def _write_manual_mask(serialized: str | None, generation_id: str, expected_size: tuple[int, int]) -> Path | None:
        if not serialized:
            return None
        header, separator, encoded = serialized.partition(",")
        if not separator or not header.startswith("data:image/") or ";base64" not in header:
            raise ValueError("Manual mask must be a base64 image data URL")
        try:
            content = base64.b64decode(encoded, validate=True)
            with Image.open(io.BytesIO(content)) as opened:
                opened.load()
                if opened.size != expected_size:
                    raise ValueError("Manual mask dimensions must match the source image")
                mask = opened.getchannel("A") if "A" in opened.getbands() else opened.convert("L")
        except (ValueError, UnidentifiedImageError, OSError) as exc:
            if isinstance(exc, ValueError) and str(exc) == "Manual mask dimensions must match the source image":
                raise
            raise ValueError("Manual mask is not a valid image") from exc
        mask_dir = settings.data_dir / "masks"
        mask_dir.mkdir(parents=True, exist_ok=True)
        mask_path = mask_dir / f"{generation_id}.png"
        mask.save(mask_path, format="PNG")
        return mask_path

    async def process(self, generation_id: str) -> None:
        generation = self.db.get_generation(generation_id)
        if not generation:
            return
        output_paths: set[Path] = set()
        mask_path: Path | None = None
        try:
            steps = [
                (GenerationStatus.PREPROCESSING, 8, "Normalisation de l’image"),
                (GenerationStatus.ANALYSING, 20, "Compréhension multimodale"),
                (GenerationStatus.SEGMENTING, 35, "Segmentation conceptuelle"),
                (GenerationStatus.BUILDING_SCENE_GRAPH, 50, "Construction du graphe spatial"),
                (GenerationStatus.PLANNING_EDIT, 62, "Planification de l’édition"),
                (GenerationStatus.GENERATING, 76, "Génération contrôlée"),
                (GenerationStatus.CHECKING_QUALITY, 92, "Contrôle de fidélité"),
            ]
            for status, progress, message in steps:
                current = self.db.get_generation(generation_id)
                if current and current["cancel_requested"]:
                    self.db.update_generation(generation_id, GenerationStatus.CANCELLED, progress, message="Génération annulée")
                    return
                self.db.update_generation(generation_id, status, progress, message=message)
                await asyncio.sleep(0.18)

            request = generation["request"]
            source_asset = self.db.get_asset(request["source_asset_id"])
            if not source_asset or source_asset["project_id"] != generation["project_id"]:
                raise ValueError("Source asset does not belong to the generation project")
            source_path = Path(source_asset["path"])
            source_hash = hashlib.sha256(source_path.read_bytes()).hexdigest()
            source_image = self._normalised_image(source_path)
            source_pixels = source_image.tobytes()
            parameters = {**request.get("parameters", {})}
            mask_path = self._write_manual_mask(parameters.pop("manual_mask", None), generation_id, source_image.size)
            if mask_path:
                with Image.open(mask_path) as opened_mask:
                    mask_pixels = opened_mask.convert("L").tobytes()
            else:
                mask_pixels = None

            editor = image_editor()
            variants: list[dict] = []
            pixel_hashes: set[str] = set()
            last_result = None
            for index in range(int(request.get("variants", 1))):
                seed = int(request.get("seed", 1847)) + index
                output_path = settings.data_dir / "outputs" / f"{generation_id}-{index + 1}-{uuid.uuid4().hex[:8]}.png"
                output_paths.add(output_path)
                result = await editor.generate(EditRequest(
                    source_path=source_path,
                    output_path=output_path,
                    edit_mask_path=mask_path,
                    prompt=f"{request.get('intent')} in {request.get('style')} style",
                    workflow=generation["workflow"],
                    seed=seed,
                    references=request.get("references", []),
                    parameters={
                        **parameters,
                        "style": request.get("style"),
                        "intent": request.get("intent"),
                        "transformation_strength": request.get("transformation_strength", 0.35),
                    },
                ))
                last_result = result
                output_paths.add(result.output_path)

                if hashlib.sha256(source_path.read_bytes()).hexdigest() != source_hash:
                    raise RuntimeError("Provider mutated the immutable source image")
                output_image = self._normalised_image(result.output_path)
                if output_image.size != source_image.size:
                    raise RuntimeError("Provider changed source dimensions")
                output_pixels = output_image.tobytes()
                if output_pixels == source_pixels:
                    raise RuntimeError("Provider returned a pixel-identical output")
                if mask_pixels is not None:
                    for pixel_index, alpha in enumerate(mask_pixels):
                        if alpha == 0:
                            start = pixel_index * 3
                            if output_pixels[start:start + 3] != source_pixels[start:start + 3]:
                                raise RuntimeError("Provider modified pixels outside the manual mask")
                pixel_hash = hashlib.sha256(output_pixels).hexdigest()
                if pixel_hash in pixel_hashes:
                    raise RuntimeError("Provider returned duplicate variants for distinct seeds")
                pixel_hashes.add(pixel_hash)
                output_hash = hashlib.sha256(result.output_path.read_bytes()).hexdigest()
                provenance = {
                    **result.metadata.get("provenance", {}),
                    "provider": result.provider,
                    "model": result.model,
                    "workflow": generation["workflow"],
                    "source_asset_id": source_asset["id"],
                    "source_filename": source_asset["filename"],
                    "source_sha256": source_hash,
                    "output_sha256": output_hash,
                    "style": request.get("style"),
                    "intent": request.get("intent"),
                    "transformation_strength": request.get("transformation_strength"),
                    "seed": result.seed,
                    "manual_mask_applied": mask_path is not None,
                }
                variants.append({
                    "id": f"variant_{uuid.uuid4().hex[:12]}",
                    "path": str(result.output_path),
                    "url": f"/files/outputs/{result.output_path.name}",
                    "seed": result.seed,
                    "source_sha256": source_hash,
                    "output_sha256": output_hash,
                    "provenance": provenance,
                })

            first = variants[0]
            assert last_result is not None
            payload = {
                "variants": variants,
                "provider": first["provenance"]["provider"],
                "model": first["provenance"]["model"],
                "simulated": bool(last_result.metadata.get("simulated")),
                "provenance": {**first["provenance"], "variant_count": len(variants)},
                "disclaimer": last_result.metadata.get("disclosure", "Projection visuelle — vérifier le résultat avant usage."),
            }
            if not self.db.complete_generation_if_not_cancelled(generation_id, payload, "Projection terminée"):
                current = self.db.get_generation(generation_id)
                if current and current["cancel_requested"] and current["status"] not in {"cancelled", "completed"}:
                    self.db.update_generation(generation_id, GenerationStatus.CANCELLED, 92, message="Génération annulée")
                for path in output_paths:
                    path.unlink(missing_ok=True)
        except Exception as exc:  # boundary: persist provider failures
            for path in output_paths:
                path.unlink(missing_ok=True)
            current = self.db.get_generation(generation_id)
            if current and current["cancel_requested"]:
                self.db.update_generation(generation_id, GenerationStatus.CANCELLED, current["progress"], message="Génération annulée")
            elif current and current["status"] not in {"completed", "cancelled"}:
                self.db.update_generation(generation_id, GenerationStatus.FAILED, 100, error=str(exc), message="La génération a échoué")
        finally:
            if mask_path:
                mask_path.unlink(missing_ok=True)

    async def analyse(self, asset_path: Path) -> dict:
        analysis = await vision_provider().analyse(asset_path)
        analysis["segmentation"] = await segmentation_provider().segment(
            asset_path, ["wall", "floor", "ceiling", "window", "door", "radiator", "fireplace", "furniture", "empty area"],
        )
        return analysis
