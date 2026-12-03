import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  dataOrNull,
  fetchOrari,
  fetchPartenze,
  fetchRoute,
  fetchRoutes,
  fetchTraversata,
  type RouteDetail,
} from "@/lib/api";
import { fmtDuration } from "@/lib/format";
import { absoluteUrl, ORGANIZATION_ID, SITE_URL } from "@/lib/site";

import RouteForecast from "./RouteForecast";

// seo-rotte SKILL.md §1: statica, con revalidate allineato al refresh (ARCHITECTURE.md §8.2) —
// un'ora, non le 6 ore del job, per non scadere proprio mentre il job scrive.
export const revalidate = 3600;

export async function generateStaticParams() {
  const routes = dataOrNull(await fetchRoutes()) ?? [];
  return routes.map((route) => ({ slug: route.slug }));
}

function seoTitle(route: RouteDetail) {
  return `Meteo traghetto ${route.origin_name} ${route.dest_name}: previsione del mare`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const route = dataOrNull(await fetchRoute(slug));
  if (!route) return {};

  const title = seoTitle(route);
  const description = `Com'è il mare sulla traversata ${route.origin_name} – ${route.dest_name}? Onde, vento e temperatura su ${route.checkpoints.length} punti della rotta reale, calcolati all'ora di passaggio della nave, con orari di partenza consigliati per i prossimi giorni.`;
  const url = absoluteUrl(`/rotte/${route.slug}`);
  return {
    title: { absolute: `${title} — Bollettino di Rotta` },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", locale: "it_IT" },
    twitter: { card: "summary_large_image", title, description },
  };
}

function nextDefaultDeparture(): Date {
  const d = new Date();
  d.setUTCMinutes(0, 0, 0);
  d.setUTCHours(d.getUTCHours() + 2);
  return d;
}

export default async function RoutePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const routeResult = await fetchRoute(slug);
  if (routeResult.status === "notfound") notFound();
  // API non raggiungibile: meglio un errore (che Next non mette in cache e che lascia
  // in piedi l'ultima pagina buona) di una pagina "senza dati" congelata per un'ora.
  if (routeResult.status === "unavailable") {
    throw new Error("API non raggiungibile: la pagina non viene rigenerata");
  }
  const route = routeResult.data;

  const orari = await fetchOrari(slug, 7).then(dataOrNull);
  const sailings = orari?.sailings ?? [];
  // Con gli orari di linea il default è la prossima corsa, non un'ora a caso.
  const firstSailing = sailings.find((s) => s.comfort_level != null) ?? sailings[0];
  const departure = firstSailing ? new Date(firstSailing.departure) : nextDefaultDeparture();
  const [traversata, partenze] = await Promise.all([
    fetchTraversata(slug, departure.toISOString()).then(dataOrNull),
    fetchPartenze(slug, 7).then(dataOrNull),
  ]);
  const slots = partenze?.departures ?? [];

  const durationMin = route.companies[0]?.typical_duration_min ?? 11 * 60;
  const url = absoluteUrl(`/rotte/${route.slug}`);

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Rotte", item: `${SITE_URL}/rotte` },
      { "@type": "ListItem", position: 3, name: route.display_name, item: url },
    ],
  };

  const datasetJsonLd = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: `Previsioni meteo-marine — traghetto ${route.display_name}`,
    description: `Altezza d'onda, periodo, vento e temperatura del mare previsti su ${route.checkpoints.length} checkpoint lungo la rotta del traghetto ${route.display_name}, aggiornati ogni 6 ore circa.`,
    url,
    inLanguage: "it",
    isAccessibleForFree: true,
    license: "https://creativecommons.org/licenses/by/4.0/",
    creator: { "@id": ORGANIZATION_ID },
    ...(partenze?.updated_at && { dateModified: partenze.updated_at }),
    spatialCoverage: {
      "@type": "Place",
      name: `Rotta ${route.display_name}`,
      geo: {
        "@type": "GeoShape",
        line: route.checkpoints
          .slice()
          .sort((a, b) => a.seq - b.seq)
          .map((c) => `${c.lat.toFixed(3)},${c.lon.toFixed(3)}`)
          .join(" "),
      },
    },
    variableMeasured: [
      { "@type": "PropertyValue", name: "Altezza d'onda significativa", unitCode: "MTR" },
      { "@type": "PropertyValue", name: "Periodo d'onda", unitCode: "SEC" },
      { "@type": "PropertyValue", name: "Velocità del vento a 10 m", unitCode: "KNT" },
      { "@type": "PropertyValue", name: "Temperatura superficiale del mare", unitCode: "CEL" },
    ],
  };

  const companies = route.companies.map((c) => c.name);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10 sm:py-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(datasetJsonLd) }}
      />

      <nav aria-label="Percorso" className="text-sm text-ink-muted">
        <Link href="/" className="hover:text-ink">
          Home
        </Link>{" "}
        ›{" "}
        <Link href="/rotte" className="hover:text-ink">
          Rotte
        </Link>{" "}
        › <span className="text-ink">{route.display_name}</span>
      </nav>

      <h1 className="rise font-display mt-4 text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
        Meteo traghetto {route.origin_name} → {route.dest_name}
      </h1>
      <p className="rise rise-1 tabular mt-3 text-sm text-ink-muted">
        {route.distance_nm} miglia nautiche · circa {fmtDuration(durationMin)} ·{" "}
        {route.checkpoints.length} punti di previsione
        {companies.length > 0 && <> · {companies.join(", ")}</>}
      </p>
      {route.opposite && (
        <p className="mt-2 text-sm">
          <Link href={`/rotte/${route.opposite.slug}`} className="text-accent underline-offset-4 hover:underline">
            Vai alla traversata di ritorno: {route.opposite.display_name}
          </Link>
        </p>
      )}

      {/* Verdetto in cima, nel markup servito: è l'LCP e la risposta alla domanda
          dell'utente (seo-rotte SKILL.md §4 e §5). */}
      <RouteForecast
        slug={route.slug}
        checkpoints={route.checkpoints}
        initialDepartureIso={departure.toISOString()}
        initialTraversata={traversata}
        slots={slots}
        sailings={sailings}
        hasSchedule={orari?.has_schedule ?? false}
      />

      <section className="mt-16 max-w-prose" aria-labelledby="leggere">
        <h2 id="leggere" className="text-xl font-semibold tracking-tight">
          Come leggere questa previsione
        </h2>
        <div className="mt-3 space-y-3 text-ink-muted">
          <p>
            La rotta {route.display_name} è divisa in {route.checkpoints.length} punti. Per ognuno
            si calcola l&apos;ora in cui la nave ci passa, partendo dall&apos;orario scelto e da una
            durata tipica di {fmtDuration(durationMin)}, e si legge la previsione per quell&apos;ora.
            Gli orari reali delle compagnie possono differire: usa il selettore per provare le
            partenze vicine.
          </p>
          <p>
            Il verdetto è quello del tratto peggiore, perché è quello che decide com&apos;è la
            traversata. Altezza d&apos;onda, periodo e direzione rispetto alla rotta contano tutti:
            il{" "}
            <Link href="/glossario#comfort" className="underline underline-offset-2">
              glossario
            </Link>{" "}
            spiega come si arriva ai cinque livelli di comfort e cosa significa la confidenza.
          </p>
          <p>
            Le previsioni vengono da più modelli, combinati e confrontati: vedi le{" "}
            <Link href="/fonti-dati" className="underline underline-offset-2">
              fonti dei dati
            </Link>
            . Non sostituiscono gli avvisi ufficiali né le decisioni della compagnia e del comandante,
            che hanno l&apos;ultima parola sulla partenza.
          </p>
        </div>
      </section>
    </main>
  );
}
