import type { Metadata } from "next";
import Link from "next/link";

import CrossingRibbon from "@/components/CrossingRibbon";
import RouteChart from "@/components/RouteChart";
import { ConfidenceBadge } from "@/components/ui";
import {
  dataOrNull,
  fetchRoute,
  fetchRoutes,
  fetchTraversata,
  type RouteDetail,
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

async function loadHome() {
  const routes = dataOrNull(await fetchRoutes()) ?? [];
  const departure = defaultDeparture();
  const [crossings, detail] = await Promise.all([
    Promise.all(
      routes.map((route) => fetchTraversata(route.slug, departure.toISOString()).then(dataOrNull)),
    ),
    routes[0] ? fetchRoute(routes[0].slug).then(dataOrNull) : Promise.resolve(null),
  ]);
  return {
    departure,
    detail,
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
      className="panel group block p-6 transition-all duration-300 hover:-translate-y-0.5 hover:border-border-strong"
    >
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="font-display text-xl font-semibold tracking-tight">
          {route.origin_name} → {route.dest_name}
        </h3>
        <span className="tabular text-xs text-ink-muted">{route.distance_nm} nm</span>
      </div>

      {worst ? (
        <div className="mt-5">
          <p className="tabular text-xs uppercase tracking-[0.12em] text-ink-muted">
            Partenza {fmtDayTime(departure.toISOString())}
          </p>
          <p className="font-display mt-2 text-3xl font-semibold leading-none tracking-tight">
            <span style={{ color: comfortColor(worst.comfort_level ?? 1) }}>
              {worst.comfort_label}
            </span>
          </p>
          <div className="mt-5">
            <CrossingRibbon legs={crossing?.legs ?? []} compact />
          </div>
          <p className="mt-4 text-sm text-ink-muted">
            Tratto peggiore: {worst.name} verso le {fmtTime(worst.eta)}, onda {fmt1(worst.wave_height)} m.
          </p>
          {crossing?.confidence && (
            <div className="mt-3">
              <ConfidenceBadge confidence={crossing.confidence} />
            </div>
          )}
        </div>
      ) : (
        <p className="mt-5 text-sm text-ink-muted">Previsione in aggiornamento.</p>
      )}
      <p className="mt-6 text-sm font-medium text-accent">
        Previsione completa <span className="inline-block transition-transform group-hover:translate-x-1">→</span>
      </p>
    </Link>
  );
}

const STEPS = [
  {
    n: "01",
    title: "La rotta vera",
    text: "Nove punti sul percorso che la nave fa davvero, dal Mar di Sardegna al Mar Ligure, non una linea retta fra i porti.",
  },
  {
    n: "02",
    title: "L'ora di passaggio",
    text: "Ogni punto è letto all'ora in cui la nave ci arriva, calcolata dalla tua partenza. Un temporale di notte non conta se sei già in porto.",
  },
  {
    n: "03",
    title: "Un verdetto, con i numeri",
    text: "Cinque livelli, da tranquilla a da evitare, con onda, periodo, vento e confidenza accanto. Se un termine non ti è chiaro c'è il glossario.",
  },
];

export default async function HomePage() {
  const { departure, cards, detail } = await loadHome();

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 pb-8 pt-12 sm:pt-16">
      <section className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
        <div>
          <p className="rise tabular text-xs uppercase tracking-[0.18em] text-accent">
            Porto Torres ⇄ Genova
          </p>
          <h1 className="rise rise-1 font-display mt-4 text-5xl font-semibold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
            Com&apos;è il mare sulla tua traversata.
          </h1>
          <p className="rise rise-2 mt-6 max-w-xl text-lg leading-relaxed text-ink-muted">
            Previsioni calcolate lungo la rotta reale della nave, all&apos;ora in cui ci passa. Non il
            meteo del porto di partenza: quello che incontrerai al largo.
          </p>
          <div className="rise rise-3 mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            {cards[0] && (
              <Link
                href={`/rotte/${cards[0].route.slug}`}
                className="rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink transition-transform hover:-translate-y-0.5"
              >
                Vedi la previsione
              </Link>
            )}
            <Link href="/fonti-dati" className="text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline">
              Come lo calcoliamo
            </Link>
          </div>
        </div>
        {detail && (
          <div className="rise rise-2 mx-auto w-full max-w-sm lg:max-w-none">
            <RouteChart
              checkpoints={(detail as RouteDetail).checkpoints}
              originName={detail.origin_name}
              destName={detail.dest_name}
            />
          </div>
        )}
      </section>

      <section className="mt-20" aria-labelledby="adesso">
        <h2 id="adesso" className="font-display text-2xl font-semibold tracking-tight">
          Il mare adesso
        </h2>
        <p className="mt-1 text-sm text-ink-muted">Partendo fra due ore, nei due sensi.</p>
        {cards.length === 0 ? (
          <p className="panel mt-5 p-5 text-ink-muted">
            Le previsioni non sono raggiungibili in questo momento. Riprova fra qualche minuto.
          </p>
        ) : (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {cards.map(({ route, crossing }) => (
              <RouteCard key={route.slug} route={route} crossing={crossing} departure={departure} />
            ))}
          </div>
        )}
      </section>

      <section className="mt-24" aria-labelledby="come">
        <h2 id="come" className="font-display text-2xl font-semibold tracking-tight">
          Come funziona
        </h2>
        <ol className="mt-6 grid gap-px overflow-hidden rounded-[var(--radius)] border border-border bg-border md:grid-cols-3">
          {STEPS.map((step) => (
            <li key={step.n} className="bg-surface-raised p-6">
              <span className="tabular text-xs text-accent">{step.n}</span>
              <h3 className="font-display mt-3 text-lg font-semibold tracking-tight">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
