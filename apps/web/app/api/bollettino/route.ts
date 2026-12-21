import { ROUTES } from "@/lib/forecast/board";
import { exposure } from "@/lib/forecast/exposure";
import { upcomingDepartures } from "@/lib/forecast/schedule";
import { mapGeometry } from "@/lib/map/geometry";
import { getRouteForecast } from "@/lib/server/forecast";

const hour = 3600_000;

// Dati pubblici già nelle schede delle rotte. Nessuna lettura di account o tracce AIS.
// I consumatori controllano di nuovo l'età di ciascuna previsione al momento dell'uso.
export async function GET() {
  const now = Date.now();
  const lines = ROUTES.filter(r => !r.simulation && upcomingDepartures(r.slug, now, 1).length);
  const result = await Promise.allSettled(lines.map(async line => {
    const forecast = await getRouteForecast(line.slug, now);
    if (!forecast?.updated_at) return null;
    const { route, sailings, updated_at } = forecast;
    const trips = sailings.map(s => s.crossing).filter(c => {
      const t = Date.parse(c.departure);
      return c.complete && t > now && t <= now + 24 * hour;
    }).map(({ departure, arrival, complete, confidence, legs }) => ({
      departure, arrival, complete, confidence,
      roughMs: exposure(legs, 1.25)?.reduce((ms, w) => ms + w.end - w.start, 0),
      legs: legs.map(({ name, eta, wave_height, wind_kn, confidence }) =>
        ({ name, eta, wave_height, wind_kn, confidence })),
    }));
    if (!trips.length) return null;
    const { width, height, land, points } = mapGeometry(route.checkpoints, line.corridor);
    return {
      slug: line.slug, corridor: line.corridor, kind: line.kind,
      origin: line.origin, destination: line.destination, updated_at,
      map: { width, height, land, points }, trips,
    };
  }));
  const routes = result.flatMap(r => r.status === "fulfilled" && r.value ? [r.value] : []);
  const failed = result.filter(r => r.status === "rejected").length;
  const unavailable = !routes.length && lines.length > 0;
  return Response.json({ version: 1, generated: new Date(now).toISOString(), failed, routes }, {
    status: unavailable ? 503 : 200,
    headers: {
      "X-Robots-Tag": "noindex",
      "Cache-Control": unavailable ? "no-store" : "public, s-maxage=300",
    },
  });
}
