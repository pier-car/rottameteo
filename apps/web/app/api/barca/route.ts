import { NextResponse } from "next/server";

const BASE = process.env.AIS_BASE_URL ?? "https://ais.openwaters.io";
const TOKEN = process.env.OPENWATERS_AIS_TOKEN;

/** Ultima posizione AIS di una barca, cercata per MMSI (9 cifre). Una barca per volta:
 * serve a chi vuole il mare nel punto dove si trova la propria. */
export async function GET(request: Request) {
  const mmsi = new URL(request.url).searchParams.get("mmsi") ?? "";
  if (!/^\d{9}$/.test(mmsi)) return NextResponse.json({ error: "MMSI non valido" }, { status: 400 });
  try {
    const res = await fetch(`${BASE}/v1/vessels?${new URLSearchParams({ mmsi, max_age: "72h" })}`, {
      headers: { Accept: "application/geo+json", ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) throw new Error(`AIS ${res.status}`);
    const data = (await res.json()) as {
      features: { geometry: { coordinates: [number, number] } | null; properties: Record<string, unknown> }[];
      attribution?: Record<string, string>;
    };
    const f = data.features.find((x) => x.geometry && String(x.properties.mmsi) === mmsi);
    if (!f?.geometry) return NextResponse.json({ found: false }, { headers: { "Cache-Control": "public, s-maxage=60" } });
    const p = f.properties;
    if (typeof p.seen !== "string" || !Number.isFinite(Date.parse(p.seen)) ||
        !f.geometry.coordinates.every(Number.isFinite)) {
      return NextResponse.json({ found: false });
    }
    return NextResponse.json(
      {
        found: true,
        mmsi,
        name: typeof p.name === "string" ? p.name.trim() || null : null,
        lat: f.geometry.coordinates[1],
        lon: f.geometry.coordinates[0],
        sog: typeof p.sog === "number" ? p.sog : null,
        seen: p.seen,
        attribution: Object.values(data.attribution ?? {}),
      },
      { headers: { "Cache-Control": "public, s-maxage=60" } },
    );
  } catch (error) {
    console.error("barca non trovata", error);
    return NextResponse.json({ error: "posizione non disponibile" }, { status: 502 });
  }
}
