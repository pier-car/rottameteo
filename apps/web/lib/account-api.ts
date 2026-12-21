"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/server/db";
import { getBoard } from "@/lib/server/forecast";
import { ROUTES, crossingPath } from "@/lib/forecast/board";
import { fmtDayTime } from "@/lib/format";

const PUBLIC_ROUTES = ROUTES.filter(r=>r.kind==="ais").map(r=>r.slug);

async function userId() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) throw new Error("Sessione scaduta");
  return session.user.id;
}

export interface AlertRule {
  id: string;
  route_slug: string;
  display_name: string;
  threshold_comfort: number | null;
  active: boolean;
}

// Le regole sono nello stesso Postgres delle sessioni. Per le letture non
// inviamo il cookie ad altri host, neanche nelle anteprime Vercel.
async function rules(id: string) {
  const { rows } = await db().query<AlertRule>(
    `SELECT a.id::text, r.slug AS route_slug, r.display_name, a.threshold_comfort, a.active
     FROM alert_rule a JOIN route r ON a.route_id = r.id
     WHERE a.user_id = $1 AND r.slug = ANY($2) ORDER BY a.created_at DESC`,
    [id, PUBLIC_ROUTES],
  );
  const board = rows.length ? await getBoard(true) : null;
  return rows.map(rule => {
    const route = board?.routes.find(r => r.slug === rule.route_slug);
    const future = route?.trips.filter(t => Date.parse(t.departure) > (board?.generated ?? 0)) ?? [];
    const trip = future.find(t => t.level != null && rule.threshold_comfort != null && t.level >= rule.threshold_comfort);
    const message = !rule.active ? "Sospeso" : !rule.threshold_comfort ? "Regola senza soglia di comfort" :
      trip ? `${fmtDayTime(trip.departure)} · ${trip.label}` :
      future.some(t => t.level != null) ? "Soglia non raggiunta nelle previsioni complete" : "Dati insufficienti";
    return { ...rule, message, href: crossingPath(rule.route_slug, trip?.departure) };
  });
}

export async function listAlerts() {
  return rules(await userId());
}

export async function createAlert(slug: string, threshold: number) {
  const id = await userId();
  if (!PUBLIC_ROUTES.includes(slug) || !Number.isInteger(threshold) || threshold < 2 || threshold > 5) {
    throw new Error("Rotta o soglia non valida");
  }
  // Il canale previsto dallo schema è email. Le soglie sono valutate qui,
  // su richiesta, fino alla configurazione del servizio di invio.
  await db().query(
    `INSERT INTO alert_rule (user_id, route_id, threshold_comfort, channel)
     SELECT $1, r.id, $3, 'email' FROM route r WHERE r.slug = $2 AND r.active
     AND NOT EXISTS (SELECT 1 FROM alert_rule WHERE user_id = $1 AND route_id = r.id
                     AND threshold_comfort = $3 AND active AND departure_date IS NULL)`,
    [id, slug, threshold],
  );
  return rules(id);
}

export async function deleteAlert(ruleId: string) {
  const id = await userId();
  if (!/^\d+$/.test(ruleId)) throw new Error("Regola non valida");
  await db().query("DELETE FROM alert_rule WHERE id = $1 AND user_id = $2", [ruleId, id]);
  return rules(id);
}

export async function startCheckout() {
  await userId();
  if (process.env.NEXT_PUBLIC_STRIPE_SANDBOX !== "true" || !process.env.API_BASE_URL) {
    throw new Error("Checkout di prova non configurato");
  }
  const cookie = (await headers()).get("cookie")?.split(/;\s*/).find(c => /^(?:__Secure-)?bdr\.session_token=/.test(c));
  if (!cookie) throw new Error("Sessione non disponibile");
  const res = await fetch(new URL("/api/v1/billing/checkout", process.env.API_BASE_URL), {
    method: "POST", headers: { cookie }, redirect: "error", signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error("Checkout non disponibile");
  const { url } = await res.json();
  if (typeof url !== "string" || !url.startsWith("https://checkout.stripe.com/")) throw new Error("URL non valido");
  return url;
}
