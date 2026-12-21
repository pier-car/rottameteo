-- Una sola edizione alla volta, nessuna cronologia di media o spettatori.
CREATE TABLE IF NOT EXISTS bdr_daily_reel (
  name text PRIMARY KEY, edition text NOT NULL, created timestamptz NOT NULL,
  slug text NOT NULL, departure timestamptz NOT NULL, expires timestamptz NOT NULL,
  description text NOT NULL, media bytea NOT NULL,
  CHECK (expires <= departure AND octet_length(media) BETWEEN 1 AND 4000000)
);
