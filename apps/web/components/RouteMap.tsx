"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import {
  type GeoJSONSource,
  type StyleSpecification,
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
// e attribuzione, MapLibre con tile open no. Si scarica lo stile "liberty" di OpenFreeMap
// (stessa fonte di tile e di font) e lo si ricolora in tinta con il sito: sfondo carta
// nautica di notte, solo costa, confini e nomi di luoghi e mari.
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const NEUTRAL = "#5b7a8e";
const LAND = "#16232e";
const SEA = "#0a1620";
const COAST = "#34506a";

const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: "background", type: "background", paint: { "background-color": SEA } }],
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function darken(base: any): StyleSpecification {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const layers = (base.layers as any[]).flatMap((layer): any[] => {
    const sourceLayer: string = layer["source-layer"] ?? "";
    const isWater = /water/.test(layer.id) || sourceLayer === "water";
    if (layer.type === "background") {
      return [{ ...layer, paint: { "background-color": LAND } }];
    }
    if (layer.type === "fill") {
      if (!isWater || sourceLayer !== "water") return [];
      return [
        {
          ...layer,
          paint: { "fill-color": SEA, "fill-outline-color": COAST, "fill-antialias": true },
        },
      ];
    }
    if (layer.type === "line") {
      if (sourceLayer === "boundary" && /country|admin-0|admin_level_2|national/i.test(layer.id)) {
        return [
          {
            ...layer,
            paint: { "line-color": "#46647c", "line-width": 1, "line-dasharray": [3, 2], "line-opacity": 0.7 },
          },
        ];
      }
      return [];
    }
    if (layer.type === "symbol" && (sourceLayer === "place" || sourceLayer === "water_name")) {
      const sea = sourceLayer === "water_name";
      // Niente icone: nella carta restano solo i nomi. L'attributo va tolto, non messo a
      // undefined (lo stile non lo accetta).
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { "icon-image": _icon, ...layout } = layer.layout ?? {};
      return [
        {
          ...layer,
          layout,
          paint: {
            "text-color": sea ? "#4f7189" : "#a7bccb",
            "text-halo-color": sea ? SEA : LAND,
            "text-halo-width": 1.2,
          },
        },
      ];
    }
    return [];
  });
  return { ...base, layers };
}

async function loadStyle(): Promise<StyleSpecification> {
  try {
    const res = await fetch(STYLE_URL);
    if (!res.ok) return FALLBACK_STYLE;
    return darken(await res.json());
  } catch {
    return FALLBACK_STYLE;
  }
}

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
    let cancelled = false;

    void loadStyle().then((style) => {
      if (cancelled || !containerRef.current) return;
      const map = new MapLibreMap({
        container: containerRef.current,
        style,
        bounds: coordinates.reduce(
          (bounds, coord) => bounds.extend(coord),
          new LngLatBounds(coordinates[0], coordinates[0]),
        ),
        fitBoundsOptions: { padding: 48 },
        // Su telefono la mappa non deve rubare lo scroll della pagina.
        cooperativeGestures: true,
      });
      mapRef.current = map;

      map.on("load", () => {
        map.addSource("segments", { type: "geojson", data: segments(ordered, legsRef.current) });
        map.addLayer({
          id: "segments-glow",
          type: "line",
          source: "segments",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": ["get", "color"], "line-width": 12, "line-blur": 8, "line-opacity": 0.4 },
        });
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
        el.style.width = "13px";
        el.style.height = "13px";
        el.style.borderRadius = "50%";
        el.style.border = "2px solid #08121a";
        el.style.boxShadow = "0 0 0 1px rgba(233,240,243,0.55)";
        el.style.background = legColor(legsRef.current?.[i]);
        el.setAttribute("aria-label", cp.name);
        if (i === 0 || i === ordered.length - 1) {
          el.style.position = "relative";
          const label = document.createElement("span");
          label.textContent = cp.name.replace(/^Rada /, "");
          label.style.cssText =
            "position:absolute;left:20px;top:-3px;white-space:nowrap;font:600 12px sans-serif;color:#e9f0f3;text-shadow:0 0 4px #08121a,0 0 4px #08121a;pointer-events:none";
          el.appendChild(label);
        }
        const popup = new Popup({ offset: 12 });
        const marker = new Marker({ element: el })
          .setLngLat([cp.lon, cp.lat])
          .setPopup(popup)
          .addTo(map);
        return { marker, el, popup };
      });
      // I punti vanno aggiornati anche se le condizioni sono arrivate mentre lo stile si caricava.
      applyLegs();
    });

    return () => {
      cancelled = true;
      loadedRef.current = false;
      markersRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // `ordered` è derivato da `checkpoints`: ricreare la mappa solo se cambia la rotta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkpoints]);

  function applyLegs() {
    const map = mapRef.current;
    if (map && loadedRef.current) {
      (map.getSource("segments") as GeoJSONSource | undefined)?.setData(
        segments(ordered, legsRef.current),
      );
    }
    markersRef.current.forEach(({ el, popup }, i) => {
      const leg = legsRef.current?.[i];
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
  }

  useEffect(() => {
    applyLegs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legs]);

  return <div ref={containerRef} className="h-full w-full" />;
}
