import assert from "node:assert/strict";
import { test } from "node:test";

import { delayLabel, summarize, withSchedule } from "./punctuality.ts";

// 5 e 6 dicembre 2026, partenze di linea alle 20:30 italiane (19:30 UTC).
const SCHED = [Date.parse("2026-12-05T19:30:00Z"), Date.parse("2026-12-06T19:30:00Z")];
const row = (dep: string, arr: string, name = "MOBY TOMMY") => ({
  mmsi: 247186700,
  ship_name: name,
  departed_at: dep,
  arrived_at: arr,
  duration_min: Math.round((Date.parse(arr) - Date.parse(dep)) / 60_000),
});

test("ritardo rispetto all'orario della partenza più vicina", () => {
  // Traccia vera: partita 20:42, in porto a Genova 08:05 (orario 07:30).
  const [r] = withSchedule([row("2026-12-05T19:42:19Z", "2026-12-06T07:05:05Z")], SCHED, 660);
  assert.equal(r.scheduled_departure, "2026-12-05T19:30:00.000Z");
  assert.equal(r.dep_delay_min, 12);
  assert.equal(r.arr_delay_min, 35);
});

test("una nave fuori orario non si associa a una corsa", () => {
  const [r] = withSchedule([row("2026-12-06T09:00:00Z", "2026-12-06T20:00:00Z", "ALTRA")], SCHED, 660);
  assert.equal(r.scheduled_departure, null);
  assert.equal(r.arr_delay_min, null);
});

test("riepilogo: mediana, puntuali e il ritardo peggiore", () => {
  const rows = withSchedule(
    [
      row("2026-12-05T19:40:00Z", "2026-12-06T06:40:00Z"), // +10: in orario
      row("2026-12-06T19:45:00Z", "2026-12-07T07:50:00Z"), // +80
    ],
    SCHED,
    660,
  );
  const s = summarize(rows)!;
  assert.equal(s.n, 2);
  assert.equal(s.with_schedule, 2);
  assert.equal(s.on_time, 1);
  assert.equal(s.median_arr_delay_min, 45);
  assert.equal(s.worst?.arr_delay_min, 80);
  assert.equal(summarize([]), null);
});

test("etichette del ritardo", () => {
  assert.equal(delayLabel(5), "in orario");
  assert.equal(delayLabel(-15), "in orario");
  assert.equal(delayLabel(35), "35 min di ritardo");
  assert.equal(delayLabel(80), "1 h 20 min di ritardo");
  assert.equal(delayLabel(120), "2 h di ritardo");
  assert.equal(delayLabel(-25), "25 min in anticipo");
  assert.equal(delayLabel(null), "—");
});

test("nomi delle navi leggibili", async () => {
  const { shipName } = await import("./punctuality.ts");
  assert.equal(shipName("MOBY AKI"), "Moby Aki");
  assert.equal(shipName("CRUISE OLBIA II"), "Cruise Olbia II");
  assert.equal(shipName(null), "Nave di linea");
});

test("frase di riepilogo", async () => {
  const { punctualSentence } = await import("./punctuality.ts");
  const base = { n: 2, with_schedule: 2, worst: null };
  assert.equal(
    punctualSentence({ ...base, on_time: 0, median_arr_delay_min: 40 }, "Genova"),
    "Negli ultimi 2 viaggi la nave non è mai arrivata a Genova in orario, in media con 40 min di ritardo.",
  );
  assert.equal(
    punctualSentence({ ...base, n: 3, with_schedule: 3, on_time: 1, median_arr_delay_min: 18 }, "Genova"),
    "Negli ultimi 3 viaggi la nave è arrivata a Genova in orario una volta su 3.",
  );
  assert.equal(
    punctualSentence({ ...base, n: 6, with_schedule: 6, on_time: 2, median_arr_delay_min: 30 }, "Genova"),
    "Negli ultimi 6 viaggi la nave è arrivata a Genova in orario 2 volte su 6, di solito con 30 min di ritardo.",
  );
  assert.equal(
    punctualSentence({ ...base, on_time: 2, median_arr_delay_min: 5 }, "Genova"),
    "Negli ultimi 2 viaggi la nave è sempre arrivata a Genova in orario.",
  );
  assert.equal(
    punctualSentence({ ...base, n: 1, with_schedule: 1, on_time: 0, median_arr_delay_min: 59 }, "Genova"),
    "Nell'ultimo viaggio la nave è arrivata a Genova con 59 min di ritardo.",
  );
});
