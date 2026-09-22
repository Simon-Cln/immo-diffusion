from __future__ import annotations

import hashlib
import re
from pathlib import Path
from typing import Any

from app.config import settings


class LocalStorageProvider:
    def __init__(self, root: Path):
        self.root = root.resolve()

    def save(self, content: bytes, filename: str, category: str, metadata: dict[str, Any]) -> dict[str, Any]:
        safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", Path(filename).name)
        digest = hashlib.sha256(content).hexdigest()
        target = (self.root / category / f"{digest[:12]}-{safe_name}").resolve()
        if self.root not in target.parents:
            raise ValueError("Invalid storage target")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
        return {"filename": safe_name, "path": str(target), "sha256": digest, "size": len(content), "metadata": metadata}

    def get(self, file_id: str) -> Path:
        target = Path(file_id).resolve()
        if self.root not in target.parents or not target.exists():
            raise FileNotFoundError(file_id)
        return target

    def delete(self, file_id: str) -> None:
        target = self.get(file_id)
        target.unlink(missing_ok=True)


storage = LocalStorageProvider(settings.data_dir)
