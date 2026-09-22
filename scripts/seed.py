from __future__ import annotations

import shutil
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "data" / "fixtures"


def main() -> None:
    FIXTURES.mkdir(parents=True, exist_ok=True)
    public = ROOT / "apps" / "web" / "public" / "demo"
    for filename in ("salon-original.png", "salon-projection.png"):
        source = public / filename
        target = FIXTURES / filename
        if source.exists() and not target.exists():
            shutil.copy2(source, target)
    print(f"Fixtures prêtes dans {FIXTURES}")


if __name__ == "__main__":
    main()
