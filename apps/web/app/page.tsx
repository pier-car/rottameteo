import type { Metadata } from "next";
import Link from "next/link";

import NextSailingCard from "@/components/forecast/NextSailingCard";
import SeaMap from "@/components/SeaMap";
import type { RouteForecast } from "@/lib/forecast/types";
import { mapGeometry } from "@/lib/map/geometry";
import { getRouteForecast, PUBLIC_ROUTES } from "@/lib/server/forecast";
import { absoluteUrl } from "@/lib/site";

export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: absoluteUrl("/") },
};

async function loadAll(): Promise<RouteForecast[]> {
  try {
    const all = await Promise.all(PUBLIC_ROUTES.map((slug) => getRouteForecast(slug)));
    return all.filter((f): f is RouteForecast => f != null);
  } catch (error) {
    console.error("previsioni non disponibili", error);
    return [];
  }
}

const STEPS = [
  {
    n: "1",
    title: "La rotta vera, in nove punti",
    text: "Dal porto di partenza a quello di arrivo, lungo il percorso dei traghetti: Asinara, ovest della Corsica, Mar Ligure.",
  },
  {
    n: "2",
    title: "All'ora in cui la nave ci passa",
    text: "Per ogni partenza di linea si legge la previsione nel punto e nell'ora giusti, non il meteo del porto.",
  },
  {
    n: "3",
    title: "Più modelli, confrontati",
    text: "Copernicus Marine e tre modelli d'onda europei: se non concordano, il sito lo dice.",
  },
];

export default async function Home() {
  const forecasts = await loadAll();
  const main = forecasts[0];
  const mainSailing = main?.sailings.find((s) => s.crossing.complete) ?? main?.sailings[0];

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-10 pt-8 sm:pt-14">
      <section className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div>
          <p className="text-sm font-medium text-accent">Traghetti Sardegna · Liguria</p>
          <h1 className="font-display mt-3 text-[2.6rem] font-semibold leading-[1.02] tracking-tight sm:text-6xl">
            Com&apos;è il mare sulla tua traversata.
          </h1>
          <p className="mt-4 max-w-lg text-[17px] leading-relaxed text-ink-muted">
            Onde e vento lungo la rotta, ora per ora, per ogni partenza di linea tra Porto Torres e Genova. E quando
            la nave è in mare, dov&apos;è e a che ora arriva. Gratis, senza registrazione.
          </p>

          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {forecasts.length ? (
              forecasts.map((f) => (
                <NextSailingCard
                  key={f.route.slug}
                  slug={f.route.slug}
                  name={f.route.name}
                  companies={f.route.companies}
                  sailings={f.sailings}
                />
              ))
            ) : (
              <p className="panel p-5 text-ink-muted">Previsioni in aggiornamento: riprova fra qualche minuto.</p>
            )}
          </div>
        </div>

        {main && (
          <div className="panel hidden overflow-hidden lg:block">
            <div className="aspect-[4/5]">
              <SeaMap
                geometry={mapGeometry(main.route.checkpoints)}
                legs={mainSailing?.crossing.legs ?? null}
                origin={main.route.origin}
                destination={main.route.destination}
                selected={null}
                ship={null}
              />
            </div>
          </div>
        )}
      </section>

      <section className="mt-16" aria-labelledby="barca">
        <div className="panel flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="barca" className="text-xl font-semibold tracking-tight">
              Vai in barca? Com&apos;è il mare dove sei.
            </h2>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-muted">
              Onda e vento nelle prossime 48 ore nel punto in cui ti trovi o in un porto a scelta, con la finestra più
              tranquilla per uscire.
            </p>
          </div>
          <Link
            href="/mare"
            className="shrink-0 rounded-lg bg-accent px-5 py-3 text-center text-sm font-semibold text-accent-ink hover:opacity-90"
          >
            Apri Mare qui
          </Link>
        </div>
      </section>

      <section className="mt-16" aria-labelledby="come">
        <h2 id="come" className="text-2xl font-semibold tracking-tight">
          Come funziona
        </h2>
        <ol className="mt-6 grid gap-6 sm:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n} className="border-t border-border pt-4">
              <span className="tabular text-sm text-accent">{s.n}</span>
              <h3 className="mt-1 font-semibold">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{s.text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-8 text-sm text-ink-muted">
          Cosa vogliono dire i livelli di comfort e la confidenza:{" "}
          <Link href="/glossario" className="text-accent underline-offset-4 hover:underline">
            glossario
          </Link>
          .
        </p>
      </section>
    </main>
  );
}
