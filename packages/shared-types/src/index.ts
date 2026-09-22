export type GenerationStatus =
  | "created" | "queued" | "preprocessing" | "analysing" | "segmenting"
  | "building_scene_graph" | "planning_edit" | "generating" | "checking_quality"
  | "repairing" | "completed" | "failed" | "cancelled";

export type QualityReport = {
  structural_fidelity: number;
  mask_compliance: number;
  perspective_consistency: number;
  visual_realism: number;
  prompt_adherence: number;
  overall_score: number;
  needs_repair: boolean;
};

export type ReferenceRole = "preserve_geometry" | "visual_style" | "furniture_reference" | "material_palette" | "project_consistency";
