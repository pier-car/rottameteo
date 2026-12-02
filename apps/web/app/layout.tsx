import type { Metadata } from "next";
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

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Bollettino di Rotta",
    template: "%s — Bollettino di Rotta",
  },
  description:
    "Previsioni meteo-marine lungo le rotte dei traghetti da e per la Sardegna, calcolate su più checkpoint GPS lungo il percorso reale della nave.",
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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it" className={`${publicSans.variable} ${plexMono.variable} h-full`}>
      <body className="min-h-full flex flex-col bg-surface text-ink antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
        />
        <header className="flex items-center justify-between border-b border-border px-6 py-4">
          <Link href="/" className="font-medium">
            Bollettino di Rotta
          </Link>
          <AuthNavLink />
        </header>
        {children}
      </body>
    </html>
  );
}
