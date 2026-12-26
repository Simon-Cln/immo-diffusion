"""Download the interior photographs listed in data/open-images-interiors.csv.

The images come from the Open Images validation set (Google), where each is
listed with its licence and author. They are not stored in this repository:
this script fetches them and surveys each one for locks.

    python scripts/fetch_open_images.py            # into data/interiors/
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
import urllib.request
from pathlib import Path

from keystone.imaging import load_rgb, to_gray
from keystone.survey import survey

BUCKET = "https://s3.amazonaws.com/open-images-dataset/validation"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    parser.add_argument("--manifest", type=Path, default=Path("data/open-images-interiors.csv"))
    parser.add_argument("--out", type=Path, default=Path("data/interiors"))
    parser.add_argument("--limit", type=int, default=24, help="segments surveyed per image")
    args = parser.parse_args(argv)

    with args.manifest.open(newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    fetched = 0
    for row in rows:
        folder = args.out / row["image_id"]
        folder.mkdir(parents=True, exist_ok=True)
        image = folder / "source.jpg"
        if not image.exists():
            try:
                urllib.request.urlretrieve(f"{BUCKET}/{row['image_id']}.jpg", image)  # noqa: S310
            except OSError as error:
                print(f"skipped {row['image_id']}: {error}", file=sys.stderr)
                continue
            fetched += 1
        locks = survey(to_gray(load_rgb(image)), args.limit)
        (folder / "locks.json").write_text(
            json.dumps(locks.to_dict(), indent=2) + "\n", encoding="utf-8"
        )
    print(f"{len(rows)} image(s) listed, {fetched} downloaded, locks surveyed in {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
