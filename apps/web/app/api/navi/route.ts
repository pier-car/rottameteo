import { NextResponse } from "next/server";

import { getRouteInfo } from "@/lib/server/forecast";
import { getShips } from "@/lib/server/ships";

/** Navi di linea in rotta adesso. La risposta resta in cache un minuto: la fonte AIS si
 * interroga al massimo una volta al minuto per rotta, comunque vadano le visite. */
export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get("rotta") ?? "";
  const route = await getRouteInfo(slug).catch(() => undefined);
  if (route === undefined) return NextResponse.json({ error: "dati non disponibili" }, { status: 503 });
  if (!route) return NextResponse.json({ error: "rotta non trovata" }, { status: 404 });
  const data = await getShips(route);
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": data.unavailable
        ? "public, s-maxage=30"
        : "public, s-maxage=60, stale-while-revalidate=60",
    },
  });
}
