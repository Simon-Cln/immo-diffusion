# Keystone — product and technical specification

Status: draft for review. Supersedes the "Perspective" MVP documentation.
Working title: Keystone. Mark: "Notch K" (see `docs/brand/`).

## 1. Problem

Image models asked to furnish or renovate a room photograph redraw the whole
picture. In doing so they move things that belong to the property: openings are
resized, fixtures disappear, vanishing points shift. Existing staging tools do
not constrain this and do not report it.

Keystone does two things on one machine:

1. **Constrained generation.** The model may only write inside a declared free
   region. Everything else is locked and re-imposed.
2. **Verification.** Every result is compared with its source, and each
   structural check is reported with its tolerance and with the noise floor of
   the measurement itself.

Out of scope: hosted generation, multi-user accounts, a legal verdict on
whether an image is "misleading", training or fine-tuning a model.

## 2. Hypotheses

Each hypothesis has a protocol in section 7. A negative result is a valid
outcome and is published.

- **H1 — noise floor.** On pairs that differ only by re-encoding (JPEG
  round-trip, VAE round-trip), the structural metrics stay below a threshold
  that separates them from injected structural edits of known size.
- **H2 — sensitivity.** On injected perturbations with known ground truth, the
  structural metrics detect changes that pixel difference, SSIM, LPIPS and a
  DINO structure distance miss or cannot localise.
- **H3 — constraint effect.** Open-weight editors used without constraint move
  locked structure measurably. Hard locks remove all change outside the free
  region (exact) and reduce, but do not remove, drift inside it.

## 3. Definitions

- **Source**: the photograph as imported. Immutable, identified by SHA-256.
- **Free region**: binary mask of pixels the model may write.
- **Lock**: a structural element recorded on the source: an opening or fixture
  outline, a wall/ceiling/floor edge segment, a vanishing point, the horizon.
- **Run**: one generation with its config, seed, outputs and measurements.
- **Check**: one comparison between source and result for one lock or one
  global property, with a measured value, a tolerance and a status.
- **Noise floor**: the distribution of a check's value on pairs with no
  structural change.

## 4. Pipeline

| Stage | Input | Output | Notes |
|---|---|---|---|
| Survey | source | locks (JSON), depth map | line segments, vanishing points, fixture outlines; manual correction allowed |
| Lock | locks, free region | constraint set | everything outside the free region is frozen |
| Generate | source, constraint set, prompt, seed | result image, per-step residual trace | locks re-imposed during sampling where the sampler allows it, and always by pixel composition at the end |
| Verify | source, result, constraint set | checks (JSON) | each check carries value, tolerance, noise floor, status |
| Record | all of the above | run directory | reproducible from config + seed |

### 4.1 Hard invariant

For every pixel outside the free region, result equals source exactly. This is
enforced by composition in pixel space after decoding and asserted by a
vectorised comparison. A run that violates it fails.

### 4.2 Checks

| Family | Measure | Unit |
|---|---|---|
| Outside-mask identity | count of differing pixels outside the free region | px (must be 0) |
| Edge drift | displacement of each locked segment between source and result | px in source resolution |
| Opening integrity | IoU and edge drift of each opening outline | ratio, px |
| Vanishing points | angular displacement of each estimated vanishing point | degrees |
| Depth agreement | affine-invariant agreement of monocular depth outside inserted objects | ratio |
| Seam | gradient added along the free-region boundary (colour difference to follow) | grey levels per px |

Locks that lie inside the free region are checked, not enforced: this is where
drift is expected and where the tool is informative.

## 5. Functional requirements and acceptance criteria

**F1 Import.** Accept JPEG, PNG, WebP up to 25 MB.
- AC1.1 The source file is never rewritten; its SHA-256 is stored in the run.
- AC1.2 EXIF orientation is applied to working copies only.

**F2 Survey.**
- AC2.1 Survey produces a locks file with typed entries and pixel coordinates.
- AC2.2 The user can delete or add a lock; the edit is recorded in the run.

**F3 Free region.**
- AC3.1 A free region can be drawn, or proposed from the survey (floor).
- AC3.2 The share of frozen pixels is shown before generation.

**F4 Generate (local).**
- AC4.1 Runs with no network access once weights are present.
- AC4.2 Same source, config and seed give a byte-identical result on the same
  device and backend. Cross-device identity is not promised.
- AC4.3 The hard invariant (4.1) holds or the run fails.

**F5 Verify.**
- AC5.1 Every check reports value, tolerance, noise floor and status.
- AC5.2 Verification runs on any (source, edited) pair, including images
  produced by other tools ("Audit a pair").

**F6 Run record.**
- AC6.1 A run directory contains config, hashes, locks, mask, result, checks
  and the residual trace, and is sufficient to reproduce the run.
- AC6.2 Nothing displayed in the interface is absent from the record.

**F7 Studio (interface).** Main view as in the validated prototype: run list,
source/result comparator with locks overlay, checks panel, layer view, residual
trace, repair action on a failed lock.
- AC7.1 No number is shown that was not computed for that run.
- AC7.2 Keyboard and reduced-motion support for comparator and layer view.

**F8 Command line.** `keystone stage|verify|bench`, same pipeline and record
as the studio.

**F9 Benchmark.** See section 7.

## 6. Architecture

One Python package and one web app. No queue, no database server.

```
keystone/            Python package: the whole pipeline
  survey/            lines, vanishing points, outlines, depth
  locks/             constraint set, masks
  generate/          backend protocol + adapters (mlx, cuda)
  verify/            checks, noise floor
  record/            run directory read/write, hashing
  bench/             datasets, perturbations, baselines, reports
  cli.py             stage, verify, bench
  api.py             thin HTTP layer over the same functions (local only)
web/                 studio and public site (static export)
configs/             versioned experiment configs
runs/                run records (git-ignored except published examples)
docs/                spec, ADRs, method, experiment journal
tests/
```

Boundaries:

- `generate` is the only module that imports a model runtime. Its protocol is
  `generate(source, constraint_set, prompt, seed, on_step) -> result`.
- `verify` depends on no generation code and runs on CPU.
- The web app reads run records; it never recomputes a metric.
- Run records are plain files (YAML config, JSON data, PNG images). The file
  system is the store.

Removed from the current repository: mock providers, simulated pipeline steps,
`workers/`, Redis and the multi-service Compose file, `ai/` stubs, empty
`packages/`, vendored agent tooling (`.agents/`, `_bmad/`, `_bmad-output/`).
The out-of-mask check and the provenance hashing are kept and rewritten.

## 7. Experimental protocol

- **Data.** (a) A small set of interior photographs with clear licence terms,
  hand-annotated with locks. (b) A synthetic indoor dataset with ground-truth
  geometry, licence to be confirmed at the source before use. Dataset cards
  record origin, licence and counts.
- **Noise floor (H1).** Re-encode each image (JPEG at several qualities, VAE
  round-trip per backend) and measure every check. Report distributions.
- **Injected perturbations (H2).** Apply known structural edits (shift or
  scale an opening by a set of magnitudes, homography of the whole frame,
  removal of a fixture). Report detection rate against magnitude for each
  metric and each baseline, with the false-positive rate from H1.
- **Editors (H3).** For each backend and each image: unconstrained edit, soft
  locks, hard locks; fixed prompts and seeds listed in the config. Report every
  check, per image and aggregated, with confidence intervals by bootstrap over
  images.
- **Baselines.** Pixel difference, SSIM, LPIPS, DINO structure distance.
- **Reporting.** Result tables and figures are generated from run records by
  `keystone bench report`. No number is typed by hand. Every table states
  whether its values are measured or illustrative.
- **Journal.** `docs/journal.md` records each experiment, including failures.

## 8. Risks and open questions

| Risk | Consequence | Mitigation |
|---|---|---|
| The chosen editor does not fit in 12 GB or is too slow on the laptop | no local generation | spike first (plan M0); fall back to a smaller or quantised model; verification does not depend on it |
| The sampler does not expose a per-step hook | no in-sampling projection, no residual trace | pixel composition still gives the hard invariant; trace becomes post-hoc; record this as a limitation |
| Monocular estimators are too noisy | H1 fails | publish the negative result; restrict claims to classical line-based checks |
| Synthetic-to-real gap | benchmark conclusions do not transfer | report both sets separately |
| Dataset licence forbids redistribution | no public data | publish configs and scripts, not images |
| Seam artefacts at the mask boundary | visible edits despite exact invariant | seam check; feathering restricted to the free region |

## 9. Non-functional requirements

- Fully local at run time; no telemetry.
- Verification of one pair in under 30 s on a laptop CPU (target, to be
  measured).
- Python 3.12, pinned dependencies with a lock file; model runtimes in optional
  extras.
- Lint, type-check and tests in CI; no GPU required for CI.
