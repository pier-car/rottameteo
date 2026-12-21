import test from "node:test";
import assert from "node:assert/strict";
import { ROUTES } from "./board.ts";
import { operators, routeMetadata } from "./presentation.ts";

test("Ogni direzione ha titolo e descrizione distinti anche a meteo non disponibile", () => {
  const rows = ROUTES.map(routeMetadata);
  assert.equal(new Set(rows.map(r => r.title)).size, ROUTES.length);
  assert.equal(new Set(rows.map(r => r.description)).size, ROUTES.length);
  ROUTES.forEach((route, i) => {
    const { title, description } = rows[i];
    assert.ok(title.length + " — Bollettino di Rotta".length <= 60, title);
    assert.ok(title.includes(route.origin + " – " + route.destination));
    assert.ok(description.includes(route.company));
    assert.ok(description.length <= 160 && !description.includes("undefined"));
  });
});

test("Ogni pagina di compagnia rimanda alle rotte coperte nei due sensi", () => {
  for (const o of operators) {
    const routes = ROUTES.filter(r => r.company === o.name);
    assert.equal(routes.length, o.name === "Tirrenia" ? 4 : 10);
    for (const r of routes) assert.ok(routes.some(other => other.slug === r.opposite));
  }
});
