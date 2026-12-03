"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import type { AlertRule } from "@/lib/account-api";
import { createAlert, deleteAlert, listAlerts, startCheckout } from "@/lib/account-api";
import { signOut, useSession } from "@/lib/auth-client";

export default function AccountPage() {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = useSession();
  const [alerts, setAlerts] = useState<AlertRule[]>([]);
  const [routeSlug, setRouteSlug] = useState("");
  const [threshold, setThreshold] = useState(3);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionPending && !session) router.replace("/accedi");
  }, [sessionPending, session, router]);

  useEffect(() => {
    if (session) listAlerts().then(setAlerts).catch((e) => setError(e.message));
  }, [session]);

  async function onCreateAlert(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const created = await createAlert({
        route_slug: routeSlug,
        threshold_comfort: threshold,
        channel: "email",
      });
      setAlerts((prev) => [created, ...prev]);
      setRouteSlug("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore");
    }
  }

  async function onDeleteAlert(id: number) {
    try {
      await deleteAlert(id);
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore");
    }
  }

  async function onCheckout() {
    try {
      const url = await startCheckout();
      window.location.href = url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore");
    }
  }

  if (sessionPending || !session) return null;

  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-16">
      <div className="flex items-baseline justify-between">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Il tuo account</h1>
        <button
          onClick={() => signOut().then(() => router.push("/"))}
          className="text-sm text-ink-muted underline"
        >
          Esci
        </button>
      </div>
      <p className="mt-1 text-ink-muted">{session.user.email}</p>

      <section className="mt-10 rounded-lg border border-border-strong bg-surface p-6">
        <h2 className="text-sm font-medium uppercase tracking-wide text-ink-muted">
          Piano Pro
        </h2>
        <p className="mt-2 text-sm text-ink-muted">
          Orizzonte a 10 giorni, confronto fra modelli, alert via email — ambiente di test
          Stripe, nessun pagamento reale.
        </p>
        <button
          onClick={onCheckout}
          className="mt-4 rounded bg-accent px-4 py-2 text-sm font-medium text-accent-ink"
        >
          Attiva Pro (test)
        </button>
      </section>

      <section className="mt-10">
        <h2 className="text-sm font-medium uppercase tracking-wide text-ink-muted">
          I tuoi alert
        </h2>

        <form onSubmit={onCreateAlert} className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="route_slug" className="block text-xs text-ink-muted">
              Slug rotta
            </label>
            <input
              id="route_slug"
              required
              value={routeSlug}
              onChange={(e) => setRouteSlug(e.target.value)}
              placeholder="porto-torres-genova"
              className="mt-1 rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="threshold" className="block text-xs text-ink-muted">
              Avvisa se il comfort peggiora di
            </label>
            <select
              id="threshold"
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="mt-1 rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm"
            >
              <option value={2}>Buona</option>
              <option value={3}>Movimentata</option>
              <option value={4}>Impegnativa</option>
              <option value={5}>Da evitare</option>
            </select>
          </div>
          <button
            type="submit"
            className="rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-medium"
          >
            Aggiungi alert
          </button>
        </form>

        {error && <p className="mt-2 text-sm text-status-critical">{error}</p>}

        <ul className="mt-6 divide-y divide-border border-y border-border">
          {alerts.length === 0 && (
            <li className="py-4 text-sm text-ink-muted">Nessun alert configurato.</li>
          )}
          {alerts.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-4 py-3 text-sm">
              <span>
                {a.display_name} — soglia livello {a.threshold_comfort} ({a.channel})
              </span>
              <button onClick={() => onDeleteAlert(a.id)} className="text-ink-muted underline">
                Rimuovi
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
