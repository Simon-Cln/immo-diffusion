# Milestone M0: feasibility spike

Goal: find out, on the real hardware, whether the candidate editor
(FLUX.2 klein 4B, Apache-2.0) can be used for local generation, before any
generation code is written (see [ADR 0004](adr/0004-editor-backend.md)).

The script edits one photograph a few times and reports load time, seconds per
image, peak memory, whether a fixed seed reproduces the same pixels, whether
the sampler calls back at every step, and how far the unconstrained edit moved
the locked structure.

The script was written against the documentation and source of mflux 0.25 and
diffusers 0.43. Only its `dry-run` backend has been executed so far; the `mlx`
and `cuda` backends have not been run on any machine yet.

## Before you start

- About 15 GB of free disk for the weights, downloaded on the first run.
- If the download is refused, open the model page on Hugging Face
  (`black-forest-labs/FLUX.2-klein-4B`), accept its terms if asked, and log in
  with `hf auth login`.

## Apple silicon

```bash
python3 -m venv .venv
.venv/bin/pip install -e ".[mlx]"
.venv/bin/python scripts/spike_m0.py --backend mlx --quantize 8
```

If memory runs out, try in this order: `--quantize 4`, then add
`--small-text-encoder`, then `--width 512 --height 336`.

## NVIDIA GPU

Install PyTorch with CUDA first, following pytorch.org for your system, then:

```bash
python -m venv .venv
.venv/bin/pip install -e ".[cuda]"        # Windows: .venv\Scripts\pip
.venv/bin/python scripts/spike_m0.py --backend cuda
```

By default the pipeline moves each component to the GPU only while it runs
(`enable_model_cpu_offload`), which is what a 12 GB card needs. Add
`--no-offload` to test whether everything fits on the GPU at once. If
`Flux2KleinPipeline` cannot be imported, the installed diffusers is too old:
install it from its repository.

## What to send back

The file `runs/spike/<backend>/report.json` from each machine, and the two
result images next to it. If a run crashes, the full error text is the result.

## How the answers are used

| Question | If yes | If no |
|---|---|---|
| Does it load and produce an image? | Generation is feasible on that machine | Try the fallbacks above; otherwise that machine verifies only |
| Is one image a matter of seconds, not minutes? | Interactive use | Batch use only |
| Same seed, same pixels? | Runs are reproducible on that device | Reproducibility is stated per run record, with hashes, not promised |
| Does the step hook fire at every step? | Locks can be re-imposed during sampling, and the residual trace is real | Pixel composition only; the trace is computed after the fact |
| Is the output the same size as the input? | Composition is direct | A resize step is needed, and is recorded |

The measurements go into `docs/journal.md` and decide ADR 0007 (model choice).
