import { NextResponse } from "next/server";

import { BOUNDS, getMare } from "@/lib/server/mare";

/** Onde e vento nelle prossime 48 ore in un punto del Mediterraneo. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const lat = Number(q.get("lat"));
  const lon = Number(q.get("lon"));
  if (!q.get("lat") || !q.get("lon") || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return NextResponse.json({ error: "coordinate mancanti" }, { status: 400 });
  }
  if (lat < BOUNDS.latMin || lat > BOUNDS.latMax || lon < BOUNDS.lonMin || lon > BOUNDS.lonMax) {
    return NextResponse.json({ error: "fuori dal Mediterraneo" }, { status: 422 });
  }
  try {
    const data = await getMare(lat, lon);
    return NextResponse.json(data, { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=900" } });
  } catch (error) {
    console.error("mare non disponibile", error);
    return NextResponse.json({ error: "fonte meteo non disponibile" }, { status: 502 });
  }
}
