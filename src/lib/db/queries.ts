import { eq, desc, gte, and, inArray, sql } from "drizzle-orm";
import { db } from "./client";
import {
  commodities,
  priceHistory,
  regions,
  retailFuelPrices,
  weeklyNarratives,
  provinces,
  retailFuelPricesIt,
  fetchRuns,
  dataCorrections,
  euWeightedAverages,
  swissFuelPrices,
  chokepointTransits,
  consumerPriceIndex,
  householdEnergyPrices,
  wholesalePrices,
} from "./schema";
import type { SwissFuelRow } from "@/lib/swissFuel";
import type { EuWeightedAverageRow } from "@/lib/euWeightedAverage";
import type { ChokepointRow } from "@/lib/chokepointStatus";
import type { NicRow } from "@/lib/inflation";
import type { WholesaleMarket, WholesalePoint } from "@/lib/wholesaleStats";
import type { HouseholdEnergyRow, FuelType } from "@/lib/householdEnergyStats";

export interface LatestCommodityPrice {
  symbol: string;
  name: string;
  category: string;
  unit: string;
  price: string;
  recordedAt: Date;
  source: string;
}

export interface LatestFuelPrice {
  regionName: string;
  continent: string;
  fuelType: string;
  price: string;
  /**
   * Prezzo al netto delle imposte, quando la fonte lo pubblica. `null` per
   * l'EIA (che dà solo il prezzo alla pompa) e per le righe UE salvate
   * prima che la colonna esistesse.
   *
   * Dove è null il carico fiscale NON si calcola: la pagina deve dirlo,
   * non stimarlo per differenza da una media.
   */
  priceNet: string | null;
  /**
   * Accisa (euro/litro) e aliquota IVA (%), Fase 3. Stesso significato di
   * `priceNet`: valorizzate solo da `eu_weekly_oil_bulletin`, e non per
   * ogni paese/settimana — `null` dove il foglio delle accise/IVA non
   * copre quella combinazione.
   */
  exciseEur: string | null;
  vatRatePercent: string | null;
  currency: string;
  recordedAt: Date;
}

/**
 * Prende l'ultimo prezzo registrato per ogni materia prima globale.
 *
 * Approccio: leggiamo tutto lo storico unito all'anagrafica, ordinato
 * dal più recente, poi teniamo solo la PRIMA occorrenza di ogni symbol
 * incontrata durante il ciclo (che, essendo l'array ordinato per data
 * decrescente, è per forza la più recente). Con poche centinaia di righe
 * come le nostre va benissimo; se il dataset crescesse molto, si
 * passerebbe a una query SQL con DISTINCT ON per farlo fare al database
 * invece che a JavaScript.
 */
export async function getLatestCommodityPrices(): Promise<
  LatestCommodityPrice[]
> {
  const rows = await db
    .select({
      symbol: commodities.symbol,
      name: commodities.name,
      category: commodities.category,
      unit: commodities.unit,
      price: priceHistory.price,
      recordedAt: priceHistory.recordedAt,
      source: priceHistory.source,
    })
    .from(priceHistory)
    .innerJoin(commodities, eq(priceHistory.commodityId, commodities.id))
    .orderBy(desc(priceHistory.recordedAt));

  const seen = new Set<string>();
  const latest: LatestCommodityPrice[] = [];
  for (const row of rows) {
    if (seen.has(row.symbol)) continue;
    seen.add(row.symbol);
    latest.push(row);
  }
  return latest;
}

/** Stessa logica di sopra, ma per i prezzi carburanti regionali. */
export async function getLatestFuelPrices(): Promise<LatestFuelPrice[]> {
  const rows = await db
    .select({
      regionName: regions.name,
      continent: regions.continent,
      fuelType: retailFuelPrices.fuelType,
      price: retailFuelPrices.price,
      priceNet: retailFuelPrices.priceNet,
      exciseEur: retailFuelPrices.exciseEur,
      vatRatePercent: retailFuelPrices.vatRatePercent,
      currency: retailFuelPrices.currency,
      recordedAt: retailFuelPrices.recordedAt,
    })
    .from(retailFuelPrices)
    .innerJoin(regions, eq(retailFuelPrices.regionId, regions.id))
    .orderBy(desc(retailFuelPrices.recordedAt));

  const seen = new Set<string>();
  const latest: LatestFuelPrice[] = [];
  for (const row of rows) {
    const key = `${row.regionName}:${row.fuelType}`;
    if (seen.has(key)) continue;
    seen.add(key);
    latest.push(row);
  }
  return latest;
}

export interface CommodityHistoryRow {
  symbol: string;
  name: string;
  unit: string;
  price: string;
  recordedAt: Date;
}

/**
 * Tutto lo storico prezzi materie prime a partire da una data (inclusa),
 * ordinato dal più vecchio al più recente per essere pronto da plottare.
 * A differenza di getLatestCommodityPrices non deduplichiamo: qui servono
 * proprio tutte le rilevazioni nel tempo.
 */
export async function getCommodityPriceHistory(
  sinceDate: Date
): Promise<CommodityHistoryRow[]> {
  return db
    .select({
      symbol: commodities.symbol,
      name: commodities.name,
      unit: commodities.unit,
      price: priceHistory.price,
      recordedAt: priceHistory.recordedAt,
    })
    .from(priceHistory)
    .innerJoin(commodities, eq(priceHistory.commodityId, commodities.id))
    .where(gte(priceHistory.recordedAt, sinceDate))
    .orderBy(priceHistory.recordedAt);
}

export interface FuelHistoryRow {
  regionName: string;
  continent: string;
  fuelType: string;
  price: string;
  currency: string;
  recordedAt: Date;
}

/** Stessa logica di getCommodityPriceHistory, per i carburanti regionali. */
export async function getFuelPriceHistory(
  sinceDate: Date
): Promise<FuelHistoryRow[]> {
  return db
    .select({
      regionName: regions.name,
      continent: regions.continent,
      fuelType: retailFuelPrices.fuelType,
      price: retailFuelPrices.price,
      currency: retailFuelPrices.currency,
      recordedAt: retailFuelPrices.recordedAt,
    })
    .from(retailFuelPrices)
    .innerJoin(regions, eq(retailFuelPrices.regionId, regions.id))
    .where(gte(retailFuelPrices.recordedAt, sinceDate))
    .orderBy(retailFuelPrices.recordedAt);
}

/**
 * Storico carburanti già MEDIATO nel database: una riga per
 * (continente, carburante, data) invece di una per paese (15 set 2026).
 *
 * Serve ai grafici con finestre lunghe (fino a 10 anni, vedi
 * src/lib/historyWindows.ts): dieci anni di bollettino UE sono circa
 * 27.000 righe-paese, che trasferite una a una da Neon sarebbero lente e
 * inutili — il grafico mostra comunque solo la media. Con `avg()` +
 * `GROUP BY` il database ne restituisce circa 1.000.
 *
 * Stessa media di `groupFuelHistory` (semplice, sui paesi presenti in
 * quella data): il risultato ha la forma di `FuelHistoryRow`, così
 * `groupFuelHistory` lo trasforma in serie come sempre (con una sola riga
 * per gruppo, la sua media è il valore stesso). `regionName` non ha
 * significato qui e vale "media".
 * `avg(...)::text` perché Drizzle restituisce i `numeric` come stringa:
 * teniamo la stessa forma delle altre query invece di un numero.
 */
export async function getFuelAverageHistory(
  sinceDate: Date
): Promise<FuelHistoryRow[]> {
  return db
    .select({
      regionName: sql<string>`'media'`,
      continent: regions.continent,
      fuelType: retailFuelPrices.fuelType,
      price: sql<string>`avg(${retailFuelPrices.price})::text`,
      currency: retailFuelPrices.currency,
      recordedAt: retailFuelPrices.recordedAt,
    })
    .from(retailFuelPrices)
    .innerJoin(regions, eq(retailFuelPrices.regionId, regions.id))
    .where(gte(retailFuelPrices.recordedAt, sinceDate))
    .groupBy(
      regions.continent,
      retailFuelPrices.fuelType,
      retailFuelPrices.currency,
      retailFuelPrices.recordedAt
    )
    .orderBy(retailFuelPrices.recordedAt);
}

export interface WeekFuelPriceRow {
  regionName: string;
  fuelType: string;
  price: string;
  priceNet: string | null;
}

/**
 * Le righe carburante d'Europa delle DUE date di rilevazione più recenti
 * presenti in tabella — non "ultimi 14 giorni": se una settimana del
 * bollettino saltasse, questa funzione confronta comunque le due
 * rilevazioni vere più vicine, non un intervallo fisso che potrebbe non
 * contenerne nessuna. Sorgente per generateWeeklyNarrative.
 */
export async function getLastTwoEuropeFuelWeeks(): Promise<{
  current: WeekFuelPriceRow[];
  previous: WeekFuelPriceRow[];
  currentDate: Date | null;
}> {
  const dateRows = await db
    .selectDistinct({ recordedAt: retailFuelPrices.recordedAt })
    .from(retailFuelPrices)
    .innerJoin(regions, eq(retailFuelPrices.regionId, regions.id))
    .where(eq(regions.continent, "europe"))
    .orderBy(desc(retailFuelPrices.recordedAt))
    .limit(2);

  // Meno di due settimane in tabella: nessun confronto possibile ancora
  // (es. subito dopo il primo deploy). Nessuna narrazione, non un errore.
  if (dateRows.length < 2) {
    return { current: [], previous: [], currentDate: null };
  }
  const [currentDate, previousDate] = dateRows.map((r) => r.recordedAt);

  const rows = await db
    .select({
      regionName: regions.name,
      fuelType: retailFuelPrices.fuelType,
      price: retailFuelPrices.price,
      priceNet: retailFuelPrices.priceNet,
      recordedAt: retailFuelPrices.recordedAt,
    })
    .from(retailFuelPrices)
    .innerJoin(regions, eq(retailFuelPrices.regionId, regions.id))
    .where(
      and(
        eq(regions.continent, "europe"),
        inArray(retailFuelPrices.recordedAt, [currentDate, previousDate])
      )
    );

  return {
    current: rows.filter(
      (r) => r.recordedAt.getTime() === currentDate.getTime()
    ),
    previous: rows.filter(
      (r) => r.recordedAt.getTime() === previousDate.getTime()
    ),
    currentDate,
  };
}

export interface WeeklyNarrativeRow {
  weekOf: Date;
  kind: string;
  text: string;
}

/**
 * Le narrazioni dell'ULTIMA settimana generata, non l'intero archivio —
 * è quello che compare in home. L'archivio (una pagina che elenca tutte
 * le settimane passate) resta un possibile passo successivo: i dati sono
 * già lì, salvati settimana per settimana, pronti per quando servirà.
 */
export async function getLatestWeeklyNarratives(): Promise<
  WeeklyNarrativeRow[]
> {
  const [latest] = await db
    .select({ weekOf: weeklyNarratives.weekOf })
    .from(weeklyNarratives)
    .orderBy(desc(weeklyNarratives.weekOf))
    .limit(1);
  if (!latest) return [];

  return db
    .select({
      weekOf: weeklyNarratives.weekOf,
      kind: weeklyNarratives.kind,
      text: weeklyNarratives.text,
    })
    .from(weeklyNarratives)
    .where(eq(weeklyNarratives.weekOf, latest.weekOf))
    .orderBy(weeklyNarratives.kind);
}

export interface LatestProvinceFuelPrice {
  provinceCode: string;
  provinceName: string;
  fuelType: string;
  priceSelfAvg: string | null;
  priceServedAvg: string | null;
  selfStationCount: number | null;
  servedStationCount: number | null;
  recordedAt: Date;
}

/**
 * Prezzo carburante più recente per ogni (provincia, carburante) — Fase 4.
 * Stessa logica di dedup di getLatestFuelPrices: leggiamo ordinato dal più
 * recente e teniamo solo la prima occorrenza per chiave. Con 107 province
 * × 2 carburanti (214 righe attese per giorno) va benissimo in JavaScript,
 * stessa scala di retailFuelPrices.
 */
export async function getLatestItalianFuelPrices(): Promise<
  LatestProvinceFuelPrice[]
> {
  const rows = await db
    .select({
      provinceCode: provinces.code,
      provinceName: provinces.name,
      fuelType: retailFuelPricesIt.fuelType,
      priceSelfAvg: retailFuelPricesIt.priceSelfAvg,
      priceServedAvg: retailFuelPricesIt.priceServedAvg,
      selfStationCount: retailFuelPricesIt.selfStationCount,
      servedStationCount: retailFuelPricesIt.servedStationCount,
      recordedAt: retailFuelPricesIt.recordedAt,
    })
    .from(retailFuelPricesIt)
    .innerJoin(provinces, eq(retailFuelPricesIt.provinceId, provinces.id))
    .orderBy(desc(retailFuelPricesIt.recordedAt));

  const seen = new Set<string>();
  const latest: LatestProvinceFuelPrice[] = [];
  for (const row of rows) {
    const key = `${row.provinceCode}:${row.fuelType}`;
    if (seen.has(key)) continue;
    seen.add(key);
    latest.push(row);
  }
  return latest;
}

export interface FetchRunSummary {
  source: string;
  job: string;
  startedAt: Date;
  finishedAt: Date | null;
  ok: boolean | null;
  pointsSaved: number | null;
  latestRecordedAt: Date | null;
  errorText: string | null;
}

/**
 * L'ultima esecuzione registrata per ogni JOB (non per fonte: una fonte
 * come "alpha_vantage" ha 5 job distinti, uno per batch di commodity — vedi
 * runMarketPriceCron.ts). Risponde alla domanda "questa pipeline sta
 * girando?", diversa da "questo dato è fresco?" (quella la risponde già
 * ogni card della homepage con computeFreshness).
 *
 * Stessa logica di dedup delle altre getLatest* di questo file: si legge
 * tutto ordinato dal più recente e si tiene solo la prima occorrenza per
 * job, che essendo l'array ordinato è per forza la più recente.
 */
export async function getLatestFetchRuns(): Promise<FetchRunSummary[]> {
  const rows = await db
    .select({
      source: fetchRuns.source,
      job: fetchRuns.job,
      startedAt: fetchRuns.startedAt,
      finishedAt: fetchRuns.finishedAt,
      ok: fetchRuns.ok,
      pointsSaved: fetchRuns.pointsSaved,
      latestRecordedAt: fetchRuns.latestRecordedAt,
      errorText: fetchRuns.errorText,
    })
    .from(fetchRuns)
    .orderBy(desc(fetchRuns.startedAt));

  const seen = new Set<string>();
  const latest: FetchRunSummary[] = [];
  for (const row of rows) {
    if (seen.has(row.job)) continue;
    seen.add(row.job);
    latest.push(row);
  }
  return latest;
}

export interface DataCorrectionRow {
  tableName: string;
  entityLabel: string;
  field: string;
  oldValue: string;
  newValue: string;
  recordedAt: Date;
  detectedAt: Date;
  source: string;
}

/**
 * Le correzioni più recenti registrate in `data_corrections` (Fase 3),
 * dalla più recente per `detectedAt` (il momento in cui ce ne siamo
 * accorti, non la data del dato corretto — vedi schema.ts). `limit` di
 * default basso: questa è una pagina di stato, non un archivio — se un
 * giorno servirà sfogliare tutto lo storico è una paginazione da
 * aggiungere apposta, non il default di questa funzione.
 */
export async function getRecentCorrections(
  limit = 20
): Promise<DataCorrectionRow[]> {
  return db
    .select({
      tableName: dataCorrections.tableName,
      entityLabel: dataCorrections.entityLabel,
      field: dataCorrections.field,
      oldValue: dataCorrections.oldValue,
      newValue: dataCorrections.newValue,
      recordedAt: dataCorrections.recordedAt,
      detectedAt: dataCorrections.detectedAt,
      source: dataCorrections.source,
    })
    .from(dataCorrections)
    .orderBy(desc(dataCorrections.detectedAt))
    .limit(limit);
}

/**
 * Le righe della media UE ponderata (Commissione) per la settimana più
 * recente presente in tabella — blocco C, 15 set 2026. Una settimana sola,
 * non "l'ultimo valore di ciascun carburante": benzina e diesel devono
 * venire dallo STESSO bollettino, altrimenti si confrontano settimane
 * diverse senza dirlo. La forma finale la dà `summarizeEuWeightedAverage`.
 */
export async function getLatestEuWeightedAverageRows(): Promise<
  EuWeightedAverageRow[]
> {
  const latest = db
    .select({ value: sql`max(${euWeightedAverages.recordedAt})` })
    .from(euWeightedAverages);

  return db
    .select({
      fuelType: euWeightedAverages.fuelType,
      price: euWeightedAverages.price,
      priceNet: euWeightedAverages.priceNet,
      recordedAt: euWeightedAverages.recordedAt,
    })
    .from(euWeightedAverages)
    .where(sql`${euWeightedAverages.recordedAt} = (${latest})`);
}

/**
 * Le righe dei carburanti svizzeri per il mese più recente in tabella
 * (blocco D). Stesso schema di getLatestEuWeightedAverageRows: benzina e
 * diesel dello STESSO mese.
 */
export async function getLatestSwissFuelRows(): Promise<SwissFuelRow[]> {
  const latest = db
    .select({ value: sql`max(${swissFuelPrices.recordedAt})` })
    .from(swissFuelPrices);

  return db
    .select({
      fuelType: swissFuelPrices.fuelType,
      priceChf: swissFuelPrices.priceChf,
      chfPerEur: swissFuelPrices.chfPerEur,
      recordedAt: swissFuelPrices.recordedAt,
    })
    .from(swissFuelPrices)
    .where(sql`${swissFuelPrices.recordedAt} = (${latest})`);
}

/**
 * Transiti giornalieri nei passaggi marittimi a partire da `since`
 * (24 set 2026, pagina /traffico-marittimo). Righe grezze: media a 7
 * giorni e confronto col normale si fanno in src/lib/chokepointStatus.ts.
 * La data esce già come "AAAA-MM-GG" (il giorno del dato è a mezzanotte
 * UTC, vedi schema.ts) e la capacità come numero: `numeric` arriva dal
 * driver come stringa.
 */
export async function getRecentChokepointTransits(since: Date): Promise<ChokepointRow[]> {
  const rows = await db
    .select({
      chokepoint: chokepointTransits.chokepoint,
      recordedAt: chokepointTransits.recordedAt,
      transitCalls: chokepointTransits.transitCalls,
      tradeVolumeEst: chokepointTransits.tradeVolumeEst,
    })
    .from(chokepointTransits)
    .where(gte(chokepointTransits.recordedAt, since));

  return rows.map((r) => ({
    chokepoint: r.chokepoint,
    date: r.recordedAt.toISOString().slice(0, 10),
    transitCalls: r.transitCalls,
    tradeVolumeEst: r.tradeVolumeEst === null ? null : Number(r.tradeVolumeEst),
  }));
}

/**
 * Storico di UNA materia prima, come coppie giorno/valore (24 set 2026,
 * grafico transiti + Brent). `getCommodityPriceHistory` porterebbe tutte e
 * dieci le serie per usarne una sola.
 */
export async function getCommoditySymbolHistory(
  symbol: string,
  sinceDate: Date
): Promise<{ date: string; value: number }[]> {
  const rows = await db
    .select({ price: priceHistory.price, recordedAt: priceHistory.recordedAt })
    .from(priceHistory)
    .innerJoin(commodities, eq(priceHistory.commodityId, commodities.id))
    .where(and(eq(commodities.symbol, symbol), gte(priceHistory.recordedAt, sinceDate)))
    .orderBy(priceHistory.recordedAt);
  return rows.map((r) => ({
    date: r.recordedAt.toISOString().slice(0, 10),
    value: parseFloat(r.price),
  }));
}

/**
 * Tutto lo storico NIC (inflazione, 24 set 2026): 4 serie × circa 130
 * mesi, poche centinaia di righe, quindi niente filtro per data. L'indice
 * resta nella base in cui è salvato: il raccordo lo applica chi legge
 * (src/lib/nicSplice.ts).
 */
export async function getConsumerPriceIndex(): Promise<NicRow[]> {
  const rows = await db
    .select({
      category: consumerPriceIndex.category,
      recordedAt: consumerPriceIndex.recordedAt,
      baseYear: consumerPriceIndex.baseYear,
      indexValue: consumerPriceIndex.indexValue,
      yoyChangePct: consumerPriceIndex.yoyChangePct,
    })
    .from(consumerPriceIndex);

  return rows.map((r) => ({
    category: r.category,
    month: r.recordedAt.toISOString().slice(0, 7),
    baseYear: r.baseYear,
    indexValue: Number(r.indexValue),
    yoyChangePct: r.yoyChangePct === null ? null : Number(r.yoyChangePct),
  }));
}

function toHouseholdEnergyRow(r: {
  geo: string;
  fuelType: string;
  taxIncluded: boolean;
  price: string;
  period: string;
}): HouseholdEnergyRow {
  return {
    geo: r.geo,
    fuelType: r.fuelType as FuelType,
    taxIncluded: r.taxIncluded,
    price: Number(r.price),
    period: r.period,
  };
}

/**
 * Luce e gas in casa (Eurostat, fase 7): l'ultimo semestre di OGNI
 * combustibile, con e senza tasse, tutti i geo (27 Stati + EU27_2020).
 * Un blocco solo, niente N+1: la sottoquery correlata prende il semestre
 * più recente di quel combustibile, perché elettricità e gas possono
 * uscire con semestri diversi. Poche decine di righe (2 × 2 × 28).
 */
export async function getLatestHouseholdEnergyPrices(): Promise<HouseholdEnergyRow[]> {
  const rows = await db
    .select({
      geo: householdEnergyPrices.geo,
      fuelType: householdEnergyPrices.fuelType,
      taxIncluded: householdEnergyPrices.taxIncluded,
      price: householdEnergyPrices.price,
      period: householdEnergyPrices.period,
    })
    .from(householdEnergyPrices)
    .where(
      sql`${householdEnergyPrices.recordedAt} = (
        select max(h.recorded_at) from household_energy_prices h
        where h.fuel_type = ${householdEnergyPrices.fuelType}
      )`
    );
  return rows.map(toHouseholdEnergyRow);
}

/**
 * Storico semestrale (dal 2016-S1) di Italia e media UE27, con tasse, per
 * entrambi i combustibili: le due serie del grafico di /energia. Circa 84
 * righe; una query, ordinata per semestre.
 */
export async function getHouseholdEnergyHistory(): Promise<HouseholdEnergyRow[]> {
  const rows = await db
    .select({
      geo: householdEnergyPrices.geo,
      fuelType: householdEnergyPrices.fuelType,
      taxIncluded: householdEnergyPrices.taxIncluded,
      price: householdEnergyPrices.price,
      period: householdEnergyPrices.period,
    })
    .from(householdEnergyPrices)
    .where(
      and(
        inArray(householdEnergyPrices.geo, ["IT", "EU27_2020"]),
        eq(householdEnergyPrices.taxIncluded, true)
      )
    )
    .orderBy(householdEnergyPrices.recordedAt);
  return rows.map(toHouseholdEnergyRow);
}

/**
 * Prezzi all'ingrosso (GME, fase 8): le medie giornaliere di PUN e IGI in
 * €/MWh, già raggruppate per mercato e in ordine di giorno. Una query sola,
 * con finestre diverse:
 * - IGI: tutto lo storico (dal 20 lug 2023, circa 1.250 giorni);
 * - PUN: dal 1° gennaio dell'anno PRECEDENTE all'ultimo dato (da 365 a 730
 *   giorni): basta per grafico a 400 giorni, minimo/massimo a 365 giorni,
 *   confronto con l'anno prima e media dell'ultimo anno solare. Il resto
 *   dei 4.000 giorni dal 2016 resta nel database e non serve alla pagina.
 * Il giorno esce come "AAAA-MM-GG" (recorded_at è la mezzanotte UTC).
 */
export async function getWholesaleHistory(): Promise<Record<WholesaleMarket, WholesalePoint[]>> {
  const rows = await db
    .select({
      market: wholesalePrices.market,
      price: wholesalePrices.price,
      recordedAt: wholesalePrices.recordedAt,
    })
    .from(wholesalePrices)
    .where(
      sql`${wholesalePrices.market} = 'igi' or ${wholesalePrices.recordedAt} >= (
        select date_trunc('year', max(w.recorded_at)) - interval '1 year'
        from wholesale_prices w where w.market = ${wholesalePrices.market}
      )`
    )
    .orderBy(wholesalePrices.recordedAt);
  const out: Record<WholesaleMarket, WholesalePoint[]> = { pun: [], igi: [] };
  for (const r of rows) {
    if (r.market !== "pun" && r.market !== "igi") continue;
    out[r.market].push({ day: r.recordedAt.toISOString().slice(0, 10), value: Number(r.price) });
  }
  return out;
}
