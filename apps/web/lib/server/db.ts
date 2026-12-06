import { Pool } from "pg";

/** Un solo pool per processo: in sviluppo Next ricarica i moduli, quindi si aggancia a
 * globalThis per non aprire una connessione nuova a ogni modifica. */
const globalForPool = globalThis as unknown as { forecastPool?: Pool };

function connectionString(): string {
  const raw = process.env.DATABASE_URL ?? "";
  // La stessa variabile su Render ha il prefisso del driver Python: qui serve quello standard.
  return raw.replace(/^postgresql\+asyncpg:/, "postgresql:");
}

export function db(): Pool {
  if (!globalForPool.forecastPool) {
    globalForPool.forecastPool = new Pool({
      connectionString: connectionString(),
      max: 3,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return globalForPool.forecastPool;
}
