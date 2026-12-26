import importlib.util
import json
from pathlib import Path

import pytest
from PIL import Image

from tests.conftest import BOX, scene

SCRIPT = Path(__file__).parent.parent / "scripts" / "spike_m0.py"


@pytest.fixture(scope="module")
def spike():
    spec = importlib.util.spec_from_file_location("spike_m0", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_dry_run_writes_a_complete_report(tmp_path, spike):
    source = tmp_path / "source.png"
    Image.fromarray(scene()).save(source)
    locks = tmp_path / "locks.json"
    locks.write_text(json.dumps({"outlines": [{"id": "window", "box": list(BOX)}]}))
    out = tmp_path / "out"

    code = spike.main(
        [
            "--backend",
            "dry-run",
            "--source",
            str(source),
            "--locks",
            str(locks),
            "--out",
            str(out),
            "--width",
            "160",
            "--height",
            "128",
            "--runs",
            "2",
        ]
    )

    assert code == 0
    report = json.loads((out / "report.json").read_text())
    assert report["backend"] == "dry-run"
    assert report["determinism"] == {
        "runs_with_same_seed": 2,
        "identical_pixels": True,
        "other_seed_differs": True,
    }
    assert report["step_hook"]["calls"] == report["steps"] == 4
    assert len(report["seconds_per_image"]) == 2
    assert report["unconstrained_drift"]["summary"]["fail"] == 0
    assert (out / "result-seed.png").exists() and (out / "input.png").exists()


def test_locks_are_scaled_to_the_working_size(spike):
    from keystone.locks import ConstraintSet, Outline, Segment

    locks = ConstraintSet(
        [Segment("s", (10.0, 20.0), (30.0, 40.0), "g")],
        [Outline("o", (100.0, 200.0, 300.0, 400.0))],
    )
    scaled = spike.scale_locks(locks, 0.5, 0.25)
    assert scaled.segments[0].p1 == (15.0, 10.0) and scaled.segments[0].group == "g"
    assert scaled.outlines[0].box == (50.0, 50.0, 150.0, 100.0)


def test_sizes_must_be_multiples_of_sixteen(spike):
    with pytest.raises(SystemExit):
        spike.main(["--backend", "dry-run", "--width", "500"])
