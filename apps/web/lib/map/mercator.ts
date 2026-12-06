/** Mercatore come d3-geo (geoMercator con scala e traslazione, centro 0,0): serve nel
 * browser per proiettare le posizioni delle navi senza scaricare la costa. */
export interface MercatorParams {
  scale: number;
  translate: [number, number];
}

export function mercator({ scale, translate }: MercatorParams, lon: number, lat: number): [number, number] {
  const lambda = (lon * Math.PI) / 180;
  const phi = (lat * Math.PI) / 180;
  const x = translate[0] + scale * lambda;
  const y = translate[1] - scale * Math.log(Math.tan(Math.PI / 4 + phi / 2));
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}
