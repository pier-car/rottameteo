"use client";

import { API_BASE_URL } from "@/lib/site";

export interface AlertRule {
  id: number;
  route_slug: string;
  display_name: string;
  departure_date: string | null;
  departure_time: string | null;
  threshold_douglas: number | null;
  threshold_comfort: number | null;
  channel: "email" | "push";
  active: boolean;
  last_fired_at: string | null;
  created_at: string;
}

export interface NewAlertRule {
  route_slug: string;
  threshold_comfort: number;
  channel: "email" | "push";
}

/** Chiamate autenticate dal browser: `credentials: "include"` manda il cookie
 * di sessione di Better Auth all'API cross-origin (CORS allow_credentials in
 * apps/api/app/main.py). */
async function authedFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${API_BASE_URL}${path}`, { ...init, credentials: "include" });
}

export async function listAlerts(): Promise<AlertRule[]> {
  const res = await authedFetch("/api/v1/alert");
  if (!res.ok) throw new Error("Impossibile caricare gli alert");
  return res.json();
}

export async function createAlert(input: NewAlertRule): Promise<AlertRule> {
  const res = await authedFetch("/api/v1/alert", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Impossibile creare l'alert");
  return res.json();
}

export async function deleteAlert(id: number): Promise<void> {
  const res = await authedFetch(`/api/v1/alert/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Impossibile eliminare l'alert");
}

export async function startCheckout(): Promise<string> {
  const res = await authedFetch("/api/v1/billing/checkout", { method: "POST" });
  if (!res.ok) throw new Error("Impossibile avviare il checkout");
  const { url } = await res.json();
  return url;
}
