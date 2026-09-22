from __future__ import annotations

from enum import StrEnum
from typing import Any

from pydantic import BaseModel, Field


class GenerationStatus(StrEnum):
    CREATED = "created"
    QUEUED = "queued"
    PREPROCESSING = "preprocessing"
    ANALYSING = "analysing"
    SEGMENTING = "segmenting"
    BUILDING_SCENE_GRAPH = "building_scene_graph"
    PLANNING_EDIT = "planning_edit"
    GENERATING = "generating"
    CHECKING_QUALITY = "checking_quality"
    REPAIRING = "repairing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=140)
    description: str = Field(default="", max_length=1000)
    organization_id: str | None = None
    settings: dict[str, Any] = Field(default_factory=dict)


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=140)
    description: str | None = Field(default=None, max_length=1000)
    settings: dict[str, Any] | None = None


class Project(ProjectCreate):
    id: str
    created_at: str
    updated_at: str


class AnalysisCreate(BaseModel):
    asset_id: str
    provider: str = "mock"


class GenerationCreate(BaseModel):
    project_id: str
    room_id: str | None = None
    source_asset_id: str
    edit_plan_id: str | None = None
    style: str = "warm_contemporary"
    intent: str = "furnish_empty_room"
    transformation_strength: float = Field(default=0.35, ge=0, le=1)
    variants: int = Field(default=3, ge=1, le=4)
    seed: int = 1847
    references: list[dict[str, Any]] = Field(default_factory=list)
    parameters: dict[str, Any] = Field(default_factory=dict)


class Generation(BaseModel):
    id: str
    status: GenerationStatus
    progress: int = 0
    project_id: str
    request: GenerationCreate
    workflow: str
    provider: str
    model: str
    result: dict[str, Any] | None = None
    error: str | None = None
    created_at: str
    updated_at: str


class DocumentCreate(BaseModel):
    project_id: str | None = None
    asset_id: str | None = None
    data: dict[str, Any] = Field(default_factory=dict)


class DocumentUpdate(BaseModel):
    data: dict[str, Any]


class RepairCreate(BaseModel):
    issue: str = "local_artifact"
    mask_id: str | None = None
    instructions: str = "repair locally while preserving locked areas"


class ExportCreate(BaseModel):
    format: str = Field(default="jpeg", pattern="^(jpeg|png|webp)$")
    resolution: str = "source"
    include_logo: bool = False
    include_disclaimer: bool = True
