from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Protocol


@dataclass
class EditRequest:
    source_path: Path
    output_path: Path
    prompt: str
    workflow: str
    seed: int
    edit_mask_path: Path | None = None
    preserve_mask_path: Path | None = None
    depth_path: Path | None = None
    edge_path: Path | None = None
    references: list[dict[str, Any]] = field(default_factory=list)
    parameters: dict[str, Any] = field(default_factory=dict)


@dataclass
class EditResult:
    output_path: Path
    provider: str
    model: str
    seed: int
    metadata: dict[str, Any] = field(default_factory=dict)


class ImageEditor(Protocol):
    async def generate(self, request: EditRequest) -> EditResult: ...


class VisionProvider(Protocol):
    async def analyse(self, image_path: Path) -> dict[str, Any]: ...


class SegmentationProvider(Protocol):
    async def segment(self, image_path: Path, concepts: list[str]) -> list[dict[str, Any]]: ...


class StorageProvider(Protocol):
    def save(self, content: bytes, filename: str, category: str, metadata: dict[str, Any]) -> dict[str, Any]: ...
    def get(self, file_id: str) -> Path: ...
    def delete(self, file_id: str) -> None: ...
