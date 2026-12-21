import test from "node:test";
import assert from "node:assert/strict";
import { firstEvent, isPublicPage, validEvent } from "./events.ts";
import { ROUTES } from "../forecast/board.ts";

const origin = "https://example.it";

test("Solo le pagine pubbliche e le direzioni esistenti partecipano ai conteggi", () => {
  for (const path of ["/", "/rotte", "/glossario", "/mare", "/fonti-dati", "/chi-siamo", "/meteo-traghetti/tirrenia", "/meteo-traghetti/grimaldi-lines",
      ...ROUTES.map(r => "/rotte/" + r.slug)]) assert.equal(isPublicPage(path), true, path);
  for (const path of ["/account", "/accedi", "/statistiche", "/api/mare", "/rotte/test", "/404"])
    assert.equal(isPublicPage(path), false, path);
});

test("Ogni ingresso esterno conta una volta, refresh e cronologia non sono nuovi ingressi", () => {
  for (const ref of ["", "https://www.google.com/", origin + "/mare"]) {
    for (const type of ["back_forward", "reload"]) assert.equal(firstEvent(type, ref, origin), "pulse");
  }
  assert.equal(firstEvent("navigate", "", origin), "arrival");
  assert.equal(firstEvent("navigate", origin + "/mare", origin), "view");
  assert.equal(firstEvent("navigate", "https://example.it.other.com/", origin), "arrival");
});

test("Riconosce i domini Google dichiarati, mai una ricerca o un dominio imitato", () => {
  assert.equal(firstEvent("navigate", "https://www.google.it/search?q=test", origin), "google");
  assert.equal(firstEvent("navigate", "https://google.com/", origin), "google");
  for (const ref of ["https://google.it.abc.com/", "https://test.it/?www.google.com", "not-a-url"])
    assert.equal(firstEvent("navigate", ref, origin), "arrival");
});

test("L’API accetta solo nomi previsti e UUID v4 della scheda", () => {
  const id = "777795be-7931-4f4f-9f60-f7fc1d9479d6";
  for (const e of ["arrival", "view", "google", "leave", "pulse"]) assert.ok(validEvent(e, id));
  assert.equal(validEvent("total", id), false);
  assert.equal(validEvent("arrival", "user"), false);
});
