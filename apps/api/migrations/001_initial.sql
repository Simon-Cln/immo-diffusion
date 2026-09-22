PRAGMA foreign_keys=ON;

-- The executable schema lives in app/repositories/database.py for the zero-dependency
-- SQLite prototype. This migration records the production-facing entity boundaries.
CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

INSERT OR IGNORE INTO schema_migrations(version, applied_at)
VALUES ('001_initial', CURRENT_TIMESTAMP);
