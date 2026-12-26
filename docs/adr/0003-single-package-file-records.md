# 0003 — One Python package, file-based run records, no queue or database

## Context
The current layout has an API, a worker that sleeps, Redis, SQLite, empty
packages and unused modules. A single user runs one job at a time on one
machine.

## Decision
One Python package holds the pipeline and exposes it through a CLI and a thin
local HTTP layer. A run is a directory of plain files (YAML config, JSON data,
PNG images). There is no queue, no database server and no multi-service
Compose file.

## Consequences
- Runs are inspectable, diffable and reproducible without tooling.
- The web app is a reader of run records and can be exported statically.
- Concurrent multi-user use is out of scope; adding it later means adding a
  store behind the record module, not rewriting the pipeline.
