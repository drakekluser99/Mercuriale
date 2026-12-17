/**
 * Luce e gas in casa (17 dic 2026, UI della fase 7): calcoli puri sui
 * prezzi semestrali Eurostat (tabella `household_energy_prices`). Niente
 * database né React: li usano la pagina /energia, l'anteprima in home e i
 * test.
 *
 * Regole, le stesse del resto del sito:
 * - un Paese senza valore è `null`, mai zero: la UI scrive un trattino;
 * - nessuna stima né interpolazione dei buchi (Polonia dal 2024-S1, Grecia
 *   2017-S2): in un grafico il buco resta un buco;
 * - la «media UE» è l'aggregato EU27_2020 di Eurostat (ponderato da loro),
 *   non una media calcolata qui.
 */

import { taxSharePercent } from "./europeFuelStats";
import { EU_AGGREGATE, EU_MEMBER_GEOS, type FuelType } from "./fetchers/eurostatEnergy";
import { localizedCountryName } from "./countryNames";

export type { FuelType };

/** Una riga della tabella, prezzo già numerico (€/kWh). */
export interface HouseholdEnergyRow {
  geo: string;
  fuelType: FuelType;
  taxIncluded: boolean;
  price: number;
  /** "AAAA-S1" / "AAAA-S2". */
  period: string;
}

export const ITALY_GEO = "IT";

/** Quota di imposte nel prezzo, in percentuale: (1 − senza/con) × 100. */
export function energyTaxShare(withTax: number | null, withoutTax: number | null): number | null {
  return taxSharePercent(withTax, withoutTax);
}

/** Scostamento percentuale di un prezzo dalla media UE; `null` se manca uno dei due. */
export function deltaVsEuPct(value: number | null, euValue: number | null): number | null {
  if (value === null || euValue === null || euValue <= 0) return null;
  return (value / euValue - 1) * 100;
}

export interface EnergyCountryRow {
  geo: string;
  /** Nome italiano. */
  name: string;
  withTax: number | null;
  withoutTax: number | null;
  taxShare: number | null;
  /** % rispetto alla media UE27, sui prezzi con tasse. */
  deltaVsEu: number | null;
}

export interface EnergyFuelSummary {
  fuelType: FuelType;
  /** Il semestre più recente presente per questo combustibile ("2026-S1"), o `null`. */
  period: string | null;
  /** I 27 Stati, dal più caro al più economico (con tasse); senza dato in fondo. */
  countries: EnergyCountryRow[];
  eu: { withTax: number | null; withoutTax: number | null; taxShare: number | null };
  italy: EnergyCountryRow | null;
  /** Posizione dell'Italia (1 = la più cara) fra i Paesi che HANNO il dato. */
  italyRank: { position: number; total: number } | null;
  /** Paesi senza dato con tasse nel semestre (nomi italiani, ordinati). */
  missing: string[];
}

/**
 * Per ogni combustibile, la fotografia dell'ultimo semestre. Le righe di
 * un semestre più vecchio dell'ultimo (per quel combustibile) si ignorano:
 * un Paese che manca nell'ultimo semestre resta senza dato, non prende il
 * valore del semestre prima.
 */
export function summarizeHouseholdEnergy(
  rows: readonly HouseholdEnergyRow[],
  fuelType: FuelType,
): EnergyFuelSummary {
  const ofFuel = rows.filter((r) => r.fuelType === fuelType);
  const period = ofFuel.map((r) => r.period).sort().at(-1) ?? null;
  const latest = ofFuel.filter((r) => r.period === period);

  const priceOf = (geo: string, taxIncluded: boolean): number | null =>
    latest.find((r) => r.geo === geo && r.taxIncluded === taxIncluded)?.price ?? null;

  const euWith = priceOf(EU_AGGREGATE, true);
  const euWithout = priceOf(EU_AGGREGATE, false);

  const countries: EnergyCountryRow[] = Object.entries(EU_MEMBER_GEOS).map(([geo, english]) => {
    const withTax = priceOf(geo, true);
    const withoutTax = priceOf(geo, false);
    return {
      geo,
      name: localizedCountryName(english),
      withTax,
      withoutTax,
      taxShare: energyTaxShare(withTax, withoutTax),
      deltaVsEu: deltaVsEuPct(withTax, euWith),
    };
  });
  countries.sort(compareByPriceDesc);

  const priced = countries.filter((c) => c.withTax !== null);
  const italyIndex = priced.findIndex((c) => c.geo === ITALY_GEO);

  return {
    fuelType,
    period,
    countries,
    eu: { withTax: euWith, withoutTax: euWithout, taxShare: energyTaxShare(euWith, euWithout) },
    italy: countries.find((c) => c.geo === ITALY_GEO) ?? null,
    italyRank: italyIndex === -1 ? null : { position: italyIndex + 1, total: priced.length },
    missing: countries
      .filter((c) => c.withTax === null)
      .map((c) => c.name)
      .sort((a, b) => a.localeCompare(b, "it")),
  };
}

/** Prezzo con tasse decrescente; i senza-dato in fondo, poi per nome. */
function compareByPriceDesc(a: EnergyCountryRow, b: EnergyCountryRow): number {
  if (a.withTax !== null && b.withTax !== null && a.withTax !== b.withTax) {
    return b.withTax - a.withTax;
  }
  if (a.withTax === null && b.withTax !== null) return 1;
  if (a.withTax !== null && b.withTax === null) return -1;
  return a.name.localeCompare(b.name, "it");
}

/** "8ª più cara su 27"; la prima è "la più cara su 27". */
export function formatRank(rank: { position: number; total: number }): string {
  return rank.position === 1
    ? `la più cara su ${rank.total}`
    : `${rank.position}ª più cara su ${rank.total}`;
}

// ─── Grafico ────────────────────────────────────────────────────────────

/** Un punto del grafico: un semestre, con Italia e media UE (con tasse). */
export interface EnergyChartPoint {
  period: string;
  italy: number | null;
  eu: number | null;
}

/**
 * Serie storica dei soli geo Italia ed EU27_2020, con tasse, per un
 * combustibile. Un semestre in cui manca una delle due serie ha `null`
 * per quella (la linea si interrompe, niente interpolazione).
 */
export function buildEnergyChart(
  rows: readonly HouseholdEnergyRow[],
  fuelType: FuelType,
): EnergyChartPoint[] {
  const byPeriod = new Map<string, EnergyChartPoint>();
  for (const r of rows) {
    if (r.fuelType !== fuelType || !r.taxIncluded) continue;
    if (r.geo !== ITALY_GEO && r.geo !== EU_AGGREGATE) continue;
    const point = byPeriod.get(r.period) ?? { period: r.period, italy: null, eu: null };
    if (r.geo === ITALY_GEO) point.italy = r.price;
    else point.eu = r.price;
    byPeriod.set(r.period, point);
  }
  return [...byPeriod.values()].sort((a, b) => a.period.localeCompare(b.period));
}
