"""Command line: `keystone verify`, `compose`, `survey` and `bench`."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from keystone import __version__, bench
from keystone.compose import compose
from keystone.imaging import file_sha256, load_mask, load_rgb, save_png, to_gray
from keystone.locks import ConstraintSet
from keystone.record import describe, summarise, write_verification
from keystone.survey import survey
from keystone.verify.checks import FAIL, Check, Tolerances, run_checks


def _table(checks: list[Check]) -> str:
    rows = [("check", "family", "value", "tolerance", "status")]
    for c in checks:
        value = "n/a" if c.value is None else f"{c.value:g} {c.unit}"
        rows.append((c.id, c.family, value, f"{c.tolerance:g} {c.unit}", c.status))
    widths = [max(len(r[i]) for r in rows) for i in range(len(rows[0]))]
    return "\n".join(
        "  ".join(cell.ljust(w) for cell, w in zip(r, widths, strict=True)) for r in rows
    )


def _verify(args: argparse.Namespace) -> int:
    source, result = load_rgb(args.source), load_rgb(args.result)
    if source.shape != result.shape:
        print("error: source and result differ in size", file=sys.stderr)
        return 2
    free = load_mask(args.mask, source.shape[:2]) if args.mask else None
    locks = ConstraintSet.from_json(args.locks) if args.locks else None
    tolerances = Tolerances(**json.loads(args.config.read_text())) if args.config else Tolerances()
    checks = run_checks(source, result, free, locks, tolerances)
    mask_info = (
        {"file": args.mask.name, "file_sha256": file_sha256(args.mask)} if args.mask else None
    )
    path = write_verification(
        args.out,
        source=describe(args.source, source),
        result=describe(args.result, result),
        mask=mask_info,
        locks=locks,
        tolerances=tolerances,
        checks=checks,
    )
    if checks:
        print(_table(checks))
    else:
        print("no check could run: give --mask and/or --locks")
    summary = summarise(checks)
    print(
        f"\n{summary['pass']} passed, {summary['fail']} failed, {summary['occluded']} occluded, "
        f"{summary['unmeasured']} unmeasured. Record: {path}"
    )
    return 1 if summary[FAIL] else 0


def _compose(args: argparse.Namespace) -> int:
    source, generated = load_rgb(args.source), load_rgb(args.generated)
    free = load_mask(args.mask, source.shape[:2])
    save_png(compose(source, generated, free), args.out)
    print(f"wrote {args.out}")
    return 0


def _survey(args: argparse.Namespace) -> int:
    locks = survey(to_gray(load_rgb(args.image)), args.limit)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(locks.to_dict(), indent=2) + "\n", encoding="utf-8")
    print(f"{len(locks.segments)} segment(s) written to {args.out}")
    return 0


def _bench(args: argparse.Namespace) -> int:
    report = bench.run(args.dataset, args.out, args.tolerance)
    print((args.out / "report.md").read_text(encoding="utf-8"))
    print(f"{report['images']} image(s), {report['edges']} edge(s). Report: {args.out}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="keystone", description=__doc__)
    parser.add_argument("--version", action="version", version=__version__)
    commands = parser.add_subparsers(dest="command", required=True)

    verify = commands.add_parser("verify", help="compare a result with its source")
    verify.add_argument("source", type=Path)
    verify.add_argument("result", type=Path)
    verify.add_argument(
        "--mask", type=Path, help="free region: white or opaque where edits are allowed"
    )
    verify.add_argument("--locks", type=Path, help="JSON file of locked segments and outlines")
    verify.add_argument("--config", type=Path, help="JSON file of tolerances")
    verify.add_argument("--out", type=Path, default=Path("runs/verify"), help="record directory")
    verify.set_defaults(run=_verify)

    comp = commands.add_parser("compose", help="keep generated pixels inside the mask only")
    comp.add_argument("source", type=Path)
    comp.add_argument("generated", type=Path)
    comp.add_argument("--mask", type=Path, required=True)
    comp.add_argument("--out", type=Path, required=True)
    comp.set_defaults(run=_compose)

    sur = commands.add_parser("survey", help="propose straight edges as locks")
    sur.add_argument("image", type=Path)
    sur.add_argument("--out", type=Path, required=True, help="locks file to write")
    sur.add_argument("--limit", type=int, default=24, help="largest number of segments")
    sur.set_defaults(run=_survey)

    ben = commands.add_parser("bench", help="noise floor and recovery of the drift measurement")
    ben.add_argument(
        "dataset", type=Path, help="folder of sub-folders with source.* and locks.json"
    )
    ben.add_argument("--out", type=Path, default=Path("runs/bench"))
    ben.add_argument("--tolerance", type=float, default=1.0, help="edge-drift tolerance in pixels")
    ben.set_defaults(run=_bench)

    args = parser.parse_args(argv)
    return int(args.run(args))


if __name__ == "__main__":
    raise SystemExit(main())
