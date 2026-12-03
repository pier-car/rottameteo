// MapLibre GL 6 starts its web worker from a file next to its own module
// (maplibre-gl-worker.mjs, resolved via import.meta.url). Once Turbopack bundles the
// library into hashed chunks that sibling file no longer exists and the map dies with
// "Worker failed to load". We serve the worker ourselves from /public and point the
// library at it (components/RouteMap.tsx); this keeps the copy in step with the installed
// version on every dev/build instead of vendoring a binary blob into git.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const from = resolve(root, "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs");
const to = resolve(root, "public/maplibre-gl-worker.mjs");

mkdirSync(dirname(to), { recursive: true });
copyFileSync(from, to);
console.log("maplibre worker copied to public/");
