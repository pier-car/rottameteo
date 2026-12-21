import { db } from "./db";
import type { Activity, Traffic } from "../statistiche/events";

// Come per le traversate osservate, supporta anche installazioni che non hanno
// ancora applicato la migrazione 0004. In caso di avvio simultaneo serializza il DDL.
async function install() {
  const client = await db().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(82712450)");
    await client.query(`
      CREATE TABLE IF NOT EXISTS bdr_traffic (
        day date PRIMARY KEY, visits bigint NOT NULL, views bigint NOT NULL, google bigint NOT NULL
      );
      CREATE TABLE IF NOT EXISTS bdr_presence (tab uuid PRIMARY KEY, seen timestamptz NOT NULL)
    `);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

async function withSchema<T>(work: () => Promise<T>) {
  try {
    return await work();
  } catch (err) {
    if ((err as { code?: string }).code !== "42P01") throw err;
    await install();
    return work();
  }
}

export function record(event: Activity, tab: string) {
  return withSchema(async () => {
    if (event === "leave") {
      await db().query("DELETE FROM bdr_presence WHERE tab = $1", [tab]);
      return;
    }
    // Un'unica istruzione atomica. I segnali periodici non aumentano le visite.
    await db().query(`
      WITH cleanup AS (
        DELETE FROM bdr_presence WHERE seen < now() - interval '90 seconds' AND tab <> $1
      ), present AS (
        INSERT INTO bdr_presence (tab,seen) VALUES ($1,now())
        ON CONFLICT (tab) DO UPDATE SET seen = EXCLUDED.seen
      )
      INSERT INTO bdr_traffic (day,visits,views,google)
      SELECT (now() AT TIME ZONE 'Europe/Rome')::date,
        CASE WHEN $2 IN ('google','arrival') THEN 1 ELSE 0 END,
        1, CASE WHEN $2 = 'google' THEN 1 ELSE 0 END
      WHERE $2 <> 'pulse'
      ON CONFLICT (day) DO UPDATE SET
        visits = bdr_traffic.visits + EXCLUDED.visits,
        views = bdr_traffic.views + EXCLUDED.views,
        google = bdr_traffic.google + EXCLUDED.google
    `, [tab, event]);
  });
}

export function traffic(): Promise<Traffic> {
  return withSchema(async () => {
    const { rows } = await db().query<Traffic>(`
      WITH days AS (
        SELECT (now() AT TIME ZONE 'Europe/Rome')::date - n AS day
        FROM generate_series(0,6) AS n
      )
      SELECT
        (SELECT count(*)::int FROM bdr_presence WHERE seen >= now() - interval '90 seconds') AS active,
        (SELECT coalesce(sum(visits), 0)::float8 FROM bdr_traffic) AS total,
        (SELECT to_char(min(day),'YYYY-MM-DD') FROM bdr_traffic) AS since,
        json_agg(json_build_object(
          'day', to_char(day, 'YYYY-MM-DD'), 'visits', coalesce(visits,0),
          'views', coalesce(views,0), 'google', coalesce(google,0)
        ) ORDER BY day DESC) AS week
      FROM days LEFT JOIN bdr_traffic USING(day)
    `);
    return rows[0];
  });
}
