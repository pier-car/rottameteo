import { record, traffic } from "@/lib/server/traffic";
import { validEvent } from "@/lib/statistiche/events";
import { SITE_URL } from "@/lib/site";

const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const empty = (status: number) => new Response(null, { status, headers });

export async function GET() {
  if (process.env.VERCEL_ENV === "preview") return empty(204);
  try {
    return Response.json(await traffic(), { headers });
  } catch {
    console.error("Statistiche non disponibili");
    return empty(503);
  }
}

export async function POST(request: Request) {
  const h = request.headers;
  if (process.env.VERCEL_ENV === "preview") return empty(204);
  if (h.get("origin") !== new URL(SITE_URL).origin ||
      (h.has("sec-fetch-site") && h.get("sec-fetch-site") !== "same-origin")) return empty(403);
  const event = h.get("x-bdr-event") ?? "";
  const tab = h.get("x-bdr-tab") ?? "";
  if (!validEvent(event, tab) || (h.get("content-length") ?? "0") !== "0" || h.has("transfer-encoding")) return empty(400);
  if (h.get("dnt") === "1" || h.get("sec-gpc") === "1" ||
      /bot\b|crawler|spider|headless|lighthouse|preview|facebookexternalhit|whatsapp|monitor/i.test(h.get("user-agent") ?? "")) return empty(204);
  try {
    await record(event, tab);
    return empty(204);
  } catch {
    console.error("Registrazione delle statistiche non disponibile");
    return empty(503);
  }
}
