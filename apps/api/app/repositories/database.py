from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any


def now_iso() -> str:
    return datetime.now(UTC).isoformat()


class Database:
    def __init__(self, path: Path):
        self.path = path
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._connection = sqlite3.connect(path, check_same_thread=False)
        self._connection.row_factory = sqlite3.Row

    def initialise(self) -> None:
        with self._lock, self._connection:
            self._connection.executescript(
                """
                PRAGMA journal_mode=WAL;
                PRAGMA foreign_keys=ON;

                CREATE TABLE IF NOT EXISTS projects (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    organization_id TEXT,
                    settings_json TEXT NOT NULL DEFAULT '{}',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS assets (
                    id TEXT PRIMARY KEY,
                    project_id TEXT,
                    filename TEXT NOT NULL,
                    media_type TEXT NOT NULL,
                    size INTEGER NOT NULL,
                    path TEXT NOT NULL,
                    sha256 TEXT NOT NULL,
                    metadata_json TEXT NOT NULL DEFAULT '{}',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS documents (
                    id TEXT PRIMARY KEY,
                    kind TEXT NOT NULL,
                    project_id TEXT,
                    asset_id TEXT,
                    data_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS generations (
                    id TEXT PRIMARY KEY,
                    project_id TEXT NOT NULL,
                    status TEXT NOT NULL,
                    progress INTEGER NOT NULL DEFAULT 0,
                    workflow TEXT NOT NULL,
                    provider TEXT NOT NULL,
                    model TEXT NOT NULL,
                    request_json TEXT NOT NULL,
                    result_json TEXT,
                    error TEXT,
                    cancel_requested INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    generation_id TEXT NOT NULL,
                    status TEXT NOT NULL,
                    progress INTEGER NOT NULL,
                    message TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                """
            )

    def create_project(self, payload: dict[str, Any]) -> dict[str, Any]:
        project_id, timestamp = f"project_{uuid.uuid4().hex[:12]}", now_iso()
        row = {
            "id": project_id, "name": payload["name"], "description": payload.get("description", ""),
            "organization_id": payload.get("organization_id"), "settings": payload.get("settings", {}),
            "created_at": timestamp, "updated_at": timestamp,
        }
        with self._lock, self._connection:
            self._connection.execute(
                "INSERT INTO projects VALUES (?, ?, ?, ?, ?, ?, ?)",
                (row["id"], row["name"], row["description"], row["organization_id"], json.dumps(row["settings"]), timestamp, timestamp),
            )
        return row

    def list_projects(self) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._connection.execute("SELECT * FROM projects ORDER BY updated_at DESC").fetchall()
        return [self._project(row) for row in rows]

    def get_project(self, project_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._connection.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        return self._project(row) if row else None

    def update_project(self, project_id: str, payload: dict[str, Any]) -> dict[str, Any] | None:
        current = self.get_project(project_id)
        if not current:
            return None
        merged = {**current, **{key: value for key, value in payload.items() if value is not None}, "updated_at": now_iso()}
        with self._lock, self._connection:
            self._connection.execute(
                "UPDATE projects SET name=?, description=?, settings_json=?, updated_at=? WHERE id=?",
                (merged["name"], merged["description"], json.dumps(merged["settings"]), merged["updated_at"], project_id),
            )
        return merged

    def delete_project(self, project_id: str) -> bool:
        with self._lock, self._connection:
            cursor = self._connection.execute("DELETE FROM projects WHERE id = ?", (project_id,))
        return cursor.rowcount > 0

    @staticmethod
    def _project(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"], "name": row["name"], "description": row["description"],
            "organization_id": row["organization_id"], "settings": json.loads(row["settings_json"]),
            "created_at": row["created_at"], "updated_at": row["updated_at"],
        }

    def create_asset(self, payload: dict[str, Any]) -> dict[str, Any]:
        asset_id, timestamp = f"asset_{uuid.uuid4().hex[:12]}", now_iso()
        row = {"id": asset_id, **payload, "created_at": timestamp}
        with self._lock, self._connection:
            self._connection.execute(
                "INSERT INTO assets VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (asset_id, payload.get("project_id"), payload["filename"], payload["media_type"], payload["size"], payload["path"], payload["sha256"], json.dumps(payload.get("metadata", {})), timestamp),
            )
        return row

    def get_asset(self, asset_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._connection.execute("SELECT * FROM assets WHERE id = ?", (asset_id,)).fetchone()
        if not row:
            return None
        return {"id": row["id"], "project_id": row["project_id"], "filename": row["filename"], "media_type": row["media_type"], "size": row["size"], "path": row["path"], "sha256": row["sha256"], "metadata": json.loads(row["metadata_json"]), "created_at": row["created_at"]}

    def delete_asset(self, asset_id: str) -> dict[str, Any] | None:
        asset = self.get_asset(asset_id)
        if not asset:
            return None
        with self._lock, self._connection:
            self._connection.execute("DELETE FROM assets WHERE id = ?", (asset_id,))
        return asset

    def create_document(self, kind: str, payload: dict[str, Any]) -> dict[str, Any]:
        doc_id, timestamp = f"{kind}_{uuid.uuid4().hex[:12]}", now_iso()
        row = {"id": doc_id, "kind": kind, "project_id": payload.get("project_id"), "asset_id": payload.get("asset_id"), "data": payload.get("data", {}), "created_at": timestamp, "updated_at": timestamp}
        with self._lock, self._connection:
            self._connection.execute("INSERT INTO documents VALUES (?, ?, ?, ?, ?, ?, ?)", (doc_id, kind, row["project_id"], row["asset_id"], json.dumps(row["data"]), timestamp, timestamp))
        return row

    def get_document(self, doc_id: str, kind: str | None = None) -> dict[str, Any] | None:
        query, params = "SELECT * FROM documents WHERE id = ?", [doc_id]
        if kind:
            query += " AND kind = ?"
            params.append(kind)
        with self._lock:
            row = self._connection.execute(query, params).fetchone()
        return self._document(row) if row else None

    def update_document(self, doc_id: str, data: dict[str, Any]) -> dict[str, Any] | None:
        current = self.get_document(doc_id)
        if not current:
            return None
        timestamp = now_iso()
        with self._lock, self._connection:
            self._connection.execute("UPDATE documents SET data_json=?, updated_at=? WHERE id=?", (json.dumps(data), timestamp, doc_id))
        return {**current, "data": data, "updated_at": timestamp}

    @staticmethod
    def _document(row: sqlite3.Row) -> dict[str, Any]:
        return {"id": row["id"], "kind": row["kind"], "project_id": row["project_id"], "asset_id": row["asset_id"], "data": json.loads(row["data_json"]), "created_at": row["created_at"], "updated_at": row["updated_at"]}

    def create_generation(self, project_id: str, request: dict[str, Any], workflow: str, provider: str, model: str) -> dict[str, Any]:
        generation_id, timestamp = f"generation_{uuid.uuid4().hex[:12]}", now_iso()
        with self._lock, self._connection:
            self._connection.execute(
                "INSERT INTO generations VALUES (?, ?, 'queued', 0, ?, ?, ?, ?, NULL, NULL, 0, ?, ?)",
                (generation_id, project_id, workflow, provider, model, json.dumps(request), timestamp, timestamp),
            )
        self.add_event(generation_id, "queued", 0, "Génération ajoutée à la file")
        return self.get_generation(generation_id)  # type: ignore[return-value]

    def get_generation(self, generation_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._connection.execute("SELECT * FROM generations WHERE id = ?", (generation_id,)).fetchone()
        if not row:
            return None
        return {"id": row["id"], "project_id": row["project_id"], "status": row["status"], "progress": row["progress"], "workflow": row["workflow"], "provider": row["provider"], "model": row["model"], "request": json.loads(row["request_json"]), "result": json.loads(row["result_json"]) if row["result_json"] else None, "error": row["error"], "cancel_requested": bool(row["cancel_requested"]), "created_at": row["created_at"], "updated_at": row["updated_at"]}

    def update_generation(self, generation_id: str, status: str, progress: int, result: dict[str, Any] | None = None, error: str | None = None, message: str | None = None) -> dict[str, Any] | None:
        timestamp = now_iso()
        with self._lock, self._connection:
            self._connection.execute("UPDATE generations SET status=?, progress=?, result_json=?, error=?, updated_at=? WHERE id=?", (status, progress, json.dumps(result) if result is not None else None, error, timestamp, generation_id))
        self.add_event(generation_id, status, progress, message or status.replace("_", " ").capitalize())
        return self.get_generation(generation_id)

    def complete_generation_if_not_cancelled(self, generation_id: str, result: dict[str, Any], message: str) -> bool:
        timestamp = now_iso()
        with self._lock, self._connection:
            cursor = self._connection.execute(
                """UPDATE generations
                   SET status='completed', progress=100, result_json=?, error=NULL, updated_at=?
                   WHERE id=? AND cancel_requested=0
                     AND status NOT IN ('completed', 'failed', 'cancelled')""",
                (json.dumps(result), timestamp, generation_id),
            )
            if cursor.rowcount:
                self._connection.execute(
                    "INSERT INTO events (generation_id, status, progress, message, created_at) VALUES (?, 'completed', 100, ?, ?)",
                    (generation_id, message, timestamp),
                )
        return cursor.rowcount > 0

    def request_cancel(self, generation_id: str) -> str:
        with self._lock, self._connection:
            row = self._connection.execute("SELECT status FROM generations WHERE id=?", (generation_id,)).fetchone()
            if row is None:
                return "not_found"
            if row["status"] in {"completed", "failed", "cancelled"}:
                return "terminal"
            self._connection.execute(
                "UPDATE generations SET cancel_requested=1, updated_at=? WHERE id=?",
                (now_iso(), generation_id),
            )
        return "accepted"

    def add_event(self, generation_id: str, status: str, progress: int, message: str) -> None:
        with self._lock, self._connection:
            self._connection.execute("INSERT INTO events (generation_id, status, progress, message, created_at) VALUES (?, ?, ?, ?, ?)", (generation_id, status, progress, message, now_iso()))

    def list_events(self, generation_id: str, after_id: int = 0) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._connection.execute("SELECT * FROM events WHERE generation_id=? AND id>? ORDER BY id", (generation_id, after_id)).fetchall()
        return [dict(row) for row in rows]


db: Database | None = None


def configure_database(path: Path) -> Database:
    global db
    db = Database(path)
    db.initialise()
    return db
