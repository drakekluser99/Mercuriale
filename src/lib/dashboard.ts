import { cache } from "react";
import {
  getLatestFuelPrices,
  getFuelPriceHistory,
  getLatestWeeklyNarratives,
  getLatestItalianFuelPrices,
  getLatestFetchRuns,
  getFuelAverageHistory,
  getLatestEuWeightedAverageRows,
  getLatestSwissFuelRows,
  getRecentChokepointTransits,
  getConsumerPriceIndex,
  getLatestHouseholdEnergyPrices,
  getHouseholdEnergyHistory,
} from "@/lib/db/queries";
import { summarizeInflation } from "@/lib/inflation";
import { buildInflationChart } from "@/lib/inflationChart";
import {
  buildEnergyChart,
  summarizeHouseholdEnergy,
} from "@/lib/householdEnergyStats";
import { monthToDate } from "@/lib/fetchers/istatNic";
import { periodToDate } from "@/lib/fetchers/eurostatEnergy";
import {
  CHOKEPOINT_SHORT_NAMES,
  furthestFromNormal,
  summarizeChokepoints,
} from "@/lib/chokepointStatus";
import { loadShippingChart } from "@/lib/shippingChartData";
import { summarizeSwissFuel } from "@/lib/swissFuel";
import { summarizeEuWeightedAverage } from "@/lib/euWeightedAverage";
import { groupFuelHistory } from "@/lib/priceHistory";
import {
  formatDate,
  formatFuelPrice,
  formatDecimal,
  formatEnergyPrice,
  formatPercent,
  formatAtMonth,
  formatSemester,
} from "@/lib/format";
import { computeFreshness, getFreshnessConfig } from "@/lib/freshness/compute";
import { computeEuropeFuelStats } from "@/lib/europeFuelStats";
import { computeItalianFuelStats } from "@/lib/italianFuelStats";
import { provinceForCode } from "@/lib/provinces";
import {
  italyVsEuAverage,
  italyVsNeighbours,
  euPetrolTaxShare,
  euPetrolSpread,
  provincePetrolSelfSpread,
} from "@/lib/sectionHighlights";
import { changeSince, valueAtOrBefore, daysBefore } from "@/lib/pastValue";
import { figureOfTheDay } from "@/lib/annualFigures";
import { buildBoard } from "@/lib/board";
import { seriesKey } from "@/lib/inflationChart";
import { localizedCountryName } from "@/lib/countryNames";
import type { Sheet } from "@/lib/sheets";

/**
 * DATI DELLE PAGINE — 16 set 2026.
 *
 * Fino al 15 settembre tutti questi calcoli vivevano dentro `app/page.tsx`,
 * perché la home era l'unica pagina. Con la home divisa in pagine (vedi
 * src/lib/siteNav.ts) ogni pagina ha bisogno solo di una parte: qui ci
 * sono le "porzioni" (`loadFuel`, `loadItaly`, ...), ciascuna con
 * le sue query.
 *
 * `cache()` di React: dentro UNA richiesta, chiamare due volte la stessa
 * funzione esegue la query una volta sola. La home usa diverse porzioni
 * che condividono query (i prezzi dei carburanti servono a tre di loro):
 * senza `cache` le stesse righe verrebbero lette più volte. Fra una
 * richiesta e l'altra non si ricorda niente: le pagine restano dinamiche.
 *
 * Le finestre temporali (90 giorni, 30 giorni, ...) sono calcolate DENTRO
 * le funzioni in cache e non passate come argomento: `cache` confronta gli
 * argomenti, e due `new Date()` diversi non sarebbero mai "uguali".
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Un solo "adesso" per richiesta: tutte le freschezze usano lo stesso. */
export const getNow = cache(() => new Date());

const fuelPricesQ = cache(() => getLatestFuelPrices());
// Carburanti: 30 giorni di storico.
const fuelHistoryQ = cache(() =>
  getFuelPriceHistory(new Date(getNow().getTime() - 30 * DAY_MS))
);
// Cinque anni di medie: la figura in prima pagina.
const fuelFiveYearsQ = cache(() =>
  getFuelAverageHistory(new Date(getNow().getTime() - 5 * 365 * DAY_MS))
);
// Poco più di un anno di medie, per il "un anno fa" del calcolatore.
const fuelYearHistoryQ = cache(() =>
  getFuelAverageHistory(new Date(getNow().getTime() - 400 * DAY_MS))
);
const narrativesQ = cache(() => getLatestWeeklyNarratives());
const italianPricesQ = cache(() => getLatestItalianFuelPrices());
const fetchRunsQ = cache(() => getLatestFetchRuns());
// Dati accessori: se la tabella non esiste ancora (deploy prima di
// `db:migrate`) la pagina funziona lo stesso, senza quella parte.
const euWeightedQ = cache(() =>
  getLatestEuWeightedAverageRows().catch((err) => {
    console.error("Media UE ponderata non disponibile:", err);
    return [];
  })
);
// Traffico marittimo: 30 giorni bastano per la media degli ultimi 7 anche
// quando la fonte pubblica in ritardo (esce una volta a settimana).
const chokepointQ = cache(() =>
  getRecentChokepointTransits(new Date(getNow().getTime() - 30 * DAY_MS)).catch((err) => {
    console.error("Traffico marittimo non disponibile:", err);
    return [];
  })
);
// Inflazione (ISTAT, NIC): tutto lo storico, poche centinaia di righe.
const inflationQ = cache(() =>
  getConsumerPriceIndex().catch((err) => {
    console.error("Inflazione non disponibile:", err);
    return [];
  })
);
// Luce e gas in casa (Eurostat, semestrale): ultimo semestre + storico di
// Italia e media UE. Accessori: se la tabella non c'è ancora (deploy prima
// di `db:migrate`) il resto del sito funziona lo stesso.
const energyLatestQ = cache(() =>
  getLatestHouseholdEnergyPrices().catch((err) => {
    console.error("Luce e gas in casa non disponibili:", err);
    return [];
  })
);
const energyHistoryQ = cache(() =>
  getHouseholdEnergyHistory().catch((err) => {
    console.error("Storico luce e gas in casa non disponibile:", err);
    return [];
  })
);
const swissQ = cache(() =>
  getLatestSwissFuelRows().catch((err) => {
    console.error("Carburanti Svizzera non disponibili:", err);
    return [];
  })
);

const CONTINENT_LABELS: Record<string, string> = {
  europe: "Europa",
  north_america: "Nord America",
  oceania: "Oceania",
  latam: "America Latina",
};

/**
 * Da quale fonte arriva ciascun continente, per la freschezza. Mappa
 * esplicita e NON esaustiva: `getFreshnessConfig` lancia un errore su una
 * fonte sconosciuta, e un continente non elencato resta semplicemente
 * senza etichetta invece di far cadere la pagina.
 */
const CONTINENT_SOURCES: Record<string, string> = {
  europe: "eu_weekly_oil_bulletin",
  north_america: "eia_us",
};

const findRun = (runs: Awaited<ReturnType<typeof getLatestFetchRuns>>, job: string) =>
  runs.find((r) => r.job === job) ?? null;

// ─── Carburanti (Europa, USA, confinanti) ───────────────────────────────

export const loadFuel = cache(async () => {
  const [prices, history, runs, euWeightedRows, swissRows] = await Promise.all([
    fuelPricesQ(),
    fuelHistoryQ(),
    fetchRunsQ(),
    euWeightedQ(),
    swissQ(),
  ]);
  const now = getNow();

  const byContinent = new Map<string, typeof prices>();
  for (const fuel of prices) {
    const list = byContinent.get(fuel.continent) ?? [];
    list.push(fuel);
    byContinent.set(fuel.continent, list);
  }

  // Righe già pronte per FuelPriceTable (Client Component): date e
  // freschezza calcolate qui, lato server, e passate come stringhe.
  const tables = Array.from(byContinent.entries()).map(([continent, fuels]) => ({
    continent,
    label: CONTINENT_LABELS[continent] ?? continent,
    fuels: fuels.map((f) => ({
      regionName: f.regionName,
      fuelType: f.fuelType as "petrol" | "diesel",
      price: f.price,
      currency: f.currency,
      recordedAtFormatted: formatDate(f.recordedAt),
      freshness: CONTINENT_SOURCES[continent]
        ? computeFreshness(f.recordedAt, getFreshnessConfig(CONTINENT_SOURCES[continent]), now)
        : undefined,
    })),
  }));

  // Media SEMPLICE dei 27 (Malta pesa come la Germania): per questo le
  // etichette dicono "media dei 27". La ponderata è `euWeighted`.
  const { countries, average } = computeEuropeFuelStats(prices);

  const usFuels = byContinent.get("north_america") ?? [];
  const usPrice = (type: string) => {
    const f = usFuels.find((x) => x.fuelType === type);
    return f ? parseFloat(f.price) : null;
  };

  return {
    prices,
    byContinent,
    tables,
    series: groupFuelHistory(history),
    countries,
    average,
    usPetrol: usPrice("petrol"),
    usDiesel: usPrice("diesel"),
    euWeighted: summarizeEuWeightedAverage(euWeightedRows),
    swiss: summarizeSwissFuel(swissRows),
    neighbours: italyVsNeighbours(countries),
    italyGap: italyVsEuAverage(countries, average),
    euTaxShare: euPetrolTaxShare(average),
    countrySpread: euPetrolSpread(countries),
    runs: {
      eu: findRun(runs, "fetch-eu-fuel-prices"),
      us: findRun(runs, "fetch-us-fuel-prices"),
      swiss: findRun(runs, "fetch-ch-fuel-prices"),
    },
  };
});

// ─── Italia per provincia ───────────────────────────────────────────────

export const loadItaly = cache(async () => {
  const [prices, runs] = await Promise.all([italianPricesQ(), fetchRunsQ()]);
  // Media nazionale PESATA sul numero di impianti (vedi italianFuelStats).
  const { provinces, average } = computeItalianFuelStats(prices);
  // Lo slug si risolve qui, così il Client Component non importa
  // provinces.ts. Una sigla sconosciuta si scarta invece di far cadere la
  // pagina.
  const rows = provinces
    .map((p) => {
      const route = provinceForCode(p.provinceCode);
      if (!route) return null;
      return {
        provinceCode: p.provinceCode,
        provinceName: p.provinceName,
        slug: route.slug,
        petrolSelf: p.petrolSelf,
        petrolServed: p.petrolServed,
        dieselSelf: p.dieselSelf,
        dieselServed: p.dieselServed,
        stations: {
          petrolSelf: p.petrolSelfStations,
          petrolServed: p.petrolServedStations,
          dieselSelf: p.dieselSelfStations,
          dieselServed: p.dieselServedStations,
        },
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  // La data più recente fra le province: la mappa la scrive accanto ai prezzi.
  const recordedAt = provinces.reduce<Date | null>(
    (max, p) => (p.recordedAt && (!max || p.recordedAt > max) ? p.recordedAt : max),
    null,
  );

  return {
    rows,
    recordedAt,
    average,
    spread: provincePetrolSelfSpread(provinces),
    run: findRun(runs, "fetch-mimit-prices"),
  };
});

// ─── Traffico marittimo ─────────────────────────────────────────────────

/**
 * Periodo iniziale del grafico transiti + Brent: un anno, abbastanza per
 * vedere la rottura di Hormuz (marzo 2026) e il traffico prima. Per Bab
 * el-Mandeb (rottura a dicembre 2023) serve "5 anni", a un clic.
 */
export const SHIPPING_CHART_INITIAL_WINDOW = "1a" as const;

/**
 * Grafico della pagina /traffico-marittimo: un anno di transiti e di
 * Brent. Letto a parte da `loadShipping`, che serve anche alla home: lì il
 * grafico non c'è, e quella query sarebbe lavoro buttato a ogni visita.
 */
export const loadShippingChartInitial = cache(() =>
  loadShippingChart(SHIPPING_CHART_INITIAL_WINDOW, getNow()).catch((err) => {
    console.error("Grafico traffico marittimo non disponibile:", err);
    return [];
  })
);

export const loadShipping = cache(async () => {
  const [rows, runs] = await Promise.all([chokepointQ(), fetchRunsQ()]);
  const now = getNow();
  const freshnessConfig = getFreshnessConfig("imf_portwatch");
  const chokepoints = summarizeChokepoints(rows).map((s) => {
    const latest = new Date(`${s.latestDate}T00:00:00Z`);
    return {
      ...s,
      freshness: computeFreshness(latest, freshnessConfig, now),
      ageDays: Math.floor((now.getTime() - latest.getTime()) / DAY_MS),
    };
  });
  return {
    chokepoints,
    headline: furthestFromNormal(chokepoints),
    run: findRun(runs, "fetch-chokepoint-transits"),
  };
});

// ─── Calcolatore ────────────────────────────────────────────────────────

export const loadCalculator = cache(async () => {
  const [fuel, yearHistory] = await Promise.all([loadFuel(), fuelYearHistoryQ()]);
  const now = getNow();
  const yearSeries = groupFuelHistory(yearHistory);
  // Prezzo medio un mese e un anno fa (regole in src/lib/pastValue.ts).
  const pastPetrol = (continent: string) => {
    const points = yearSeries.find((s) => s.key === `${continent}|petrol`)?.points ?? [];
    return {
      petrolMonthAgo: valueAtOrBefore(points, daysBefore(now, 30))?.value ?? null,
      petrolYearAgo: valueAtOrBefore(points, daysBefore(now, 365))?.value ?? null,
    };
  };
  return {
    europe: { ...fuel.average, ...pastPetrol("europe") },
    us: {
      petrol: fuel.usPetrol,
      diesel: fuel.usDiesel,
      currency: "USD",
      ...pastPetrol("north_america"),
    },
    euTaxShare: fuel.euTaxShare,
    available: fuel.average.petrol !== null || fuel.usPetrol !== null,
  };
});

// ─── Panoramica (home) ──────────────────────────────────────────────────

export const loadSummary = cache(async () => {
  const [fuel, narratives, shipping, inflation, energy, yearHistory, runs] = await Promise.all([
    loadFuel(),
    narrativesQ(),
    loadShipping(),
    loadInflation(),
    loadEnergy(),
    fuelYearHistoryQ(),
    fetchRunsQ(),
  ]);
  const now = getNow();

  const timestamps = fuel.prices.map((f) => f.recordedAt.getTime());
  const lastUpdated = timestamps.length > 0 ? new Date(Math.max(...timestamps)) : null;

  // "Fonti in linea": una fonte conta se almeno una serie NON è
  // `non_aggiornato` (`in_attesa` è il funzionamento previsto).
  const sourceStates = new Map<string, boolean>();
  for (const [continent, fuels] of fuel.byContinent.entries()) {
    const source = CONTINENT_SOURCES[continent];
    if (!source) continue;
    const mostRecent = new Date(Math.max(...fuels.map((f) => f.recordedAt.getTime())));
    const state = computeFreshness(mostRecent, getFreshnessConfig(source), now);
    sourceStates.set(source, (sourceStates.get(source) ?? false) || state !== "non_aggiornato");
  }
  // IMF PortWatch: in linea se almeno un passaggio ha il dato nei tempi.
  if (shipping.chokepoints.length > 0) {
    sourceStates.set(
      "imf_portwatch",
      shipping.chokepoints.some((c) => c.freshness !== "non_aggiornato")
    );
  }
  // ISTAT (inflazione, 24 set 2026): una cadenza per tutta la fonte.
  if (inflation.freshness) {
    sourceStates.set("istat_nic", inflation.freshness !== "non_aggiornato");
  }
  // Eurostat luce e gas (17 dic 2026): una cadenza per tutta la fonte.
  if (energy.freshness) {
    sourceStates.set("eurostat_energy", energy.freshness !== "non_aggiornato");
  }
  const sourcesOnline = Array.from(sourceStates.values()).filter(Boolean).length;
  const sourcesTotal = sourceStates.size;

  // Stessa serie e stessa regola di "un mese fa" nel calcolatore.
  const yearSeries = groupFuelHistory(yearHistory);
  const changeOf = (key: string) =>
    changeSince(yearSeries.find((x) => x.key === key)?.points ?? [], now, 30);

  const ship = shipping.headline;
  const board = buildBoard({
    petrol: fuel.average.petrol,
    petrolChange: changeOf("europe|petrol"),
    diesel: fuel.average.diesel,
    dieselChange: changeOf("europe|diesel"),
    italy: fuel.italyGap?.italy ?? null,
    italyDiff: fuel.italyGap?.diff ?? null,
    usPetrol: fuel.usPetrol,
    usChange: changeOf("north_america|petrol"),
    ship:
      ship && ship.mean7 !== null && ship.deviationPct !== null
        ? { name: CHOKEPOINT_SHORT_NAMES[ship.key], mean7: ship.mean7, deviationPct: ship.deviationPct }
        : null,
  });

  return {
    narratives,
    figure: figureOfTheDay(now),
    lastUpdated,
    board,
    sourcesOnline,
    sourcesTotal,
    /** Raccolte fallite all'ultimo tentativo: il dato in pagina resta quello di prima. */
    failedRuns: runs.filter((r) => r.ok === false).length,
  };
});

/** La figura di apertura: benzina, media dei 27, cinque anni. */
export const loadTrend = cache(async () => {
  const history = await fuelFiveYearsQ();
  return groupFuelHistory(history).find((s) => s.key === "europe|petrol")?.points ?? [];
});

/** I sei fogli di "Le sezioni", con i numeri delle rispettive pagine. */
export const loadSheets = cache(async (): Promise<Sheet[]> => {
  const [fuel, italy, calc, shipping, chart, inflation, energy] = await Promise.all([
    loadFuel(),
    loadItaly(),
    loadCalculator(),
    loadShipping(),
    loadShippingChartInitial(),
    loadInflation(),
    loadEnergy(),
  ]);

  const countries = fuel.countries
    .filter((c): c is typeof c & { petrol: number } => c.petrol !== null)
    .sort((a, b) => a.petrol - b.petrol);
  const gap = fuel.italyGap;

  // Un pieno da 50 litri: un anno fa, un mese fa, oggi.
  const { petrol, petrolMonthAgo, petrolYearAgo } = calc.europe;
  const tank = [petrolYearAgo, petrolMonthAgo, petrol].map((p) => (p === null ? null : p * 50));
  const euro = (v: number | null) => (v === null ? "n.d." : `${formatDecimal(v, 2)} €`);

  const provinces = italy.rows
    .map((r) => r.petrolSelf)
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);

  const ship = shipping.headline;
  const shipSeries = chart.find((s) => s.key === ship?.key);

  const infl = inflation.headline;
  const elec = energy.electricity;

  return [
    {
      href: "/europa",
      title: "Europa",
      figure: gap ? `${gap.diff >= 0 ? "+" : "−"}${formatFuelPrice(Math.abs(gap.diff))} €` : "—",
      text: "La benzina in Italia rispetto alla media dei 27, al litro.",
      chart: countries.length
        ? {
            kind: "bars",
            values: countries.map((c) => c.petrol),
            highlight: countries.findIndex((c) => c.countryName === "Italy"),
            alt: `Benzina nei paesi UE, dal più economico, ${localizedCountryName(countries[0].countryName)}, al più caro, ${localizedCountryName(countries[countries.length - 1].countryName)}; in chiaro l'Italia`,
          }
        : null,
    },
    {
      href: "/calcolatore",
      title: "Il pieno",
      figure: tank[2] === null ? "—" : euro(tank[2]),
      text: `50 litri, media UE: ${euro(tank[0])} un anno fa, ${euro(tank[1])} un mese fa, ${euro(tank[2])} oggi.`,
      chart: tank.every((v) => v !== null)
        ? { kind: "bars", values: tank as number[], highlight: 2, alt: "Il pieno un anno fa, un mese fa e oggi" }
        : null,
    },
    {
      href: "/italia",
      title: "Italia",
      figure: italy.spread ? `${formatFuelPrice(italy.spread.gap)} €` : "—",
      text: italy.spread
        ? `Al litro, fra ${italy.spread.highest.provinceName} e ${italy.spread.lowest.provinceName}.`
        : "Il prezzo provincia per provincia.",
      chartNote: provinces.length ? "Qui sotto le province, dalla meno cara alla più cara." : undefined,
      chart: provinces.length
        ? { kind: "lines", lines: [{ values: provinces }], alt: "Benzina self nelle province, dalla più economica alla più cara" }
        : null,
    },
    {
      href: "/traffico-marittimo",
      title: "Navi",
      figure: ship && ship.deviationPct !== null ? formatPercent(ship.deviationPct, 0) : "—",
      text: ship
        ? `Le navi a ${CHOKEPOINT_SHORT_NAMES[ship.key]} rispetto al normale.`
        : "Navi in transito a Hormuz, Bab el-Mandeb e Suez.",
      chartNote: shipSeries ? "Qui sotto l'ultimo anno." : undefined,
      chart: shipSeries
        ? {
            kind: "lines",
            lines: [{ values: shipSeries.points.map((p) => p.transits) }],
            floor: 0,
            alt: `Navi al giorno, ${shipSeries.name}, ultimo anno`,
          }
        : null,
    },
    {
      href: "/inflazione",
      title: "Inflazione",
      figure: infl && infl.yoyChangePct !== null ? formatPercent(infl.yoyChangePct) : "—",
      text: infl
        ? `Prezzi in Italia, in un anno, ${formatAtMonth(infl.month)}.`
        : "Prezzi al consumo in Italia.",
      chartNote: inflation.chartPoints.length ? "Linea piena: energia. Tratteggiata: indice generale." : undefined,
      chart: inflation.chartPoints.length
        ? {
            kind: "lines",
            lines: [
              { values: inflation.chartPoints.map((p) => p[seriesKey("yoy", "ENRGY")] as number | null) },
              { values: inflation.chartPoints.map((p) => p[seriesKey("yoy", "00")] as number | null), dashed: true },
            ],
            alt: "Variazione annua dei prezzi dell'energia e dell'indice generale",
          }
        : null,
    },
    {
      href: "/energia",
      title: "Luce e gas",
      figure: elec.italy?.withTax != null ? `${formatEnergyPrice(elec.italy.withTax)} €` : "—",
      text: elec.period
        ? `Al kWh in Italia, ${formatSemester(elec.period)}.`
        : "Il prezzo di luce e gas per le famiglie.",
      chartNote: energy.chart.electricity.length ? "Tratteggiata: media UE." : undefined,
      chart: energy.chart.electricity.length
        ? {
            kind: "lines",
            lines: [
              { values: energy.chart.electricity.map((p) => p.italy) },
              { values: energy.chart.electricity.map((p) => p.eu), dashed: true },
            ],
            alt: "Elettricità per le famiglie in Italia e media UE",
          }
        : null,
    },
  ];
});

/**
 * /inflazione (24 set 2026): una scheda per serie, con freschezza. La
 * freschezza è di tutta la fonte (una cadenza sola, mensile): si calcola
 * sul mese più recente fra le serie.
 */
export const loadInflation = cache(async () => {
  const [rows, runs] = await Promise.all([inflationQ(), fetchRunsQ()]);
  const now = getNow();
  const series = summarizeInflation(rows);
  const latestMonth = series.map((s) => s.month).sort().at(-1) ?? null;
  const freshness = latestMonth
    ? computeFreshness(monthToDate(latestMonth), getFreshnessConfig("istat_nic"), now)
    : null;
  return {
    // Solo i punti del grafico vanno al browser, non le righe grezze.
    chartPoints: buildInflationChart(rows),
    series,
    headline: series.find((s) => s.code === "00") ?? null,
    latestMonth,
    freshness,
    run: findRun(runs, "fetch-istat-nic"),
  };
});

/**
 * /energia (17 dic 2026): le due fotografie dell'ultimo semestre
 * (elettricità e gas), il grafico storico di ciascuna e l'ultimo controllo
 * del cron. La freschezza è di tutta la fonte, calcolata sul semestre più
 * recente fra i due combustibili.
 */
export const loadEnergy = cache(async () => {
  const [latest, history, runs] = await Promise.all([
    energyLatestQ(),
    energyHistoryQ(),
    fetchRunsQ(),
  ]);
  const now = getNow();
  const electricity = summarizeHouseholdEnergy(latest, "electricity");
  const gas = summarizeHouseholdEnergy(latest, "gas");
  const latestPeriod = [electricity.period, gas.period].filter((p) => p !== null).sort().at(-1) ?? null;
  const freshness = latestPeriod
    ? computeFreshness(periodToDate(latestPeriod), getFreshnessConfig("eurostat_energy"), now)
    : null;
  return {
    electricity,
    gas,
    latestPeriod,
    freshness,
    chart: {
      electricity: buildEnergyChart(history, "electricity"),
      gas: buildEnergyChart(history, "gas"),
    },
    run: findRun(runs, "fetch-eurostat-energy"),
  };
});
