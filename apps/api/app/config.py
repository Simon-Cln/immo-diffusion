from __future__ import annotations

import os
import platform
from dataclasses import dataclass
from pathlib import Path


ROOT_DIR = Path(__file__).resolve().parents[3]


def parse_env_file(text: str) -> dict[str, str]:
    """Parseur .env minimal et tolérant : un fichier malformé ne doit jamais
    empêcher l'API de démarrer."""
    values: dict[str, str] = {}
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        if line.startswith("export "):
            line = line[len("export "):].lstrip()
        key, _, value = line.partition("=")
        key = key.strip()
        if not key:
            continue
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        elif " #" in value:
            value = value.split(" #", 1)[0].rstrip()
        values[key] = value
    return values


def _load_root_env(env_file: Path | None = None) -> dict[str, str]:
    """Read the repository .env so `make api` and `uvicorn` behave like `pnpm dev`.
    Les variables déjà présentes dans l'environnement gardent la priorité."""
    env_file = env_file or (ROOT_DIR / ".env")
    try:
        text = env_file.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError):
        return {}
    values = parse_env_file(text)
    for key, value in values.items():
        os.environ.setdefault(key, value)
    return values


_load_root_env()


def resolve_from_root(value: str) -> Path:
    """Resolve a configured path against the repository root, never the process CWD."""
    candidate = Path(value).expanduser()
    if not candidate.is_absolute():
        candidate = ROOT_DIR / candidate
    return candidate.resolve()


# Next peut être servi sur la boucle IPv6 comme IPv4.
LOOPBACK_ORIGIN_REGEX = r"^http://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$"


def is_local_env() -> bool:
    return os.getenv("APP_ENV", "local").lower() in {"local", "development", "dev", "test"}


def cors_origins() -> list[str]:
    """Origines explicitement autorisées. Hors poste de développement, seules
    celles déclarées dans CORS_ORIGINS sont admises."""
    configured = os.getenv("CORS_ORIGINS", "")
    origins = [item.strip() for item in configured.split(",") if item.strip()]
    if is_local_env():
        for port in ("3000", "3001", "3002"):
            for host in ("localhost", "127.0.0.1"):
                origins.append(f"http://{host}:{port}")
    return list(dict.fromkeys(origins))


def cors_origin_regex() -> str | None:
    """Tout port de boucle locale, parce que Next bascule sur 3001/3002 quand
    3000 est pris. Jamais activé hors environnement local : combiné à
    allow_credentials, il autoriserait n'importe quelle page locale."""
    return LOOPBACK_ORIGIN_REGEX if is_local_env() else None


def _int_env(key: str, fallback: int) -> int:
    """Une valeur malformée ne doit pas faire échouer l'import de l'application."""
    try:
        return int(str(os.getenv(key, fallback)).strip())
    except (TypeError, ValueError):
        return fallback


@dataclass(frozen=True)
class Settings:
    app_env: str = os.getenv("APP_ENV", "local")
    data_dir: Path = resolve_from_root(os.getenv("DATA_DIR") or str(ROOT_DIR / "data"))
    image_provider: str = os.getenv("IMAGE_PROVIDER", "mock")
    segmentation_provider: str = os.getenv("SEGMENTATION_PROVIDER", "mock")
    vision_provider: str = os.getenv("VISION_PROVIDER", "mock")
    enable_sam31: bool = os.getenv("ENABLE_SAM31", "false").lower() == "true"
    enable_depth: bool = os.getenv("ENABLE_DEPTH", "true").lower() == "true"
    enable_quality_check: bool = os.getenv("ENABLE_QUALITY_CHECK", "true").lower() == "true"
    enable_auto_repair: bool = os.getenv("ENABLE_AUTO_REPAIR", "false").lower() == "true"
    max_upload_mb: int = _int_env("MAX_UPLOAD_MB", 25)

    @property
    def database_path(self) -> Path:
        return self.data_dir / "app.db"

    def capabilities(self) -> dict[str, object]:
        machine = platform.machine().lower()
        apple_silicon = platform.system() == "Darwin" and machine in {"arm64", "aarch64"}
        return {
            "mode": self.image_provider,
            "runtime": {
                "platform": platform.system().lower(),
                "architecture": machine,
                "apple_silicon": apple_silicon,
                "mps_candidate": apple_silicon,
                "cuda_candidate": False,
                "device": os.getenv("LOCAL_DEVICE", "auto"),
            },
            "features": {
                "upload": True,
                "manual_mask": True,
                "concept_segmentation": self.enable_sam31 or self.segmentation_provider == "mock",
                "depth": self.enable_depth,
                "quality_check": self.enable_quality_check,
                "auto_repair": self.enable_auto_repair,
                "multi_reference": os.getenv("IMAGE_ENABLE_MULTI_REFERENCE", "true").lower() == "true",
                "control": os.getenv("IMAGE_ENABLE_CONTROL", "true").lower() == "true",
            },
        }


settings = Settings()


def ensure_data_directories() -> None:
    for folder in (
        "originals", "working", "previews", "masks", "depth", "edges", "scene-graphs",
        "edit-plans", "outputs", "repairs", "exports", "fixtures",
    ):
        (settings.data_dir / folder).mkdir(parents=True, exist_ok=True)
