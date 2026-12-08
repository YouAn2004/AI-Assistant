from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db import SessionLocal, init_db
from app.routers import academic, chat, documents, evals
from app.seed import seed_if_empty


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    with SessionLocal() as db:
        seed_if_empty(db)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Synapse AI Assistant API",
        version="2.0.0",
        description="Academic AI assistant with hybrid RAG, structured syllabus extraction, explicit agent loop, and evaluation harness.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Session-Id"],
    )

    @app.get("/api/health", tags=["system"])
    def health():
        return {
            "status": "ok",
            "mode": "live" if settings.is_live_llm else "demo",
            "model": settings.gemini_model if settings.is_live_llm else "demo-deterministic-router",
        }

    app.include_router(academic.router)
    app.include_router(documents.router)
    app.include_router(chat.router)
    app.include_router(evals.router)
    return app


app = create_app()
