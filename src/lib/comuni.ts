/**
 * Prezzi dei carburanti per COMUNE: forma dei dati e lettura della risposta
 * di /api/comuni. Puro, usato sia dal server sia dal browser.
 *
 * Perché righe compatte e non oggetti: i comuni con almeno un distributore
 * sono circa 5.300, e ripetere i nomi dei campi raddoppierebbe la risposta.
 */

export type FuelMetric = "petrolSelf" | "petrolServed" | "dieselSelf" | "dieselServed";

/** Ordine fisso: è quello delle colonne nella risposta. */
export const FUEL_METRICS: readonly FuelMetric[] = [
  "petrolSelf",
  "petrolServed",
  "dieselSelf",
  "dieselServed",
];

export interface PriceSummary {
  /** €/L, media semplice degli impianti del comune. */
  avg: number;
  /** Quanti impianti ci sono dietro la media. */
  stations: number;
  min: number;
  max: number;
}

export interface ComuneFuel {
  /** Codice ISTAT a 6 cifre: la chiave del join con i confini. */
  code: string;
  name: string;
  provinceCode: string;
  prices: Record<FuelMetric, PriceSummary | null>;
}

/** [media, impianti, minimo, massimo], prezzi in millesimi di euro. */
type WirePrice = [number, number, number, number] | null;
export type WireComune = [code: string, name: string, province: string, ...prices: WirePrice[]];

export interface ComuniResponse {
  /** Data dell'estrazione MIMIT, "AAAA-MM-GG". */
  extractedOn: string;
  comuni: WireComune[];
}

const toMillis = (v: number) => Math.round(v * 1000);

export function encodeComune(c: ComuneFuel): WireComune {
  return [
    c.code,
    c.name,
    c.provinceCode,
    ...FUEL_METRICS.map((m): WirePrice => {
      const p = c.prices[m];
      return p && [toMillis(p.avg), p.stations, toMillis(p.min), toMillis(p.max)];
    }),
  ];
}

export function decodeComune([code, name, provinceCode, ...wire]: WireComune): ComuneFuel {
  const prices = {} as ComuneFuel["prices"];
  FUEL_METRICS.forEach((m, i) => {
    const p = wire[i];
    prices[m] = p
      ? { avg: p[0] / 1000, stations: p[1], min: p[2] / 1000, max: p[3] / 1000 }
      : null;
  });
  return { code, name, provinceCode, prices };
}
