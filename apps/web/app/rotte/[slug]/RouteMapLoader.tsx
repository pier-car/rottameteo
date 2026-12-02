"use client";

import dynamic from "next/dynamic";

import type { Checkpoint } from "@/lib/api";

// seo-rotte SKILL.md §4: la mappa è client-only, sotto la piega, non è l'LCP.
// `ssr: false` in next/dynamic richiede un Client Component in Next.js 16.
const RouteMap = dynamic(() => import("@/components/RouteMap"), { ssr: false });

export default function RouteMapLoader({ checkpoints }: { checkpoints: Checkpoint[] }) {
  return <RouteMap checkpoints={checkpoints} />;
}
