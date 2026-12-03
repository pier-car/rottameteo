"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import {
  type GeoJSONSource,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  Popup,
  setWorkerUrl,
} from "maplibre-gl";
import { useEffect, useRef } from "react";

import type { Checkpoint, CrossingLeg } from "@/lib/api";
import { comfortColor } from "@/lib/comfort";
import { fmt1, fmtTime } from "@/lib/format";

interface RouteMapProps {
  checkpoints: Checkpoint[];
  /** Condizioni previste per la partenza scelta: colorano tratti e punti. */
  legs?: CrossingLeg[];
}

// Il worker è servito da /public (scripts/copy-maplibre-worker.mjs): con il bundler la
// posizione di default, accanto al modulo, non esiste più.
setWorkerUrl("/maplibre-gl-worker.mjs");

// Stile vettoriale open, nessuna chiave richiesta — SKILLS.md §5: Mapbox impone costi
// e attribuzione, MapLibre con tile open no.
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const NEUTRAL = "#5b7a8e";

function legColor(leg: CrossingLeg | undefined) {
  return leg?.comfort_level ? comfortColor(leg.comfort_level) : NEUTRAL;
}

function segments(ordered: Checkpoint[], legs: CrossingLeg[] | undefined) {
  return {
    type: "FeatureCollection" as const,
    features: ordered.slice(0, -1).map((cp, i) => ({
      type: "Feature" as const,
      properties: { color: legColor(legs?.[i]) },
      geometry: {
        type: "LineString" as const,
        coordinates: [
          [cp.lon, cp.lat],
          [ordered[i + 1].lon, ordered[i + 1].lat],
        ],
      },
    })),
  };
}

export default function RouteMap({ checkpoints, legs }: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<{ marker: Marker; el: HTMLDivElement; popup: Popup }[]>([]);
  const loadedRef = useRef(false);
  const legsRef = useRef(legs);
  useEffect(() => {
    legsRef.current = legs;
  });

  const ordered = checkpoints.slice().sort((a, b) => a.seq - b.seq);

  // La mappa si crea una volta sola per rotta; le condizioni cambiano solo i colori.
  useEffect(() => {
    if (!containerRef.current || ordered.length === 0) return;
    const coordinates = ordered.map((c) => [c.lon, c.lat] as [number, number]);

    const map = new MapLibreMap({
      container: containerRef.current,
      style: STYLE_URL,
      bounds: coordinates.reduce(
        (bounds, coord) => bounds.extend(coord),
        new LngLatBounds(coordinates[0], coordinates[0]),
      ),
      fitBoundsOptions: { padding: 40 },
      // Su telefono la mappa non deve rubare lo scroll della pagina.
      cooperativeGestures: true,
    });
    mapRef.current = map;

    map.on("load", () => {
      map.addSource("segments", { type: "geojson", data: segments(ordered, legsRef.current) });
      map.addLayer({
        id: "segments-line",
        type: "line",
        source: "segments",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ["get", "color"], "line-width": 4 },
      });
      loadedRef.current = true;
    });

    markersRef.current = ordered.map((cp, i) => {
      const el = document.createElement("div");
      el.style.width = "12px";
      el.style.height = "12px";
      el.style.borderRadius = "50%";
      el.style.border = "2px solid white";
      el.style.background = legColor(legsRef.current?.[i]);
      el.setAttribute("aria-label", cp.name);
      const popup = new Popup({ offset: 12 });
      const marker = new Marker({ element: el }).setLngLat([cp.lon, cp.lat]).setPopup(popup).addTo(map);
      return { marker, el, popup };
    });

    return () => {
      loadedRef.current = false;
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // `ordered` è derivato da `checkpoints`: ricreare la mappa solo se cambia la rotta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkpoints]);

  useEffect(() => {
    const map = mapRef.current;
    if (map && loadedRef.current) {
      (map.getSource("segments") as GeoJSONSource | undefined)?.setData(
        segments(ordered, legs),
      );
    }
    markersRef.current.forEach(({ el, popup }, i) => {
      const leg = legs?.[i];
      el.style.background = legColor(leg);
      const cp = ordered[i];
      const lines = [`<strong>${cp.name}</strong>`];
      if (cp.is_approximate) lines.push("punto approssimato");
      if (leg) {
        lines.push(`passaggio ${fmtTime(leg.eta)}`);
        if (leg.wave_height != null) lines.push(`onda ${fmt1(leg.wave_height)} m`);
        if (leg.comfort_label) lines.push(leg.comfort_label);
      }
      popup.setHTML(lines.join("<br/>"));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legs]);

  return <div ref={containerRef} className="h-full w-full" />;
}
