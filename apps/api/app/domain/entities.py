from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class Entity(BaseModel):
    id: str
    created_at: datetime
    updated_at: datetime | None = None


class User(Entity):
    email: str
    display_name: str


class Organization(Entity):
    name: str


class Membership(Entity):
    user_id: str
    organization_id: str
    role: Literal["owner", "admin", "editor", "viewer"]


class Room(Entity):
    project_id: str
    name: str
    room_type: str | None = None


class Asset(Entity):
    project_id: str
    room_id: str | None = None
    kind: Literal["original", "working", "preview", "mask", "depth", "edge", "output", "export"]
    path: str
    sha256: str
    metadata: dict[str, Any] = Field(default_factory=dict)


class Analysis(Entity):
    asset_id: str
    provider: str
    result: dict[str, Any]
    user_corrections: dict[str, Any] = Field(default_factory=dict)


class Segmentation(Entity):
    asset_id: str
    provider: str
    concepts: list[str]


class Mask(Entity):
    segmentation_id: str | None = None
    asset_id: str
    concept: str
    instance_id: str
    path: str
    confidence: float | None = None
    action: Literal["preserve", "edit", "remove", "ignore"]
    editable: bool


class SceneGeometry(Entity):
    asset_id: str
    depth_path: str | None = None
    edge_path: str | None = None
    camera_estimate: dict[str, Any] = Field(default_factory=dict)
    planes: dict[str, Any] = Field(default_factory=dict)
    perspective_constraints: list[dict[str, Any]] = Field(default_factory=list)


class SceneGraph(Entity):
    room_id: str
    geometry_id: str
    objects: list[dict[str, Any]]
    relations: list[dict[str, Any]]
    locked_ids: list[str]


class EditPlan(Entity):
    project_id: str
    intent: str
    transformation_strength: float
    preserve: list[str]
    modify: list[str]
    add: list[dict[str, Any]]
    forbidden_changes: list[str]


class Generation(Entity):
    project_id: str
    room_id: str | None = None
    source_asset_id: str
    edit_plan_id: str | None = None
    provider: str
    model: str
    workflow: str
    parameters: dict[str, Any]
    seed: int
    status: str


class GenerationVariant(Entity):
    generation_id: str
    output_asset_id: str
    rank: int | None = None


class QualityReport(Entity):
    variant_id: str
    scores: dict[str, float]
    warnings: list[str]
    recommendation: Literal["accepted", "repair", "rejected"]


class Repair(Entity):
    variant_id: str
    mask_id: str
    attempt: int
    status: str


class Export(Entity):
    variant_id: str
    asset_id: str
    format: str
    disclaimer_applied: bool


class ProviderConfiguration(Entity):
    organization_id: str | None = None
    provider_type: Literal["vision", "segmentation", "image", "storage"]
    provider: str
    capabilities: dict[str, bool]
    enabled: bool = False


class UsageRecord(Entity):
    organization_id: str | None = None
    user_id: str | None = None
    generation_id: str | None = None
    operation: str
    units: float
    metadata: dict[str, Any] = Field(default_factory=dict)
