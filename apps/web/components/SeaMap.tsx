"use client";

import { mapColor } from "@/lib/comfort";
import type { Leg } from "@/lib/forecast/types";
import { fmtTime } from "@/lib/format";
import type { MercatorParams } from "@/lib/map/mercator";

export interface MapGeometry {
  width: number;
  height: number;
  /** Per proiettare nel browser le posizioni delle navi. */
  projection: MercatorParams;
  land: string;
  /** Punti della rotta già proiettati, nell'ordine in cui la nave li attraversa. */
  points: [number, number][];
  labels: { name: string; x: number; y: number; kind: "land" | "sea" }[];
  grid: { x1: number; y1: number; x2: number; y2: number; label: string; axis: "lat" | "lon" }[];
}

interface SeaMapProps {
  geometry: MapGeometry;
  legs: Leg[] | null;
  origin: string;
  destination: string;
  selected: number | null;
  onSelect?: (index: number) => void;
  /** Posizione della nave: un punto della rotta o una stima fra due punti. */
  ship: { x: number; y: number; heading: number; live: boolean } | null;
  /** Navi vere, dalla posizione AIS, con la scia percorsa. */
  vessels?: MapVessel[];
}

export interface MapVessel {
  key: string;
  label: string;
  x: number;
  y: number;
  heading: number;
  trail: [number, number][];
  /** Ultima posizione ricevuta, se diversa da quella stimata (segnale vecchio). */
  lastFix: [number, number] | null;
}

const UNKNOWN = "#4a6175";

/** Carta della traversata disegnata in SVG: costa vera (Natural Earth), rotta colorata
 * tratto per tratto, direzione delle onde a ogni punto, nave. Nessuna tile esterna:
 * si vede sempre, anche con rete scarsa a bordo. */
export default function SeaMap({ geometry, legs, origin, destination, selected, onSelect, ship, vessels = [] }: SeaMapProps) {
  const { width, height, land, points, labels, grid } = geometry;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  // Inquadratura: la rotta con un margine, nelle proporzioni della carta.
  const pad = 60;
  const regional = !labels.length;
  const minY = regional ? 0 : Math.max(0, Math.min(...ys) - pad);
  const maxY = regional ? height : Math.min(height, Math.max(...ys) + pad);
  const h = maxY - minY;
  const w = h * width / height;
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2 + 22;
  const minX = Math.max(0, Math.min(width - w, cx - w / 2));
  const viewBox = `${minX} ${minY} ${w} ${h}`;
  const last = points.length - 1;
  const color = (i: number) => {
    const level = legs?.[i]?.comfort_level;
    return level == null ? UNKNOWN : mapColor(level);
  };

  return (
    <svg
      viewBox={viewBox}
      className="block h-full w-full bg-[#081520]"
      preserveAspectRatio="xMidYMid meet"
      role={onSelect ? "group" : "img"}
      aria-label={`Carta della rotta da ${origin} a ${destination}`}
    >
      <defs>
        <radialGradient id="sea" cx="40%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#0c1c29" />
          <stop offset="100%" stopColor="#081520" />
        </radialGradient>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      <rect x={minX} y={minY} width={w} height={h} fill="url(#sea)" />
      {grid.map((g) => (
        <g key={g.label} className="text-[8px]">
          <line x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} stroke="#15293b" strokeWidth={0.6} strokeDasharray="2 4" />
        </g>
      ))}
      <path d={land} fill="#24485b" stroke="#4a6a85" strokeWidth={0.9} strokeLinejoin="round" />
      {labels.map((l) => (
        <text
          key={l.name}
          x={l.x}
          y={l.y}
          textAnchor="middle"
          fill={l.kind === "land" ? "#d1e0e8" : "#99c0d3"}
          fontSize={l.kind === "land" ? 15 : 14}
          fontStyle={l.kind === "sea" ? "italic" : undefined}
          letterSpacing={l.kind === "land" ? 2 : 0.5}
          style={{ textTransform: l.kind === "land" ? "uppercase" : undefined }}
        >
          {l.name}
        </text>
      ))}

      {/* Rotta: alone sotto, poi un segmento per tratto nel colore del suo livello. */}
      <polyline
        points={points.map((p) => p.join(",")).join(" ")}
        fill="none"
        stroke="#6cc1d6"
        strokeOpacity={0.25}
        strokeWidth={9}
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#glow)"
      />
      {points.slice(0, -1).map((p, i) => (
        <line
          key={i}
          x1={p[0]}
          y1={p[1]}
          x2={points[i + 1][0]}
          y2={points[i + 1][1]}
          stroke={color(i)}
          strokeWidth={4}
          strokeLinecap="round"
        />
      ))}

      {/* Da dove arrivano le onde: freccia nel verso in cui si muovono. */}
      {legs?.map((leg, i) => {
        if (leg.wave_direction == null || i === last) return null;
        const [x, y] = points[i];
        return (
          <g key={`w${i}`} transform={`translate(${x - 20} ${y}) rotate(${leg.wave_direction})`} opacity={0.75}>
            <path d="M0 -7 L0 6 M-3.5 2.5 L0 6.5 L3.5 2.5" stroke="#9fd4e3" strokeWidth={1.3} fill="none" strokeLinecap="round" />
          </g>
        );
      })}

      {points.map((p, i) => {
        const isEnd = i === 0 || i === last;
        const isSel = selected === i;
        const leg = legs?.[i];
        const label = leg
          ? `${leg.name}, passaggio ${fmtTime(leg.eta)}${leg.comfort_label ? `, ${leg.comfort_label}` : ""}`
          : `Punto ${i + 1}`;
        return (
          <g
            key={`p${i}`}
            onClick={onSelect ? () => onSelect(i) : undefined}
            style={{ cursor: onSelect ? "pointer" : undefined }}
            role={onSelect ? "button" : undefined}
            tabIndex={onSelect ? 0 : undefined}
            aria-pressed={onSelect ? isSel : undefined}
            onKeyDown={e => {
              if (onSelect && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                onSelect(i);
              }
            }}
            aria-label={label}
          >
            <circle cx={p[0]} cy={p[1]} r={21} fill="transparent" />
            {isSel && <circle cx={p[0]} cy={p[1]} r={9} fill="none" stroke="#e9f0f3" strokeWidth={1.5} />}
            <circle
              cx={p[0]}
              cy={p[1]}
              r={isEnd ? 5.5 : 4}
              fill={isEnd ? "#e9f0f3" : color(i)}
              stroke="#08121a"
              strokeWidth={1.5}
            />
          </g>
        );
      })}

      <PortLabel width={width} regional={regional} x={points[0][0]} y={points[0][1]} name={origin} />
      <PortLabel width={width} regional={regional} x={points[last][0]} y={points[last][1]} name={destination} />

      {vessels.map((v) => (
        <g key={v.key} pointerEvents="none">
          {v.trail.length > 1 && (
            <polyline
              points={v.trail.map((p) => p.join(",")).join(" ")}
              fill="none"
              stroke="#e9f0f3"
              strokeOpacity={0.85}
              strokeWidth={1.6}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {v.lastFix && (
            <line
              x1={v.lastFix[0]}
              y1={v.lastFix[1]}
              x2={v.x}
              y2={v.y}
              stroke="#e9f0f3"
              strokeOpacity={0.7}
              strokeWidth={1.4}
              strokeDasharray="2 3"
            />
          )}
          <g transform={`translate(${v.x} ${v.y})`}>
            <circle r={8} fill="#6cc1d6" className="ping" opacity={0.6} />
            <g transform={`rotate(${v.heading})`}>
              <path d="M0 -12 L6.5 6.5 L0 3.2 L-6.5 6.5 Z" fill="#6cc1d6" stroke="#08121a" strokeWidth={1.4} strokeLinejoin="round" />
            </g>
          </g>
          <text
            x={v.x - 12}
            y={v.y + 4}
            textAnchor="end"
            fill="#e9f0f3"
            fontSize={14}
            fontWeight={600}
            paintOrder="stroke"
            stroke="#08121a"
            strokeWidth={3.5}
            strokeLinejoin="round"
          >
            {v.label}
          </text>
        </g>
      ))}

      {ship && (
        <g pointerEvents="none" transform={`translate(${ship.x} ${ship.y})`}>
          {ship.live && (
            <circle r={8} fill="#6cc1d6" className="ping" opacity={0.6} />
          )}
          <g transform={`rotate(${ship.heading})`}>
            <path d="M0 -11 L6 6 L0 3 L-6 6 Z" fill="#e9f0f3" stroke="#08121a" strokeWidth={1.4} strokeLinejoin="round" />
          </g>
        </g>
      )}
    </svg>
  );
}

function PortLabel({ x, y, name, width, regional }: {
  x: number; y: number; name: string; width: number; regional: boolean;
}) {
  return (
    <text
      pointerEvents="none"
      x={regional ? Math.min(width-86,Math.max(86,x)) : x + 11}
      y={regional ? y-22 : y + 4}
      textAnchor={regional ? "middle" : "start"}
      fill="#e9f0f3"
      fontSize={regional ? 20 : 17}
      fontWeight={600}
      paintOrder="stroke"
      stroke="#08121a"
      strokeWidth={4}
      strokeLinejoin="round"
    >
      {name}
    </text>
  );
}
