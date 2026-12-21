import { chiaveNome } from "@/lib/chiaveNome.mjs";
import { FUEL_METRICS, type ComuneFuel, type FuelMetric } from "@/lib/comuni";
import { normalizeFuelType, type MimitFiles } from "./mimit";

/**
 * Prezzi MIMIT aggregati per COMUNE, per la mappa 3D di /italia (dic 2026).
 *
 * Non passa dal database: serve solo il giorno corrente, e salvare ~10.000
 * righe al giorno per sempre costerebbe più di quello che dice. Come per le
 * province, la riga per singolo distributore non esce da qui.
 *
 * Il MIMIT scrive il nome del comune, non il codice ISTAT, e a volte usa
 * ancora nomi di comuni che nel frattempo si sono fusi ("ROSSANO"). Il
 * registro (src/data/comuni.json, generato da scripts/build-comuni-geo.mjs)
 * porta entrambi al codice di oggi. Quello che non si riconosce si conta e
 * si scarta: mai assegnato "al più simile".
 */

export interface ComuniRegistry {
  /** [codice ISTAT, nome, sigla provincia] */
  comuni: readonly (readonly string[])[];
  /** "NOME NORMALIZZATO|SIGLA" → codice ISTAT */
  alias: Readonly<Record<string, string>>;
}

export interface ComuniAggregate {
  comuni: ComuneFuel[];
  diagnostics: {
    stations: number;
    /** Nomi "COMUNE|SIGLA" senza corrispondenza nel registro. */
    unknownComuni: Set<string>;
    /** Righe prezzo di impianti non assegnati a nessun comune. */
    orphanPriceRows: number;
    totalPriceRows: number;
  };
}

function metricFor(fuel: "petrol" | "diesel", isSelf: boolean): FuelMetric {
  if (fuel === "petrol") return isSelf ? "petrolSelf" : "petrolServed";
  return isSelf ? "dieselSelf" : "dieselServed";
}

export function aggregateComuni(
  { anagraficaRows, prezziRows }: Pick<MimitFiles, "anagraficaRows" | "prezziRows">,
  registry: ComuniRegistry,
): ComuniAggregate {
  const byCode = new Map(registry.comuni.map(([code, name, prov]) => [code, { name, prov }]));
  const codeByKey = new Map<string, string>(Object.entries(registry.alias));
  for (const [code, name, prov] of registry.comuni) {
    // I nomi bilingui ("Bolzano/Bozen") valgono per intero e per ogni metà.
    for (const variant of [name, ...name.split("/")]) {
      codeByKey.set(`${chiaveNome(variant)}|${prov}`, code);
    }
  }

  const stationComune = new Map<string, string>();
  const unknownComuni = new Set<string>();
  for (const row of anagraficaRows) {
    // Dal fondo della riga, per lo stesso motivo spiegato in mimit.ts.
    const id = row[0]?.trim();
    const name = row[row.length - 4]?.trim();
    const prov = row[row.length - 3]?.trim();
    if (!id || !name || !prov) continue;
    const code = codeByKey.get(`${chiaveNome(name)}|${prov}`);
    if (code) stationComune.set(id, code);
    else unknownComuni.add(`${name}|${prov}`);
  }

  type Bucket = { sum: number; n: number; min: number; max: number };
  const buckets = new Map<string, Partial<Record<FuelMetric, Bucket>>>();
  let orphanPriceRows = 0;
  for (const row of prezziRows) {
    const code = stationComune.get(row[0]?.trim() ?? "");
    if (!code) {
      orphanPriceRows++;
      continue;
    }
    const fuel = normalizeFuelType(row[1] ?? "");
    const price = parseFloat(row[2] ?? "");
    if (!fuel || !Number.isFinite(price) || price <= 0) continue;

    const metric = metricFor(fuel, row[3]?.trim() === "1");
    const comune = buckets.get(code) ?? {};
    const b = comune[metric];
    comune[metric] = b
      ? { sum: b.sum + price, n: b.n + 1, min: Math.min(b.min, price), max: Math.max(b.max, price) }
      : { sum: price, n: 1, min: price, max: price };
    buckets.set(code, comune);
  }

  const comuni = Array.from(buckets, ([code, b]): ComuneFuel => {
    const { name, prov } = byCode.get(code)!;
    const prices = {} as ComuneFuel["prices"];
    for (const m of FUEL_METRICS) {
      const x = b[m];
      prices[m] = x ? { avg: x.sum / x.n, stations: x.n, min: x.min, max: x.max } : null;
    }
    return { code, name, provinceCode: prov, prices };
  }).sort((a, b) => a.code.localeCompare(b.code));

  return {
    comuni,
    diagnostics: {
      stations: stationComune.size,
      unknownComuni,
      orphanPriceRows,
      totalPriceRows: prezziRows.length,
    },
  };
}
