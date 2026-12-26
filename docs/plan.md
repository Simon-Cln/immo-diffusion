# Implementation plan

Each milestone ends with a demonstrable result and explicit exit criteria.
Work proceeds in small commits; nothing is committed or pushed without the
owner's agreement.

## M0 — Feasibility spike (time-boxed)
Measure on the real hardware, for each candidate editor: load, time per image,
peak memory, determinism at fixed seed, availability of a per-step callback.
Confirm at the source the licences of the editor, depth model and candidate
datasets.
- Exit: a table of measurements in `docs/journal.md` and ADR 0007 (model and
  dataset choice), or a recorded decision to ship verification only.

## M1 — Repository reset and core without a model
Remove the mock platform and vendored tooling. Create the `keystone` package:
run record, hashing, free-region mask, pixel composition, outside-mask
assertion, line-based checks, CLI `verify`.
- Exit: `keystone verify a.png b.png` writes a complete record; unit tests
  cover composition and each check on synthetic images with known answers;
  CI (lint, types, tests) is green.

## M2 — Noise floor and injected perturbations (H1, H2)
Perturbation generators, baselines, `keystone bench` and its report.
- Exit: generated report with detection-versus-magnitude curves and
  false-positive rates; H1 and H2 answered in the journal, whatever the
  answer.

## M3 — Constrained generation
Backend protocol, adapter(s) chosen in M0, survey, constraint set, in-sampling
projection if available, residual trace, CLI `stage`.
- Exit: a full run on the laptop with the hard invariant holding; fixed-seed
  reproducibility test passes on one device.

## M4 — Editor benchmark (H3)
Unconstrained, soft-lock and hard-lock conditions over the image set.
- Exit: generated tables with confidence intervals; limitations section
  written; configs and seeds versioned.

## M5 — Studio
The validated interface, reading run records: run list, comparator with
locks, checks, layer view, residual trace, repair on a failed lock.
- Exit: end-to-end test from import to verified run; no displayed number
  without a source in the record; keyboard and reduced-motion paths tested.

## M6 — Public site, documentation, delivery
Static export with recorded runs, method page, benchmark report, README with
install and reproduction steps, architecture diagram, Docker image for the
CPU path, GitHub Actions for tests, build and Pages deployment.
- Exit: a third party can install, run `verify` on the sample pair and
  regenerate the benchmark report from the published configs.

## Order and dependencies
M0 gates M3 and M4 only. M1 and M2 need no model and start immediately.
M5 can begin on M1 records. M6 closes.

## What is deliberately not planned
Accounts, hosted inference, model training, mobile app, export watermarking,
metric-scale plausibility of furniture.
