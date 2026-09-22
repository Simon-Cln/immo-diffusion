from dataclasses import dataclass


@dataclass(frozen=True)
class RepairPolicy:
    max_attempts: int = 2
    always_local: bool = True
    lock_unaffected_regions: bool = True
    keep_only_if_score_improves: bool = True
