-- Partenze e arrivi reali dei traghetti, ricavati dalle tracce AIS (scripts/observe_sailings.py).
-- Lo script crea la tabella da solo se manca: questo file la documenta e la crea con migrate.py.
CREATE TABLE IF NOT EXISTS observed_sailing (
  id           SERIAL PRIMARY KEY,
  route_slug   TEXT NOT NULL,
  mmsi         INTEGER NOT NULL,
  ship_name    TEXT,
  departed_at  TIMESTAMPTZ NOT NULL,
  arrived_at   TIMESTAMPTZ NOT NULL,
  duration_min INTEGER NOT NULL,
  observed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS observed_sailing_route_dep
  ON observed_sailing (route_slug, departed_at DESC);
