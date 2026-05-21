"""Aion Mind Orchestrator - FastAPI entry point."""

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .routes import health, routing

try:
    import structlog

    logger = structlog.get_logger()
except ModuleNotFoundError:
    import logging

    logger = logging.getLogger("aion-mind-orchestrator")

app = FastAPI(
    title="Aion Mind Orchestrator",
    version="0.0.1",
    docs_url="/docs" if settings.debug else None,
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(routing.router)


@app.on_event("startup")
async def startup() -> None:
    logger.info("orchestrator.startup", extra={"version": "0.0.1", "env": settings.environment})


if __name__ == "__main__":
    uvicorn.run(
        "src.main:app",
        host="0.0.0.0",
        port=settings.port,
        reload=settings.debug,
    )
