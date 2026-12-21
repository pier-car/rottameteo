import { test } from "node:test";
import assert from "node:assert/strict";
import { ROUTES, connection, crossingPath } from "./board.ts";
import { referenceRoute } from "./paths.ts";
import { upcomingDepartures } from "./schedule.ts";
import { localTimes } from "./timetables.ts";
import { exposure } from "./exposure.ts";
import { combineGrid, type Grid } from "./marine.ts";
import { durationError, withSchedule } from "./punctuality.ts";
import dates from "../../data/calendario.json" with { type: "json" };

test("otto collegamenti e sedici direzioni, punti e distanze reversibili", () => {
  assert.equal(new Set(ROUTES.map((r) => r.slug)).size, 16);
  assert.equal(new Set(ROUTES.map((r) => r.origin)).size, 9);
  for (const line of ROUTES) {
    const back = connection(line.opposite)!;
    assert.equal(back.opposite, line.slug);
    if (line.kind === "ais") continue;
    const a = referenceRoute(line),
      b = referenceRoute(back);
    assert.deepEqual(
      a.checkpoints.map((x) => x.id),
      b.checkpoints.map((x) => x.id).reverse(),
    );
    assert.equal(a.distance_nm, b.distance_nm);
    assert.equal(a.checkpoints[0].cumulative_nm, 0);
    for (let i = 1; i < a.checkpoints.length; i++)
      assert.ok(a.checkpoints[i].cumulative_nm > a.checkpoints[i - 1].cumulative_nm);
  }
});

test("periodi di validità, direzione e variazioni di Natale", () => {
  assert.deepEqual(localTimes("porto-torres-barcellona", "2026-12-24"), ["08:45-23:15"]);
  assert.deepEqual(localTimes("barcellona-porto-torres", "2026-12-24"), []);
  assert.deepEqual(localTimes("porto-torres-barcellona", "2026-12-30"), ["09:30-23:45"]);
  assert.deepEqual(localTimes("barcellona-porto-torres", "2026-12-29"), ["22:30-12:45"]);
  assert.deepEqual(localTimes("olbia-livorno", "2026-12-24"), []);
  assert.deepEqual(localTimes("livorno-olbia", "2026-12-24"), ["10:00-18:30"]);
  assert.deepEqual(localTimes("olbia-livorno", "2026-12-30"), ["10:30-19:30", "22:00-07:00"]);
  assert.deepEqual(localTimes("cagliari-palermo", "2027-01-07"), ["19:00-05:30"]);
  assert.deepEqual(localTimes("cagliari-napoli", "2028-01-04"), []);
});

test("Civitavecchia–Cagliari esclude le corse via Arbatax", () => {
  assert.deepEqual(localTimes("civitavecchia-cagliari", "2026-12-22"), []);
  assert.deepEqual(localTimes("civitavecchia-cagliari", "2026-12-24"), ["20:00-09:00"]);
  assert.deepEqual(localTimes("cagliari-civitavecchia", "2026-12-25"), ["20:00-09:00"]);
  assert.deepEqual(localTimes("cagliari-civitavecchia", "2027-08-06"), []);
});

test("il calendario contiene solo orari validi e durate fra 3 e 24 ore", () => {
  for (const [slug, calendar] of Object.entries(dates.corse)) {
    assert.equal(connection(slug)?.kind, "calendar");
    for (const [date, slots] of Object.entries(calendar)) {
      assert.equal(new Date(date).toISOString().slice(0, 10), date);
      for (const slot of slots) {
        assert.match(slot, /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/);
        const [start, end] = slot.split("-").map((t) => Date.parse(date + "T" + t + "Z") / 60000);
        const min = (end - start + 1440) % 1440;
        assert.ok(min >= 180 && min < 1440, slug + " " + date);
      }
    }
  }
});

test("orari locali oltre mezzanotte, andata e link con durata personalizzata", () => {
  const sail = upcomingDepartures("cagliari-napoli", Date.parse("2026-12-27T00:00Z"), 1)[0];
  assert.equal(new Date(sail.departureMs).toISOString(), "2026-12-27T22:59:00.000Z");
  assert.equal(sail.durationMin, 871);
  const url = new URL(crossingPath("olbia-livorno", "2026-12-22T11:00:00Z", 576), "https://example.org");
  assert.equal(url.searchParams.get("durata"), "576");
  assert.equal(upcomingDepartures("olbia-genova", Date.parse("2026-12-21T00:00Z"), 1)[0].companies.length, 0);
});

test("il cambio di ora legale è incluso nella durata fra gli orari locali", () => {
  const spring = upcomingDepartures("olbia-genova", Date.parse("2027-03-27T10:00:00Z"), 1)[0];
  assert.equal(spring.durationMin, 660);
  const fall = upcomingDepartures("olbia-genova", Date.parse("2027-10-30T10:00:00Z"), 1)[0];
  assert.equal(fall.durationMin, 780);
});

test("tempo sopra soglia su segmenti irregolari, intervalli separati e dati mancanti", () => {
  const h = 3600000;
  const points = [0, 1, 3, 4, 5].map((t, i) => ({
    eta: new Date(t * h).toISOString(),
    wave_height: i % 2 ? 2 : 0,
  }));
  assert.deepEqual(exposure(points, 1), [
    { start: h / 2, end: 2 * h },
    { start: 3.5 * h, end: 4.5 * h },
  ]);
  assert.deepEqual(exposure(points, 0), [{ start: 0, end: 5 * h }]);
  assert.deepEqual(exposure(points, 3), []);
  assert.equal(exposure([points[0], { ...points[1], wave_height: null }], 1), null);
});

test("vento accoppiato per istante, mancanza di un modello e verifiche geografiche", () => {
  const cp = referenceRoute(connection("olbia-livorno")!).checkpoints[0];
  const time = ["2026-12-23T02:00", "2026-12-23T03:00"];
  const sea: Grid = {
    latitude: cp.lat,
    longitude: cp.lon,
    utc_offset_seconds: 0,
    hourly: {
      time,
      wave_height_ecmwf_wam: [1, 2],
      wave_height_meteofrance_wave: [1.05, null],
      wave_peak_period_ecmwf_wam: [7, 9],
    },
  };
  const wind: Grid = { ...sea, hourly: { time: [time[1]], wind_speed_10m: [18.52] } };
  const { rows } = combineGrid(cp, sea, wind, Date.parse("2026-12-22T00:00Z"));
  assert.equal(rows[0].wind_speed, null);
  assert.equal(rows[1].wind_speed, 18.52);
  assert.equal(rows[0].wave_height_max, 1.05);
  assert.equal(rows[1].wave_height_min, null);
  assert.equal(rows[1].confidence, "bassa");
  assert.throws(() => combineGrid(cp, { ...sea, longitude: 0 }, wind, 0));
  assert.throws(() => combineGrid(cp, { ...sea, location_id: 2 }, wind, 0));
});

test("confronto AIS sulla durata esclude le corse non abbinate e non compensa anticipi e ritardi", () => {
  const t = Date.parse("2026-12-21T19:30Z");
  const rows = withSchedule(
    [650, 690, 1000].map((duration_min, i) => ({
      departed_at: new Date(t + i * 86400000).toISOString(),
      arrived_at: new Date(t + i * 86400000 + 60000 * duration_min).toISOString(),
      duration_min,
      ship_name: "Test",
      mmsi: 1,
    })),
    [t, t + 86400000],
    660,
  );
  assert.deepEqual(durationError(rows), { n: 2, mae: 20 });
  assert.equal(durationError([]), null);
});
