/**
 * Fetcher per l'EIA (U.S. Energy Information Administration) API v2.
 * Route: petroleum/pri/gnd (Gasoline aNd Diesel retail prices).
 * Docs generali: https://www.eia.gov/opendata/documentation.php
 *
 * NOTA PER CHI CONTRIBUISCE: i codici dei "facet" qui sotto (product,
 * duoarea) sono presi dalla documentazione EIA e da serie storiche note
 * (es. EMM_EPMRU_PTE_NUS_DPG per la benzina regular USA), ma non sono
 * stati ancora confermati con una vera chiamata API (serve una API key
 * personale, registrabile gratis su https://www.eia.gov/opendata/register.php).
 * Esegui `npm run inspect:eia` con la tua key per confermare/correggere.
 */

import { SITE_URL } from "../site";
import { leggiJsonConTimeout, leggiTestoConTimeout } from "./conTimeout";

const EIA_BASE_URL = "https://api.eia.gov/v2/petroleum/pri/gnd/data/";

// Codici prodotto EIA: EPMR = Gasoline Regular All Formulations,
// EPD2D = No 2 Diesel Low Sulfur (il diesel standard per autotrazione).
// NUS = "U.S." (media nazionale) come area (duoarea).
const PRODUCT_CODES = { petrol: "EPMR", diesel: "EPD2D" } as const;
const US_NATIONAL_AREA = "NUS";

interface EiaApiRow {
  period: string; // formato data, es. "2026-08-18"
  duoarea: string;
  product: string;
  "product-name": string;
  value: string; // l'API restituisce i numeri come stringa
  units: string; // es. "$/GAL" atteso
}

interface EiaApiResponse {
  response: {
    data: EiaApiRow[];
  };
}

export interface UsFuelPricePoint {
  fuelType: "petrol" | "diesel";
  pricePerLiter: number;
  currency: "USD";
  date: string; // YYYY-MM-DD
}

const GALLONS_TO_LITERS = 3.785411784; // conversione esatta, non un'approssimazione

// L'API EIA può rispondere con parecchi secondi di ritardo: misurato il
// 17 dic 2026, TTFB di 25,8 s per una risposta di 3,6 KB (dati della
// settimana 14/12). Senza un tetto esplicito la funzione serverless viene
// uccisa dalla piattaforma prima di poter registrare l'esito (vedi
// `maxDuration` nella route): il run resta "interrotto" e non dice perché.
// Con il timeout il run fallisce in modo pulito con un messaggio leggibile
// e il cron del giorno dopo riprova.
const TIMEOUT_MS = 45000;

// Il sito si presenta con nome e indirizzo: chi gestisce l'API sa chi chiama e
// dove scrivere, e i filtri che fermano le richieste anonime hanno un appiglio.
const USER_AGENT = `Mercuriale/1.0 (+${SITE_URL})`;

async function fetchEia(url: string): Promise<Response> {
  try {
    return await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    // AbortSignal.timeout lancia un TimeoutError (DOMException) o, in
    // alcune versioni di Node, un AbortError: entrambi diventano lo stesso
    // messaggio, che finisce in `fetch_runs.error_text`.
    if (
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError")
    ) {
      throw new Error(
        `EIA API: nessuna risposta entro ${TIMEOUT_MS / 1000} secondi`
      );
    }
    throw err;
  }
}

/**
 * L'EIA risponde 403 sia per una chiave mancante sia per una sbagliata, e
 * il motivo sta solo nel corpo (`error.code`, es. API_KEY_INVALID). Nel
 * messaggio, che finisce in /stato-dati ed è pubblico, va soltanto quel codice.
 *
 * Il 22 dic 2026 il 403 è arrivato SENZA codice: segno che a rispondere non è
 * il controllo della chiave ma forse un filtro che sta prima. In quel caso il
 * messaggio dice il tipo di risposta, e nei log (privati) va chi l'ha mandata
 * e come comincia, con la chiave tolta.
 */
async function messaggioErroreEia(res: Response, apiKey: string): Promise<string> {
  const base = `EIA API ha risposto HTTP ${res.status}`;
  let corpo: string;
  try {
    corpo = await leggiTestoConTimeout(res, { fonte: "EIA API", ms: TIMEOUT_MS });
  } catch {
    return base;
  }

  const code = codiceErroreEia(corpo);
  if (code) return `${base} (${code})`;

  const tipo = res.headers.get("content-type")?.split(";")[0].trim() ?? "";
  console.error("EIA: errore senza codice", {
    status: res.status,
    tipo,
    server: res.headers.get("server"),
    via: res.headers.get("via"),
    inizioCorpo: togliChiave(corpo, apiKey).slice(0, 500),
  });
  return /^[a-z]+\/[a-z0-9.+-]{1,40}$/i.test(tipo)
    ? `${base} (senza codice, risposta ${tipo})`
    : `${base} (senza codice)`;
}

function codiceErroreEia(corpo: string): string | null {
  try {
    const code = (JSON.parse(corpo) as { error?: { code?: unknown } } | null)?.error?.code;
    return typeof code === "string" && /^[A-Z_]{1,40}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}

/** Toglie la chiave da un testo, anche nella forma codificata per gli URL. */
function togliChiave(testo: string, apiKey: string): string {
  return testo
    .replaceAll(apiKey, "[chiave]")
    .replaceAll(encodeURIComponent(apiKey), "[chiave]");
}

export async function fetchUsFuelPrices(
  apiKey: string
): Promise<UsFuelPricePoint[]> {
  const url = new URL(EIA_BASE_URL);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("frequency", "weekly");
  url.searchParams.append("data[0]", "value");
  url.searchParams.append("facets[product][]", PRODUCT_CODES.petrol);
  url.searchParams.append("facets[product][]", PRODUCT_CODES.diesel);
  url.searchParams.append("facets[duoarea][]", US_NATIONAL_AREA);
  url.searchParams.append("sort[0][column]", "period");
  url.searchParams.append("sort[0][direction]", "desc");
  url.searchParams.set("length", "10"); // ultime righe, ne basta 1 per prodotto ma teniamo margine

  const res = await fetchEia(url.toString());
  if (!res.ok) {
    throw new Error(await messaggioErroreEia(res, apiKey));
  }

  const json = await leggiJsonConTimeout<EiaApiResponse>(res, {
    fonte: "EIA API",
    ms: TIMEOUT_MS,
  });
  const rows = json.response?.data ?? [];

  if (rows.length === 0) {
    throw new Error(
      "Nessun dato restituito dall'API EIA. Verifica i codici product/duoarea con scripts/inspect-eia.ts."
    );
  }

  // Verifica difensiva sull'unità di misura: se l'API non restituisce
  // dollari per gallone come previsto, meglio fallire rumorosamente che
  // salvare un prezzo convertito in modo sbagliato senza accorgersene.
  const unexpectedUnit = rows.find((r) => !r.units?.includes("GAL"));
  if (unexpectedUnit) {
    throw new Error(
      `Unità di misura inattesa dall'API EIA: "${unexpectedUnit.units}". Atteso qualcosa con "GAL". Verifica con scripts/inspect-eia.ts prima di continuare.`
    );
  }

  const latestByProduct = new Map<string, EiaApiRow>();
  for (const row of rows) {
    // Le righe sono ordinate per data decrescente: la prima che vediamo
    // per ogni prodotto è la più recente.
    if (!latestByProduct.has(row.product)) {
      latestByProduct.set(row.product, row);
    }
  }

  const results: UsFuelPricePoint[] = [];
  const petrolRow = latestByProduct.get(PRODUCT_CODES.petrol);
  const dieselRow = latestByProduct.get(PRODUCT_CODES.diesel);

  if (petrolRow) {
    results.push({
      fuelType: "petrol",
      pricePerLiter: parseFloat(petrolRow.value) / GALLONS_TO_LITERS,
      currency: "USD",
      date: petrolRow.period,
    });
  }
  if (dieselRow) {
    results.push({
      fuelType: "diesel",
      pricePerLiter: parseFloat(dieselRow.value) / GALLONS_TO_LITERS,
      currency: "USD",
      date: dieselRow.period,
    });
  }

  return results;
}

/**
 * Recupera lo STORICO settimanale completo, non solo l'ultima settimana.
 *
 * L'unica differenza rispetto a `fetchUsFuelPrices` è che qui non si tiene
 * la prima riga per prodotto: si tengono tutte. La serie dell'EIA parte dal
 * 1994 per la benzina e dal 1995 per il diesel, quindi sono circa 1.600
 * settimane per prodotto — sotto il tetto di 5.000 righe per chiamata
 * dell'API v2, e questo è il motivo per cui non serve paginare.
 *
 * L'ordinamento passa da `desc` ad `asc`: quando si legge uno storico si
 * vuole scoprire subito da quando parte, non dove arriva.
 */
export async function fetchUsFuelHistory(
  apiKey: string,
  options: { fromDate?: string } = {}
): Promise<UsFuelPricePoint[]> {
  const url = new URL(EIA_BASE_URL);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("frequency", "weekly");
  url.searchParams.append("data[0]", "value");
  url.searchParams.append("facets[product][]", PRODUCT_CODES.petrol);
  url.searchParams.append("facets[product][]", PRODUCT_CODES.diesel);
  url.searchParams.append("facets[duoarea][]", US_NATIONAL_AREA);
  url.searchParams.append("sort[0][column]", "period");
  url.searchParams.append("sort[0][direction]", "asc");
  url.searchParams.set("length", "5000"); // massimo consentito dall'API v2
  if (options.fromDate) url.searchParams.set("start", options.fromDate);

  const res = await fetchEia(url.toString());
  if (!res.ok) {
    throw new Error(await messaggioErroreEia(res, apiKey));
  }

  const json = await leggiJsonConTimeout<EiaApiResponse>(res, {
    fonte: "EIA API",
    ms: TIMEOUT_MS,
  });
  const rows = json.response?.data ?? [];

  if (rows.length === 0) {
    throw new Error(
      "Nessun dato storico restituito dall'API EIA. Verifica i codici product/duoarea con scripts/inspect-eia.ts."
    );
  }

  // Stessa verifica difensiva sull'unità di `fetchUsFuelPrices`: meglio
  // fallire rumorosamente che riempire il database di 3.000 righe
  // convertite con il fattore sbagliato.
  const unexpectedUnit = rows.find((r) => !r.units?.includes("GAL"));
  if (unexpectedUnit) {
    throw new Error(
      `Unità di misura inattesa dall'API EIA: "${unexpectedUnit.units}". Atteso qualcosa con "GAL".`
    );
  }

  const fuelTypeByProduct: Record<string, "petrol" | "diesel"> = {
    [PRODUCT_CODES.petrol]: "petrol",
    [PRODUCT_CODES.diesel]: "diesel",
  };

  const results: UsFuelPricePoint[] = [];
  for (const row of rows) {
    const fuelType = fuelTypeByProduct[row.product];
    const value = parseFloat(row.value);
    // L'EIA lascia buchi nella serie (festività, settimane non rilevate):
    // arrivano come stringa vuota o null. Si scartano.
    if (!fuelType || !Number.isFinite(value)) continue;
    results.push({
      fuelType,
      pricePerLiter: value / GALLONS_TO_LITERS,
      currency: "USD",
      date: row.period,
    });
  }

  return results;
}
