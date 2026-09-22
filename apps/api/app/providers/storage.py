from __future__ import annotations

import uuid
from pathlib import Path
from typing import Any


class MockStorageProvider:
    def __init__(self) -> None:
        self.files: dict[str, bytes] = {}

    def save(self, content: bytes, filename: str, category: str, metadata: dict[str, Any]) -> dict[str, Any]:
        file_id = f"mock_{uuid.uuid4().hex}"
        self.files[file_id] = content
        return {"id": file_id, "filename": filename, "path": file_id, "size": len(content), "metadata": metadata}

    def get(self, file_id: str) -> Path:
        raise NotImplementedError("Mock storage returns bytes through its in-memory test helper")

    def delete(self, file_id: str) -> None:
        self.files.pop(file_id, None)


class S3StorageProvider:
    """Contract-ready adapter; importing an S3 SDK is deferred until configured."""

    def save(self, content: bytes, filename: str, category: str, metadata: dict[str, Any]) -> dict[str, Any]:
        raise RuntimeError("Install and configure an S3 adapter before selecting S3StorageProvider")

    def get(self, file_id: str) -> Path:
        raise RuntimeError("S3 objects must be streamed or downloaded to a managed temporary path")

    def delete(self, file_id: str) -> None:
        raise RuntimeError("Install and configure an S3 adapter before selecting S3StorageProvider")
