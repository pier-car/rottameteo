"use client";

import dynamic from "next/dynamic";

import type { Checkpoint, CrossingLeg } from "@/lib/api";

// seo-rotte SKILL.md §4: la mappa è client-only, sotto la piega, non è l'LCP.
// `ssr: false` in next/dynamic richiede un Client Component in Next.js 16.
const RouteMap = dynamic(() => import("@/components/RouteMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-sm text-ink-muted">
      Caricamento mappa…
    </div>
  ),
});

export default function RouteMapLoader({
  checkpoints,
  legs,
}: {
  checkpoints: Checkpoint[];
  legs?: CrossingLeg[];
}) {
  return <RouteMap checkpoints={checkpoints} legs={legs} />;
}
