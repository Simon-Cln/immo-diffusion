from __future__ import annotations

import asyncio
import io
import json
from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse, StreamingResponse
from PIL import Image, ImageDraw, ImageFont, ImageOps, UnidentifiedImageError

from app.config import settings
from app.domain.models import (
    AnalysisCreate,
    DocumentCreate,
    DocumentUpdate,
    ExportCreate,
    GenerationCreate,
    ProjectCreate,
    ProjectUpdate,
    RepairCreate,
)
from app.repositories.database import Database
from app.services.generation import GenerationService
from app.services.storage import storage


router = APIRouter(prefix="/api/v1")
ALLOWED_MEDIA = {"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"}
TERMINAL = {"completed", "failed", "cancelled"}


def database(request: Request) -> Database:
    return request.app.state.db


def get_or_404(value: Any, detail: str = "Resource not found") -> Any:
    if value is None:
        raise HTTPException(status_code=404, detail=detail)
    return value


@router.post("/projects", status_code=status.HTTP_201_CREATED)
def create_project(payload: ProjectCreate, request: Request):
    return database(request).create_project(payload.model_dump())


@router.get("/projects")
def list_projects(request: Request):
    return {"items": database(request).list_projects()}


@router.get("/projects/{project_id}")
def get_project(project_id: str, request: Request):
    return get_or_404(database(request).get_project(project_id), "Project not found")


@router.patch("/projects/{project_id}")
def update_project(project_id: str, payload: ProjectUpdate, request: Request):
    return get_or_404(database(request).update_project(project_id, payload.model_dump(exclude_unset=True)), "Project not found")


@router.delete("/projects/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: str, request: Request):
    if not database(request).delete_project(project_id):
        raise HTTPException(status_code=404, detail="Project not found")


@router.post("/assets", status_code=status.HTTP_201_CREATED)
async def create_asset(
    request: Request,
    file: Annotated[UploadFile, File()],
    project_id: Annotated[str | None, Form()] = None,
):
    if file.content_type not in ALLOWED_MEDIA:
        raise HTTPException(status_code=415, detail="Unsupported image format")
    content = await file.read(settings.max_upload_mb * 1024 * 1024 + 1)
    if len(content) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"Image exceeds {settings.max_upload_mb} MB")
    try:
        with Image.open(io.BytesIO(content)) as image:
            image.verify()
        with Image.open(io.BytesIO(content)) as image:
            width, height = image.size
            if width < 320 or height < 320:
                raise HTTPException(status_code=422, detail="Image resolution is too small")
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(status_code=422, detail="Invalid image payload") from exc

    if project_id is not None:
        get_or_404(database(request).get_project(project_id), "Project not found")

    saved = storage.save(content, file.filename or "image", "originals", {"immutable": True, "width": width, "height": height})
    row = database(request).create_asset({**saved, "project_id": project_id, "media_type": file.content_type})
    return {**row, "url": f"/files/originals/{Path(row['path']).name}", "versions": ["original"]}


@router.get("/assets/{asset_id}")
def get_asset(asset_id: str, request: Request):
    asset = get_or_404(database(request).get_asset(asset_id), "Asset not found")
    return {**asset, "url": f"/files/originals/{Path(asset['path']).name}"}


@router.delete("/assets/{asset_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_asset(asset_id: str, request: Request):
    asset = get_or_404(database(request).delete_asset(asset_id), "Asset not found")
    storage.delete(asset["path"])


@router.post("/analyses", status_code=status.HTTP_201_CREATED)
async def create_analysis(payload: AnalysisCreate, request: Request):
    db = database(request)
    asset = get_or_404(db.get_asset(payload.asset_id), "Asset not found")
    data = await GenerationService(db).analyse(Path(asset["path"]))
    return db.create_document("analysis", {"asset_id": payload.asset_id, "project_id": asset["project_id"], "data": data})


@router.get("/analyses/{analysis_id}")
def get_analysis(analysis_id: str, request: Request):
    return get_or_404(database(request).get_document(analysis_id, "analysis"), "Analysis not found")


def document_routes(kind: str):
    async def create(payload: DocumentCreate, request: Request):
        return database(request).create_document(kind, payload.model_dump())

    async def get(doc_id: str, request: Request):
        return get_or_404(database(request).get_document(doc_id, kind), f"{kind} not found")

    async def update(doc_id: str, payload: DocumentUpdate, request: Request):
        current = get_or_404(database(request).get_document(doc_id, kind), f"{kind} not found")
        merged = {**current["data"], **payload.data}
        return database(request).update_document(doc_id, merged)

    return create, get, update


for _path, _kind, _patchable in [
    ("scene-graphs", "scene_graph", False),
    ("masks", "mask", True),
    ("edit-plans", "edit_plan", True),
]:
    create_handler, get_handler, update_handler = document_routes(_kind)
    router.add_api_route(f"/{_path}", create_handler, methods=["POST"], status_code=201, name=f"create_{_kind}")
    router.add_api_route(f"/{_path}/{{doc_id}}", get_handler, methods=["GET"], name=f"get_{_kind}")
    if _patchable:
        router.add_api_route(f"/{_path}/{{doc_id}}", update_handler, methods=["PATCH"], name=f"update_{_kind}")


@router.post("/generations", status_code=status.HTTP_202_ACCEPTED)
async def create_generation(payload: GenerationCreate, background: BackgroundTasks, request: Request):
    db = database(request)
    get_or_404(db.get_project(payload.project_id), "Project not found")
    source_asset = get_or_404(db.get_asset(payload.source_asset_id), "Source asset not found")
    if source_asset["project_id"] != payload.project_id:
        raise HTTPException(status_code=422, detail="Source asset does not belong to project")
    generation = GenerationService(db).create(payload.model_dump())
    background.add_task(GenerationService(db).process, generation["id"])
    return {
        "generation_id": generation["id"],
        "status": generation["status"],
        "project_id": generation["project_id"],
        "estimated_steps": ["analysis", "segmentation", "geometry", "generation", "quality_check"],
    }


@router.get("/generations/{generation_id}")
def get_generation(generation_id: str, request: Request):
    return get_or_404(database(request).get_generation(generation_id), "Generation not found")


@router.get("/generations/{generation_id}/events")
async def generation_events(generation_id: str, request: Request):
    db = database(request)
    get_or_404(db.get_generation(generation_id), "Generation not found")

    async def stream():
        last_id = 0
        while True:
            if await request.is_disconnected():
                break
            events = db.list_events(generation_id, last_id)
            for event in events:
                last_id = event["id"]
                yield f"id: {last_id}\nevent: progress\ndata: {json.dumps(event)}\n\n"
            current = db.get_generation(generation_id)
            if current and current["status"] in TERMINAL and not events:
                yield f"event: end\ndata: {json.dumps({'status': current['status']})}\n\n"
                break
            await asyncio.sleep(0.35)

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.post("/generations/{generation_id}/cancel", status_code=202)
def cancel_generation(generation_id: str, request: Request):
    outcome = database(request).request_cancel(generation_id)
    if outcome == "not_found":
        raise HTTPException(status_code=404, detail="Generation not found")
    if outcome == "terminal":
        raise HTTPException(status_code=409, detail="Terminal generation cannot be cancelled")
    return {"generation_id": generation_id, "cancel_requested": True}


@router.post("/generations/{generation_id}/retry", status_code=202)
async def retry_generation(generation_id: str, background: BackgroundTasks, request: Request):
    db = database(request)
    previous = get_or_404(db.get_generation(generation_id), "Generation not found")
    if previous["status"] not in {"failed", "cancelled"}:
        raise HTTPException(status_code=409, detail="Only failed or cancelled generations can be retried")
    generation = GenerationService(db).create(previous["request"])
    background.add_task(GenerationService(db).process, generation["id"])
    return {"generation_id": generation["id"], "status": generation["status"], "retry_of": generation_id}


def find_variant(db: Database, variant_id: str) -> tuple[dict[str, Any], dict[str, Any]]:
    with db._lock:
        rows = db._connection.execute("SELECT id FROM generations WHERE result_json IS NOT NULL ORDER BY created_at DESC").fetchall()
    for row in rows:
        generation = db.get_generation(row["id"])
        for variant in (generation or {}).get("result", {}).get("variants", []):
            if variant["id"] == variant_id:
                return generation, variant  # type: ignore[return-value]
    raise HTTPException(status_code=404, detail="Variant not found")


@router.get("/variants/{variant_id}")
def get_variant(variant_id: str, request: Request):
    generation, variant = find_variant(database(request), variant_id)
    return {**variant, "generation_id": generation["id"]}


@router.post("/variants/{variant_id}/repair", status_code=202)
def repair_variant(variant_id: str, payload: RepairCreate, request: Request):
    db = database(request)
    generation, variant = find_variant(db, variant_id)
    repair = db.create_document("repair", {"project_id": generation["project_id"], "data": {**payload.model_dump(), "variant_id": variant["id"], "status": "queued", "scope": "local_only"}})
    return repair


@router.post("/variants/{variant_id}/export", status_code=201)
def export_variant(variant_id: str, payload: ExportCreate, request: Request):
    db = database(request)
    generation, variant = find_variant(db, variant_id)
    source = Path(variant["path"])
    if not source.exists():
        raise HTTPException(status_code=404, detail="Variant file not found")
    with Image.open(source) as opened:
        image = ImageOps.exif_transpose(opened).convert("RGB")
        text = "Projection visuelle — les volumes et éléments structurels sont conservés."
        padding = max(8, min(20, image.width // 20))
        font_size = max(10, min(18, image.width // 18))
        measure = ImageDraw.Draw(Image.new("RGB", (1, 1)))
        while True:
            try:
                font = ImageFont.truetype("DejaVuSans.ttf", font_size)
            except OSError:
                font = ImageFont.load_default()
            words = text.split()
            lines: list[str] = []
            current = ""
            for word in words:
                candidate = f"{current} {word}".strip()
                width = measure.textbbox((0, 0), candidate, font=font)[2]
                if current and width > max(1, image.width - padding * 2):
                    lines.append(current)
                    current = word
                else:
                    current = candidate
            if current:
                lines.append(current)
            longest = max((measure.textbbox((0, 0), line, font=font)[2] for line in lines), default=0)
            if longest <= image.width - padding * 2 or font_size <= 8:
                break
            font_size -= 1
        line_height = max(font_size + 4, font.getbbox("Ag")[3] - font.getbbox("Ag")[1] + 4)
        banner_height = max(44, padding * 2 + line_height * len(lines))
        exported = Image.new("RGB", (image.width, image.height + banner_height), "#23231f")
        exported.paste(image, (0, 0))
        draw = ImageDraw.Draw(exported)
        y = image.height + padding
        for line in lines:
            draw.text((padding, y), line, fill="white", font=font)
            y += line_height
        export_id = f"export_{variant_id.removeprefix('variant_')}"
        target = settings.data_dir / "exports" / f"{export_id}.{payload.format}"
        save_format = "JPEG" if payload.format == "jpeg" else payload.format.upper()
        exported.save(target, format=save_format, quality=94)
    document = db.create_document("export", {"project_id": generation["project_id"], "data": {"variant_id": variant_id, "path": str(target), **payload.model_dump(), "disclaimer_applied": True}})
    return {**document, "download_url": f"/api/v1/exports/{document['id']}/download"}


@router.get("/exports/{export_id}/download")
def download_export(export_id: str, request: Request):
    export = get_or_404(database(request).get_document(export_id, "export"), "Export not found")
    return FileResponse(export["data"]["path"], filename=Path(export["data"]["path"]).name)


@router.get("/styles")
def styles():
    return {"items": [
        {"id": "contemporary", "label": "Contemporain"}, {"id": "scandinavian", "label": "Scandinave"},
        {"id": "warm", "label": "Chaleureux"}, {"id": "minimal", "label": "Minimaliste"},
        {"id": "haussmannian", "label": "Haussmannien"}, {"id": "natural", "label": "Naturel"},
    ]}


@router.get("/providers")
def providers():
    return {"image": settings.image_provider, "vision": settings.vision_provider, "segmentation": settings.segmentation_provider, "available": {"image": ["mock", "local", "cloud"], "segmentation": ["mock", "sam31", "alternative", "manual"]}}


@router.get("/capabilities")
def capabilities():
    return settings.capabilities()


@router.get("/health")
def health():
    return {"status": "ok", "mode": settings.image_provider, "storage": "local", "database": "sqlite"}
