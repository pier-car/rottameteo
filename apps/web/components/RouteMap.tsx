"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import { LngLatBounds, Map as MapLibreMap, Marker, Popup } from "maplibre-gl";
import { useEffect, useRef } from "react";

import type { Checkpoint } from "@/lib/api";

interface RouteMapProps {
  checkpoints: Checkpoint[];
}

// Stile vettoriale open, nessuna chiave richiesta — SKILLS.md §5: Mapbox impone costi
// e attribuzione, MapLibre con tile open no.
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

export default function RouteMap({ checkpoints }: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);

  useEffect(() => {
    if (!containerRef.current || checkpoints.length === 0) return;

    const coordinates = checkpoints
      .slice()
      .sort((a, b) => a.seq - b.seq)
      .map((c) => [c.lon, c.lat] as [number, number]);

    const map = new MapLibreMap({
      container: containerRef.current,
      style: STYLE_URL,
      bounds: coordinates.reduce(
        (bounds, coord) => bounds.extend(coord),
        new LngLatBounds(coordinates[0], coordinates[0]),
      ),
      fitBoundsOptions: { padding: 32 },
    });
    mapRef.current = map;

    map.on("load", () => {
      map.addSource("corridor", {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: { type: "LineString", coordinates },
        },
      });
      map.addLayer({
        id: "corridor-line",
        type: "line",
        source: "corridor",
        paint: { "line-color": "#0a5c8a", "line-width": 2 },
      });

      checkpoints.forEach((cp) => {
        const el = document.createElement("div");
        el.style.width = "8px";
        el.style.height = "8px";
        el.style.borderRadius = "50%";
        el.style.background = cp.is_approximate ? "#9fb0bb" : "#0a5c8a";
        el.style.border = "1px solid white";
        new Marker({ element: el })
          .setLngLat([cp.lon, cp.lat])
          .setPopup(new Popup({ offset: 12 }).setText(cp.name))
          .addTo(map);
      });
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [checkpoints]);

  return <div ref={containerRef} className="h-full w-full" />;
}
