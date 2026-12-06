import { NextResponse } from "next/server";

import { getCrossingAt } from "@/lib/server/forecast";

/** Traversata per un orario qualsiasi: serve quando la nave non parte all'orario di linea. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get("rotta") ?? "";
  const departure = Date.parse(url.searchParams.get("partenza") ?? "");
  if (Number.isNaN(departure)) {
    return NextResponse.json({ error: "orario di partenza non valido" }, { status: 400 });
  }
  const tenDays = 10 * 86_400_000;
  if (Math.abs(departure - Date.now()) > tenDays) {
    return NextResponse.json({ error: "orario fuori dall'orizzonte di previsione" }, { status: 422 });
  }
  const crossing = await getCrossingAt(slug, departure);
  if (!crossing) return NextResponse.json({ error: "rotta non trovata" }, { status: 404 });
  return NextResponse.json(crossing, { headers: { "Cache-Control": "public, s-maxage=300" } });
}
