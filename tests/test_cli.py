import json

import numpy as np
from PIL import Image

from keystone.cli import main
from keystone.imaging import file_sha256, load_rgb, pixel_sha256
from tests.conftest import BOX, HEIGHT, WIDTH, scene


def _write(tmp_path, name, image):
    path = tmp_path / name
    Image.fromarray(image).save(path)
    return path


def _mask(tmp_path):
    mask = np.zeros((HEIGHT, WIDTH), dtype=np.uint8)
    mask[200:, :] = 255
    return _write(tmp_path, "mask.png", mask)


def test_verify_writes_a_complete_record(tmp_path, source, capsys):
    src = _write(tmp_path, "source.png", source)
    res = _write(tmp_path, "result.png", scene(dx=3.0))
    locks = tmp_path / "locks.json"
    locks.write_text(json.dumps({"outlines": [{"id": "window", "box": list(BOX)}]}))
    out = tmp_path / "run"

    code = main(
        [
            "verify",
            str(src),
            str(res),
            "--mask",
            str(_mask(tmp_path)),
            "--locks",
            str(locks),
            "--out",
            str(out),
        ]
    )

    assert code == 1  # the opening moved
    record = json.loads((out / "record.json").read_text())
    assert record["kind"] == "verification"
    assert record["source"]["file_sha256"] == file_sha256(src)
    assert record["source"]["pixel_sha256"] == pixel_sha256(load_rgb(src))
    assert record["source"]["width"] == WIDTH
    assert record["summary"]["fail"] >= 1
    assert {c["id"] for c in record["checks"]} >= {"outside-mask", "window", "seam"}
    assert all(set(c) >= {"value", "tolerance", "noise_floor", "status"} for c in record["checks"])
    assert "window" in capsys.readouterr().out


def test_verify_returns_zero_when_everything_holds(tmp_path, source):
    src = _write(tmp_path, "source.png", source)
    res = _write(tmp_path, "result.png", source.copy())
    code = main(
        [
            "verify",
            str(src),
            str(res),
            "--mask",
            str(_mask(tmp_path)),
            "--out",
            str(tmp_path / "run"),
        ]
    )
    assert code == 0


def test_verify_rejects_images_of_different_sizes(tmp_path, source):
    src = _write(tmp_path, "source.png", source)
    res = _write(tmp_path, "result.png", source[:-10])
    assert main(["verify", str(src), str(res), "--out", str(tmp_path / "run")]) == 2


def test_compose_then_verify_holds_the_invariant(tmp_path, source):
    src = _write(tmp_path, "source.png", source)
    gen = _write(tmp_path, "generated.png", np.full_like(source, 90))
    mask = _mask(tmp_path)
    composed = tmp_path / "composed.png"
    assert main(["compose", str(src), str(gen), "--mask", str(mask), "--out", str(composed)]) == 0
    main(["verify", str(src), str(composed), "--mask", str(mask), "--out", str(tmp_path / "run")])
    record = json.loads((tmp_path / "run" / "record.json").read_text())
    outside = next(c for c in record["checks"] if c["id"] == "outside-mask")
    assert outside["value"] == 0 and outside["status"] == "pass"


def test_source_file_is_never_rewritten(tmp_path, source):
    src = _write(tmp_path, "source.png", source)
    before = file_sha256(src)
    res = _write(tmp_path, "result.png", scene(dx=1.0))
    main(["verify", str(src), str(res), "--out", str(tmp_path / "run")])
    assert file_sha256(src) == before
