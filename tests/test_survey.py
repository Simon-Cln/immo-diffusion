import json

import numpy as np
from PIL import Image

from keystone.cli import main
from keystone.imaging import to_gray
from keystone.locks import ConstraintSet
from keystone.survey import detect_segments
from keystone.verify import run_checks
from tests.conftest import BOX, scene


def test_finds_the_four_sides_of_the_opening(source):
    segments = detect_segments(to_gray(source))
    left, top, right, bottom = BOX
    found = {"left": False, "right": False, "top": False, "bottom": False}
    for s in segments:
        xs, ys = sorted((s.p0[0], s.p1[0])), sorted((s.p0[1], s.p1[1]))
        if xs[1] - xs[0] < 3:  # vertical
            found["left"] |= abs(xs[0] - left) < 3
            found["right"] |= abs(xs[0] - right) < 3
        if ys[1] - ys[0] < 3:  # horizontal
            found["top"] |= abs(ys[0] - top) < 3
            found["bottom"] |= abs(ys[0] - bottom) < 3
    assert all(found.values()), found


def test_blank_image_gives_no_segment():
    assert detect_segments(np.full((200, 300), 128, dtype=np.float32)) == []


def test_surveyed_locks_measure_an_injected_shift(source):
    locks = ConstraintSet(segments=detect_segments(to_gray(source)))
    checks = run_checks(source, scene(dx=2.0), locks=locks)
    vertical = [c for c in checks if c.value is not None and c.value > 1.5]
    assert len(vertical) >= 2  # the two vertical sides moved by 2 px


def test_survey_command_writes_a_locks_file(tmp_path, source):
    image = tmp_path / "room.png"
    Image.fromarray(source).save(image)
    out = tmp_path / "locks.json"
    assert main(["survey", str(image), "--out", str(out)]) == 0
    data = json.loads(out.read_text())
    assert len(data["segments"]) >= 4
    assert ConstraintSet.from_json(out).segments
