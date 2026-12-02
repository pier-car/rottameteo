# FASE 2 — Architettura

> Documento di progetto. Presuppone le decisioni di [`API_RESEARCH.md`](API_RESEARCH.md)
> (Fase 0) e i vincoli di [`SKILLS.md`](SKILLS.md) (Fase 1). Nessun codice applicativo esiste
> ancora: questo documento definisce *cosa* costruire in Fase 3 e perché.

---

## 1. L'idea architetturale in una pagina

Tre affermazioni determinano tutto il resto.

**① Il prodotto non è "il meteo in un punto": è il meteo lungo una linea percorsa nel tempo.**
Una traversata Porto Torres–Genova dura 11 ore. Alla partenza la nave è al checkpoint 1; al
checkpoint 5, al largo di Calvi, arriva **cinque ore e mezza dopo**. Mostrare tutti i
checkpoint all'ora di partenza è l'errore che rende inutile l'intero lavoro sui checkpoint, e
si fa senza accorgersene. Per questo esiste il concetto di **traversata** (§5), distinto dalla
previsione puntuale, ed è la traversata la cosa che l'utente guarda.

**② Il frontend non parla mai con le fonti esterne.** CMEMS non è un'API a bassa latenza: è un
data store scientifico con autenticazione e dipendenze pesanti. Il job schedulato materializza
tutto in Postgres; il sito legge solo da Postgres e da Redis. Questo non è un'ottimizzazione,
è l'unico modo in cui il sito può essere veloce e sopravvivere a una fonte giù.

**③ Multi-corridoio e multi-compagnia dal primo giorno, senza costi aggiuntivi.** Il modello
separa il *percorso fisico* dalla *rotta commerciale* (§3.1). Aggiungere una rotta diventa
l'inserimento di qualche riga, non una migrazione.

E un principio che attraversa tutto: **ogni numero mostrato porta con sé la sua provenienza e
la sua incertezza.** `source`, `confidence` e l'età del dato viaggiano dal job fino al pixel.
È il motivo per cui questo prodotto può essere creduto, e un dato di cui non so dire quanto è
affidabile non va mostrato.

---

## 2. Topologia

```
                            ┌──────────────────────────────┐
   Copernicus Marine ──────▶│  Job di refresh (Render Cron) │
   (Toolbox Python)         │  fetch → valida → ensemble    │──┐
   Open-Meteo ─────────────▶│  → materializza → invalida    │  │
   CMEMS INSITU / ISPRA ───▶└───────────────┬──────────────┘  │ ping
                                            │                  ▼
                                            ▼            Healthchecks.io
                            ┌──────────────────────────────┐   (dead man's switch)
                            │  Neon — Postgres 18 + PostGIS │
                            │  verità del sistema           │
                            └───────────────┬──────────────┘
                                            │
                            ┌───────────────▼──────────────┐
                            │  FastAPI (Render Web Service) │◀── Upstash Redis
                            │  /rotte /traversata /salute   │     (cache calda)
                            └───────────────┬──────────────┘
                                            │ (solo in build e in revalidate)
                            ┌───────────────▼──────────────┐
                            │  Next.js 16 su Vercel — ISR   │
                            │  pagine-rotta statiche        │
                            └──────────────────────────────┘
                                   │                  │
                               Clerk/Better Auth   Stripe
```

Scelte confermate in Fase 0, qui con la ragione architetturale:

- **Render** per il backend perché i cron sono componenti di prima classe, e il job è il cuore
  del sistema.
- **Neon** per Postgres: **PostGIS confermato disponibile** (`CREATE EXTENSION postgis`,
  versione 3.6.4 su Postgres 18, aggiornata a ottobre 2026) — l'unica domanda aperta di Fase 0
  sullo stack è chiusa, Neon resta.
- **Vercel + ISR classico**, non Cache Components: vedi `SKILLS.md` §4 e la skill `seo-rotte`.

---

## 3. Modello dati

### 3.1 La separazione che rende il sistema estensibile: corridoio ≠ rotta ≠ traversata

Tre concetti che è tentante confondere in una sola tabella `rotte`, e che confonderli costa
caro appena si aggiunge la seconda compagnia:

| Concetto | Che cos'è | Esempio |
|---|---|---|
| **`corridor`** | il **percorso fisico** in mare, con la sua geometria e i suoi checkpoint. Non ha direzione né compagnia | la linea Porto Torres↔Genova, 213 nm, 9 checkpoint |
| **`route`** | un **servizio commerciale orientato** su un corridoio. È l'unità che ha una pagina, uno slug, una posizione su Google | `porto-torres-genova` e `genova-porto-torres`: **due rotte, un corridoio** |
| **`sailing`** | una **traversata concreta**: una rotta più un orario di partenza. È ciò che l'utente guarda | Porto Torres→Genova del 14 dicembre, partenza 20:00 |

Perché la separazione paga, concretamente:

- **I checkpoint si definiscono e si validano una volta per corridoio**, non una per direzione.
  64 checkpoint invece di 128, e nessun rischio che le due direzioni divergano.
- **Le due direzioni sono due pagine SEO distinte** — chi cerca "meteo traghetto Genova Porto
  Torres" non cerca la stessa cosa dell'altro verso — ma condividono i dati.
- **Più compagnie sullo stesso corridoio** (Tirrenia, GNV e Moby fanno tutte Genova–Porto
  Torres) sono righe in una tabella ponte, con stagionalità e durate diverse.
- Il **verso determina la rotta vera di ogni tratta**, e quindi l'angolo relativo onda/rotta
  (§6): la direzione non è un'etichetta, è un parametro di calcolo.

### 3.2 Anagrafiche

> Nota sull'ordine di creazione: `route.min_plan` referenzia `plan(code)`, definita in §3.6.
> Nella migrazione reale `plan` va creata prima di `route`. I blocchi qui sotto sono raggruppati
> per leggibilità, non in ordine di esecuzione.

```sql
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE company (
  id       SMALLSERIAL PRIMARY KEY,
  slug     TEXT NOT NULL UNIQUE,
  name     TEXT NOT NULL,
  website  TEXT,
  active   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE port (
  id            SMALLSERIAL PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,            -- porto-torres
  name          TEXT NOT NULL,                   -- Porto Torres
  country_code  CHAR(2) NOT NULL,
  un_locode     CHAR(5),                         -- ITPTO, ITGOA
  geom          GEOGRAPHY(POINT, 4326) NOT NULL,
  timezone      TEXT NOT NULL DEFAULT 'Europe/Rome'
);

-- Il percorso fisico. Nessuna direzione, nessuna compagnia.
CREATE TABLE corridor (
  id           SMALLSERIAL PRIMARY KEY,
  slug         TEXT NOT NULL UNIQUE,
  geom         GEOGRAPHY(LINESTRING, 4326) NOT NULL,
  distance_nm  NUMERIC(6,1) NOT NULL,
  sea_areas    TEXT[] NOT NULL DEFAULT '{}',     -- {Mar di Sardegna, Mar Ligure}
  -- Come è stata ricostruita la geometria: conta per la trasparenza verso l'utente.
  geometry_source TEXT NOT NULL DEFAULT 'manual' -- manual | emodnet | ais
    CHECK (geometry_source IN ('manual','emodnet','ais')),
  notes        TEXT
);

-- Checkpoint ordinati dall'origine "forward" del corridoio.
CREATE TABLE checkpoint (
  id             SERIAL PRIMARY KEY,
  corridor_id    SMALLINT NOT NULL REFERENCES corridor(id) ON DELETE CASCADE,
  seq            SMALLINT NOT NULL,
  name           TEXT NOT NULL,                  -- "Ovest Capo Rosso (Corsica)"
  geom           GEOGRAPHY(POINT, 4326) NOT NULL, -- il punto richiesto
  cumulative_nm  NUMERIC(6,1) NOT NULL,          -- distanza dall'origine: serve per l'ETA
  -- Esito della validazione di Fase 0: il punto che la griglia marina ha davvero servito.
  served_geom    GEOGRAPHY(POINT, 4326),
  snap_km        NUMERIC(5,2),
  is_approximate BOOLEAN NOT NULL DEFAULT FALSE, -- snap > 5 km: va etichettato in interfaccia
  validated_at   TIMESTAMPTZ,
  active         BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (corridor_id, seq)
);
CREATE INDEX ON checkpoint USING GIST (geom);

-- Il servizio orientato. Questa è l'entità che ha una pagina e uno slug pubblico.
CREATE TABLE route (
  id              SMALLSERIAL PRIMARY KEY,
  slug            TEXT NOT NULL UNIQUE,          -- chiave pubblica: non si cambia mai
  corridor_id     SMALLINT NOT NULL REFERENCES corridor(id),
  origin_port_id  SMALLINT NOT NULL REFERENCES port(id),
  dest_port_id    SMALLINT NOT NULL REFERENCES port(id),
  direction       TEXT NOT NULL CHECK (direction IN ('forward','reverse')),
  display_name    TEXT NOT NULL,                 -- "Porto Torres → Genova"
  min_plan        TEXT NOT NULL DEFAULT 'free' REFERENCES plan(code),
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK (origin_port_id <> dest_port_id)
);

CREATE TABLE route_company (
  route_id             SMALLINT NOT NULL REFERENCES route(id) ON DELETE CASCADE,
  company_id           SMALLINT NOT NULL REFERENCES company(id) ON DELETE CASCADE,
  typical_duration_min SMALLINT NOT NULL,
  season_start         DATE,                      -- NULL = tutto l'anno
  season_end           DATE,
  PRIMARY KEY (route_id, company_id)
);
```

`cumulative_nm` è il campo che rende possibile il calcolo della traversata, ed è il motivo per
cui `seq` da solo non basta: i checkpoint non sono equidistanti.

### 3.3 Previsioni

```sql
CREATE TABLE forecast_source (
  id             SMALLSERIAL PRIMARY KEY,
  code           TEXT NOT NULL UNIQUE,  -- cmems_medwav | om_ecmwf_wam | om_mfwam | om_dwd_ewam
  provider       TEXT NOT NULL,
  model_name     TEXT NOT NULL,
  attribution    TEXT NOT NULL,         -- obbligo di licenza: viaggia col dato, non nel footer
  horizon_hours  SMALLINT NOT NULL,     -- 240 CMEMS, 372 ECMWF, 240 MFWAM, 92 EWAM
  grid_km        NUMERIC(4,1),
  cycles_per_day SMALLINT,
  active         BOOLEAN NOT NULL DEFAULT TRUE
);

-- Dati grezzi per fonte. Una riga per checkpoint × fonte × ora valida.
-- La PK non include run_time: un ciclo nuovo sostituisce il precedente (UPSERT).
CREATE TABLE forecast (
  checkpoint_id            INT NOT NULL REFERENCES checkpoint(id) ON DELETE CASCADE,
  source_id                SMALLINT NOT NULL REFERENCES forecast_source(id),
  valid_time               TIMESTAMPTZ NOT NULL,
  run_time                 TIMESTAMPTZ NOT NULL,   -- ciclo del modello: definisce la freschezza
  wave_height              NUMERIC(4,2),
  wave_direction           NUMERIC(4,1),
  wave_period              NUMERIC(4,1),
  wave_peak_period         NUMERIC(4,1),
  swell_wave_height        NUMERIC(4,2),
  swell_wave_direction     NUMERIC(4,1),
  swell_wave_period        NUMERIC(4,1),
  wind_wave_height         NUMERIC(4,2),
  sea_surface_temperature  NUMERIC(4,1),
  wind_speed_10m           NUMERIC(4,1),
  wind_gusts_10m           NUMERIC(4,1),
  wind_direction_10m       NUMERIC(4,1),
  current_velocity         NUMERIC(4,2),
  current_direction        NUMERIC(4,1),
  quality   TEXT NOT NULL DEFAULT 'ok' CHECK (quality IN ('ok','suspect','rejected')),
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (checkpoint_id, source_id, valid_time)
);
CREATE INDEX ON forecast (valid_time);

-- Pesi dell'ensemble: in tabella, non nel codice, perché si ricalibrano senza deploy (§7.2).
CREATE TABLE source_weight (
  id          SERIAL PRIMARY KEY,
  source_id   SMALLINT NOT NULL REFERENCES forecast_source(id),
  corridor_id SMALLINT REFERENCES corridor(id),   -- NULL = default globale
  variable    TEXT NOT NULL DEFAULT 'wave_height',
  weight      NUMERIC(4,3) NOT NULL CHECK (weight >= 0 AND weight <= 1),
  rationale   TEXT,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Una chiave primaria non puo contenere un'espressione, e in Postgres due NULL non
-- collidono: serve un indice unico su COALESCE per garantire un solo peso di default
-- per (fonte, variabile) oltre a uno per corridoio.
CREATE UNIQUE INDEX source_weight_uniq
  ON source_weight (source_id, variable, COALESCE(corridor_id, 0));

-- Modello di lettura materializzato: già combinato, già classificato. Il sito legge QUESTO.
CREATE TABLE forecast_ensemble (
  checkpoint_id           INT NOT NULL REFERENCES checkpoint(id) ON DELETE CASCADE,
  valid_time              TIMESTAMPTZ NOT NULL,
  wave_height             NUMERIC(4,2),
  wave_height_sd          NUMERIC(4,2),   -- dispersione fra modelli = incertezza misurata
  wave_height_min         NUMERIC(4,2),
  wave_height_max         NUMERIC(4,2),
  wave_direction          NUMERIC(4,1),
  wave_period             NUMERIC(4,1),
  wave_peak_period        NUMERIC(4,1),
  swell_wave_height       NUMERIC(4,2),
  wind_speed_10m          NUMERIC(4,1),
  wind_gusts_10m          NUMERIC(4,1),
  wind_direction_10m      NUMERIC(4,1),
  sea_surface_temperature NUMERIC(4,1),
  douglas_grade           SMALLINT NOT NULL CHECK (douglas_grade BETWEEN 0 AND 9),
  source_count            SMALLINT NOT NULL,
  sources_used            TEXT[] NOT NULL,
  confidence              TEXT NOT NULL CHECK (confidence IN ('alta','media','bassa')),
  confidence_reason       TEXT NOT NULL,  -- perché: mostrato all'utente, non solo loggato
  oldest_run_time         TIMESTAMPTZ NOT NULL,
  computed_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (checkpoint_id, valid_time)
);
```

Dimensionamento, perché determina se serve partizionare: 64 checkpoint × 4 fonti × 240 ore
= **~61.000 righe** in `forecast` a regime (l'UPSERT sostituisce, non accumula), e ~15.000 in
`forecast_ensemble`. Sono numeri piccoli: **niente partizionamento**, niente TimescaleDB.
La leva, se un giorno servisse, è partizionare `forecast` per `valid_time` — ma a 10 volte
queste dimensioni Postgres non se ne accorge.

### 3.4 Verifica: osservazioni e punteggi di skill

Questa è la parte che permette di dire *quanto* siamo affidabili invece di sperarlo, ed è il
differenziante del prodotto.

```sql
CREATE TABLE station (
  id          SMALLSERIAL PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,       -- es. RON-ALGHERO
  name        TEXT NOT NULL,
  provider    TEXT NOT NULL CHECK (provider IN ('ispra_ron','cmems_insitu')),
  geom        GEOGRAPHY(POINT, 4326) NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT TRUE
);

-- A ogni boa si associa il checkpoint confrontabile, con la distanza: oltre una certa
-- distanza il confronto non significa più niente e va escluso dallo scoring.
CREATE TABLE station_checkpoint (
  station_id    SMALLINT NOT NULL REFERENCES station(id) ON DELETE CASCADE,
  checkpoint_id INT NOT NULL REFERENCES checkpoint(id) ON DELETE CASCADE,
  distance_km   NUMERIC(5,1) NOT NULL,
  PRIMARY KEY (station_id, checkpoint_id)
);

CREATE TABLE observation (
  station_id   SMALLINT NOT NULL REFERENCES station(id) ON DELETE CASCADE,
  valid_time   TIMESTAMPTZ NOT NULL,
  wave_height  NUMERIC(4,2),
  wave_period  NUMERIC(4,1),
  wave_direction NUMERIC(4,1),
  wind_speed_10m NUMERIC(4,1),
  sea_surface_temperature NUMERIC(4,1),
  ingested_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (station_id, valid_time)
);

-- Archivio selettivo: si conserva SOLO ciò che serve a verificare.
CREATE TABLE forecast_archive (
  checkpoint_id INT NOT NULL REFERENCES checkpoint(id) ON DELETE CASCADE,
  source_id     SMALLINT NOT NULL REFERENCES forecast_source(id),
  valid_time    TIMESTAMPTZ NOT NULL,
  lead_hours    SMALLINT NOT NULL,     -- 24 o 48: i due orizzonti che misuriamo
  wave_height   NUMERIC(4,2),
  wave_period   NUMERIC(4,1),
  PRIMARY KEY (checkpoint_id, source_id, valid_time, lead_hours)
);

CREATE TABLE skill_score (
  id            BIGSERIAL PRIMARY KEY,
  source_id     SMALLINT NOT NULL REFERENCES forecast_source(id),
  corridor_id   SMALLINT REFERENCES corridor(id),
  station_id    SMALLINT REFERENCES station(id),
  lead_hours    SMALLINT NOT NULL,
  period_start  DATE NOT NULL,
  period_end    DATE NOT NULL,
  n_samples     INT NOT NULL,
  rmse          NUMERIC(5,3),
  bias          NUMERIC(5,3),
  scatter_index NUMERIC(5,3),
  computed_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

**La scelta che tiene piccolo l'archivio.** Archiviare ogni previsione per poterla verificare
dopo produrrebbe milioni di righe l'anno. Ma **la verifica è possibile solo dove esiste una
misura a terra**: le boe utili sono Alghero, La Spezia, Ponza e Mazara del Vallo, vicine a una
mezza dozzina di checkpoint in tutto. Quindi si archivia **solo per i checkpoint associati a
una stazione**, e solo ai lead time di 24 e 48 ore: ~6 checkpoint × 4 fonti × 24 ore × 2 lead
≈ **1.150 righe al giorno, ~420.000 l'anno**. Comodamente entro il piano gratuito di Neon, e
sufficiente a calcolare RMSE e bias per fonte e per corridoio.

Riferimento di confronto dalla letteratura (Fase 0): CMEMS Med-waves ha RMSE 0,21 m sul
Mediterraneo e 0,227 m sulle boe occidentali. Se i nostri numeri si discostano molto, il
problema è nella nostra pipeline, non nel modello.

### 3.5 Osservabilità del job

```sql
CREATE TABLE refresh_run (
  id             BIGSERIAL PRIMARY KEY,
  started_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at    TIMESTAMPTZ,
  status         TEXT NOT NULL DEFAULT 'running'
                 CHECK (status IN ('running','ok','partial','failed')),
  trigger        TEXT NOT NULL DEFAULT 'cron' CHECK (trigger IN ('cron','manual','backfill')),
  checkpoints_total   SMALLINT,
  checkpoints_ok      SMALLINT,
  rows_written        INT,
  error          TEXT
);

-- Una riga per fonte per run: una fonte giù non deve far sembrare fallito tutto il run.
CREATE TABLE refresh_source_result (
  run_id        BIGINT NOT NULL REFERENCES refresh_run(id) ON DELETE CASCADE,
  source_id     SMALLINT NOT NULL REFERENCES forecast_source(id),
  status        TEXT NOT NULL CHECK (status IN ('ok','degraded','failed','skipped')),
  run_time      TIMESTAMPTZ,            -- ciclo del modello ottenuto
  duration_ms   INT,
  http_status   SMALLINT,
  weighted_cost NUMERIC(8,2),           -- peso Open-Meteo consumato: controllo quota (§8.4)
  rows_written  INT,
  error         TEXT,
  PRIMARY KEY (run_id, source_id)
);

-- Ogni anomalia rilevata dal livello di validazione finisce qui, sempre.
CREATE TABLE data_anomaly (
  id            BIGSERIAL PRIMARY KEY,
  detected_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  run_id        BIGINT REFERENCES refresh_run(id) ON DELETE SET NULL,
  checkpoint_id INT REFERENCES checkpoint(id) ON DELETE CASCADE,
  source_id     SMALLINT REFERENCES forecast_source(id),
  valid_time    TIMESTAMPTZ,
  rule          TEXT NOT NULL,          -- range_wave_height | swell_gt_total | jump_1h | ...
  severity      TEXT NOT NULL CHECK (severity IN ('info','warning','error')),
  observed      JSONB,
  expected      JSONB,
  action        TEXT NOT NULL CHECK (action IN ('accepted','flagged','rejected'))
);
```

### 3.6 Utenti, piani, alert

```sql
CREATE TABLE plan (
  code              TEXT PRIMARY KEY,   -- free | pro | api
  name              TEXT NOT NULL,
  horizon_hours     SMALLINT NOT NULL,  -- 48 free, 240 pro
  max_routes        SMALLINT,           -- NULL = illimitate
  alerts_enabled    BOOLEAN NOT NULL DEFAULT FALSE,
  model_compare     BOOLEAN NOT NULL DEFAULT FALSE,
  api_access        BOOLEAN NOT NULL DEFAULT FALSE,
  stripe_price_id   TEXT
);

CREATE TABLE subscription (
  user_id                TEXT PRIMARY KEY,   -- id del provider di auth
  plan_code              TEXT NOT NULL REFERENCES plan(code),
  stripe_customer_id     TEXT,
  stripe_subscription_id TEXT,
  status                 TEXT NOT NULL,
  current_period_end     TIMESTAMPTZ,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE alert_rule (
  id                BIGSERIAL PRIMARY KEY,
  user_id           TEXT NOT NULL,
  route_id          SMALLINT NOT NULL REFERENCES route(id) ON DELETE CASCADE,
  departure_date    DATE,
  departure_time    TIME,
  threshold_douglas SMALLINT CHECK (threshold_douglas BETWEEN 0 AND 9),
  threshold_comfort SMALLINT CHECK (threshold_comfort BETWEEN 1 AND 5),
  channel           TEXT NOT NULL CHECK (channel IN ('email','push')),
  active            BOOLEAN NOT NULL DEFAULT TRUE,
  last_fired_at     TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Predisposizione B2B: non si usa al lancio, ma esistere evita una migrazione dopo.
CREATE TABLE api_key (
  id           BIGSERIAL PRIMARY KEY,
  user_id      TEXT NOT NULL,
  key_hash     TEXT NOT NULL UNIQUE,     -- solo l'hash, mai la chiave
  label        TEXT,
  rate_limit_per_min SMALLINT NOT NULL DEFAULT 60,
  active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ
);
```

---

## 4. Il job di refresh

### 4.1 Orari, allineati ai cicli dei modelli

Non "ogni 6 ore" a caso: i cicli delle fonti escono a orari noti e il refresh va subito dopo,
altrimenti si paga la chiamata per riscrivere gli stessi dati.

| UTC | Perché |
|---|---|
| **07:30** | subito dopo il ciclo CMEMS delle ~06:00 |
| **21:30** | subito dopo il ciclo CMEMS delle ~20:00 |
| **01:30** e **13:30** | cicli intermedi ECMWF-WAM (ogni 6 h) e DWD, per rinfrescare il breve termine |

Quattro run al giorno, dentro l'intervallo 3–6 ore richiesto. Gli orari sono configurazione,
non costanti nel codice: se CMEMS sposta i cicli, si cambia una variabile.

### 4.2 Le fasi

```
1. APRI RUN          → refresh_run (status='running')
2. PER OGNI FONTE    → isolata: un'eccezione in una non interrompe le altre
   a. FETCH            CMEMS: open_dataset lazy + .sel(nearest) sui checkpoint
                       Open-Meteo: UNA chiamata multi-località per corridoio
   b. VALIDA           i tre livelli di §5; le anomalie vanno in data_anomaly
   c. UPSERT           in forecast (ON CONFLICT ... DO UPDATE)
   d. REGISTRA         refresh_source_result, incluso weighted_cost
3. ENSEMBLE          → combina con i pesi da source_weight, calcola sd/min/max
4. CLASSIFICA        → douglas_grade, confidence, confidence_reason
5. MATERIALIZZA      → UPSERT in forecast_ensemble
6. ARCHIVIA          → forecast_archive, solo checkpoint con stazione, lead 24/48 h
7. INVALIDA          → DEL delle chiavi Redis dei corridoi toccati
8. CHIUDI RUN        → status ok | partial | failed
9. PING              → Healthchecks.io: successo esplicito, oppure nessun ping
```

Quattro proprietà che vanno rispettate, con il perché:

- **Idempotenza.** Il job è riseguibile in qualunque momento senza duplicare niente: la PK di
  `forecast` più `ON CONFLICT DO UPDATE` lo garantisce. Serve per il backfill e per i retry.
- **Isolamento per fonte.** Se CMEMS è in manutenzione, Open-Meteo deve comunque entrare: il
  run chiude `partial`, non `failed`, e il sito mostra `confidence` più bassa invece di niente.
- **Successo parziale esplicito.** `partial` è uno stato legittimo e distinto da `ok`: un run
  che riesce solo su una fonte non è un successo, e la differenza va vista nei log.
- **Nessun ping se non è andata bene.** Il dead man's switch funziona solo se il silenzio
  significa guasto. Pingare "comunque" lo trasforma in decorazione.

### 4.3 Job separati, con cadenza propria

| Job | Cadenza | Compito |
|---|---|---|
| `refresh_forecasts` | 4×/giorno | §4.2 |
| `ingest_observations` | 1×/ora | boe CMEMS INSITU / ISPRA → `observation` |
| `compute_skill_scores` | 1×/settimana | confronta `forecast_archive` con `observation` → `skill_score` |
| `recalibrate_weights` | 1×/mese, **con conferma manuale** | propone nuovi `source_weight` dai punteggi |
| `send_alerts` | dopo ogni refresh | valuta `alert_rule`, invia, aggiorna `last_fired_at` |
| `validate_checkpoints` | 1×/mese + in CI | rilancia la validazione di Fase 0: la griglia dei modelli cambia |

`recalibrate_weights` **propone e non applica**. Un ricalcolo automatico dei pesi su un mese
sfortunato può peggiorare il sistema in silenzio, e un prodotto che si vanta di essere accurato
non deve avere un anello di retroazione senza supervisione.

---

## 5. Dalla previsione alla traversata

È il cuore del prodotto e la parte che non si può sbagliare.

Dato un `route_id` e un orario di partenza, la nave passa dal checkpoint *i* al tempo

```
ETA(i) = partenza + durata_tipica × (cumulative_nm(i) / distanza_totale)
```

e il valore mostrato per quel checkpoint è `forecast_ensemble` interpolato **a ETA(i)**, non
all'ora di partenza.

**Esempio reale** — Porto Torres → Genova, 213 nm, 11 ore (19,4 nodi di media), partenza 20:00:

| # | Checkpoint | cum. nm | frazione | **ora reale** | rotta vera |
|---|---|---|---|---|---|
| 1 | Rada Porto Torres | 0,0 | 0,000 | **20:00** | 342° |
| 2 | Nord Asinara | 17,7 | 0,083 | **20:54** | 357° |
| 3 | Mar di Sardegna | 44,7 | 0,210 | **22:18** | 000° |
| 4 | Ovest Capo Rosso | 74,7 | 0,351 | **23:51** | 008° |
| 5 | Ovest Calvi | 105,1 | 0,494 | **01:25** | 012° |
| 6 | Mar Ligure sud | 135,8 | 0,638 | **03:01** | 012° |
| 7 | Mar Ligure centro | 166,6 | 0,782 | **04:36** | 013° |
| 8 | Avvicinamento Liguria | 194,3 | 0,913 | **06:02** | 013° |
| 9 | Rada Genova | 212,9 | 1,000 | **07:00** | — |

Mostrare il checkpoint 9 alle 20:00 sbaglierebbe di **11 ore**. Il checkpoint 5 di oltre
cinque. Su un mare che cambia nel giro di poche ore, è la differenza fra una previsione utile e
un numero inventato.

La colonna **rotta vera** esce dalla stessa geometria e serve a §6: è l'angolo con cui la nave
incontra l'onda, e nessuna app generica lo può conoscere.

La traversata **non si materializza**: si calcola a richiesta (una join più un'interpolazione
lineare, operazione banale) e si mette in cache in Redis per `(route_slug, partenza)`. Le
combinazioni sarebbero poche migliaia, quindi materializzarle sarebbe possibile — ma sarebbe
anche un'altra tabella da mantenere coerente, senza guadagno.

---

## 6. Indice di navigabilità v1

Promesso in Fase 0 §2.3. Qui la definizione, con una premessa che conta.

> **È un'euristica, non un risultato validato.** Non esistono dati pubblici che correlino
> altezza d'onda e malessere dei passeggeri su questi traghetti. L'indice è costruito su
> grandezze fisiche corrette, ma la mappatura verso il "quanto si sta male" è una scelta
> ragionata, non misurata. Per questo: è **versionato** (`comfort_index_version`), i valori
> grezzi di Hs, periodo e angolo **restano sempre visibili** accanto al verdetto, e il grado
> Douglas — che è uno standard riconosciuto — è il dato primario mostrato. L'indice aggiunge,
> non sostituisce.

> **Taratura confermata il 2026-12-02.** Il caso di riferimento sotto (mare corto al
> traverso, Hs=2 m, Tp=7 s) resta livello 4 "Impegnativa": le soglie e i fattori proposti
> non sono stati modificati. Le cinque etichette (Tranquilla / Buona / Movimentata /
> Impegnativa / Da evitare) sono confermate così come sono.

Il grado Douglas da solo non basta, per due ragioni fisiche:

**Il periodo.** Un'onda lunga di swell è molto più tollerabile di un mare corto alla stessa
altezza. In acqua profonda la lunghezza d'onda è `L ≈ 1,56 · T²`, e la ripidezza `Hs / L` è ciò
che si sente.

**L'angolo.** Mare al traverso produce rollio, il movimento che dà il mal di mare; mare di prua
produce beccheggio, scomodo ma meno nauseante; mare in poppa è il più mite. Avendo la rotta
vera di ogni tratto (§5), l'angolo relativo è calcolabile.

```
θ   = differenza fra direzione d'onda e rotta vera, normalizzata a 0–180°
f_angolo    = 1,00  se 60° ≤ θ ≤ 120°        (al traverso: rollio, il peggio)
              0,85  se 30–60° o 120–150°      (al giardinetto / al mascone)
              0,75  se θ < 30°                (di prua: beccheggio)
              0,70  se θ > 150°               (in poppa: il più mite)

ripidezza   = Hs / (1,56 · Tp²)
f_ripidezza = clamp(0,85 + 12 · ripidezza, 0,85, 1,25)

Hs_eff      = Hs · f_angolo · f_ripidezza
```

| `Hs_eff` | Livello | Etichetta |
|---|---|---|
| ≤ 0,50 m | 1 | Tranquilla |
| 0,50–1,25 m | 2 | Buona |
| 1,25–2,00 m | 3 | Movimentata |
| 2,00–3,00 m | 4 | Impegnativa |
| > 3,00 m | 5 | Da evitare |

**Perché discrimina.** Due situazioni con lo stesso grado Douglas 4 (Hs = 2,0 m):

| Caso | Tp | θ | f_angolo | f_ripidezza | `Hs_eff` | Livello |
|---|---|---|---|---|---|---|
| Mare corto al traverso | 7 s | 100° | 1,00 | 1,16 | **2,33 m** | **4 — Impegnativa** |
| Swell lungo in poppa | 13 s | 170° | 0,70 | 0,94 | **1,32 m** | **3 — Movimentata** |

Stesso numero sul bollettino generico, due traversate diverse. È esattamente l'informazione per
cui il prodotto esiste.

**Il verdetto di traversata è il peggiore, non la media.** Una traversata si ricorda per le due
ore brutte, non per la media delle undici. Il verdetto riporta il livello massimo, **dove** e
**quando** si verifica ("il tratto peggiore è al largo di Calvi, verso l'01:30"), più il
profilo completo nella heatmap. Mediare appiattirebbe proprio il picco che serve conoscere.

**Vento: avviso, non previsione di cancellazione.** Le cancellazioni dipendono da soglie di
compagnia e di porto che non sono pubbliche, e inventare una probabilità sarebbe disonesto.
Si mostra un avviso fattuale quando il vento o le raffiche in porto superano valori notoriamente
critici per le manovre, dicendo che è un'indicazione sulle condizioni e non una previsione di
cancellazione.

---

## 7. Livello di validazione

### 7.1 I tre livelli

**Livello 1 — i checkpoint** (una volta, poi mensilmente e in CI). Le tre condizioni trovate
empiricamente in Fase 0: `elevation == 0.0`, nessuna serie interamente `null`, snap `< 8 km`.
Il caso Palermo ha dimostrato che **un punto a terra può restituire un'altezza d'onda plausibile
e non nulla**: senza tutte e tre le condizioni l'errore entra in produzione in silenzio.
Lo script esiste già: `scripts/validate_waypoints.py`.

**Livello 2 — plausibilità fisica**, a ogni refresh, per ogni valore:

| Regola | Controllo | Azione se viola |
|---|---|---|
| `range_wave_height` | 0 ≤ Hs ≤ 15 m | `rejected` |
| `range_period` | 1 ≤ T ≤ 25 s | `rejected` |
| `range_sst` | 5 ≤ SST ≤ 32 °C (Mediterraneo) | `flagged` |
| `range_direction` | 0 ≤ dir ≤ 360 | `rejected` |
| `swell_gt_total` | `swell ≤ Hs · 1,05` | `flagged` → è un'identità fisica: se si rompe, il dato è corrotto |
| `windwave_gt_total` | `wind_wave ≤ Hs · 1,05` | `flagged` |
| `jump_1h` | `|ΔHs|` fra ore adiacenti ≤ 1,5 m | `flagged`, **mai scartato in silenzio** |
| `all_null` | serie interamente nulla | `rejected`, la fonte conta come fallita su quel punto |

La tolleranza del 5% sulle identità swell/wind-wave non è pigrizia: le componenti sono calcolate
con arrotondamenti diversi e un'uguaglianza esatta produrrebbe falsi positivi continui.

**Livello 3 — freschezza.** Ogni riga porta `run_time`. Se il ciclo più vecchio fra le fonti
usate supera una soglia, `forecast_ensemble.confidence` scende e l'interfaccia mostra l'età del
dato. **Un dato vecchio si etichetta, non si nasconde e non si spaccia per fresco.**

### 7.2 Ensemble e confidenza

```
Hs_ensemble = Σ wᵏ · Hsᵏ   con  Σ wᵏ = 1, solo sulle fonti con quality='ok'
```

Pesi iniziali, da letteratura (Fase 0 §2.1): **CMEMS 0,50 · ECMWF-WAM 0,30 · MFWAM 0,20**.
`dwd_ewam` entra solo entro 92 ore, dove è il più risolto (5 km). Se una fonte manca, i pesi
delle superstiti si rinormalizzano.

La **confidenza** combina tre fattori, nessuno inventato:

| Fattore | Misura | Soglia |
|---|---|---|
| Accordo fra modelli | `wave_height_sd / wave_height` | < 0,15 alta · 0,15–0,30 media · > 0,30 bassa |
| Orizzonte | ore da `run_time` | degradazione nota: +19…25% di scatter index su 5 giorni |
| Skill storica | RMSE da `skill_score` sul corridoio | peggiora la classe se sopra la norma |
| Fonti disponibili | `source_count` | 1 sola fonte ⇒ mai "alta" |

Si rende come **tre livelli con una riga di spiegazione** (`confidence_reason`), mai come una
percentuale a due decimali che darebbe un'impressione di precisione inesistente. Se due modelli
danno 1,2 m e 2,6 m, all'utente va detto che la previsione è incerta — non va mostrata la media
1,9 m come se fosse un fatto.

### 7.3 Catena di fallback

```
CMEMS → Open-Meteo ECMWF-WAM → Open-Meteo MFWAM → ensemble precedente in cache (etichettato)
      → "dato non disponibile"
```

La regola che conta: **mai inventare un valore interpolato per riempire un buco senza dirlo.**
Un'interpolazione fra checkpoint adiacenti è legittima solo se marcata come tale nel campo
`sources_used`, e l'ultimo stato della catena — "non disponibile" — è un esito accettabile.
Preferibile a un numero plausibile e falso.

---

## 8. Cache

### 8.1 I quattro livelli

| # | Livello | Contenuto | Scadenza | Invalidato da |
|---|---|---|---|---|
| 1 | **Postgres** | la verità | — | job di refresh |
| 2 | **Upstash Redis** | risposte già composte per rotta e per traversata | TTL fino al prossimo refresh + margine | `DEL` esplicito a fine refresh |
| 3 | **ISR Next.js** | HTML della pagina-rotta | `revalidate = 3600` | scadenza |
| 4 | **CDN Vercel** | distribuzione | gestita | deploy / revalidate |

Chiavi Redis, con versione nel prefisso per poter invalidare tutto cambiando un numero:

```
brv1:route:{route_slug}:meta
brv1:sailing:{route_slug}:{iso8601_partenza}
brv1:ensemble:{corridor_slug}:{YYYY-MM-DD}
```

### 8.2 Perché `revalidate` è un'ora e non sei

Il job gira ogni 6 ore. Mettere `revalidate = 21600` significa far scadere la pagina proprio
mentre il job scrive: la prima richiesta dopo la scadenza leggerebbe dati a metà aggiornamento.
Un'ora costa una query al database all'ora per rotta — niente — e garantisce che il dato nuovo
compaia entro poco dal refresh senza dipendere da un'invalidazione esplicita cross-servizio.

### 8.3 Diagnosi

Un bug di "dato vecchio" si risolve sapendo quale livello risponde: se la pagina mostra dati
freschi **solo dopo un redeploy**, il colpevole è il livello 3; se li mostra vecchi **subito
dopo il refresh**, è il livello 2.

### 8.4 Controllo di quota

`refresh_source_result.weighted_cost` registra il peso Open-Meteo consumato, con la formula
verificata in Fase 0:

```
peso = nLocalità × max(nGiorni, 14)/14 × (nVariabili/10)
```

Consumo previsto: ~1.200 di peso al giorno, ~35.500 al mese, contro 1.000.000 del piano
Standard. Margine 28×. Il campo serve a **accorgersi di una regressione** — un bug che
moltiplica le chiamate — prima che arrivi la fattura, non a stare al pelo del limite.

---

## 9. Modello freemium

| | **Free** | **Pro** | **API** (non al lancio) |
|---|---|---|---|
| Rotte | tutte, con previsione base | tutte | tutte |
| Orizzonte | **48 ore** | **10 giorni** | 10 giorni |
| Granularità | 3 ore | oraria | oraria |
| Indicatore + Douglas + confidenza | ✅ | ✅ | ✅ |
| Heatmap checkpoint × ora | parziale (48 h) | completa | — |
| Confronto fra modelli | ❌ | ✅ | ✅ |
| Alert email / push | ❌ | ✅ | — |
| Storico e punteggi di accuratezza | ❌ | ✅ | ✅ |
| Accesso programmatico | ❌ | ❌ | ✅ |

**L'orizzonte come linea di demarcazione è la scelta onesta**, e ha un fondamento tecnico:
in Fase 0 abbiamo misurato che lo scatter index peggiora del 19–25% su cinque giorni. La
previsione a 48 ore è buona e deve essere gratuita — è la domanda vera di chi parte domani. I
7–10 giorni sono indicativi: venderli è legittimo solo accompagnandoli dal grado di confidenza,
che è precisamente ciò che facciamo.

### L'incrocio con la SEO: il punto che è facile sbagliare

Googlebot arriva come utente anonimo. **Tutto ciò che sta dietro il paywall non esiste, per il
posizionamento.** Quindi:

- la previsione gratuita (48 ore) è **nel markup servito**, non caricata dopo l'autenticazione;
- la parte Pro è marcata con i dati strutturati *subscription and paywalled content*
  (`isAccessibleForFree: false` + `hasPart` con `cssSelector`), che Google supporta ancora, per
  non essere accusati di cloaking;
- la parte gratuita **non va nascosta dietro un'interazione** (tab, accordion chiuso): deve
  essere visibile nel primo frame.

Il gating è **sempre lato server**: il piano si risolve nel backend e la risposta non contiene
i dati non autorizzati. Nascondere con il CSS dati già inviati al browser non è gating.

---

## 10. API

```
GET  /api/v1/rotte                         elenco rotte attive (per sitemap e homepage)
GET  /api/v1/rotte/{slug}                  metadati, checkpoint, compagnie, durate
GET  /api/v1/rotte/{slug}/traversata       ?partenza=ISO8601  → la timeline di §5
GET  /api/v1/rotte/{slug}/previsioni       serie per checkpoint, orizzonte secondo il piano
GET  /api/v1/accuratezza                   skill_score pubblici per fonte e corridoio
GET  /api/v1/stazioni/{code}/osservazioni  misure delle boe
GET  /salute                               stato ultimo refresh, età del dato per fonte
POST /api/v1/alert                         crea una regola (autenticato)
```

Due scelte:

- **`/salute` è pubblico** e dice l'età del dato per fonte. Un servizio che si presenta come
  affidabile deve poter essere controllato dall'esterno, e serve a noi come primo posto da
  guardare quando qualcosa non torna.
- **`/api/v1/accuratezza` è pubblico.** Pubblicare i propri RMSE è il tipo di cosa che nessun
  concorrente fa e che costruisce credibilità più di qualunque pagina di marketing.

Ogni risposta con previsioni include `sources_used`, `confidence`, `confidence_reason`,
`oldest_run_time`, `comfort_index_version` e le attribuzioni di licenza richieste.

---

## 11. Variabili d'ambiente

| Variabile | Dove | Note |
|---|---|---|
| `DATABASE_URL` | backend | Neon, connessione pooled |
| `COPERNICUSMARINE_SERVICE_USERNAME` / `_PASSWORD` | job | ✅ account registrato |
| `OPEN_METEO_API_KEY` | job | vuota in sviluppo; obbligatoria al lancio commerciale |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | backend | |
| `HEALTHCHECKS_PING_URL` | job | un URL per job |
| `SENTRY_DSN` | backend, frontend | |
| `SITE_URL` | frontend | **unica fonte del dominio**, imposta dalla skill `seo-rotte` |
| `API_BASE_URL` | frontend | backend su Render |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` / `STRIPE_PRICE_PRO` | backend | |
| `AUTH_*` | entrambi | dipende dalla scelta Clerk vs Better Auth |
| `REFRESH_CRON_UTC` | job | orari come configurazione, non costanti |

---

## 12. Modi di guasto e degradazione

Il criterio: **degradare in modo visibile, mai mentire.**

| Guasto | Effetto | Comportamento |
|---|---|---|
| CMEMS non risponde | fonte primaria assente | run `partial`, ensemble sulle fonti Open-Meteo, `confidence` abbassata, motivo mostrato |
| Open-Meteo risponde `400` su un modello | identificativo cambiato (**già visto 4 volte in Fase 0**) | fonte `failed`, alert, test in CI lo intercetta prima |
| Tutte le fonti giù | nessun dato nuovo | si serve l'ultimo ensemble **con l'età in evidenza** |
| Job non parte | dati che invecchiano in silenzio | **dead man's switch**: nessun ping ⇒ alert |
| Punto a terra non rilevato | previsione plausibile e falsa | validazione livello 1, in CI sul seed |
| Redis giù | cache assente | lettura diretta da Postgres, più lenta ma corretta |
| Neon in scale-to-zero | primo accesso lento | cold start accettabile dietro ISR |
| Vercel giù | sito giù | nessuna mitigazione prevista: rischio accettato |

---

## 13. Decisioni rinviate, con la data in cui vanno prese

| Decisione | Quando | Nota |
|---|---|---|
| **Clerk o Better Auth** | inizio Fase 3 | la meno irreversibile dello stack |
| Geometria con EMODnet (Bocche di Bonifacio, distanza dalla costa corsa) | **prima del lancio pubblico** | `corridor.geometry_source` è già predisposto per tracciare il passaggio a `emodnet` |
| Posizione AIS della nave in tempo reale | fuori perimetro | nessun fornitore adatto oggi; il modello dati non lo ostacola |
| Partizionamento di `forecast` | non ora | a 61.000 righe non serve |
| `cacheTag()` per invalidare una singola rotta | dopo il lancio | miglioramento, non requisito |
| Accesso API per terzi | dopo validazione del Pro | tabella `api_key` già presente |
| Orari reali delle partenze per compagnia | Fase 3, se disponibili | senza, l'utente sceglie l'orario a mano |

---

## 14. Decisioni chiuse — risposta del 2026-12-02

1. **Auth: Better Auth**, come proposto. Nessun ripensamento verso Clerk.
2. **Taratura dell'indice di navigabilità v1** (§6): confermata senza modifiche. Mare corto al
   traverso, Hs=2 m, periodo corto resta livello 4 "Impegnativa".
3. **Etichette di comfort**: confermate senza modifiche (Tranquilla / Buona / Movimentata /
   Impegnativa / Da evitare).

Nessun punto aperto residuo su questo fronte. Fase 3 avviata lo stesso giorno — vedi
[`apps/api`](apps/api) e [`apps/web`](apps/web).
