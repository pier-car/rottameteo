"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { COMFORT_LEVELS } from "@/components/ui";
import { ROUTES } from "@/lib/forecast/board";
import { createAlert, deleteAlert, listAlerts, startCheckout } from "@/lib/account-api";
import { signOut, useSession } from "@/lib/auth-client";

type Alerts = Awaited<ReturnType<typeof listAlerts>>;

export default function AccountPage() {
  const router = useRouter();
  const signingOut = useRef(false);
  const { data: session, isPending: sessionPending } = useSession();
  const [alerts, setAlerts] = useState<Alerts | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const user = session?.user.id;

  useEffect(() => {
    if (!sessionPending && !user && !signingOut.current) router.replace("/accedi");
    if (!user) return;
    let active = true;
    listAlerts().then(data => { if (active) setAlerts(data); })
      .catch(() => { if (active) setError("Non riesco a leggere gli avvisi. Ricarica la pagina per riprovare."); });
    return () => { active = false; };
  }, [sessionPending, user, router]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await action(); }
    catch { signingOut.current = false; setError("Operazione non riuscita. Riprova o accedi di nuovo."); }
    finally { setBusy(false); }
  }

  if (sessionPending || !session) return <p className="wrap py-12" role="status">Verifica della sessione…</p>;

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-12">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight">Il tuo account</h1>
        <button disabled={busy} onClick={() => run(async () => {
          signingOut.current = true;
          const result = await signOut();
          if (result.error) throw new Error();
          window.location.replace("/");
        })} className="action">Esci</button>
      </div>
      <p className="mt-1 break-all text-ink-muted">{session.user.email}</p>
      <section className="panel mt-8 p-5 sm:p-8">
        <h2 className="text-xl font-bold">Avvisi di comfort</h2>
        <p className="mt-2 text-sm text-ink-muted">
          Per la linea Porto Torres–Genova trovi la prima traversata prevista che raggiunge o supera la soglia scelta.
          Gli avvisi si aggiornano quando apri la pagina. L’invio via email non è attivo.
        </p>
        <form className="mt-5 flex flex-wrap items-end gap-3" onSubmit={event => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          void run(async () => setAlerts(await createAlert(String(fields.get("route")), Number(fields.get("level")))));
        }}>
          <label className="text-sm">Rotta
            <select name="route" className="mt-1 block rounded-lg border border-border-strong px-3 py-3">
              {ROUTES.filter(r => r.kind === "ais").map(r => <option value={r.slug} key={r.slug}>{r.origin} → {r.destination}</option>)}
            </select>
          </label>
          <label className="text-sm">A partire da
            <select name="level" defaultValue="3" className="mt-1 block rounded-lg border border-border-strong px-3 py-3">
              {COMFORT_LEVELS.slice(1).map(l => <option key={l.level} value={l.level}>{l.label}</option>)}
            </select>
          </label>
          <button type="submit" className="rounded-lg bg-accent px-4 py-3 font-semibold text-white" disabled={busy || !alerts}>Aggiungi</button>
        </form>
        <ul aria-live="polite" className="mt-6 divide-y divide-border border-t border-border">
          {!alerts && !error && <li className="pt-4 text-ink-muted">Carico gli avvisi…</li>}
          {alerts?.length === 0 && <li className="pt-4 text-ink-muted">Nessun avviso configurato.</li>}
          {alerts?.map(a => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 pt-4 pb-3">
              <div>
                <p className="text-sm font-bold">{a.display_name} · {COMFORT_LEVELS.find(l => l.level === a.threshold_comfort)?.label}</p>
                <Link className="action mt-1" href={a.href}>{a.message} →</Link>
              </div>
              <button disabled={busy} onClick={() => run(async () => setAlerts(await deleteAlert(a.id)))} className="text-sm text-ink-muted underline">Rimuovi</button>
            </li>
          ))}
        </ul>
      </section>
      {process.env.NEXT_PUBLIC_STRIPE_SANDBOX === "true" && (
        <button disabled={busy} className="action mt-6" onClick={() => run(async () => {
          window.location.assign(await startCheckout());
        })}>Prova il checkout Stripe in modalità test</button>
      )}
      {error && <p role="alert" className="mt-4 text-status-critical">{error}</p>}
    </main>
  );
}
