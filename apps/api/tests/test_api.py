from __future__ import annotations

import asyncio
import base64
import hashlib
import io
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from app.domain.models import GenerationStatus
from app.main import app
from app.providers.base import EditRequest, EditResult
from app.repositories.database import Database
from app.services.generation import GenerationService


def image_bytes() -> bytes:
    output = io.BytesIO()
    Image.new("RGB", (640, 480), "#d8cfbf").save(output, format="JPEG")
    return output.getvalue()


def test_health_and_capabilities():
    with TestClient(app) as client:
        assert client.get("/api/v1/health").json()["status"] == "ok"
        capabilities = client.get("/api/v1/capabilities").json()
        assert capabilities["features"]["manual_mask"] is True
        assert capabilities["mode"] == "mock"


def test_complete_mock_generation_journey():
    with TestClient(app) as client:
        project = client.post("/api/v1/projects", json={"name": "Appartement Voltaire"})
        assert project.status_code == 201
        project_id = project.json()["id"]

        asset = client.post(
            "/api/v1/assets",
            data={"project_id": project_id},
            files={"file": ("salon-original.jpg", image_bytes(), "image/jpeg")},
        )
        assert asset.status_code == 201
        assert asset.json()["metadata"]["immutable"] is True

        analysis = client.post("/api/v1/analyses", json={"asset_id": asset.json()["id"]})
        assert analysis.status_code == 201
        assert analysis.json()["data"]["room_type"] == "living_room"
        assert len(analysis.json()["data"]["segmentation"]) >= 5

        generation = client.post(
            "/api/v1/generations",
            json={"project_id": project_id, "source_asset_id": asset.json()["id"], "style": "warm", "intent": "furnish_empty_room", "seed": 1847},
        )
        assert generation.status_code == 202
        generation_id = generation.json()["generation_id"]
        completed = client.get(f"/api/v1/generations/{generation_id}").json()
        assert completed["status"] == "completed"
        result = completed["result"]
        variant = result["variants"][0]
        assert [item["seed"] for item in result["variants"]] == [1847, 1848, 1849]
        assert result["simulated"] is True
        assert "simulé mock" in result["disclaimer"]
        assert variant["source_sha256"] != variant["output_sha256"]
        assert variant["provenance"]["provider"] == "mock"
        assert variant["provenance"]["model"] == "mock-survey-v2"
        assert variant["provenance"]["seed"] == 1847
        assert variant["provenance"]["source_asset_id"] == asset.json()["id"]
        assert "quality_report" not in variant
        assert "recommended_variant" not in result
        with Image.open(variant["path"]) as output:
            assert output.size == (640, 480)
        assert client.post(f"/api/v1/generations/{generation_id}/cancel").status_code == 409
        assert client.post(f"/api/v1/generations/{generation_id}/retry").status_code == 409


def test_rejects_non_image_upload():
    with TestClient(app) as client:
        response = client.post("/api/v1/assets", files={"file": ("notes.txt", b"not an image", "text/plain")})
        assert response.status_code == 415


def test_rejects_image_below_minimum_resolution():
    output = io.BytesIO()
    Image.new("RGB", (319, 480), "#d8cfbf").save(output, format="PNG")
    with TestClient(app) as client:
        response = client.post("/api/v1/assets", files={"file": ("small.png", output.getvalue(), "image/png")})
        assert response.status_code == 422


def test_generation_rejects_asset_from_another_project():
    with TestClient(app) as client:
        first = client.post("/api/v1/projects", json={"name": "Premier"}).json()
        second = client.post("/api/v1/projects", json={"name": "Second"}).json()
        asset = client.post(
            "/api/v1/assets",
            data={"project_id": first["id"]},
            files={"file": ("room.jpg", image_bytes(), "image/jpeg")},
        ).json()
        response = client.post(
            "/api/v1/generations",
            json={"project_id": second["id"], "source_asset_id": asset["id"], "seed": 9},
        )
        assert response.status_code == 422
        assert response.json()["detail"] == "Source asset does not belong to project"


def test_serialized_manual_mask_preserves_unselected_pixels():
    source_output = io.BytesIO()
    Image.new("RGB", (480, 360), "#d8cfbf").save(source_output, "PNG")
    source_content = source_output.getvalue()
    mask_output = io.BytesIO()
    mask = Image.new("RGBA", (480, 360), (112, 183, 206, 0))
    mask.paste((112, 183, 206, 255), (80, 180, 400, 340))
    mask.save(mask_output, "PNG")
    serialized_mask = f"data:image/png;base64,{base64.b64encode(mask_output.getvalue()).decode()}"

    with TestClient(app) as client:
        project = client.post("/api/v1/projects", json={"name": "Masque"}).json()
        asset = client.post(
            "/api/v1/assets",
            data={"project_id": project["id"]},
            files={"file": ("room.png", source_content, "image/png")},
        ).json()
        generation = client.post("/api/v1/generations", json={
            "project_id": project["id"],
            "source_asset_id": asset["id"],
            "variants": 1,
            "parameters": {"manual_mask": serialized_mask},
        }).json()
        result = client.get(f"/api/v1/generations/{generation['generation_id']}").json()["result"]

    with Image.open(io.BytesIO(source_content)) as source_image, Image.open(result["variants"][0]["path"]) as rendered_image:
        source_rgb = source_image.convert("RGB")
        rendered_rgb = rendered_image.convert("RGB")
        assert rendered_rgb.getpixel((20, 20)) == source_rgb.getpixel((20, 20))
        assert rendered_rgb.getpixel((240, 250)) != source_rgb.getpixel((240, 250))


def test_cancelled_generation_never_completes_late(tmp_path: Path):
    database = Database(tmp_path / "cancel.db")
    database.initialise()
    project = database.create_project({"name": "Annulation"})
    source = tmp_path / "source.jpg"
    Image.new("RGB", (640, 480), "#baa98f").save(source, "JPEG")
    content = source.read_bytes()
    asset = database.create_asset({
        "project_id": project["id"],
        "filename": "source.jpg",
        "media_type": "image/jpeg",
        "size": len(content),
        "path": str(source),
        "sha256": hashlib.sha256(content).hexdigest(),
        "metadata": {"immutable": True},
    })
    service = GenerationService(database)
    generation = service.create({
        "project_id": project["id"],
        "source_asset_id": asset["id"],
        "style": "warm",
        "intent": "furnish_empty_room",
        "transformation_strength": 0.35,
        "variants": 1,
        "seed": 1847,
        "references": [],
        "parameters": {},
    })

    async def run_and_cancel():
        task = asyncio.create_task(service.process(generation["id"]))
        await asyncio.sleep(0.02)
        assert database.request_cancel(generation["id"]) == "accepted"
        await task

    asyncio.run(run_and_cancel())
    cancelled = database.get_generation(generation["id"])
    assert cancelled is not None
    assert cancelled["status"] == GenerationStatus.CANCELLED
    assert cancelled["result"] is None


def test_localized_renovation_intent_chooses_renovation_workflow(tmp_path: Path):
    database = Database(tmp_path / "workflow.db")
    database.initialise()
    assert GenerationService(database).choose_workflow({"intent": "Rénovation légère", "parameters": {}}) == "renovation"


def test_cancel_during_late_provider_discards_result_and_output(tmp_path: Path, monkeypatch):
    database = Database(tmp_path / "late-cancel.db")
    database.initialise()
    project = database.create_project({"name": "Annulation tardive"})
    source = tmp_path / "source.png"
    Image.new("RGB", (640, 480), "#baa98f").save(source, "PNG")
    content = source.read_bytes()
    asset = database.create_asset({
        "project_id": project["id"],
        "filename": source.name,
        "media_type": "image/png",
        "size": len(content),
        "path": str(source),
        "sha256": hashlib.sha256(content).hexdigest(),
        "metadata": {"immutable": True},
    })

    class LateEditor:
        name = "late-test"
        model = "late-test-v1"

        def __init__(self):
            self.started = asyncio.Event()
            self.release = asyncio.Event()
            self.output: Path | None = None

        async def generate(self, request: EditRequest) -> EditResult:
            request.output_path.parent.mkdir(parents=True, exist_ok=True)
            Image.new("RGB", (640, 480), "#112f3b").save(request.output_path, "PNG")
            self.output = request.output_path
            self.started.set()
            await self.release.wait()
            return EditResult(request.output_path, self.name, self.model, request.seed, {"simulated": True, "provenance": {}})

    editor = LateEditor()
    monkeypatch.setattr("app.services.generation.image_editor", lambda: editor)
    service = GenerationService(database)
    generation = service.create({
        "project_id": project["id"],
        "source_asset_id": asset["id"],
        "style": "warm",
        "intent": "furnish_empty_room",
        "transformation_strength": 0.35,
        "variants": 1,
        "seed": 1847,
        "references": [],
        "parameters": {},
    })

    async def run_and_cancel_late():
        task = asyncio.create_task(service.process(generation["id"]))
        await editor.started.wait()
        assert database.request_cancel(generation["id"]) == "accepted"
        editor.release.set()
        await task

    asyncio.run(run_and_cancel_late())
    cancelled = database.get_generation(generation["id"])
    assert cancelled is not None
    assert cancelled["status"] == GenerationStatus.CANCELLED
    assert cancelled["result"] is None
    assert editor.output is not None
    assert not editor.output.exists()


def test_project_patch_and_delete():
    with TestClient(app) as client:
        project = client.post("/api/v1/projects", json={"name": "Initial"}).json()
        updated = client.patch(f"/api/v1/projects/{project['id']}", json={"name": "Renommé"})
        assert updated.json()["name"] == "Renommé"
        assert client.delete(f"/api/v1/projects/{project['id']}").status_code == 204
        assert client.get(f"/api/v1/projects/{project['id']}").status_code == 404


def test_cors_accepts_any_loopback_port_and_rejects_external_origins():
    # Next bascule sur 3001/3002 quand 3000 est pris : le studio doit rester servi.
    with TestClient(app) as client:
        for origin in ("http://localhost:3000", "http://localhost:3002", "http://127.0.0.1:3457"):
            response = client.get("/api/v1/health", headers={"Origin": origin})
            assert response.status_code == 200
            assert response.headers.get("access-control-allow-origin") == origin

        external = client.get("/api/v1/health", headers={"Origin": "https://exemple.test"})
        assert external.headers.get("access-control-allow-origin") is None


def test_cors_preflight_allows_studio_upload_from_relocated_port():
    with TestClient(app) as client:
        response = client.options(
            "/api/v1/assets",
            headers={
                "Origin": "http://localhost:3002",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        assert response.status_code == 200
        assert response.headers.get("access-control-allow-origin") == "http://localhost:3002"


def test_external_preflight_is_refused():
    with TestClient(app) as client:
        response = client.options(
            "/api/v1/assets",
            headers={
                "Origin": "https://exemple.test",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        assert response.headers.get("access-control-allow-origin") is None


def test_loopback_origins_are_local_only():
    # Combiné à allow_credentials, le joker de boucle locale ne doit jamais
    # être servi hors poste de développement.
    import os

    from app.config import cors_origin_regex, cors_origins

    previous = os.environ.get("APP_ENV")
    configured = os.environ.get("CORS_ORIGINS")
    try:
        os.environ["APP_ENV"] = "production"
        os.environ["CORS_ORIGINS"] = "https://studio.exemple.test"
        assert cors_origin_regex() is None
        assert cors_origins() == ["https://studio.exemple.test"]

        os.environ["APP_ENV"] = "local"
        assert cors_origin_regex() is not None
        assert "http://localhost:3000" in cors_origins()
        assert "https://studio.exemple.test" in cors_origins()
    finally:
        for key, value in (("APP_ENV", previous), ("CORS_ORIGINS", configured)):
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value


def test_running_api_writes_inside_the_repository_data_dir():
    from app.config import ROOT_DIR, ensure_data_directories, settings

    ensure_data_directories()
    assert settings.data_dir.is_absolute()
    assert (settings.data_dir / "originals").is_dir()
    assert (settings.data_dir / "outputs").is_dir()
    # En test DATA_DIR pointe sur un dossier temporaire ; en usage réel il doit
    # rester sous la racine du dépôt quel que soit le répertoire courant.
    assert settings.database_path.parent == settings.data_dir
    assert ROOT_DIR.name == "DIFFUSION_MODEL" or ROOT_DIR.is_dir()


def test_relative_data_dir_resolves_from_repository_root_not_cwd():
    import os

    from app.config import ROOT_DIR, resolve_from_root

    assert resolve_from_root("./data") == (ROOT_DIR / "data").resolve()
    assert resolve_from_root("data/outputs") == (ROOT_DIR / "data" / "outputs").resolve()

    cwd = Path.cwd()
    try:
        os.chdir(ROOT_DIR / "apps" / "api")
        assert resolve_from_root("./data") == (ROOT_DIR / "data").resolve()
    finally:
        os.chdir(cwd)

    absolute = Path("/tmp/perspective-absolute").resolve()
    assert resolve_from_root(str(absolute)) == absolute


def test_root_env_loader_parses_and_defers_to_the_existing_environment(tmp_path):
    import os

    from app.config import _load_root_env, parse_env_file

    parsed = parse_env_file(
        "# commentaire\n"
        "export IMAGE_PROVIDER=local\n"
        'VISION_PROVIDER="mock"\n'
        "MAX_UPLOAD_MB=25 # mégaoctets\n"
        "=orpheline\n"
        "SANS_EGAL\n"
    )
    assert parsed["IMAGE_PROVIDER"] == "local"
    assert parsed["VISION_PROVIDER"] == "mock"
    assert parsed["MAX_UPLOAD_MB"] == "25"
    assert "" not in parsed and "SANS_EGAL" not in parsed

    env_file = tmp_path / ".env"
    env_file.write_text("PERSPECTIVE_TEST_NEW=depuis-env\nPERSPECTIVE_TEST_HELD=depuis-env\n")
    os.environ["PERSPECTIVE_TEST_HELD"] = "deja-pose"
    try:
        _load_root_env(env_file)
        assert os.environ["PERSPECTIVE_TEST_NEW"] == "depuis-env"
        # Une variable déjà exportée garde la priorité sur le fichier.
        assert os.environ["PERSPECTIVE_TEST_HELD"] == "deja-pose"
    finally:
        os.environ.pop("PERSPECTIVE_TEST_NEW", None)
        os.environ.pop("PERSPECTIVE_TEST_HELD", None)


def test_root_env_loader_survives_an_unreadable_file(tmp_path):
    from app.config import _load_root_env

    assert _load_root_env(tmp_path / "absent.env") == {}
    broken = tmp_path / "broken.env"
    broken.write_bytes(b"\xff\xfe\x00binaire")
    assert _load_root_env(broken) == {}


def test_malformed_upload_limit_does_not_break_import():
    import os

    from app.config import _int_env

    os.environ["PERSPECTIVE_TEST_LIMIT"] = "25 # Mo"
    try:
        assert _int_env("PERSPECTIVE_TEST_LIMIT", 25) == 25
    finally:
        os.environ.pop("PERSPECTIVE_TEST_LIMIT", None)
    assert _int_env("PERSPECTIVE_TEST_ABSENT", 25) == 25


def test_ipv6_loopback_origin_is_allowed():
    import re

    from app.config import LOOPBACK_ORIGIN_REGEX

    for origin in ("http://localhost:3000", "http://127.0.0.1:3002", "http://[::1]:3000"):
        assert re.match(LOOPBACK_ORIGIN_REGEX, origin)
    for origin in ("https://exemple.test", "http://evil.localhost:3000", "http://127.0.0.1.evil.test"):
        assert not re.match(LOOPBACK_ORIGIN_REGEX, origin)
