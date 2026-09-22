from __future__ import annotations


WEIGHTS = {
    "structural_fidelity": 0.30,
    "mask_compliance": 0.25,
    "perspective_consistency": 0.20,
    "visual_realism": 0.15,
    "prompt_adherence": 0.10,
}


def overall_score(scores: dict[str, float]) -> float:
    """Weighted helper; provider confidence is advisory, never an absolute truth."""
    return round(sum(scores.get(name, 0.0) * weight for name, weight in WEIGHTS.items()), 4)
