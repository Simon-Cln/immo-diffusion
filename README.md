# Keystone

Furnish the photograph of a room on your own machine, with its walls, openings
and fixtures locked, then measure what moved.

Image models asked to stage a room redraw the whole picture and quietly change
the property itself: an opening is resized, a radiator disappears, the floor
tilts. Keystone constrains generation to a declared free region and verifies
every result against its source.

> Work in progress. The verification core exists; generation does not yet.
> See the [plan](docs/plan.md) for what is done and what is next.

## What works today

| Capability | State |
|---|---|
| Pixel composition and the outside-mask invariant | Done, tested |
| Edge drift of locked segments and openings, sub-pixel | Done, tested on synthetic scenes |
| Vanishing-point displacement from grouped segments | Done, tested on synthetic scenes |
| Seam check along the free-region boundary | Done, provisional tolerance |
| Run record (hashes, locks, tolerances, checks) | Done |
| Occluded and missing edges told apart from moved ones | Done, provisional thresholds |
| Automatic survey of straight edges (`keystone survey`) | Done |
| Noise-floor and recovery harness (`keystone bench`) | Done; run on 49 photographs |
| Survey, constrained generation, studio, public site | Not started |

## First measured result

On 49 interior photographs (1 176 automatically surveyed edges), re-encoding,
noise and blur move the edge-drift measurement by at most 0.14 px, and a known
translation of 0.25 to 4 px is recovered with a median error under 0.02 px.
Between 0.09 % and 1.5 % of measurements are off by more than 0.5 px; the
cause is not established yet. Full tables:
[report](docs/results/edge-drift-open-images/report.md). Context and limits:
[journal](docs/journal.md).

On the same set, the edge-drift measure separates a moved image from a merely
degraded one perfectly (AUC 1.0) down to a quarter of a pixel, where PSNR and
SSIM reach 0.78 and 0.59. From one pixel upwards, for a global translation,
all three separate them.

Tolerances are still provisional, and no generation model has been measured.

## Install

Python 3.12 or later.

```bash
python -m venv .venv
.venv/bin/pip install -e ".[dev]"
```

## Verify a pair

```bash
.venv/bin/keystone verify examples/salon/source.png examples/salon/result.png \
  --locks examples/salon/locks.json --out runs/salon
```

This prints one line per check and writes `runs/salon/record.json`. Add
`--mask free.png` (white or opaque where edits are allowed) to check that
nothing changed outside the free region. The exit code is 1 when a check fails.

A locks file lists what must not move, in source pixels:

```json
{
  "outlines": [{"id": "window", "box": [340, 105, 555, 570]}],
  "segments": [{"id": "wall-corner", "p0": [705, 170], "p1": [705, 540], "group": null}]
}
```

Segments that share a `group` are expected to meet at one vanishing point.

## Measure the measurement

```bash
.venv/bin/python scripts/fetch_open_images.py      # 49 photographs, CC BY 2.0 as listed
.venv/bin/keystone bench data/interiors --out runs/bench
```

Translates each source by known amounts, degrades it (JPEG, noise, blur) and
reports how well the drift of every locked edge is recovered.

## Enforce the invariant

```bash
.venv/bin/keystone compose source.png generated.png --mask free.png --out result.png
```

Pixels outside the mask are copied from the source, so the result is identical
to it there by construction.

## Develop

```bash
.venv/bin/ruff check . && .venv/bin/ruff format --check .
.venv/bin/mypy keystone
.venv/bin/pytest -q
```

## Documentation

- [Specification](docs/spec/keystone.md)
- [Architecture decisions](docs/adr/README.md)
- [Implementation plan](docs/plan.md)
- [Experiment journal](docs/journal.md)

The example pair in `examples/salon/` was generated for this project. Its
result image comes from an unconstrained image model, not from Keystone.
