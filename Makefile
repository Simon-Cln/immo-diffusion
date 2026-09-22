.PHONY: dev api worker test e2e lint format seed clean-data

dev:
	pnpm dev

api:
	cd apps/api && ../../.venv/bin/python -m uvicorn app.main:app --reload --port 8000

worker:
	python -m workers.generation_worker.main

test:
	pnpm test

e2e:
	pnpm e2e

lint:
	pnpm lint

format:
	pnpm format
	cd apps/api && ruff format .

seed:
	python scripts/seed.py

clean-data:
	@echo "Refus de supprimer automatiquement les données. Utilisez: python scripts/clean_data.py --confirm"
