/**
 * GME — IGI (Italian Gas Index, «IG Index GME»): indice giornaliero del gas
 * al PSV in €/MWh, media delle negoziazioni 17:15–17:30 sul MGP-GAS. NON è
 * il «PSV day-ahead ICIS Heren» che usa ARERA: i livelli differiscono.
 *
 * Fonte: API JSON interna `GmeIGIndex/API/item/GetGasIGI` del sito
 * mercatoelettrico.org; sessione, token e avvertenza legale (uso personale,
 * ridistribuzione solo con consenso scritto: info@mercatoelettrico.org,
 * citare «Gestore dei Mercati Energetici S.p.A.») in gmeSession.ts.
 *
 * Verificato il 17/12/2026: `Dettaglio=G` dà un mese di righe
 * {data: AAAAMMGG, dataAggiornamento: AAAAMMGG, igi: €/MWh}, una per ogni
 * giorno di calendario (anche sabato e domenica, con il valore del prodotto
 * weekend ripetuto). Primo dato: 20/07/2023 (30,07). Un mese senza dati
 * (prima del luglio 2023, o il giorno 1 prima della pubblicazione) torna
 * `[]`. Il valore giornaliero è quello della fonte, salvato com'è. Le righe
 * vere di novembre 2026 stanno in `fixtures/gme-igi-2026-11.json`.
 */
import { GME_TIMEOUT_MS, gmeGetJson, isoToDate, openGmeSession, ymdToIso, type GmeModule } from "./gmeSession";

export const IGI_MODULE: GmeModule = {
  label: "indice IGI",
  path: "/DesktopModules/GmeIGIndex/API/item/GetGasIGI",
  moduleId: "13351",
  tabId: "2254",
};

/** Primo giorno con un IGI pubblicato. */
export const IGI_FIRST_DATE = "2023-07-20";

export type IgiPoint = {
  /** "AAAA-MM-GG". */
  date: string;
  /** Mezzanotte UTC di `date`. */
  recordedAt: Date;
  /** €/MWh, 2 decimali come la fonte. */
  price: number;
};

const MIN_PRICE = 0;
const MAX_PRICE = 2000; // il massimo storico del gas italiano è ~340 €/MWh (2022)

/**
 * Risposta di `GetGasIGI` per il mese `{year, month}` → punti. Pura. Una
 * data fuori dal mese chiesto è una risposta incoerente (errore).
 */
export function parseGmeIgi(json: unknown, month: { year: number; month: number }): IgiPoint[] {
  const where = `GME indice IGI ${month.year}-${String(month.month).padStart(2, "0")}`;
  if (!Array.isArray(json)) {
    throw new Error(`${where}: la risposta non è un array JSON (trovato ${json === null ? "null" : typeof json}): ${JSON.stringify(json)?.slice(0, 200)}`);
  }
  const prefix = `${month.year}-${String(month.month).padStart(2, "0")}-`;
  const seen = new Set<string>();
  const points: IgiPoint[] = [];
  json.forEach((row: unknown, i: number) => {
    if (typeof row !== "object" || row === null) throw new Error(`${where}: riga ${i} non è un oggetto`);
    const r = row as Record<string, unknown>;
    for (const f of ["data", "igi"]) {
      if (!(f in r)) throw new Error(`${where}: riga ${i} senza il campo "${f}" (campi: ${Object.keys(r).join(", ")})`);
    }
    const date = ymdToIso(`${where}, riga ${i}`, r.data);
    if (!date.startsWith(prefix)) throw new Error(`${where}: la riga ${i} è del ${date}, fuori dal mese chiesto`);
    if (typeof r.igi !== "number" || !Number.isFinite(r.igi) || r.igi <= MIN_PRICE || r.igi > MAX_PRICE) {
      throw new Error(`${where}: ${date}, valore non plausibile ${JSON.stringify(r.igi)} (atteso €/MWh fra 0 e ${MAX_PRICE})`);
    }
    if (seen.has(date)) throw new Error(`${where}: ${date} ripetuto`);
    seen.add(date);
    points.push({ date, recordedAt: isoToDate(date), price: Math.round(r.igi * 100) / 100 });
  });
  return points.sort((a, b) => a.date.localeCompare(b.date));
}

export type YearMonth = { year: number; month: number };

/**
 * Scarica i mesi dati con UNA sessione fresca (una chiamata per mese).
 * Può restituire meno punti dei mesi chiesti: i mesi senza dati sono vuoti
 * per la fonte, e decide chi chiama se è un problema.
 */
export async function fetchGmeIgi(months: readonly YearMonth[], timeoutMs = GME_TIMEOUT_MS): Promise<IgiPoint[]> {
  const session = await openGmeSession(timeoutMs);
  const points: IgiPoint[] = [];
  for (const m of months) {
    const json = await gmeGetJson(session, IGI_MODULE, { Anno: String(m.year), Mese: String(m.month), Dettaglio: "G" }, timeoutMs);
    points.push(...parseGmeIgi(json, m));
  }
  return points;
}

/** Mese corrente e precedente (le revisioni arrivano mese su mese). */
export function cronIgiMonths(now: Date): YearMonth[] {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  const prev = m === 1 ? { year: y - 1, month: 12 } : { year: y, month: m - 1 };
  return [prev, { year: y, month: m }];
}
