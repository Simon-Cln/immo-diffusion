from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class WorkflowDecision:
    name: str
    controls: tuple[str, ...]
    local_edit_only: bool = True


def choose_workflow(intent: str, *, has_furniture: bool, series: bool = False) -> WorkflowDecision:
    if series:
        return WorkflowDecision("project-series", ("project_memory", "style_references", "materials"))
    if "renov" in intent:
        return WorkflowDecision("renovation", ("surface_masks", "depth", "edges", "material_references"))
    if "replace" in intent:
        return WorkflowDecision("object-replacement", ("object_mask", "depth", "reference_image"))
    if has_furniture:
        return WorkflowDecision("furnished-room", ("furniture_masks", "preserve_mask", "depth", "edges"))
    return WorkflowDecision("empty-room", ("free_area_mask", "depth", "perspective", "style_reference"))
