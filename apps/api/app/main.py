from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.accuratezza import router as accuratezza_router
from app.api.rotte import router as rotte_router
from app.api.salute import router as salute_router
from app.config import get_settings
from app.db import DatabaseNotConfigured

app = FastAPI(title="Bollettino di Rotta API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[get_settings().site_url],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.exception_handler(DatabaseNotConfigured)
async def _database_not_configured(request: Request, exc: DatabaseNotConfigured) -> JSONResponse:
    # Degrada in modo visibile (ARCHITECTURE.md §12): 503, non un 500 opaco.
    return JSONResponse(status_code=503, content={"detail": "database non configurato"})


app.include_router(salute_router)
app.include_router(rotte_router)
app.include_router(accuratezza_router)
