-- Schema iniziale — da ARCHITECTURE.md §3.
-- Ordine di creazione (diverso dall'ordine di lettura nel documento, vedi nota §3.2):
-- plan prima di route, perché route.min_plan referenzia plan(code).

CREATE EXTENSION IF NOT EXISTS postgis;

-- 3.6 Utenti, piani, alert (plan creata prima per la FK di route)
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

-- 3.2 Anagrafiche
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

-- 3.3 Previsioni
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

CREATE TABLE source_weight (
  id          SERIAL PRIMARY KEY,
  source_id   SMALLINT NOT NULL REFERENCES forecast_source(id),
  corridor_id SMALLINT REFERENCES corridor(id),   -- NULL = default globale
  variable    TEXT NOT NULL DEFAULT 'wave_height',
  weight      NUMERIC(4,3) NOT NULL CHECK (weight >= 0 AND weight <= 1),
  rationale   TEXT,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX source_weight_uniq
  ON source_weight (source_id, variable, COALESCE(corridor_id, 0));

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

-- 3.4 Verifica: osservazioni e punteggi di skill
CREATE TABLE station (
  id          SMALLSERIAL PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,       -- es. RON-ALGHERO
  name        TEXT NOT NULL,
  provider    TEXT NOT NULL CHECK (provider IN ('ispra_ron','cmems_insitu')),
  geom        GEOGRAPHY(POINT, 4326) NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT TRUE
);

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

-- 3.5 Osservabilità del job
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

-- 3.6 Utenti, piani, alert (continua)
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
CREATE INDEX ON alert_rule (user_id);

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
