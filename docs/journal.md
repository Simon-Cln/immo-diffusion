# Experiment journal

Dated notes on what was tried and what happened, including what did not work.
Numbers here are observations on the stated inputs, not benchmark results.

## 2026-12-26 — M1: verification core

**Built.** Pixel composition, outside-mask count, sub-pixel edge drift by
normalised cross-correlation of gradient profiles across each locked segment,
opening integrity (worst side drift and IoU of the implied box),
vanishing-point displacement from grouped segments, seam check, run record,
`keystone verify` and `keystone compose`.

**Tested on synthetic scenes** (a soft-edged dark opening on a light wall,
translated by known amounts with cubic interpolation):

- Shifts of -3.0, -1.0, -0.4, 0.3, 0.5, 1.0, 2.5 and 5.0 px are recovered
  within 0.2 px, the tolerance asserted by the tests.
- An unchanged pair measures below 0.02 px.
- A shift along an edge is not seen by that edge, as expected.
- A lock on a blank wall and an erased edge are reported as unmeasured, with
  the reason.

Limits of this evidence: one synthetic edge profile, no texture, no noise, no
compression. Milestone M2 measures the noise floor on real photographs.

**Changed during the work.** The seam check was first a ratio of gradient
magnitudes on the mask boundary, result over source. It is undefined where the
source is flat on the boundary, which is the usual case for a wall or a floor,
and it failed on an unchanged pair. It now reports the mean gradient added on
the boundary, in grey levels per pixel. The specification was updated. The
colour-difference part of the seam check is not implemented.

**First run on a real pair** (`examples/salon`, 1536 x 1024, result produced
by an unconstrained image model; lock coordinates placed by eye, so this is an
illustration, not a measurement of that model):

- 99.94 % of pixels differ from the source. The image was regenerated as a
  whole.
- Wall corner 0.17 px, window 0.61 px worst side, mirror 0.40 px worst side.
- Fireplace 3.96 px (left side) and radiator 2.56 px (right side) exceed the
  1 px tolerance. Both sides are partly hidden by inserted furniture in the
  result (sofa and throw, plant pot). The estimator most likely aligned on the
  furniture edge.

**Open problem found.** A lock that an inserted object occludes is reported as
moved. Occlusion and displacement are different findings and must be told
apart. Candidates: measure only the part of a lock that lies outside the free
region; report low correlation or inconsistent chunk estimates as "occluded"
rather than as drift. To be designed with the noise-floor work in M2.

**Not done in M1.** Depth agreement (needs a model), noise-floor calibration,
non-rectangular outlines, automatic survey of locks.
