import type { Metadata, Viewport } from "next";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource-variable/manrope/index.css";
import Link from "next/link";

import SiteNav from "@/components/SiteNav";
import { Wordmark } from "@/components/Icons";
import ServiceWorker from "@/components/ServiceWorker";
import TrafficFooter from "@/components/Traffic";
import { SAIL_AND_CLEAN_URL } from "@/components/Recommended";
import { ORGANIZATION_ID, SITE_URL, WEBSITE_ID } from "@/lib/site";

import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#062340",
  colorScheme: "light",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Bollettino di Rotta — Meteo mare e traghetti Sardegna",
    template: "%s — Bollettino di Rotta",
  },
  description:
    "Controlla il meteo lungo la rotta del tuo traghetto da e per la Sardegna. Scopri dove, a che ora e per quanto tempo è previsto mare mosso.",
  applicationName: "Bollettino di Rotta",
  openGraph: { siteName: "Bollettino di Rotta", locale: "it_IT", type: "website" },
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": ORGANIZATION_ID,
      name: "Bollettino di Rotta",
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/icons/icon-512.png`,
      description:
        "Previsioni meteo-marine lungo le rotte dei traghetti da e per la Sardegna.",
    },
    {
      "@type": "WebSite",
      "@id": WEBSITE_ID,
      url: `${SITE_URL}/`,
      name: "Bollettino di Rotta",
      inLanguage: "it",
      publisher: { "@id": ORGANIZATION_ID },
    },
  ],
};

const NAV = [
  { href: "/rotte", label: "Rotte" },
  { href: "/mare", label: "Mare qui" },
  { href: "/glossario", label: "Glossario" },
  { href: "/fonti-dati", label: "Fonti" },
  { href: "/chi-siamo", label: "Chi siamo" },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" className="h-full">
      <body className="flex min-h-full flex-col bg-surface text-ink antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
        />
        <a
          href="#contenuto"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-surface-raised focus:px-3 focus:py-2"
        >
          Vai al contenuto
        </a>
        <SiteNav />
        <div id="contenuto" className="flex flex-1 flex-col">
          {children}
        </div>
        <ServiceWorker />
        <footer className="site-footer">
          <div className="wrap space-y-4 py-10 text-xs leading-relaxed">
            <Link href="/" className="inline-flex"><Wordmark /></Link>
            <nav aria-label="Altre pagine" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {NAV.map((item) => (
                <Link key={item.href} href={item.href} className="hover:underline">
                  {item.label}
                </Link>
              ))}
              <Link href="/accedi" className="hover:underline">
                Account
              </Link>
              <a href={SAIL_AND_CLEAN_URL} target="_blank" rel="noopener" className="hover:underline">
                Consigliato: Sail&amp;Clean
              </a>
            </nav>
            <TrafficFooter />
            <p>
              Previsioni elaborate da dati{" "}
              <a
                href="https://marine.copernicus.eu"
                className="underline underline-offset-2"
                rel="noopener"
              >
                Copernicus Marine Service
              </a>{" "}
              (E.U. Copernicus Marine Service Information) e{" "}
              <a
                href="https://open-meteo.com"
                className="underline underline-offset-2"
                rel="noopener"
              >
                Open-Meteo
              </a>{" "}
              (licenza CC BY 4.0). Posizione delle navi:{" "}
              <a href="https://openwaters.io/ais/" className="underline underline-offset-2" rel="noopener">
                Open Waters AIS
              </a>
              . Dettagli in{" "}
              <Link href="/fonti-dati" className="underline underline-offset-2">
                fonti e accuratezza
              </Link>
              .
            </p>
            <p>
              Le previsioni sono modelli numerici e hanno un margine di errore, che aumenta con i giorni.
              Consulta anche il <a className="underline" href="https://www-static.meteoam.it/maps/index.html?flyto=40%2C14%2C5&amp;map=meteomar">bollettino Meteomar</a> e gli avvisi della compagnia. La decisione di partire spetta alla compagnia e al comandante.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
