import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { fetchRoute, fetchRoutes, fetchTraversata } from "@/lib/api";
import { comfortColor } from "@/lib/comfort";
import { absoluteUrl, ORGANIZATION_ID, SITE_URL } from "@/lib/site";

import DeparturePicker from "./DeparturePicker";
import RouteMapLoader from "./RouteMapLoader";

// seo-rotte SKILL.md §1: statica, con revalidate allineato al refresh (ARCHITECTURE.md §8.2) —
// un'ora, non le 6 ore del job, per non scadere proprio mentre il job scrive.
export const revalidate = 3600;

export async function generateStaticParams() {
  const routes = await fetchRoutes();
  return routes.map((route) => ({ slug: route.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const route = await fetchRoute(slug);
  if (!route) return {};

  const title = route.display_name;
  const description = `Previsione del mare per la traversata ${route.display_name}: onde, vento e grado Douglas su ${route.checkpoints.length} checkpoint lungo la rotta reale.`;
  return {
    title,
    description,
    alternates: { canonical: absoluteUrl(`/rotte/${route.slug}`) },
    openGraph: { title, description, url: absoluteUrl(`/rotte/${route.slug}`) },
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
  const route = await fetchRoute(slug);
  if (!route) notFound();

  const departure = nextDefaultDeparture();
  const durationMin = route.companies[0]?.typical_duration_min ?? 11 * 60;
  const traversata = await fetchTraversata(slug, departure.toISOString());

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Rotte", item: `${SITE_URL}/rotte` },
      { "@type": "ListItem", position: 3, name: route.display_name },
    ],
  };

  const datasetJsonLd = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: `Previsioni meteo-marine — traghetto ${route.display_name}`,
    description: `Altezza d'onda, swell, vento e temperatura del mare previsti su ${route.checkpoints.length} checkpoint lungo la rotta del traghetto ${route.display_name}, aggiornati ogni 6 ore.`,
    url: absoluteUrl(`/rotte/${route.slug}`),
    inLanguage: "it",
    isAccessibleForFree: true,
    license: "https://creativecommons.org/licenses/by/4.0/",
    creator: { "@id": ORGANIZATION_ID },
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

  const worst = traversata?.worst_leg ?? null;

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(datasetJsonLd) }}
      />

      <nav aria-label="Percorso" className="text-sm text-ink-muted">
        <Link href="/">Home</Link> › <Link href="/rotte">Rotte</Link> ›{" "}
        <span className="text-ink">{route.display_name}</span>
      </nav>

      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{route.display_name}</h1>
      <p className="mt-1 text-ink-muted">
        {route.distance_nm} nm · {route.checkpoints.length} checkpoint ·{" "}
        {route.companies.map((c) => c.name).join(", ")}
      </p>

      {/* Verdetto in cima, in markup statico: è l'LCP e la risposta alla domanda
          dell'utente (seo-rotte SKILL.md §4 e §5). */}
      <section className="mt-8 rounded border border-border bg-surface-raised p-6">
        {worst ? (
          <>
            <div className="flex items-center gap-3">
              <span
                aria-hidden
                className="inline-block h-4 w-4 rounded-full"
                style={{ background: comfortColor(worst.comfort_level ?? 1) }}
              />
              <p className="text-xl font-medium">{worst.comfort_label}</p>
            </div>
            <p className="mt-2 text-ink-muted">
              Tratto peggiore previsto: <strong>{worst.name}</strong>, intorno alle{" "}
              {new Date(worst.eta).toLocaleTimeString("it-IT", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "UTC",
              })}
              {worst.wave_height != null && (
                <> — onda {worst.wave_height.toFixed(1)} m</>
              )}
              .
            </p>
          </>
        ) : (
          <p className="text-ink-muted">
            Previsione non ancora disponibile per questa partenza: il job di refresh non ha
            ancora materializzato dati per questo corridoio.
          </p>
        )}
        <DeparturePicker
          slug={route.slug}
          initialDepartureIso={departure.toISOString()}
          initialTraversata={traversata}
        />
      </section>

      <section
        aria-label="Mappa della rotta"
        className="mt-8 overflow-hidden rounded border border-border"
        style={{ aspectRatio: "16 / 9" }}
      >
        <RouteMapLoader checkpoints={route.checkpoints} />
      </section>

      <h2 className="mt-12 text-sm font-medium uppercase tracking-wide text-ink-muted">
        Checkpoint
      </h2>
      <ol className="mt-4 space-y-2">
        {route.checkpoints.map((cp) => (
          <li key={cp.seq} className="flex items-baseline justify-between gap-4 text-sm">
            <span>
              {cp.seq + 1}. {cp.name}
              {cp.is_approximate && (
                <span className="ml-2 text-xs text-ink-muted">(punto approssimato)</span>
              )}
            </span>
            <span className="tabular text-ink-muted">{cp.cumulative_nm} nm</span>
          </li>
        ))}
      </ol>

      <p className="mt-12 text-xs text-ink-muted">
        Durata tipica della traversata: {Math.round(durationMin / 60)} h. Previsioni basate su
        Copernicus Marine Service e Open-Meteo — vedi{" "}
        <Link href="/fonti-dati" className="underline">
          fonti dei dati
        </Link>
        .
      </p>
    </main>
  );
}
