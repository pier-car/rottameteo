// Genera lib/map/basemap.ts: la costa tra Sardegna, Corsica e Liguria come un unico
// path SVG già proiettato, più i parametri della proiezione per collocarci sopra la
// rotta. Si esegue a mano (node scripts/build-basemap.mjs) solo se cambia la regione:
// il risultato è versionato, così la pagina non dipende da tile esterne.
// Dati: Natural Earth 1:10m (pubblico dominio) via il pacchetto world-atlas.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { geoMercator, geoPath } from "d3-geo";
import { feature } from "topojson-client";

const require = createRequire(import.meta.url);
const topo = JSON.parse(readFileSync(require.resolve("world-atlas/land-10m.json"), "utf8"));
const land = feature(topo, topo.objects.land);

const WIDTH = 520;
const HEIGHT = 700;
// Riquadro: tutta la rotta Porto Torres–Genova con Corsica, Asinara e costa ligure.
const BBOX = { type: "Feature", geometry: { type: "MultiPoint", coordinates: [[7.15, 40.45], [10.45, 44.65]] } };

const projection = geoMercator().fitSize([WIDTH, HEIGHT], BBOX);
projection.clipExtent([[-2, -2], [WIDTH + 2, HEIGHT + 2]]);
const path = geoPath(projection).digits(1);
const d = path(land);

const out = `// Generato da scripts/build-basemap.mjs — non modificare a mano.
// Natural Earth 1:10m land (pubblico dominio), proiezione di Mercatore.
export const BASEMAP = {
  width: ${WIDTH},
  height: ${HEIGHT},
  scale: ${projection.scale()},
  translate: [${projection.translate().join(", ")}] as [number, number],
  land: ${JSON.stringify(d)},
};
`;
writeFileSync(new URL("../lib/map/basemap.ts", import.meta.url), out);
console.log("basemap:", (d.length / 1024).toFixed(1), "KB di path");
