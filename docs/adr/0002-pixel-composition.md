# 0002 — Enforce the outside-mask invariant by pixel composition

## Context
Latent editors change pixels everywhere, if only through the VAE round-trip.
"Mostly unchanged" cannot be stated as a guarantee.

## Decision
After decoding, the result is composed with the source in pixel space through
the free-region mask, so pixels outside it are bit-identical to the source.
The invariant is asserted on every run with a vectorised comparison. Where the
sampler exposes a per-step hook, locked content is also re-imposed in latent
space during sampling; this improves coherence at the boundary but is not what
the guarantee rests on.

## Consequences
- The guarantee is exact and independent of the model.
- Seams at the mask boundary become the main visible failure; a seam check is
  part of verification.
- Structure inside the free region is not protected by this decision; it is
  measured, and may be softly constrained.
