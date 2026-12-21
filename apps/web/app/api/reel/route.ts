import { db } from "@/lib/server/db";

export async function GET() {
  const headers = { "X-Robots-Tag": "noindex", "Cache-Control": "public, s-maxage=60" };
  try {
    const { rows } = await db().query(
      "SELECT edition AS id, slug, departure, expires, description FROM bdr_daily_reel WHERE expires > now() AND name = $1",
      ["Bollettino_di_Rotta.mp4"],
    );
    if (rows.length) return Response.json(rows[0], { headers });
  } catch (error) {
    // All'avvio la tabella viene creata con la prima edizione.
    if ((error as {code?: string}).code !== "42P01") console.error("Edizione video non disponibile");
  }
  return new Response(null, { status: 204, headers });
}
