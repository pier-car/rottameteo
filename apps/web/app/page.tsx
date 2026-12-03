import type { Metadata } from "next";
import Link from "next/link";

import { ConfidenceBadge } from "@/components/ui";
import {
  dataOrNull,
  fetchRoutes,
  fetchTraversata,
  type RouteSummary,
  type Traversata,
} from "@/lib/api";
import { comfortColor } from "@/lib/comfort";
import { fmt1, fmtDayTime, fmtTime } from "@/lib/format";
import { absoluteUrl } from "@/lib/site";

// La home mostra un verdetto vivo: tienila fresca, e se l'API dorme al primo caricamento
// non congelare il messaggio di attesa per un'ora.
export const revalidate = 900;

export const metadata: Metadata = {
  alternates: { canonical: absoluteUrl("/") },
};

function defaultDeparture(): Date {
  const d = new Date();
  d.setUTCMinutes(0, 0, 0);
  d.setUTCHours(d.getUTCHours() + 2);
  return d;
}

async function loadCards() {
  const routes = dataOrNull(await fetchRoutes()) ?? [];
  const departure = defaultDeparture();
  const crossings = await Promise.all(
    routes.map((route) => fetchTraversata(route.slug, departure.toISOString()).then(dataOrNull)),
  );
  return {
    departure,
    cards: routes.map((route, i) => ({ route, crossing: crossings[i] })),
  };
}

function RouteCard({
  route,
  crossing,
  departure,
}: {
  route: RouteSummary;
  crossing: Traversata | null;
  departure: Date;
}) {
  const worst = crossing?.complete ? crossing.worst_leg : null;
  return (
    <Link
      href={`/rotte/${route.slug}`}
      className="group block rounded border border-border bg-surface-raised p-6 transition-colors hover:border-accent"
    >
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
        {route.distance_nm} nm
      </p>
      <h3 className="mt-1 text-xl font-semibold tracking-tight">
        {route.origin_name} → {route.dest_name}
      </h3>
      {worst ? (
        <div className="mt-4">
          <p className="text-xs text-ink-muted">Partenza {fmtDayTime(departure.toISOString())}</p>
          <p className="mt-1 flex items-center gap-2 text-lg">
            <span
              aria-hidden
              className="inline-block h-3.5 w-3.5 rounded-full"
              style={{ background: comfortColor(worst.comfort_level ?? 1) }}
            />
            Traversata {worst.comfort_label?.toLowerCase()}
          </p>
          <p className="mt-1 text-sm text-ink-muted">
            Tratto peggiore: {worst.name} verso le {fmtTime(worst.eta)}, onda {fmt1(worst.wave_height)} m.
          </p>
          {crossing?.confidence && (
            <div className="mt-3">
              <ConfidenceBadge confidence={crossing.confidence} />
            </div>
          )}
        </div>
      ) : (
        <p className="mt-4 text-sm text-ink-muted">Previsione in aggiornamento.</p>
      )}
      <p className="mt-5 text-sm font-medium text-accent group-hover:underline">
        Vedi la previsione completa →
      </p>
    </Link>
  );
}

export default async function HomePage() {
  const { departure, cards } = await loadCards();

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-14 sm:py-20">
      <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">
        Com&apos;è il mare sulla tua traversata, punto per punto.
      </h1>
      <p className="mt-5 max-w-2xl text-lg text-ink-muted">
        Le previsioni per i traghetti da e per la Sardegna vengono calcolate lungo la rotta reale
        della nave, all&apos;ora in cui ci passa. Non il meteo del porto di partenza: quello che
        incontrerai al largo.
      </p>

      <h2 className="mt-14 text-sm font-medium uppercase tracking-wide text-ink-muted">
        Porto Torres – Genova
      </h2>
      {cards.length === 0 ? (
        <p className="mt-4 rounded border border-border bg-surface-raised p-5 text-ink-muted">
          Le previsioni non sono raggiungibili in questo momento. Riprova fra qualche minuto.
        </p>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {cards.map(({ route, crossing }) => (
            <RouteCard key={route.slug} route={route} crossing={crossing} departure={departure} />
          ))}
        </div>
      )}

      <section className="mt-20 grid gap-10 md:grid-cols-3" aria-labelledby="come">
        <h2 id="come" className="sr-only">
          Come funziona
        </h2>
        <div>
          <h3 className="font-semibold">Lungo la rotta, non nel porto</h3>
          <p className="mt-2 text-sm text-ink-muted">
            Nove punti sul percorso vero della nave, dal Mar di Sardegna al Mar Ligure. Ognuno ha la
            sua previsione, letta all&apos;ora di passaggio.
          </p>
        </div>
        <div>
          <h3 className="font-semibold">Più modelli, uno sguardo</h3>
          <p className="mt-2 text-sm text-ink-muted">
            Il modello ufficiale europeo per il Mediterraneo viene confrontato con altri modelli
            d&apos;onda. Quando non concordano, il sito lo dice con la confidenza.
          </p>
        </div>
        <div>
          <h3 className="font-semibold">Un verdetto leggibile</h3>
          <p className="mt-2 text-sm text-ink-muted">
            Cinque livelli, da tranquilla a da evitare, con i valori grezzi accanto. Se non sai cosa
            sia un periodo d&apos;onda c&apos;è il{" "}
            <Link href="/glossario" className="underline underline-offset-2">
              glossario
            </Link>
            .
          </p>
        </div>
      </section>
    </main>
  );
}
