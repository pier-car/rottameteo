import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, IBM_Plex_Mono, Public_Sans } from "next/font/google";
import Link from "next/link";

import AuthNavLink from "@/components/AuthNavLink";
import ServiceWorker from "@/components/ServiceWorker";
import { SAIL_AND_CLEAN_URL } from "@/components/Recommended";
import { ORGANIZATION_ID, SITE_URL, WEBSITE_ID } from "@/lib/site";

import "./globals.css";

const publicSans = Public_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

const bricolage = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-mono",
  weight: ["400", "500"],
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#08121a",
  colorScheme: "dark",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Bollettino di Rotta — il mare sulla traversata, punto per punto",
    template: "%s — Bollettino di Rotta",
  },
  description:
    "Previsioni meteo-marine lungo la rotta reale dei traghetti da e per la Sardegna: onde, vento e temperatura calcolati su più punti, all'ora in cui la nave ci passa.",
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
  { href: "/rotte", label: "Rotte", mobile: true },
  { href: "/mare", label: "Mare qui", mobile: true },
  { href: "/glossario", label: "Glossario", mobile: true },
  { href: "/fonti-dati", label: "Fonti", mobile: false },
  { href: "/chi-siamo", label: "Chi siamo", mobile: false },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" className={`${publicSans.variable} ${bricolage.variable} ${plexMono.variable} h-full`}>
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
        <header className="sticky top-0 z-40 border-b border-border/70 bg-surface/80 backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-x-6 px-5 py-3">
            <Link href="/" className="group flex items-center gap-2.5">
              <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden className="shrink-0">
                <rect x="0.5" y="0.5" width="25" height="25" rx="7" fill="#0e1b27" stroke="#2d4559" />
                <path
                  d="M5 18 C 9 18, 9 9, 13 9 S 17 17, 21 8"
                  fill="none"
                  stroke="#6cc1d6"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <circle cx="5" cy="18" r="1.8" fill="#e9f0f3" />
                <circle cx="21" cy="8" r="1.8" fill="#e9f0f3" />
              </svg>
              <span className="font-display text-[17px] font-semibold tracking-tight">
                Bollettino di Rotta
              </span>
            </Link>
            <nav aria-label="Principale" className="flex items-center gap-x-4 text-sm sm:gap-x-5">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`whitespace-nowrap text-ink-muted transition-colors hover:text-ink ${item.mobile ? "" : "hidden sm:inline"}`}
                >
                  {item.label}
                </Link>
              ))}
              <span className="hidden sm:inline">
                <AuthNavLink />
              </span>
            </nav>
          </div>
        </header>
        <div id="contenuto" className="flex flex-1 flex-col">
          {children}
        </div>
        <ServiceWorker />
        <footer className="mt-16 border-t border-border/70">
          <div className="mx-auto w-full max-w-6xl space-y-3 px-5 py-8 text-xs leading-relaxed text-ink-muted">
            <nav aria-label="Altre pagine" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {NAV.map((item) => (
                <Link key={item.href} href={item.href} className="hover:text-ink">
                  {item.label}
                </Link>
              ))}
              <Link href="/accedi" className="hover:text-ink">
                Account
              </Link>
              <a href={SAIL_AND_CLEAN_URL} target="_blank" rel="noopener" className="hover:text-ink">
                Consigliato: Sail&amp;Clean
              </a>
            </nav>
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
              Non sostituiscono i bollettini ufficiali né le decisioni della compagnia e del comandante.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
