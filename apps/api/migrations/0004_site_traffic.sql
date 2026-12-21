-- Solo conteggi giornalieri. Nessun identificativo nelle statistiche storiche.
-- Anche l'endpoint web crea le tabelle al primo utilizzo se mancano.
CREATE TABLE IF NOT EXISTS bdr_traffic (
  day date PRIMARY KEY,
  visits bigint NOT NULL,
  views bigint NOT NULL,
  google bigint NOT NULL
);
-- Segnale temporaneo di una scheda, senza storico, indirizzo IP o percorso.
CREATE TABLE IF NOT EXISTS bdr_presence (
  tab uuid PRIMARY KEY,
  seen timestamptz NOT NULL
);
