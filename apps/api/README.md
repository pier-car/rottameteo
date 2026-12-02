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
- `app/ensemble.py` — combinazione pesata delle fonti con rinormalizzazione se una fonte
  manca, classificazione della confidenza (ARCHITECTURE.md §7.2). Le soglie di orizzonte
  e skill storica sono interpretazioni operative documentate nel modulo, non valori del
  documento: regolabili senza toccare il resto.
- `app/validation.py` — Livello 2, plausibilità fisica per variabile (ARCHITECTURE.md §7.1):
  range, identità swell/wind-wave ≤ Hs con tolleranza 5%, salto orario, serie tutta nulla.
- `app/sources/open_meteo.py` — client multi-località con le tre validazioni di Livello 1
  (ARCHITECTURE.md §7.1), gestione dei modelli non più accettati dall'API, vento separato
  dall'API Forecast. **Il percorso di fetch del job è verificato con una chiamata reale**
  (`pytest -m network tests/test_refresh_job.py`).
- `app/sources/cmems.py` — client Copernicus Marine via `copernicusmarine.open_dataset`
  (lazy). ⚠️ **Non verificato con una chiamata reale**: nessun account registrato al
  momento della scrittura. `DEFAULT_DATASET_ID` è da confermare — vedi il docstring del
  modulo per come farlo una volta disponibili le credenziali.
- `app/jobs/refresh_forecasts.py` — orchestrazione completa delle 9 fasi di
  ARCHITECTURE.md §4.2: isolamento per fonte, upsert idempotente, ensemble, dead man's
  switch (`app/jobs/healthchecks.py`). ⚠️ **Non eseguito end-to-end**: serve un
  `DATABASE_URL` reale. Lanciabile con `python scripts/run_refresh.py`.
- `app/auth.py` — valida le sessioni di Better Auth (apps/web/lib/auth.ts) leggendo
  direttamente la tabella Postgres: stesso algoritmo di firma dei cookie di
  `better-call`/`better-auth`, letto dal pacchetto installato e testato con un vettore
  indipendente (`tests/test_auth.py`), non ricostruito a memoria.
- `app/api/alert.py` — `GET`/`POST`/`DELETE /api/v1/alert`, autenticato.
- `app/api/billing.py` — Stripe Checkout + webhook in modalità sandbox: nessuna chiamata
  reale (richiede `STRIPE_SECRET_KEY`), ma la libreria importa ed espone esattamente le
  API usate (verificato: `stripe==17.1.0`).
- `app/seed_data.py` — i checkpoint delle 8 rotte (unica fonte, condivisa dallo script di
  validazione e dal futuro seed del database).
- `app/api/` — `/salute`, `/api/v1/rotte`, `/api/v1/rotte/{slug}`,
  `/api/v1/rotte/{slug}/traversata`, `/api/v1/accuratezza`. Richiedono `DATABASE_URL`
  configurata e lo schema applicato; senza, ogni endpoint risponde `503` invece di un
  500 opaco (handler globale in `app/main.py`).
- `migrations/0001_initial_schema.sql` — schema completo di ARCHITECTURE.md §3.
- `migrations/0002_better_auth_schema.sql` — schema di Better Auth (tabelle `user`,
  `session`, `account`, `verification`), letto dal pacchetto `@better-auth/core`
  installato in apps/web, non ricostruito a memoria.

## Cosa manca ancora

- **Verificare `app/sources/cmems.py` con un account reale**: `DEFAULT_DATASET_ID` e la
  mappa delle variabili vanno confermati contro una chiamata vera (vedi il docstring).
- **Eseguire il job contro un Postgres reale** almeno una volta (`scripts/migrate.py` poi
  `scripts/run_refresh.py`) per intercettare eventuali errori di query non visibili senza
  un database.
- `recalibrate_weights`, `compute_skill_scores`, `ingest_observations`, `validate_checkpoints`
  (ARCHITECTURE.md §4.3) — job secondari, non ancora scritti.
- Pagine del sito per account/pricing più complete (l'essenziale per login e alert esiste
  in `apps/web/app/accedi` e `apps/web/app/account`).
