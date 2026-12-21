// Genera lib/map/basemap.ts: la costa tra Sardegna, Corsica e Liguria come un unico
// path SVG già proiettato, più i parametri della proiezione per collocarci sopra la
// rotta. Si esegue a mano (node scripts/build-basemap.mjs) solo se cambia la regione:
// il risultato è versionato, così la pagina non dipende da tile esterne.
// Dati: Natural Earth 1:10m (pubblico dominio) via il pacchetto world-atlas.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { geoArea, geoMercator, geoPath } from "d3-geo";
import { feature } from "topojson-client";

const require = createRequire(import.meta.url);
const topo = JSON.parse(readFileSync(require.resolve("world-atlas/land-10m.json"), "utf8"));
const land = feature(topo, topo.objects.land);

// Alcuni minuscoli anelli con orientamento inverso coprono quasi l’intero
// globo in d3 e colorano anche il mare dopo il ritaglio. Nessuna massa
// terrestre di questo dataset occupa da sola più di un emisfero.
for (const { geometry } of land.features) {
  if (geometry.type !== "MultiPolygon") continue;
  for (const coordinates of geometry.coordinates) {
    if (geoArea({ type: "Polygon", coordinates }) > 2 * Math.PI) {
      for (const ring of coordinates) ring.reverse();
    }
  }
}

// La carta occupa un riquadro 4:5. Il ritaglio della costa deve coprire
// tutta la larghezza visibile anche quando si usa l’intera altezza.
const HEIGHT = 700;
const WIDTH = HEIGHT * 4 / 5;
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

// Carte delle tratte indicative. Si conserva solo la costa nel riquadro di
// ogni linea, in modo da non spedire l'atlante mondiale al browser.
const corridors = JSON.parse(readFileSync(new URL("../data/percorsi.json", import.meta.url), "utf8"));
const maps = {};
for (const [slug, points] of Object.entries(corridors)) {
  const coordinates = points.map(([,lat,lon]) => [lon,lat]);
  const box = { type: "MultiPoint", coordinates };
  const extent = geoPath(geoMercator()).bounds(box);
  const wide = extent[1][0] - extent[0][0] > extent[1][1] - extent[0][1];
  const width = wide ? 640 : 560;
  const height = wide ? 470 : 700;
  const proj = geoMercator().fitExtent([[65,65],[width-65,height-65]], box)
    .clipExtent([[-2,-2],[width+2,height+2]]);
  const coast = geoPath(proj).digits(1)(land);
  maps[slug] = {width,height,scale:proj.scale(),translate:proj.translate(),land:coast};
}
writeFileSync(new URL("../lib/map/coasts.json", import.meta.url), JSON.stringify(maps, null, 2)+"\n");
