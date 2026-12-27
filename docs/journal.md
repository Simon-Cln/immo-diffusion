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

## 2026-12-26 — M2: noise floor and recovery on 49 photographs (H1, part of H2)

**Data.** 49 interior photographs from Open Images, CC BY 2.0 as listed, see
`data/README.md`. Locks are surveyed automatically (`keystone survey`, new):
the 24 longest well-separated straight segments of each image, 1 176 edges in
all. No hand annotation.

**Result** (`docs/results/edge-drift-open-images/`, generated by
`keystone bench data/interiors`, seed 20261226):

- Noise floor, no displacement: the median drift is 0.005 px or less under
  every condition; the 95th percentile is 0.03 px or less; the worst single
  edge is 0.14 px (blur). No false alarm at a 1 px tolerance in 8 232
  measurements.
- Recovery of a known translation, all conditions pooled: median error
  between 0.013 and 0.019 px and 95th percentile at most 0.06 px, for every
  magnitude from 0.25 to 4 px.
- Detection of edges moved beyond 1 px: 99.6 % at 2 px, 99.9 % at 4 px.
- Gross errors (above 0.5 px) are rare but real: between 0.09 % and 1.5 % of
  measurements depending on the magnitude, with single errors up to 11 px.

**Reading.** H1 holds on this set for the edge-drift check: re-encoding,
noise and blur move the measurement by hundredths of a pixel, far below a
1 px tolerance. For H2 this shows the estimator recovers a known displacement;
it does not yet compare with baselines, and the only perturbation is a global
translation.

**Not explained yet.** The gross errors. Likely cause, not verified: repeated
parallel edges (tiles, blinds, cabinet doors), where the correlation locks
onto a neighbouring edge. The rate is highest for the smallest shifts (0.85 %
at 0.25 px, 1.5 % at 0.5 px), which this explanation does not obviously
predict. To be examined edge by edge.

**Corrected.** The earlier one-image smoke run showed errors growing at 4 px
(p95 0.8 px). On 49 images the p95 at 4 px is 0.06 px: that was an artefact of
17 hand-placed edges, several of them on low-contrast sides.

**Limits.** Automatic locks are any long straight edge, not building
structure. Images are at most 1024 px on the long side. Licences are as
listed by Open Images, not re-checked. A global translation is the easiest
structural change to detect.

## 2026-12-27 — M2: baselines on the same 49 photographs (H2, first answer)

**Question.** Can a measure tell an image that was moved from one that was
only degraded? For each magnitude, the unmoved copies under JPEG, noise and
blur are the negatives, and the copies moved by that magnitude under every
condition are the positives. The score is the area under the ROC curve.

**Result** (`docs/results/edge-drift-open-images/`, 49 images):

| Injected (px) | Edge drift | PSNR | SSIM |
|---:|---:|---:|---:|
| 0.25 | 1.0 | 0.78 | 0.59 |
| 0.5 | 1.0 | 0.94 | 0.82 |
| 1 | 1.0 | 0.99 | 0.98 |
| 2 | 1.0 | 1.0 | 1.0 |
| 4 | 1.0 | 1.0 | 1.0 |

The image-level edge-drift score is the median absolute drift over the edges
of the image.

**Reading.** Below one pixel, PSNR and SSIM confuse a small displacement with
compression or blur; the edge-drift measure does not, on this set. From one
pixel upwards a global translation changes every pixel, and the generic
measures separate it as well. This is the case most favourable to them: a
change confined to one opening leaves most pixels untouched, and is the test
that matters. It is not done yet.

**Not done.** LPIPS and a DINO structure distance need a deep-learning
runtime; they are planned as a Kaggle job. Local perturbations (one opening
moved, one fixture removed) are next.

## 2026-12-27 — Kaggle as the GPU runner

`scripts/kaggle_job.py` pushes a Python script as a private Kaggle notebook
with a GPU, waits, and fetches the outputs. The account's weekly GPU quota is
30 hours. The first job, the M0 spike (`jobs/spike_m0.py`), was accepted with
a Tesla T4 and internet access, then stayed queued for more than 25 minutes
without starting and without using any quota. Cause unknown at the time of
writing; no result yet.
