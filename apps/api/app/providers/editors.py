from __future__ import annotations

import os

from .base import EditRequest, EditResult


class ProviderNotConfigured(RuntimeError):
    pass


class LocalImageEditor:
    """Adapter boundary for an open-weight runtime such as a local FLUX workflow."""

    name = "local"
    model = "not-configured"

    async def generate(self, request: EditRequest) -> EditResult:
        runtime = os.getenv("LOCAL_MODEL_RUNTIME")
        model_path = os.getenv("LOCAL_MODEL_PATH")
        if not runtime or not model_path:
            raise ProviderNotConfigured("LOCAL_MODEL_RUNTIME and LOCAL_MODEL_PATH are required")
        raise ProviderNotConfigured(f"No adapter is registered for local runtime '{runtime}'")


class CloudImageEditor:
    """Vendor-neutral cloud boundary; outbound transfer requires explicit UI disclosure."""

    name = "cloud"
    model = "not-configured"

    async def generate(self, request: EditRequest) -> EditResult:
        endpoint = os.getenv("CLOUD_IMAGE_ENDPOINT")
        if not endpoint:
            raise ProviderNotConfigured("CLOUD_IMAGE_ENDPOINT is required")
        raise ProviderNotConfigured("Register a cloud adapter before enabling IMAGE_PROVIDER=cloud")
