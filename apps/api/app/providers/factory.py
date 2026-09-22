from __future__ import annotations

from app.config import settings
from app.providers.editors import CloudImageEditor, LocalImageEditor
from app.providers.mock import MockImageEditor, MockSegmentationProvider, MockVisionProvider


def image_editor():
    if settings.image_provider == "mock":
        return MockImageEditor(settings.data_dir / "fixtures")
    if settings.image_provider == "local":
        return LocalImageEditor()
    if settings.image_provider == "cloud":
        return CloudImageEditor()
    raise RuntimeError(f"Image provider '{settings.image_provider}' is not installed")


def vision_provider():
    if settings.vision_provider == "mock":
        return MockVisionProvider()
    raise RuntimeError(f"Vision provider '{settings.vision_provider}' is not installed")


def segmentation_provider():
    if settings.segmentation_provider == "mock":
        return MockSegmentationProvider()
    raise RuntimeError(f"Segmentation provider '{settings.segmentation_provider}' is not installed")
