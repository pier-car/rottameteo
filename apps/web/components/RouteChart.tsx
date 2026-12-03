import type { Checkpoint } from "@/lib/api";

interface RouteChartProps {
  checkpoints: Checkpoint[];
  originName: string;
  destName: string;
}

const W = 420;
const H = 520;
const PAD = { top: 44, right: 64, bottom: 44, left: 64 };

/** La rotta tracciata come su una carta: reticolo di latitudine e longitudine, punti di
 * previsione, scala in miglia. Server component: è l'immagine di apertura della home e deve
 * esserci nel primo HTML, senza JavaScript. La linea si "disegna" con una animazione CSS
 * (disattivata con prefers-reduced-motion). */
export default function RouteChart({ checkpoints, originName, destName }: RouteChartProps) {
  const pts = checkpoints.slice().sort((a, b) => a.seq - b.seq);
  if (pts.length < 2) return null;

  const midLat = pts.reduce((sum, p) => sum + p.lat, 0) / pts.length;
  const kx = Math.cos((midLat * Math.PI) / 180); // un grado di longitudine è più corto
  const lons = pts.map((p) => p.lon * kx);
  const lats = pts.map((p) => p.lat);
  const minX = Math.min(...lons);
  const maxX = Math.max(...lons);
  const minY = Math.min(...lats);
  const maxY = Math.max(...lats);
  const scale = Math.min(
    (W - PAD.left - PAD.right) / (maxX - minX || 1),
    (H - PAD.top - PAD.bottom) / (maxY - minY || 1),
  );
  const offX = (W - (maxX - minX) * scale) / 2 - minX * scale;
  const offY = (H - (maxY - minY) * scale) / 2 + maxY * scale;
  const px = (lon: number) => lon * kx * scale + offX;
  const py = (lat: number) => offY - lat * scale;

  const path = pts.map((p, i) => `${i ? "L" : "M"}${px(p.lon).toFixed(1)},${py(p.lat).toFixed(1)}`).join("");
  let length = 0;
  for (let i = 1; i < pts.length; i++) {
    length += Math.hypot(px(pts[i].lon) - px(pts[i - 1].lon), py(pts[i].lat) - py(pts[i - 1].lat));
  }

  const latLines: number[] = [];
  for (let l = Math.ceil(minY - 0.6); l <= Math.floor(maxY + 0.6); l++) latLines.push(l);
  const lonLines: number[] = [];
  const lonStart = Math.floor((minX / kx - 0.9) * 2) / 2;
  for (let l = lonStart; l <= maxX / kx + 0.9; l += 0.5) lonLines.push(Math.round(l * 2) / 2);

  const first = pts[0];
  const last = pts[pts.length - 1];
  const scaleNm = 50;
  const scalePx = (scaleNm / 60) * scale;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Rotta ${originName} – ${destName} con i ${pts.length} punti di previsione`}
      className="h-auto w-full"
    >
      <defs>
        <clipPath id="chart-clip">
          <rect x="1" y="1" width={W - 2} height={H - 2} rx="10" />
        </clipPath>
        <linearGradient id="route-line" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#6cc1d6" />
          <stop offset="1" stopColor="#b9e4ee" />
        </linearGradient>
      </defs>
      <g clipPath="url(#chart-clip)">
        <rect width={W} height={H} fill="#0a1620" />
        {latLines.map((l) => (
          <g key={`lat-${l}`}>
            <line x1="0" x2={W} y1={py(l)} y2={py(l)} stroke="#1f3242" strokeWidth="1" />
            <text x={W - 10} y={py(l) - 5} textAnchor="end" fontSize="10" fill="#6d8496" fontFamily="var(--font-mono)">
              {l}°N
            </text>
          </g>
        ))}
        {lonLines.map((l) => (
          <g key={`lon-${l}`}>
            <line x1={px(l)} x2={px(l)} y1="0" y2={H} stroke="#1f3242" strokeWidth="1" />
            <text x={px(l) + 5} y={H - 12} fontSize="10" fill="#6d8496" fontFamily="var(--font-mono)">
              {l.toLocaleString("it-IT")}°E
            </text>
          </g>
        ))}

        <path d={path} fill="none" stroke="#6cc1d6" strokeOpacity="0.22" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
        <path
          d={path}
          fill="none"
          stroke="url(#route-line)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="draw-route"
          style={{ ["--len" as string]: Math.ceil(length) }}
        />

        {pts.slice(1, -1).map((p) => (
          <circle key={p.seq} cx={px(p.lon)} cy={py(p.lat)} r="3" fill="#0a1620" stroke="#b9e4ee" strokeWidth="1.5" />
        ))}

        {[first, last].map((p, i) => (
          <g key={p.seq}>
            <circle cx={px(p.lon)} cy={py(p.lat)} r="5" fill="#e9f0f3" />
            {i === 0 && <circle cx={px(p.lon)} cy={py(p.lat)} r="5" fill="#6cc1d6" className="ping" />}
            <text
              x={px(p.lon) + 12}
              y={py(p.lat) + 4}
              textAnchor="start"
              fontSize="13"
              fontWeight="600"
              fill="#e9f0f3"
            >
              {i === 0 ? originName : destName}
            </text>
          </g>
        ))}

        <g transform={`translate(24 ${H - 44})`} fill="none" stroke="#8ea3b1" strokeWidth="1.5">
          <path d={`M0 0 H${scalePx.toFixed(1)} M0 -4 V4 M${scalePx.toFixed(1)} -4 V4`} />
          <text x="0" y="-9" fontSize="10" stroke="none" fill="#8ea3b1" fontFamily="var(--font-mono)">
            {scaleNm} nm
          </text>
        </g>
        <g transform={`translate(${W - 34} 36)`}>
          <path d="M0 -12 L5 4 L0 0 L-5 4 Z" fill="#8ea3b1" />
          <text x="0" y="18" textAnchor="middle" fontSize="10" fill="#8ea3b1" fontFamily="var(--font-mono)">
            N
          </text>
        </g>
      </g>
      <rect x="0.5" y="0.5" width={W - 1} height={H - 1} rx="10" fill="none" stroke="#2d4559" />
    </svg>
  );
}
