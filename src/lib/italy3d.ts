import { divergingColor, NO_DATA_FILL } from "./divergingColor";
import { chiaveNome } from "./chiaveNome.mjs";

/**
 * Parte pura della mappa 3D: proiezione, scale, etichette, ricerca. Niente
 * three.js e niente React, così si testa da sola.
 */

// ─── Proiezione ─────────────────────────────────────────────────────────

const RAD = Math.PI / 180;
const CENTER_LON = 12.5;
const mercatorY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2));
const CENTER_Y = mercatorY(42);
/** Con questo fattore l'Italia è alta circa 100 unità di scena. */
const WORLD_SCALE = 365;

/** Mercatore, come la mappa piatta: le forme restano quelle note. */
export function project(lon: number, lat: number): [number, number] {
  return [(lon - CENTER_LON) * RAD * WORLD_SCALE, (mercatorY(lat) - CENTER_Y) * WORLD_SCALE];
}

// ─── Scala dei prezzi ───────────────────────────────────────────────────

export interface PriceScale {
  lo: number;
  hi: number;
  /** Centro dei colori: la media nazionale, a ogni livello di zoom. */
  avg: number;
  /** Ci sono valori oltre gli estremi? La legenda deve dirlo. */
  clipsLow: boolean;
  clipsHigh: boolean;
}

/**
 * Quanto si taglia a ogni capo della scala: dal 2° al 98° percentile, cioè
 * due province o un centinaio di comuni. Senza, Livigno (zona extradoganale)
 * da sola allunga la scala tanto da lasciare grigie quasi tutte le province.
 * La legenda dichiara il taglio ("o meno", "o più") e i prezzi scritti
 * restano quelli veri.
 */
export const SCALE_TRIM = 0.02;

/** Estremi della scala di colori e altezze, tagliate le code. */
export function priceScale(values: number[], avg: number, trim = SCALE_TRIM): PriceScale | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const cut = Math.floor(s.length * trim);
  // La media sta sempre dentro la scala.
  const lo = Math.min(s[cut], avg);
  const hi = Math.max(s[s.length - 1 - cut], avg);
  return { lo, hi, avg, clipsLow: s[0] < lo, clipsHigh: s[s.length - 1] > hi };
}

/** Altezza relativa 0–1, limitata agli estremi della scala. */
export function heightFraction(value: number, { lo, hi }: PriceScale): number {
  if (hi <= lo) return 0.5;
  return Math.min(1, Math.max(0, (value - lo) / (hi - lo)));
}

export function scaleColor(value: number | null, scale: PriceScale | null): string {
  return value === null || !scale ? NO_DATA_FILL : divergingColor(value, scale.avg, scale.hi - scale.lo);
}

/** "+3,2 cent" rispetto a un riferimento. */
export function centsLabel(value: number, reference: number): string {
  const cents = Math.round((value - reference) * 1000) / 10;
  const sign = cents > 0 ? "+" : cents < 0 ? "−" : "";
  return `${sign}${Math.abs(cents).toLocaleString("it-IT", { maximumFractionDigits: 1 })} cent`;
}

/**
 * Posto in classifica detto dal capo più vicino: "la più cara", "3ª più
 * economica". "106ª più cara su 107" sarebbe esatto ma non si capisce.
 * `position` parte da 1, la più cara.
 */
export function rankLabel(position: number, total: number): string {
  const fromBottom = total - position + 1;
  const [n, word] = position <= fromBottom ? [position, "cara"] : [fromBottom, "economica"];
  return n === 1 ? `la provincia più ${word} d'Italia` : `${n}ª provincia più ${word} su ${total}`;
}

// ─── Etichette ──────────────────────────────────────────────────────────

export interface LabelBox {
  id: string;
  /** Punto a cui si riferisce, in pixel; il testo sta centrato sopra. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Rect {
  l: number;
  r: number;
  t: number;
  b: number;
}

/**
 * Sceglie le etichette che ci stanno senza sovrapporsi: vince chi viene
 * prima nell'elenco, che arriva già in ordine di importanza. `reserved` sono
 * le zone già occupate da altro (i pulsanti sopra la mappa).
 */
export function placeLabels(
  candidates: LabelBox[],
  view: { width: number; height: number },
  reserved: Rect[] = [],
  gap = 4,
): Set<string> {
  const placed = [...reserved];
  const kept = new Set<string>();
  for (const c of candidates) {
    const box = { l: c.x - c.width / 2, r: c.x + c.width / 2, t: c.y - c.height, b: c.y };
    if (box.l < 0 || box.r > view.width || box.t < 0 || box.b > view.height) continue;
    const hits = placed.some(
      (p) => box.l < p.r + gap && box.r > p.l - gap && box.t < p.b + gap && box.b > p.t - gap,
    );
    if (hits) continue;
    placed.push(box);
    kept.add(c.id);
  }
  return kept;
}

// ─── Ricerca ────────────────────────────────────────────────────────────

export interface Place {
  kind: "province" | "comune";
  code: string;
  name: string;
  provinceCode: string;
}

/**
 * Cerca fra province e comuni senza badare ad accenti e maiuscole. Prima i
 * nomi identici, poi quelli che iniziano così, poi quelli con una parola che
 * inizia così; a pari merito la provincia precede il suo comune.
 */
export function searchPlaces(places: Place[], query: string, limit = 8): Place[] {
  const q = chiaveNome(query);
  if (q.length < 2) return [];
  const scored: { place: Place; score: number }[] = [];
  for (const place of places) {
    const name = chiaveNome(place.name);
    let score: number;
    if (name === q) score = 0;
    else if (name.startsWith(q)) score = 2;
    else if (` ${name}`.includes(` ${q}`)) score = 4;
    else continue;
    scored.push({ place, score: score + (place.kind === "province" ? 0 : 1) });
  }
  return scored
    .sort((a, b) => a.score - b.score || a.place.name.localeCompare(b.place.name, "it"))
    .slice(0, limit)
    .map((s) => s.place);
}
