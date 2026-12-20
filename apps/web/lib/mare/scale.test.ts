import assert from "node:assert/strict";
import { test } from "node:test";

import { beaufort, BOAT_PROFILES, bestWindow, seaLevel, type MareHour } from "./scale.ts";

test("scala Beaufort", () => {
  assert.deepEqual(beaufort(0), { force: 0, name: "calma" });
  assert.equal(beaufort(10).force, 3);
  assert.equal(beaufort(11).force, 4);
  assert.equal(beaufort(33.9).force, 7);
  assert.equal(beaufort(34).force, 8);
  assert.equal(beaufort(70).force, 12);
});

test("livello del mare per il colore", () => {
  assert.equal(seaLevel(0.3), 1);
  assert.equal(seaLevel(1), 3);
  assert.equal(seaLevel(2), 4);
  assert.equal(seaLevel(3), 5);
});

const hour = (i: number, hs: number | null, gust: number): MareHour => ({
  t: new Date(Date.UTC(2026, 11, 6, i)).toISOString(),
  hs,
  tp: 5,
  wave_dir: 300,
  wind: gust - 4,
  gust,
  wind_dir: 290,
});

test("finestra di mare calmo: la più lunga sotto i limiti", () => {
  const media = BOAT_PROFILES.find((b) => b.id === "media")!;
  const hours = [
    hour(0, 1.4, 15),
    hour(1, 0.8, 14), // finestra corta (2 ore)
    hour(2, 0.8, 14),
    hour(3, 1.5, 14),
    hour(4, 0.6, 12), // finestra di 4 ore
    hour(5, 0.7, 13),
    hour(6, 0.9, 17),
    hour(7, 0.9, 16),
    hour(8, 0.9, 25), // raffica oltre il limite
  ];
  const w = bestWindow(hours, media)!;
  assert.equal(w.hours, 4);
  assert.equal(w.from, hours[4].t);
  assert.equal(w.to, hours[7].t);
  assert.equal(w.maxHs, 0.9);
  assert.equal(w.maxWind, 17);
  assert.equal(bestWindow(hours.map((h) => ({ ...h, hs: 2 })), media), null);
  assert.equal(bestWindow(hours.map((h) => ({ ...h, hs: null })), media), null, "senza dati d'onda niente finestra");
});

test("una raffica mancante o un buco nella serie spezza l’intervallo", () => {
  const profile = BOAT_PROFILES[1];
  const sample = [hour(0, 0.4, 8), hour(1, 0.5, 9), hour(3, 0.3, 7)];
  assert.equal(bestWindow(sample, profile), null);
  sample[2] = { ...hour(2, 0.2, 8), gust: null };
  assert.equal(bestWindow(sample, profile), null);
});
