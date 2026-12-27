import json

from PIL import Image

from keystone import bench
from keystone.cli import main
from tests.conftest import BOX, scene


def _dataset(tmp_path):
    folder = tmp_path / "data" / "scene"
    folder.mkdir(parents=True)
    Image.fromarray(scene()).save(folder / "source.png")
    (folder / "locks.json").write_text(
        json.dumps({"outlines": [{"id": "window", "box": list(BOX)}]})
    )
    return tmp_path / "data"


def test_report_recovers_injected_translations(tmp_path):
    report = bench.run(_dataset(tmp_path), tmp_path / "out")
    assert report["images"] == 1 and report["edges"] == 4
    clean = report["summary"]["noise_floor"]["clean"]
    assert clean["measured_share"] == 1.0
    assert clean["abs_drift_px"]["max"] < 0.05
    assert clean["false_alarm_rate"] == 0.0
    two = report["summary"]["recovery"]["2"]
    assert two["abs_error_px"]["median"] < 0.2
    assert two["detected_above_tolerance"] == 1.0
    assert report["separation_auc"]["2"]["edge_drift"] == 1.0
    assert set(report["separation_auc"]["2"]) == {"edge_drift", "psnr", "ssim"}


def test_report_is_deterministic_and_written(tmp_path):
    first = bench.run(_dataset(tmp_path), tmp_path / "a")
    second = bench.run(tmp_path / "data", tmp_path / "b")
    assert first["summary"] == second["summary"]
    assert (tmp_path / "a" / "report.json").exists()
    text = (tmp_path / "a" / "report.md").read_text()
    assert "Noise floor" in text and "Telling a moved image" in text


def test_bench_command(tmp_path, capsys):
    assert main(["bench", str(_dataset(tmp_path)), "--out", str(tmp_path / "out")]) == 0
    assert "Recovery" in capsys.readouterr().out
