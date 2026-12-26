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
| Noise-floor and recovery harness (`keystone bench`) | Done; run on one image only |
| Survey, constrained generation, studio, public site | Not started |

Tolerances are provisional until they are calibrated on a real image set. The
only benchmark output so far is a one-image smoke run of the harness
([report](docs/results/edge-drift-smoke/report.md)); it is not a result.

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
.venv/bin/keystone bench examples --out runs/bench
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
