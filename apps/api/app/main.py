from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.accuratezza import router as accuratezza_router
from app.api.alert import router as alert_router
from app.api.billing import router as billing_router
from app.api.rotte import router as rotte_router
from app.api.salute import router as salute_router
from app.config import get_settings
from app.db import DatabaseNotConfigured

app = FastAPI(title="Bollettino di Rotta API", version="0.1.0")


def _allowed_origins(site_url: str) -> list[str]:
    """The site's own origin, with and without "www.": the browser calls this API
    directly (departure picker), and a visitor may land on either host."""
    origin = site_url.rstrip("/")
    scheme, _, host = origin.partition("://")
    if host.startswith("localhost") or host.replace(".", "").replace(":", "").isdigit():
        return [origin]
    bare = host.removeprefix("www.")
    return [f"{scheme}://{bare}", f"{scheme}://www.{bare}"]


app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins(get_settings().site_url),
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["*"],
    # Gli endpoint autenticati (alert, billing) leggono il cookie di sessione di
    # Better Auth: senza allow_credentials il browser non lo manda cross-origin.
    allow_credentials=True,
)


@app.exception_handler(DatabaseNotConfigured)
async def _database_not_configured(request: Request, exc: DatabaseNotConfigured) -> JSONResponse:
    # Degrada in modo visibile (ARCHITECTURE.md §12): 503, non un 500 opaco.
    return JSONResponse(status_code=503, content={"detail": "database non configurato"})


app.include_router(salute_router)
app.include_router(rotte_router)
app.include_router(accuratezza_router)
app.include_router(alert_router)
app.include_router(billing_router)
