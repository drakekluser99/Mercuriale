/**
 * Eurostat — prezzi di luce e gas per le famiglie, semestrali.
 *
 * Due dataset della stessa famiglia, interrogati con l'API pubblica di
 * diffusione (JSON-stat 2.0, nessuna chiave):
 *
 *   - `nrg_pc_204`: elettricità, fascia «consumo medio» KWH2500-4999;
 *   - `nrg_pc_202`: gas, fascia «consumo medio» GJ20-199 (prezzo in €/kWh).
 *
 * Verificato il 17/12/2026: ultimo periodo 2026-S1 (aggiornamento del
 * 19/10/2026), Italia 0,3142 €/kWh e UE27 0,2832 €/kWh per l'elettricità
 * con tutte le tasse. Le risposte vere ridotte stanno in
 * `fixtures/eurostat-nrg-pc-20{4,2}-2026-s1.json` e sono usate dai test.
 *
 * Stesse due regole delle altre fonti (istatNic.ts, portwatch.ts):
 *
 * 1. Il parsing è separato dal download (`parseEurostatEnergy` è pura,
 *    niente rete): si prova sul file vero e su risposte finte.
 * 2. Nessun ripiego silenzioso. Dimensioni, unità, fascia o periodi
 *    diversi dall'atteso, un prezzo non numerico, un Paese che deve
 *    esserci e manca: si lancia un errore che dice COSA non torna, e non
 *    si salva niente.
 *
 * Cosa NON è un errore (verificato sul dataset intero, 17/12/2026):
 * la fonte non scrive le osservazioni che non ha, quindi un Paese può
 * mancare per certi semestri o del tutto. Per il gas Cipro e Malta non
 * compaiono nemmeno nell'elenco dei Paesi (niente rete del gas), la
 * Finlandia c'è ma senza nessun valore, la Polonia ha 16 semestri su 21 e
 * la Grecia 20. Sono lacune della fonte, non nostre: non si inventa niente.
 */

import { leggiTestoConTimeout } from "./conTimeout";

const DATA_URL = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data";

export type FuelType = "electricity" | "gas";

type FuelSpec = {
  dataset: string;
  /** Fascia di consumo (dimensione `nrg_cons`) che chiediamo e che ci aspettiamo. */
  consumption: string;
  /** Prodotto energetico (dimensione `siec`) atteso: controllo che il dataset sia quello giusto. */
  siec: string;
  /** Stati membri che per questo combustibile NON sono nell'elenco della fonte, e va bene così. */
  absentGeos: readonly string[];
  /** Nome per i messaggi d'errore. */
  label: string;
};

export const FUELS: Record<FuelType, FuelSpec> = {
  electricity: {
    dataset: "nrg_pc_204",
    consumption: "KWH2500-4999",
    siec: "E7000",
    absentGeos: [],
    label: "elettricità",
  },
  gas: {
    dataset: "nrg_pc_202",
    consumption: "GJ20-199",
    siec: "G3000",
    absentGeos: ["CY", "MT"],
    label: "gas",
  },
};

export const FUEL_TYPES = Object.keys(FUELS) as FuelType[];

/** Aggregato UE: non è uno Stato, ma è il termine di confronto della UI. */
export const EU_AGGREGATE = "EU27_2020";

/**
 * Codice Eurostat → nome inglese, lo stesso di `regions.name` e di
 * `COUNTRY_NAMES_IT` (src/lib/countryNames.ts, che copre tutti e 27): da
 * lì si ottiene il nome italiano per la UI. L'unica sigla non ISO è `EL`
 * (Grecia). Tutto ciò che la fonte manda fuori da questo elenco (zona
 * euro, Regno Unito, Balcani, Turchia…) viene scartato di proposito.
 */
export const EU_MEMBER_GEOS: Record<string, string> = {
  AT: "Austria",
  BE: "Belgium",
  BG: "Bulgaria",
  HR: "Croatia",
  CY: "Cyprus",
  CZ: "Czechia",
  DK: "Denmark",
  EE: "Estonia",
  FI: "Finland",
  FR: "France",
  DE: "Germany",
  EL: "Greece",
  HU: "Hungary",
  IE: "Ireland",
  IT: "Italy",
  LV: "Latvia",
  LT: "Lithuania",
  LU: "Luxembourg",
  MT: "Malta",
  NL: "Netherlands",
  PL: "Poland",
  PT: "Portugal",
  RO: "Romania",
  SK: "Slovakia",
  SI: "Slovenia",
  ES: "Spain",
  SE: "Sweden",
};

const TAX_INCLUDED = "I_TAX";
const TAX_EXCLUDED = "X_TAX";

export type HouseholdEnergyPoint = {
  /** Codice Eurostat (`IT`, `EL`, `EU27_2020`). */
  geo: string;
  fuelType: FuelType;
  /** true = tutte le tasse e gli oneri inclusi, false = tasse escluse. */
  taxIncluded: boolean;
  /** €/kWh, come pubblicato (4 decimali). */
  price: number;
  /** "AAAA-S1" / "AAAA-S2". */
  period: string;
};

const PERIOD = /^(\d{4})-S([12])$/;

// Un prezzo di casa per kWh fuori da (0, 5] €/kWh non è un prezzo ma un
// errore di unità (es. €/GJ o centesimi): meglio fermarsi che salvarlo.
const MAX_PRICE = 5;

/** "2026-S2" → 1 luglio 2026 a mezzanotte UTC; "2026-S1" → 1 gennaio. */
export function periodToDate(period: string): Date {
  const m = PERIOD.exec(period);
  if (!m) throw new Error(`Eurostat energia: periodo non valido "${period}" (atteso "AAAA-S1" o "AAAA-S2")`);
  return new Date(Date.UTC(Number(m[1]), m[2] === "1" ? 0 : 6, 1));
}

/** Il periodo del semestre che contiene `d`. */
export function periodOf(d: Date): string {
  return `${d.getUTCFullYear()}-S${d.getUTCMonth() < 6 ? 1 : 2}`;
}

/**
 * URL di un dataset: entrambe le versioni del prezzo (con e senza tasse)
 * in UNA richiesta, dal semestre `sinceTimePeriod` in poi (parametro della
 * fonte, verificato il 17/12: restituisce da quel periodo all'ultimo).
 * Tutti i Paesi, filtrati dopo dal parser.
 */
export function buildEurostatUrl(fuel: FuelType, sinceTimePeriod: string): string {
  if (!PERIOD.test(sinceTimePeriod)) {
    throw new Error(`Eurostat energia: sinceTimePeriod deve essere "AAAA-S1" o "AAAA-S2", ricevuto "${sinceTimePeriod}"`);
  }
  const spec = FUELS[fuel];
  const q = new URLSearchParams();
  q.set("format", "JSON");
  q.set("lang", "EN");
  q.set("currency", "EUR");
  q.set("unit", "KWH");
  q.append("tax", TAX_INCLUDED);
  q.append("tax", TAX_EXCLUDED);
  q.set("nrg_cons", spec.consumption);
  q.set("sinceTimePeriod", sinceTimePeriod);
  return `${DATA_URL}/${spec.dataset}?${q.toString()}`;
}

// ---- parsing JSON-stat 2.0 ------------------------------------------------

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/** Le categorie di una dimensione: nome → posizione. Errore se la forma non è quella attesa. */
function categoryIndex(where: string, dims: Json, id: string): Record<string, number> {
  const dim = dims[id];
  const index = isObject(dim) && isObject(dim.category) ? dim.category.index : undefined;
  if (!isObject(index)) throw new Error(`${where}: la dimensione "${id}" non ha category.index come oggetto`);
  for (const [name, pos] of Object.entries(index)) {
    if (!Number.isInteger(pos) || (pos as number) < 0) {
      throw new Error(`${where}: dimensione "${id}", categoria "${name}" con posizione non valida: ${JSON.stringify(pos)}`);
    }
  }
  return index as Record<string, number>;
}

/**
 * Legge una risposta JSON-stat 2.0 di Eurostat e restituisce i punti
 * (Paese, tasse, semestre) del combustibile `fuel`, solo per i 27 Stati
 * membri e l'aggregato UE27. Pura: niente rete, niente database.
 *
 * Come si legge: `value` è una mappa «indice piatto → numero». L'indice
 * piatto si calcola dalle posizioni nelle dimensioni, nell'ordine di `id`
 * e con i passi di `size` (l'ultima dimensione varia più in fretta). Le
 * osservazioni mancanti NON sono in `value`: non sono errori, sono assenze
 * della fonte (vedi la nota in testa al file).
 */
export function parseEurostatEnergy(json: unknown, fuel: FuelType): HouseholdEnergyPoint[] {
  const spec = FUELS[fuel];
  const where = `Eurostat ${spec.dataset} (${spec.label})`;

  if (!isObject(json)) throw new Error(`${where}: la risposta non è un oggetto JSON`);
  if (json.version !== "2.0" || json.class !== "dataset") {
    throw new Error(
      `${where}: non è un dataset JSON-stat 2.0 (version=${JSON.stringify(json.version)}, class=${JSON.stringify(json.class)})` +
        (json.error ? ` — ${JSON.stringify(json.error).slice(0, 200)}` : "")
    );
  }

  const ids = json.id;
  const size = json.size;
  const dims = json.dimension;
  if (!Array.isArray(ids) || !ids.every((x) => typeof x === "string")) throw new Error(`${where}: manca l'elenco "id" delle dimensioni`);
  if (!Array.isArray(size) || size.length !== ids.length || !size.every((n) => Number.isInteger(n) && n >= 0)) {
    throw new Error(`${where}: "size" non corrisponde alle dimensioni "id"`);
  }
  if (!isObject(dims)) throw new Error(`${where}: manca "dimension"`);
  const values = json.value;
  if (!isObject(values)) throw new Error(`${where}: "value" non è una mappa indice → numero`);

  // Per ogni dimensione: posizione → nome. Lo stesso nome due volte o due
  // nomi nella stessa posizione sarebbero una risposta incoerente.
  const names: Record<string, string[]> = {};
  const positions: Record<string, Record<string, number>> = {};
  ids.forEach((id: string, i: number) => {
    const index = categoryIndex(where, dims, id);
    const byPos: string[] = [];
    for (const [name, pos] of Object.entries(index)) {
      if (byPos[pos] !== undefined) throw new Error(`${where}: dimensione "${id}", la posizione ${pos} è assegnata a due categorie`);
      byPos[pos] = name;
    }
    if (Object.keys(index).length !== size[i]) {
      throw new Error(`${where}: dimensione "${id}" ha ${Object.keys(index).length} categorie ma size dice ${size[i]}`);
    }
    names[id] = byPos;
    positions[id] = index;
  });

  for (const need of ["geo", "time", "tax"]) {
    if (!ids.includes(need)) throw new Error(`${where}: manca la dimensione "${need}" (trovate: ${ids.join(", ")})`);
  }

  // Le dimensioni che dovrebbero avere UNA sola categoria, e quale: prodotto,
  // fascia, unità e valuta. Se la fonte cambiasse fascia o unità, un prezzo
  // in un'altra scala finirebbe in tabella come se fosse lo stesso.
  const expected: Record<string, string> = { siec: spec.siec, nrg_cons: spec.consumption, unit: "KWH", currency: "EUR", freq: "S" };
  for (const [id, want] of Object.entries(expected)) {
    if (!ids.includes(id)) throw new Error(`${where}: manca la dimensione "${id}" (trovate: ${ids.join(", ")})`);
    const got = names[id];
    if (got.length !== 1 || got[0] !== want) {
      throw new Error(`${where}: dimensione "${id}" attesa "${want}", trovata ${JSON.stringify(got)}`);
    }
  }
  const unknownDims = ids.filter((id: string) => !(id in expected) && !["geo", "time", "tax"].includes(id));
  for (const id of unknownDims) {
    if (names[id].length !== 1) throw new Error(`${where}: dimensione inattesa "${id}" con ${names[id].length} categorie`);
  }

  for (const t of names.tax) {
    if (t !== TAX_INCLUDED && t !== TAX_EXCLUDED) throw new Error(`${where}: categoria "tax" sconosciuta: "${t}"`);
  }
  for (const p of names.time) {
    if (!PERIOD.test(p)) throw new Error(`${where}: periodo non "AAAA-SN": ${JSON.stringify(p)}`);
  }

  // I Paesi che devono esserci: i 27 meno quelli senza questo combustibile,
  // più l'aggregato. Un Paese sparito dall'elenco è un cambio nella fonte.
  const geoPresent = new Set(names.geo);
  const missingGeos = [...Object.keys(EU_MEMBER_GEOS), EU_AGGREGATE].filter(
    (g) => !geoPresent.has(g) && !spec.absentGeos.includes(g)
  );
  if (missingGeos.length > 0) {
    throw new Error(`${where}: Paesi assenti dall'elenco della fonte: ${missingGeos.join(", ")}`);
  }

  // Passo di ogni dimensione nell'indice piatto.
  const strides: number[] = new Array(ids.length);
  let acc = 1;
  for (let i = ids.length - 1; i >= 0; i--) {
    strides[i] = acc;
    acc *= size[i];
  }
  const total = acc;

  const points: HouseholdEnergyPoint[] = [];
  for (const [key, raw] of Object.entries(values)) {
    if (!/^\d+$/.test(key) || Number(key) >= total) {
      throw new Error(`${where}: indice di "value" fuori dalla griglia: ${JSON.stringify(key)} (celle: ${total})`);
    }
    // Indice piatto → nome della categoria in ciascuna dimensione.
    const flat = Number(key);
    const at = (id: string): string => {
      const i = ids.indexOf(id);
      return names[id][Math.floor(flat / strides[i]) % size[i]];
    };
    // Il perimetro si decide PRIMA di guardare il valore: la fonte ha anche
    // zeri e valori stimati per Paesi che non ci interessano (es. Albania
    // gas 2021-2022, prezzo 0), e non devono fermare il run. Un valore
    // sbagliato per un Paese UE invece sì.
    const geo = at("geo");
    if (geo !== EU_AGGREGATE && !(geo in EU_MEMBER_GEOS)) continue;

    // `null` = osservazione dichiarata mancante, equivale all'assenza.
    if (raw === null) continue;
    if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0 || raw > MAX_PRICE) {
      throw new Error(`${where}: ${geo} ${at("time")}, valore non plausibile: ${JSON.stringify(raw)} (atteso un prezzo in €/kWh fra 0 e ${MAX_PRICE})`);
    }

    points.push({
      geo,
      fuelType: fuel,
      taxIncluded: at("tax") === TAX_INCLUDED,
      price: raw,
      period: at("time"),
    });
  }

  if (points.length === 0) throw new Error(`${where}: la risposta non contiene nessun prezzo per i Paesi UE`);

  const geoOrder = [EU_AGGREGATE, ...Object.keys(EU_MEMBER_GEOS).sort()];
  points.sort(
    (a, b) =>
      geoOrder.indexOf(a.geo) - geoOrder.indexOf(b.geo) ||
      Number(b.taxIncluded) - Number(a.taxIncluded) ||
      a.period.localeCompare(b.period)
  );
  return points;
}

/**
 * Regola di chi chiama (non del parser): per ogni combustibile devono
 * esserci prezzi, con e senza tasse, almeno per l'Italia e per l'aggregato
 * UE27, che sono il cuore della pagina. Se mancano, la risposta è
 * incompleta o la fonte è cambiata: errore, non «mezza fonte aggiornata».
 */
export function assertCoverage(points: readonly HouseholdEnergyPoint[], fuel: FuelType): void {
  const missing: string[] = [];
  for (const geo of ["IT", EU_AGGREGATE]) {
    for (const taxIncluded of [true, false]) {
      if (!points.some((p) => p.fuelType === fuel && p.geo === geo && p.taxIncluded === taxIncluded)) {
        missing.push(`${geo} ${taxIncluded ? "con" : "senza"} tasse`);
      }
    }
  }
  if (missing.length > 0) {
    throw new Error(`Eurostat ${FUELS[fuel].dataset} (${FUELS[fuel].label}): nessun prezzo per ${missing.join(", ")}`);
  }
}

// Sotto i 30 s di `maxDuration` della rotta cron. Le due richieste partono
// insieme, quindi il caso peggiore è un solo timeout (non la somma); in
// pratica rispondono in circa un secondo (24-30 KB per lo storico intero).
const TIMEOUT_MS = 20_000;

async function fetchOne(fuel: FuelType, since: string, timeoutMs: number): Promise<HouseholdEnergyPoint[]> {
  const spec = FUELS[fuel];
  let res: Response;
  try {
    res = await fetch(buildEurostatUrl(fuel, since), {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    // Stessa traduzione di eiaUs.ts: il timeout diventa un messaggio in
    // italiano che finisce in `fetch_runs.error_text`, non un DOMException
    // inglese. Gli altri errori di rete risalgono come sono.
    if (
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError")
    ) {
      throw new Error(
        `Eurostat ${spec.dataset}: nessuna risposta entro ${timeoutMs / 1000} secondi`
      );
    }
    throw err;
  }
  const text = await leggiTestoConTimeout(res, {
    fonte: `Eurostat ${spec.dataset}`,
    ms: timeoutMs,
  });
  if (!res.ok) throw new Error(`Eurostat ${spec.dataset}: HTTP ${res.status} — ${text.slice(0, 200)}`);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Eurostat ${spec.dataset}: la risposta non è JSON — inizia con: ${JSON.stringify(text.slice(0, 200))}`);
  }
  const points = parseEurostatEnergy(json, fuel);
  assertCoverage(points, fuel);
  return points;
}

/**
 * Scarica e legge elettricità e gas dal semestre `since` ("AAAA-SN") in
 * poi. Se UNA delle due richieste fallisce, fallisce tutto: meglio un run
 * rosso che riprova domani, che una fonte aggiornata a metà.
 */
export async function fetchEurostatEnergy(since: string, timeoutMs = TIMEOUT_MS): Promise<HouseholdEnergyPoint[]> {
  const results = await Promise.all(FUEL_TYPES.map((fuel) => fetchOne(fuel, since, timeoutMs)));
  return results.flat();
}

/**
 * Il semestre da cui il cron chiede i dati: lo stesso semestre di 3 anni
 * prima. Copre il semestre appena pubblicato e le revisioni dei precedenti
 * (finiscono in `data_corrections`) con una risposta di pochi KB.
 * `now` è un parametro per poterla provare con una data fissa.
 */
export function cronSincePeriod(now: Date): string {
  return `${now.getUTCFullYear() - 3}-S${now.getUTCMonth() < 6 ? 1 : 2}`;
}
