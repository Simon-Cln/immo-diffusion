"""Milestone M0: can the candidate editor run on this machine, and how?

Measures, for one backend, on one photograph:

  load       time to import the runtime and load the weights
  speed      seconds per image, first run and later runs
  memory     peak memory reported by the runtime
  determinism  whether the same seed gives the same pixels
  step hook  whether the sampler calls back at every step, and with what
  drift      how far the unconstrained edit moved the locked structure

Writes a JSON report and the images. Nothing here is a benchmark: it answers
whether generation is feasible on this hardware (see docs/adr/0004).

    python scripts/spike_m0.py --backend mlx      # Apple silicon, mflux
    python scripts/spike_m0.py --backend cuda     # NVIDIA GPU, diffusers
    python scripts/spike_m0.py --backend dry-run  # no model: checks the script itself
"""

from __future__ import annotations

import argparse
import json
import platform
import sys
import time
from importlib import metadata
from pathlib import Path
from typing import Any, Protocol

import numpy as np
from PIL import Image

from keystone import __version__
from keystone.imaging import RGB, pixel_sha256
from keystone.locks import ConstraintSet, Outline, Segment
from keystone.record import summarise
from keystone.verify import run_checks

MODEL_ID = "black-forest-labs/FLUX.2-klein-4B"
PROMPT = (
    "Furnish this empty living room with a sofa, a rug, a coffee table and a floor lamp. "
    "Keep the walls, windows, fireplace, mirror, radiator and floor exactly as they are."
)


class Backend(Protocol):
    name: str

    def load(self) -> dict[str, Any]: ...
    def edit(self, image_path: Path, seed: int, steps: int, size: tuple[int, int]) -> RGB: ...
    def peak_memory_gb(self) -> float | None: ...
    def step_calls(self) -> list[dict[str, Any]]: ...


class DryRun:
    """No model. Returns a deterministic alteration so the script can be tested."""

    name = "dry-run"

    def __init__(self) -> None:
        self._calls: list[dict[str, Any]] = []

    def load(self) -> dict[str, Any]:
        return {"note": "no model was loaded"}

    def edit(self, image_path: Path, seed: int, steps: int, size: tuple[int, int]) -> RGB:
        source = np.asarray(Image.open(image_path).convert("RGB"), dtype=np.uint8)
        rng = np.random.default_rng(seed)
        self._calls = [{"step": i, "latents_shape": None} for i in range(steps)]
        noise = rng.integers(-3, 4, size=source.shape)
        return np.clip(source.astype(np.int16) + noise, 0, 255).astype(np.uint8)

    def peak_memory_gb(self) -> float | None:
        return None

    def step_calls(self) -> list[dict[str, Any]]:
        return self._calls


class Mlx:
    """FLUX.2 klein 4B through mflux on Apple silicon."""

    name = "mlx"

    def __init__(self, quantize: int | None, small_text_encoder: bool) -> None:
        self.quantize = quantize
        self.small_text_encoder = small_text_encoder
        self._calls: list[dict[str, Any]] = []
        self._model: Any = None

    def load(self) -> dict[str, Any]:
        import mlx.core as mx
        from mflux.models.common.config import ModelConfig
        from mflux.models.flux2.variants import Flux2KleinEdit

        mx.reset_peak_memory()
        self._model = Flux2KleinEdit(
            quantize=self.quantize,
            model_config=ModelConfig.flux2_klein_4b(),
            small_text_encoder=self.small_text_encoder,
        )
        calls = self._calls

        class Hook:
            def call_in_loop(
                self, t: int, seed: int, prompt: str, latents: Any, config: Any, time_steps: Any
            ) -> None:
                calls.append({"step": int(t), "latents_shape": list(latents.shape)})

        self._model.callbacks.register(Hook())
        return {
            "model": MODEL_ID,
            "quantize": self.quantize,
            "small_text_encoder": self.small_text_encoder,
            "mflux": metadata.version("mflux"),
            "mlx": metadata.version("mlx"),
        }

    def edit(self, image_path: Path, seed: int, steps: int, size: tuple[int, int]) -> RGB:
        self._calls.clear()
        generated = self._model.generate_image(
            seed=seed,
            prompt=PROMPT,
            num_inference_steps=steps,
            width=size[0],
            height=size[1],
            image_paths=[str(image_path)],
        )
        return np.asarray(generated.image.convert("RGB"), dtype=np.uint8)

    def peak_memory_gb(self) -> float | None:
        import mlx.core as mx

        return round(mx.get_peak_memory() / 1e9, 2)

    def step_calls(self) -> list[dict[str, Any]]:
        return list(self._calls)


class Cuda:
    """FLUX.2 klein 4B through diffusers on an NVIDIA GPU."""

    name = "cuda"

    def __init__(self, offload: bool) -> None:
        self.offload = offload
        self._calls: list[dict[str, Any]] = []
        self._pipe: Any = None

    def load(self) -> dict[str, Any]:
        import torch
        from diffusers import Flux2KleinPipeline

        torch.cuda.reset_peak_memory_stats()
        self._pipe = Flux2KleinPipeline.from_pretrained(MODEL_ID, torch_dtype=torch.bfloat16)
        if self.offload:
            self._pipe.enable_model_cpu_offload()
        else:
            self._pipe.to("cuda")
        return {
            "model": MODEL_ID,
            "dtype": "bfloat16",
            "model_cpu_offload": self.offload,
            "gpu": torch.cuda.get_device_name(0),
            "gpu_memory_gb": round(torch.cuda.get_device_properties(0).total_memory / 1e9, 1),
            "torch": torch.__version__,
            "diffusers": metadata.version("diffusers"),
        }

    def edit(self, image_path: Path, seed: int, steps: int, size: tuple[int, int]) -> RGB:
        import torch

        self._calls.clear()
        calls = self._calls

        def hook(pipe: Any, step: int, timestep: Any, kwargs: dict[str, Any]) -> dict[str, Any]:
            calls.append({"step": int(step), "latents_shape": list(kwargs["latents"].shape)})
            return kwargs

        result = self._pipe(
            image=Image.open(image_path).convert("RGB"),
            prompt=PROMPT,
            width=size[0],
            height=size[1],
            num_inference_steps=steps,
            guidance_scale=1.0,
            generator=torch.Generator(device="cpu").manual_seed(seed),
            callback_on_step_end=hook,
        )
        return np.asarray(result.images[0].convert("RGB"), dtype=np.uint8)

    def peak_memory_gb(self) -> float | None:
        import torch

        return round(torch.cuda.max_memory_allocated() / 1e9, 2)

    def step_calls(self) -> list[dict[str, Any]]:
        return list(self._calls)


def scale_locks(locks: ConstraintSet, sx: float, sy: float) -> ConstraintSet:
    """Locks drawn on the full-size source, moved to the working resolution."""
    segments = [
        Segment(s.id, (s.p0[0] * sx, s.p0[1] * sy), (s.p1[0] * sx, s.p1[1] * sy), s.group)
        for s in locks.segments
    ]
    outlines = [
        Outline(o.id, (o.box[0] * sx, o.box[1] * sy, o.box[2] * sx, o.box[3] * sy))
        for o in locks.outlines
    ]
    return ConstraintSet(segments, outlines)


def machine() -> dict[str, Any]:
    info: dict[str, Any] = {
        "platform": platform.platform(),
        "machine": platform.machine(),
        "processor": platform.processor(),
        "python": platform.python_version(),
    }
    try:
        import os

        info["ram_gb"] = round(os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 1e9, 1)
    except (ValueError, OSError, AttributeError):
        info["ram_gb"] = None
    return info


def run(
    backend: Backend,
    source: Path,
    locks_path: Path | None,
    out: Path,
    size: tuple[int, int],
    steps: int,
    runs: int,
    seed: int,
) -> dict[str, Any]:
    out.mkdir(parents=True, exist_ok=True)
    original = Image.open(source).convert("RGB")
    working = original.resize(size, Image.Resampling.LANCZOS)
    input_path = out / "input.png"
    working.save(input_path)
    input_pixels = np.asarray(working, dtype=np.uint8)

    started = time.perf_counter()
    loaded = backend.load()
    load_seconds = time.perf_counter() - started

    seconds: list[float] = []
    hashes: list[str] = []
    first: RGB | None = None
    for _ in range(runs):
        started = time.perf_counter()
        result = backend.edit(input_path, seed, steps, size)
        seconds.append(round(time.perf_counter() - started, 2))
        hashes.append(pixel_sha256(result))
        if first is None:
            first = result
            Image.fromarray(result).save(out / "result-seed.png")
    assert first is not None
    step_calls = backend.step_calls()

    other = backend.edit(input_path, seed + 1, steps, size)
    Image.fromarray(other).save(out / "result-other-seed.png")

    report: dict[str, Any] = {
        "kind": "m0-spike",
        "keystone_version": __version__,
        "backend": backend.name,
        "machine": machine(),
        "loaded": loaded,
        "input": {"file": source.name, "width": size[0], "height": size[1]},
        "prompt": PROMPT,
        "steps": steps,
        "seed": seed,
        "load_seconds": round(load_seconds, 2),
        "seconds_per_image": seconds,
        "peak_memory_gb": backend.peak_memory_gb(),
        "determinism": {
            "runs_with_same_seed": runs,
            "identical_pixels": len(set(hashes)) == 1 if runs > 1 else None,
            "other_seed_differs": pixel_sha256(other) != hashes[0],
        },
        "step_hook": {
            "calls": len(step_calls),
            "expected": steps,
            "latents_shape": step_calls[0]["latents_shape"] if step_calls else None,
        },
        "same_size_as_input": first.shape == input_pixels.shape,
    }
    if first.shape == input_pixels.shape:
        changed = float(np.any(first != input_pixels, axis=-1).mean())
        report["changed_pixel_share"] = round(changed, 4)
        if locks_path:
            locks = scale_locks(
                ConstraintSet.from_json(locks_path),
                size[0] / original.width,
                size[1] / original.height,
            )
            checks = run_checks(input_pixels, first, locks=locks)
            report["unconstrained_drift"] = {
                "summary": summarise(checks),
                "checks": [c.to_dict() for c in checks],
            }
    (out / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    parser.add_argument("--backend", choices=["mlx", "cuda", "dry-run"], required=True)
    parser.add_argument("--source", type=Path, default=Path("examples/salon/source.png"))
    parser.add_argument("--locks", type=Path, default=Path("examples/salon/locks.json"))
    parser.add_argument("--out", type=Path, default=None)
    parser.add_argument("--width", type=int, default=768)
    parser.add_argument("--height", type=int, default=512)
    parser.add_argument("--steps", type=int, default=4)
    parser.add_argument("--runs", type=int, default=3, help="runs with the same seed")
    parser.add_argument("--seed", type=int, default=1847)
    parser.add_argument("--quantize", type=int, choices=[4, 8], default=None, help="mlx only")
    parser.add_argument("--small-text-encoder", action="store_true", help="mlx only")
    parser.add_argument("--no-offload", action="store_true", help="cuda only: keep all on the GPU")
    args = parser.parse_args(argv)
    if args.width % 16 or args.height % 16:
        parser.error("width and height must be multiples of 16")

    backend: Backend
    if args.backend == "mlx":
        backend = Mlx(args.quantize, args.small_text_encoder)
    elif args.backend == "cuda":
        backend = Cuda(offload=not args.no_offload)
    else:
        backend = DryRun()
    out = args.out or Path("runs/spike") / args.backend
    locks = args.locks if args.locks.exists() else None
    report = run(
        backend,
        args.source,
        locks,
        out,
        (args.width, args.height),
        args.steps,
        args.runs,
        args.seed,
    )

    hook = report["step_hook"]
    print(f"backend            {report['backend']}")
    print(f"load               {report['load_seconds']} s")
    print(f"seconds per image  {report['seconds_per_image']}")
    print(f"peak memory        {report['peak_memory_gb']} GB")
    print(f"same seed, same pixels   {report['determinism']['identical_pixels']}")
    print(f"step hook          {hook['calls']} call(s) for {hook['expected']} step(s)")
    if "changed_pixel_share" in report:
        print(f"pixels changed     {report['changed_pixel_share']:.1%}")
    if "unconstrained_drift" in report:
        print(f"locked structure   {report['unconstrained_drift']['summary']}")
    print(f"report             {out / 'report.json'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
