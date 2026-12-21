// Passo dedicato di Actions, mai eseguito da una pull request o da una richiesta web.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";

const dir = new URL("../../../social/output/", import.meta.url);
const read = name => readFile(fileURLToPath(new URL(name,dir)));
const {formats, created} = JSON.parse(await read("manifest.json"));
const {slug, departure, update} = formats.reel.sources[0];
const video = "Bollettino_di_Rotta.mp4";
const id = formats.reel.checksums[video].slice(0,24);
const caption = (await read("Didascalia_reel.txt")).toString("utf8");
const expires = new Date(Math.min(Date.parse(departure), Date.parse(update) + 10*3600000));
const now = Date.now();
if (!(expires.getTime() > now && Date.parse(created) <= now + 60000 && Date.parse(created) >= now-1800000))
  throw new Error("Edizione scaduta o orario non valido");
const files = [video];
if (process.env.IG_FORMAT === "carosello") files.push(...formats.carosello.files);
const content = new Map();
for (const name of files) {
  if (name !== video && !/^Rotta_0[1-5]\.jpg$/.test(name)) throw new Error("Nome inatteso");
  const bytes = await read(name);
  if (createHash("sha256").update(bytes).digest("hex") !== (formats.reel.checksums[name] ?? formats.carosello.checksums[name]))
    throw new Error("Allegato cambiato");
  content.set(name,bytes);
}
const url = process.env.DATABASE_URL;
if (!url) throw new Error("Database del sito non configurato");
const db = new pg.Client({connectionString:url.replace(/^postgresql\+asyncpg:/,"postgresql:"), connectionTimeoutMillis:15000});
await db.connect();
try {
  await db.query("BEGIN");
  await db.query("SELECT pg_advisory_xact_lock(82712451)");
  await db.query(await readFile(new URL("../../api/migrations/0005_daily_reel.sql",import.meta.url),"utf8"));
  const current = await db.query("SELECT 1 FROM bdr_daily_reel WHERE created > $1 LIMIT 1",[created]);
  if (current.rowCount) throw new Error("Edizione più recente già online");
  await db.query("DELETE FROM bdr_daily_reel");
  for (const [name,bytes] of content)
    await db.query("INSERT INTO bdr_daily_reel (name,edition,created,slug,departure,expires,description,media) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
      [name,id,created,slug,departure,expires,caption,bytes]);
  await db.query("COMMIT");
  console.log("Video online fino a",expires.toISOString(),slug);
} catch(error) {
  await db.query("ROLLBACK");
  throw error;
} finally {
  await db.end();
}
