/**
 * Geometria minima sui poligoni GeoJSON, condivisa dalla mappa 3D (dove
 * mettere le etichette) e da scripts/build-comuni-geo.mjs (in quale
 * provincia sta un comune). `.mjs` per lo stesso motivo di chiaveNome.mjs.
 */

/** @typedef {[number, number]} Pt */
/** @typedef {{ type: "Polygon", coordinates: number[][][] } | { type: "MultiPolygon", coordinates: number[][][][] }} Poligoni */

/** @param {Poligoni} g @returns {number[][][][]} */
export function polygonsOf(g) {
  return g.type === "Polygon" ? [g.coordinates] : g.coordinates;
}

/** @param {number[]} pt @param {number[][]} ring */
function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** @param {Poligoni} g @param {number[]} pt @returns {boolean} */
export function contiene(g, pt) {
  return polygonsOf(g).some((p) => inRing(pt, p[0]) && !p.slice(1).some((h) => inRing(pt, h)));
}

/** @param {number[][]} ring */
function ringArea(ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x, y] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    s += x * y2 - x2 * y;
  }
  return Math.abs(s / 2);
}

/**
 * Un punto sicuramente dentro il poligono più grande: a metà del tratto
 * interno più largo, sulla riga orizzontale di mezzo. Il baricentro no: in
 * una provincia a ferro di cavallo cade fuori.
 *
 * @param {Poligoni} g
 * @returns {Pt}
 */
export function puntoInterno(g) {
  const poly = polygonsOf(g).reduce((a, b) => (ringArea(a[0]) >= ringArea(b[0]) ? a : b));
  const ys = poly[0].map((p) => p[1]);
  const y = (Math.min(...ys) + Math.max(...ys)) / 2 + 1e-9;
  /** @type {number[]} */
  const xs = [];
  for (const ring of poly) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y) xs.push(((xj - xi) * (y - yi)) / (yj - yi) + xi);
    }
  }
  xs.sort((a, b) => a - b);
  let best = [xs[0], xs[1]];
  for (let i = 2; i + 1 < xs.length; i += 2) {
    if (xs[i + 1] - xs[i] > best[1] - best[0]) best = [xs[i], xs[i + 1]];
  }
  return [(best[0] + best[1]) / 2, y];
}
