from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api import router
from app.config import cors_origin_regex, cors_origins, ensure_data_directories, settings
from app.repositories.database import configure_database


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_data_directories()
    app.state.db = configure_database(settings.database_path)
    yield


app = FastAPI(
    title="Perspective API",
    version="0.1.0",
    description="Local-first real-estate projection pipeline with interchangeable AI providers.",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins(),
    allow_origin_regex=cors_origin_regex(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)
ensure_data_directories()
app.mount("/files", StaticFiles(directory=settings.data_dir), name="files")
