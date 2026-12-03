import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Public_Sans } from "next/font/google";
import Link from "next/link";

import AuthNavLink from "@/components/AuthNavLink";
import { ORGANIZATION_ID, SITE_URL, WEBSITE_ID } from "@/lib/site";

import "./globals.css";

const publicSans = Public_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-mono",
  weight: ["400", "500"],
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1620" },
  ],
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
  { href: "/rotte", label: "Rotte" },
  { href: "/glossario", label: "Glossario" },
  { href: "/fonti-dati", label: "Fonti e accuratezza" },
  { href: "/chi-siamo", label: "Chi siamo" },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" className={`${publicSans.variable} ${plexMono.variable} h-full`}>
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
        <header className="border-b border-border">
          <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-4">
            <Link href="/" className="font-semibold tracking-tight">
              Bollettino di Rotta
            </Link>
            <nav aria-label="Principale" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
              {NAV.map((item) => (
                <Link key={item.href} href={item.href} className="text-ink-muted hover:text-ink">
                  {item.label}
                </Link>
              ))}
              <AuthNavLink />
            </nav>
          </div>
        </header>
        <div id="contenuto" className="flex flex-1 flex-col">
          {children}
        </div>
        <footer className="mt-16 border-t border-border">
          <div className="mx-auto w-full max-w-5xl space-y-3 px-6 py-8 text-xs leading-relaxed text-ink-muted">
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
              (licenza CC BY 4.0). Dettagli in{" "}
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
