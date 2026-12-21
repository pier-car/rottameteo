import { NextResponse } from "next/server";

import { parseDeparture } from "@/lib/format";
import { getCrossingAt } from "@/lib/server/forecast";

/** Traversata per un orario qualsiasi: serve quando la nave non parte all'orario di linea. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get("rotta") ?? "";
  const departure = parseDeparture(url.searchParams.get("partenza"));
  if (departure == null) {
    return NextResponse.json({ error: "orario di partenza non valido" }, { status: 400 });
  }
  const raw = url.searchParams.get("durata");
  const duration = raw === null ? undefined : Number(raw);
  if (duration !== undefined && (!Number.isInteger(duration) || duration<180 || duration>1440)) {
    return NextResponse.json({error:"durata non valida"},{status:422});
  }
  const delta = departure - Date.now();
  if (delta < -24 * 3_600_000 || delta > 8 * 86_400_000) {
    return NextResponse.json({ error: "orario fuori dall'orizzonte di previsione" }, { status: 422 });
  }
  const crossing = await getCrossingAt(slug, departure, duration).catch(() => undefined);
  if (crossing === undefined) return NextResponse.json({ error: "previsioni non disponibili" }, { status: 503 });
  if (!crossing) return NextResponse.json({ error: "rotta non trovata" }, { status: 404 });
  return NextResponse.json(crossing, { headers: { "Cache-Control": "public, s-maxage=300" } });
}
