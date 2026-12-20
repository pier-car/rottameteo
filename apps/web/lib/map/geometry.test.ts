import { test } from "node:test";
import assert from "node:assert/strict";
import { geoMercator } from "d3-geo";
import { BASEMAP } from "./basemap.ts";
import { mercator } from "./mercator.ts";

test("la costa copre tutto il riquadro 4:5 e le posizioni AIS coincidono con la carta", () => {
  const { width, height, scale, translate } = BASEMAP;
  assert.equal(width * 5, height * 4);
  const projection = geoMercator().scale(scale).translate(translate);
  for (const [lon, lat] of [[8.4, 40.84], [8.1, 42.12], [8.93, 44.4]]) {
    const [x, y] = mercator(BASEMAP, lon, lat);
    assert.ok(x > 0 && x < width && y > 0 && y < height);
    const point = projection([lon, lat]);
    assert.ok(point);
    assert.ok(Math.abs(point[0] - x) <= 0.05 && Math.abs(point[1] - y) <= 0.05);
  }
});
