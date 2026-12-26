# 0005 — Cheap estimators with a measured noise floor

## Context
Structural checks need lines, vanishing points, outlines and depth. Learned
estimators are noisy; without a noise floor their output cannot support a
claim.

## Decision
Use classical line detection for edges and vanishing points, and a small
permissively licensed monocular depth model for depth agreement. Every check
is calibrated on unchanged pairs first; a check is only reported as failed
when it exceeds both its tolerance and its noise floor. Estimator licences are
confirmed at the source and listed in the documentation before use.

## Consequences
- Verification runs on CPU.
- Checks that cannot be separated from noise are dropped and the reason is
  written in the journal.
- Metric scale (is the sofa a plausible size) is not addressed.
