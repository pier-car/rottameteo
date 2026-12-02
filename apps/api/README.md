# Bollettino di Rotta — API

FastAPI. Vedi [`ARCHITECTURE.md`](../../ARCHITECTURE.md) alla radice del repo per il
progetto completo.

## Setup

Richiede Python ≥ 3.13 (vincolo della Copernicus Marine Toolbox).

```bash
python -m venv .venv
source .venv/bin/activate   # .venv\Scripts\activate su cmd/PowerShell
pip install -e ".[dev]"
cp .env.example .env         # poi compila DATABASE_URL e le credenziali Copernicus
```

## Comandi

```bash
uvicorn app.main:app --reload          # server di sviluppo, http://localhost:8000
python scripts/migrate.py              # applica le migrazioni pendenti (migrations/*.sql)
python scripts/validate_waypoints.py   # Livello 1: valida i 64 checkpoint contro Open-Meteo

pytest -m "not network"                # suite rapida: comfort index, geometria/ETA, parsing
pytest -m network                      # integrazione reale contro Open-Meteo (CI schedulata)
ruff check .
```

## Cosa esiste già

- `app/comfort.py` — scala Douglas + indice di navigabilità v1 (ARCHITECTURE.md §6),
  testato con casi di riferimento e property-based test (monotonia, confini di scala).
- `app/geo.py`, `app/sailing.py` — great-circle, rotta vera, timeline ETA per checkpoint
  (ARCHITECTURE.md §5), interpolazione lineare della serie di previsione.
- `app/sources/open_meteo.py` — client multi-località con le tre validazioni di Livello 1
  (ARCHITECTURE.md §7.1) e gestione dei modelli non più accettati dall'API.
- `app/seed_data.py` — i checkpoint delle 8 rotte (unica fonte, condivisa dallo script di
  validazione e dal futuro seed del database).
- `app/api/` — `/salute`, `/api/v1/rotte`, `/api/v1/rotte/{slug}`,
  `/api/v1/rotte/{slug}/traversata`, `/api/v1/accuratezza`. Richiedono `DATABASE_URL`
  configurata e lo schema applicato; senza, `/salute` risponde `db_not_configured` invece
  di andare in errore.
- `migrations/0001_initial_schema.sql` — schema completo di ARCHITECTURE.md §3.

## Cosa manca ancora

- Il job di refresh (`refresh_forecasts`, ARCHITECTURE.md §4): fetch da CMEMS/Open-Meteo,
  ensemble, materializzazione in `forecast_ensemble`. I moduli di cui ha bisogno
  (validazione, comfort index, geometria) esistono e sono testati; manca l'orchestrazione
  e la scrittura su Postgres.
- `POST /api/v1/alert` — rinviato: dipende da Better Auth, non ancora integrato.
- Account Copernicus Marine da registrare (vedi root `README.md`).
