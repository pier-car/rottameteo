import { test } from "node:test";
import assert from "node:assert/strict";
import { geoMercator } from "d3-geo";
import { BASEMAP } from "./basemap.ts";
import { mercator } from "./mercator.ts";

test("la costa copre tutto il riquadro 4:5 e le posizioni AIS coincidono con la carta", () => {
  const { width, height, scale, translate } = BASEMAP;
  assert.equal(width * 5, height * 4);
  const projection = geoMercator().scale(scale).translate(translate);
  for (const [lon, lat] of [
    [8.4, 40.84],
    [8.1, 42.12],
    [8.93, 44.4],
  ]) {
    const [x, y] = mercator(BASEMAP, lon, lat);
    assert.ok(x > 0 && x < width && y > 0 && y < height);
    const point = projection([lon, lat]);
    assert.ok(point);
    assert.ok(Math.abs(point[0] - x) <= 0.05 && Math.abs(point[1] - y) <= 0.05);
  }
});

import maps from "./coasts.json" with { type: "json" };
import routes from "../../data/percorsi.json" with { type: "json" };

for (const slug of Object.keys(routes) as Array<keyof typeof routes>) {
  test(`${slug} · verifica del percorso rispetto alle coste Natural Earth`, () => {
    const m = maps[slug];
    const project = geoMercator()
      .scale(m.scale)
      .translate(m.translate as [number, number]);
    const rings = m.land
      .split("M")
      .slice(1)
      .map((s) =>
        s
          .replace("Z", "")
          .split("L")
          .map((pair) => pair.split(",").map(Number)),
      );
    function onLand(x: number, y: number) {
      let inside = false;
      for (const ring of rings) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [x1, y1] = ring[i],
            [x2, y2] = ring[j];
          if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
        }
      }
      return inside;
    }
    const coords = routes[slug].map(([, lat, lon]) => project([Number(lon), Number(lat)])!);
    for (let i = 1; i < coords.length; i++) {
      const [x, y] = coords[i - 1],
        [xx, yy] = coords[i];
      for (let k = 0; k <= 200; k++) {
        const a = x + ((xx - x) * k) / 200,
          b = y + ((yy - y) * k) / 200;
        assert.ok(a > 0 && a < m.width && b > 0 && b < m.height);
        assert.ok(!onLand(a, b), JSON.stringify([i, k, project.invert!([a, b])]));
      }
    }
  });
}
