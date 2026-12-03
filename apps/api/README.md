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
  `/api/v1/rotte/{slug}/traversata`, `/api/v1/rotte/{slug}/partenze`,
  `/api/v1/accuratezza`. Richiedono `DATABASE_URL` configurata e lo schema applicato;
  senza, ogni endpoint risponde `503` invece di un 500 opaco (handler globale in
  `app/main.py`).
- `app/crossing.py` — logica pura della traversata (nessun I/O, testata in
  `tests/test_crossing.py`): ordina i checkpoint nel verso di marcia (la rotta di ritorno
  percorre il corridoio al contrario, con le distanze misurate dal nuovo porto di
  partenza), calcola per ogni checkpoint le condizioni all'ora di passaggio — onda
  (con fascia min–max fra modelli), periodo, vento e raffiche in nodi, temperatura del
  mare, grado Douglas, livello di comfort, confidenza — e rifiuta di estrapolare oltre
  l'orizzonte dei modelli (una partenza non coperta per intero non riceve verdetto).
- **Rotte pubbliche**: `PUBLIC_ROUTE_SLUGS` (default
  `porto-torres-genova,genova-porto-torres`) limita le rotte servite dall'API e quindi
  mostrate dal sito, anche se nel database ce ne sono altre. Valore vuoto = tutte quelle
  attive. Per aprire una rotta nuova basta aggiungerne lo slug, senza toccare il codice.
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

### Noto e accettato (review `/ultrareview`, non corretto per scelta di scope)

- `_upsert_forecast_rows` scrive una riga alla volta; un bulk insert sarebbe più efficiente
  ma a 64 checkpoint × 4 fonti × 10 giorni il volume resta piccolo (ARCHITECTURE.md §3.3).
- Le chiamate Open-Meteo (3 modelli per corridoio) e i corridoi sono sequenziali, non
  concorrenti: più lento ma più semplice da leggere nei log di un job che gira 4 volte/giorno.
- `forecast_source.id` viene cercato con una query per fonte per corridoio invece di una
  sola volta per run; stesso discorso per i checkpoint, caricati due volte per corridoio
  (fetch ed ensemble).
- La query "rotta per slug attiva" è ripetuta in tre endpoint di `app/api/rotte.py`: un
  futuro endpoint che la riscriva a mano potrebbe scordare `AND active`.
- `app/sources/open_meteo.py`: `elevation == 0.0` è un'uguaglianza esatta fra float; è
  l'esatta condizione verificata empiricamente su 64 checkpoint reali in Fase 0 (incluso
  il caso Palermo), ma non è garantito che ogni cella di mare futura dia esattamente 0.0.
- `app/db.py`: l'engine è cache a livello di processo (corretto per uvicorn); un test che
  attraversasse più event loop andrebbe incontro a un errore — vedi il commento nel file.
- Dati strutturati per rotta: manca `temporalCoverage` nel JSON-LD `Dataset`, i checkpoint
  non sono modellati come `Place`/`GeoCoordinates`, la sitemap non ha `lastModified`, e non
  esiste ancora un'immagine Open Graph per rotta (seo-rotte SKILL.md §3, §6).
