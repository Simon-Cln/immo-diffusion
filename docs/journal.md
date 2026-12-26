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

## 2026-12-26 — M2, first part: occlusion, bias, noise-floor harness

**Occlusion against displacement.** Per-chunk output on the real pair showed a
clear signature: where an inserted object covers a locked edge, the correlation
drops below about 0.7 and the shifts scatter between -8 and +8 px; where the
edge is visible, correlation stays above 0.8 and shifts agree within a few
tenths of a pixel. A chunk now counts only above a correlation of 0.8, and an
edge is measured only if at least half of its chunks count. Otherwise it is
reported as `missing` (the result is flat there: a failure) or `occluded`
(other content is there: not a failure, not a pass). Both thresholds are
provisional.

Effect on the real pair, same hand-placed locks: fireplace 3.96 px becomes
0.16 px and radiator 2.56 px becomes 0.10 px, measured on their visible sides.
The two earlier failures were occlusion artefacts.

**Estimator bias found by the harness.** The first benchmark run reported up
to 0.29 px of drift between an image and itself. Cause: the correlation window
slides over the result profile only, so the interpolated peak is off-centre
when the profile is not symmetric. The synthetic tests had not seen it because
their edge is symmetric. Fix: subtract the shift obtained by aligning the
source profile with itself. An identical pair now measures exactly 0.

**Harness.** `keystone bench DIR` translates each source by 0, 0.25, 0.5, 1, 2
and 4 px along 30 degrees, degrades it (JPEG 95/85/75/60, Gaussian noise of
sigma 2, blur of sigma 0.6) and compares the drift measured on every locked
edge with the injected one. Fixed seed; the report is generated.

**Smoke run** (`docs/results/edge-drift-smoke/`): one image, 17 hand-placed
edges. This checks the harness; it is not evidence for H1 or H2.

- No displacement: worst drift 0.22 px (JPEG 60), 0.09 px or less for the
  other conditions; no false alarm at a 1 px tolerance.
- Injected 2 px: median error 0.05 px, worst 0.37 px; every edge moved beyond
  tolerance is detected.
- Injected 4 px: larger errors (p95 about 0.8 px in the first run); the search
  range is 8 px and accuracy degrades towards it. Not investigated yet.

**Still open for M2.** A set of photographs with clear licence terms and
annotated locks; structural perturbations other than a global translation
(moving one opening, removing a fixture); baselines (pixel difference, SSIM,
LPIPS, DINO structure distance); calibration of the correlation and coverage
thresholds; confidence intervals over images.
