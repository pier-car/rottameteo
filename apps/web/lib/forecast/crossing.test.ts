import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateCrossing, interpolate } from "./crossing.ts";
import { parseDeparture, romeInputToIso } from "../format.ts";
import { dayLabel, worstSentence } from "../verdict.ts";
import { crossingPath } from "./board.ts";
import type { SeriesRow } from "./types";

const row = (t: number, height: number, angle: number): SeriesRow => ({
  t, wave_height: height, wave_height_min: null, wave_height_max: null,
  wave_direction: angle, wave_peak_period: 8, swell_height: null,
  wind_speed: 18.52, wind_gusts: 37.04, wind_direction: angle, sea_temperature: null,
  confidence: "alta", confidence_reason: "test",
});
const hour = 3_600_000;
const route = [
  { id: 1, name: "Partenza", lat: 41, lon: 8, cumulative_nm: 0 },
  { id: 2, name: "Arrivo", lat: 42, lon: 8, cumulative_nm: 60 },
];

test("il passaggio per nord non inverte la direzione e i buchi interrompono la serie", () => {
  const rows = [row(0, 1, 350), row(hour, 2, 10)];
  assert.equal(interpolate(rows, "wave_direction", hour / 2), 0);
  assert.equal(interpolate(rows, "wind_direction", hour / 2), 0);
  assert.equal(interpolate(rows, "wave_height", hour / 2), 1.5);
  assert.equal(interpolate([rows[0], row(2 * hour, 2, 10)], "wave_height", hour), null);
});

test("l’arrivo conta nel giudizio e il vento è espresso in nodi", () => {
  const c = evaluateCrossing(route, { 1: [row(0, 0.3, 0)], 2: [row(hour, 3, 90)] }, 0, 60);
  assert.equal(c.worst_index, 1);
  assert.equal(c.legs[1].wind_kn, 10);
  assert.equal(c.complete, true);
  assert.equal(evaluateCrossing(route, { 1: [row(0, 1, 0)] }, 0, 60).complete, false);
});

test("il massimo di Hs può essere diverso dal punto di minimo comfort", () => {
  const c = evaluateCrossing(route, { 1: [row(0, 0.45, 90)], 2: [row(hour, 0.55, 180)] }, 0, 60);
  assert.equal(c.worst_index, 0);
  assert.match(worstSentence(c)!, /Arrivo/);
});

test("ora italiana, cambio d’ora e link condiviso", () => {
  assert.equal(romeInputToIso("2026-03-29T02:30"), null);
  assert.equal(romeInputToIso("2026-10-25T02:30"), null);
  assert.equal(romeInputToIso("2026-02-30T12:15"), null);
  assert.equal(romeInputToIso("2026-07-07T20:30"), "2026-07-07T18:30:00.000Z");
  assert.equal(dayLabel("2026-03-29T18:30Z", Date.parse("2026-03-28T22:45Z")), "Domani");
  const iso = romeInputToIso("2026-12-21T20:30")!;
  const link = new URL(crossingPath("genova-porto-torres", iso), "https://example.org");
  assert.equal(parseDeparture(link.searchParams.get("partenza")), Date.parse("2026-12-21T19:30Z"));
  for (const bad of [null, "5", "2026-02-30T00:00Z", "2026-01-02T03:00"]) assert.equal(parseDeparture(bad), null);
});
