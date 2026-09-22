from __future__ import annotations

import argparse
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DATA = (ROOT / "data").resolve()
CLEANABLE = ("originals", "working", "previews", "masks", "depth", "edges", "scene-graphs", "edit-plans", "outputs", "repairs", "exports")


def main() -> None:
    parser = argparse.ArgumentParser(description="Supprime les données locales dérivées, jamais les fixtures.")
    parser.add_argument("--confirm", action="store_true", help="confirme la suppression")
    args = parser.parse_args()
    if not args.confirm:
        raise SystemExit("Ajoutez --confirm. Aucune donnée supprimée.")
    for name in CLEANABLE:
        folder = (DATA / name).resolve()
        if folder.parent != DATA:
            raise SystemExit(f"Chemin refusé: {folder}")
        for candidate in folder.rglob("*"):
            if candidate.is_file() or candidate.is_symlink():
                candidate.unlink()
        for candidate in sorted((path for path in folder.rglob("*") if path.is_dir()), reverse=True):
            candidate.rmdir()
    database = DATA / "app.db"
    for candidate in (database, DATA / "app.db-shm", DATA / "app.db-wal"):
        candidate.unlink(missing_ok=True)
    print("Données locales supprimées. Les fixtures ont été conservées.")


if __name__ == "__main__":
    main()
