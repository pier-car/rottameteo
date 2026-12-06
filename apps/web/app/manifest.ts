import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bollettino di Rotta",
    short_name: "Bollettino",
    description: "Com'è il mare sulla tua traversata: onde e vento lungo la rotta dei traghetti, e dov'è la nave.",
    lang: "it",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#08121a",
    theme_color: "#08121a",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
