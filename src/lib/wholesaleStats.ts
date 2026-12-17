/**
 * Prezzi all'ingrosso dell'energia (17 dic 2026, UI della fase 8): calcoli
 * puri sulle medie giornaliere GME di PUN (elettricità) e IGI (gas al PSV),
 * tabella `wholesale_prices`, in €/MWh. Niente database né React: li usano la
 * pagina /prezzi-all-ingrosso, l'anteprima in home e i test.
 *
 * Regole, le stesse del resto del sito:
 * - i giorni sono stringhe "AAAA-MM-GG" e si fanno i conti con Date.UTC: nessun
 *   fuso orario può spostare un giorno;
 * - un dato che non si può calcolare è `null`, mai zero: la UI scrive «—»;
 * - nessuna interpolazione: le medie sono sui giorni PRESENTI e dicono
 *   quanti sono (`days`); un confronto si fa solo se il giorno di
 *   riferimento esiste entro la tolleranza (REFERENCE_TOLERANCE_DAYS).
 */

export type WholesaleMarket = "pun" | "igi";

/** Un giorno e il suo prezzo medio, €/MWh. */
export interface WholesalePoint {
  /** "AAAA-MM-GG". */
  day: string;
  value: number;
}

export const WINDOW_RECENT_DAYS = 30;
export const WINDOW_YEAR_DAYS = 365;
/** Quanti giorni oltre la data di riferimento si accetta di cercare il valore di confronto. */
export const REFERENCE_TOLERANCE_DAYS = 7;
/** Finestra del grafico del PUN: dichiarata in pagina. */
export const PUN_CHART_DAYS = 400;

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function toUtc(day: string): number {
  const m = DAY_RE.exec(day);
  if (!m) return Number.NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Somma `n` giorni (anche negativi) a un giorno "AAAA-MM-GG". */
export function addDays(day: string, n: number): string {
  return fromUtc(toUtc(day) + n * 86_400_000);
}

/** Lo stesso giorno un anno prima; il 29 febbraio diventa il 28. */
export function sameDayLastYear(day: string): string {
  const m = DAY_RE.exec(day);
  if (!m) return day;
  const y = Number(m[1]) - 1;
  const d = m[2] === "02" && m[3] === "29" ? "28" : m[3];
  return `${y}-${m[2]}-${d}`;
}

function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Ordina per giorno, tiene un solo valore per giorno (l'ultimo) e scarta i non finiti. */
export function normalizePoints(points: WholesalePoint[]): WholesalePoint[] {
  const byDay = new Map<string, number>();
  for (const p of points) {
    if (Number.isFinite(p.value) && !Number.isNaN(toUtc(p.day))) byDay.set(p.day, p.value);
  }
  return [...byDay.entries()]
    .map(([day, value]) => ({ day, value }))
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

/** Un valore con la data a cui si riferisce. */
export interface DatedValue {
  day: string;
  value: number;
}

/** Una media con il numero di giorni effettivi che la compongono. */
export interface MeanValue {
  value: number;
  days: number;
}

/** Media di un anno solare, con i giorni presenti e quelli attesi. */
export interface YearMean extends MeanValue {
  year: number;
  /** 365 o 366: se `days` è minore, la media è parziale. */
  expectedDays: number;
}

export interface MarketSummary {
  latest: DatedValue | null;
  /** Media dei giorni presenti negli ultimi 30 giorni (finestra che finisce all'ultimo dato). */
  mean30: MeanValue | null;
  /** Variazione % dell'ultimo valore rispetto a ~30 giorni prima; `null` se manca il confronto. */
  change30Pct: number | null;
  /** Dal quale giorno è stato preso il valore di confronto a 30 giorni. */
  change30From: string | null;
  /** Variazione % rispetto allo stesso giorno dell'anno prima; `null` se lo storico non c'è. */
  changeYearPct: number | null;
  changeYearFrom: string | null;
  /** Minimo e massimo degli ultimi 365 giorni (finestra che finisce all'ultimo dato). */
  min365: DatedValue | null;
  max365: DatedValue | null;
  /** Media dell'anno solare dell'ultimo dato (anno in corso, di norma parziale). */
  meanCurrentYear: YearMean | null;
  /** Media dell'anno solare precedente. */
  meanPreviousYear: YearMean | null;
}

/** Il primo punto con giorno ≥ `target`, entro la tolleranza e prima di `before`. */
function firstOnOrAfter(points: WholesalePoint[], target: string, before: string): WholesalePoint | null {
  const limit = addDays(target, REFERENCE_TOLERANCE_DAYS);
  for (const p of points) {
    if (p.day < target) continue;
    if (p.day >= before || p.day > limit) return null;
    return p;
  }
  return null;
}

/** Variazione %; `null` se la base non è positiva (con zero o negativi una % non ha senso). */
export function changePct(value: number, base: number): number | null {
  if (!Number.isFinite(value) || !Number.isFinite(base) || base <= 0) return null;
  return ((value - base) / base) * 100;
}

function yearMean(points: WholesalePoint[], year: number): YearMean | null {
  const prefix = `${year}-`;
  const values = points.filter((p) => p.day.startsWith(prefix)).map((p) => p.value);
  const m = mean(values);
  if (m === null) return null;
  return { year, value: m, days: values.length, expectedDays: isLeap(year) ? 366 : 365 };
}

function extreme(points: WholesalePoint[], pick: "min" | "max"): DatedValue | null {
  let best: WholesalePoint | null = null;
  for (const p of points) {
    // A parità vince il primo giorno in ordine cronologico.
    if (best === null || (pick === "min" ? p.value < best.value : p.value > best.value)) best = p;
  }
  return best ? { day: best.day, value: best.value } : null;
}

/** Sintesi di un mercato; con serie vuota tutti i campi sono `null`. */
export function summarizeMarket(input: WholesalePoint[]): MarketSummary {
  const points = normalizePoints(input);
  const last = points.at(-1);
  if (!last) {
    return {
      latest: null,
      mean30: null,
      change30Pct: null,
      change30From: null,
      changeYearPct: null,
      changeYearFrom: null,
      min365: null,
      max365: null,
      meanCurrentYear: null,
      meanPreviousYear: null,
    };
  }

  const recentFrom = addDays(last.day, -(WINDOW_RECENT_DAYS - 1));
  const recent = points.filter((p) => p.day >= recentFrom).map((p) => p.value);
  const m30 = mean(recent);

  const ref30 = firstOnOrAfter(points, addDays(last.day, -WINDOW_RECENT_DAYS), last.day);
  const refYear = firstOnOrAfter(points, sameDayLastYear(last.day), last.day);

  const yearFrom = addDays(last.day, -(WINDOW_YEAR_DAYS - 1));
  const lastYear = points.filter((p) => p.day >= yearFrom);

  const year = Number(last.day.slice(0, 4));
  return {
    latest: { day: last.day, value: last.value },
    mean30: m30 === null ? null : { value: m30, days: recent.length },
    change30Pct: ref30 ? changePct(last.value, ref30.value) : null,
    change30From: ref30 && changePct(last.value, ref30.value) !== null ? ref30.day : null,
    changeYearPct: refYear ? changePct(last.value, refYear.value) : null,
    changeYearFrom: refYear && changePct(last.value, refYear.value) !== null ? refYear.day : null,
    min365: extreme(lastYear, "min"),
    max365: extreme(lastYear, "max"),
    meanCurrentYear: yearMean(points, year),
    meanPreviousYear: yearMean(points, year - 1),
  };
}

// ─── Serie per i grafici ────────────────────────────────────────────────

export interface WholesaleChartPoint {
  date: string;
  value: number;
}

/**
 * Serie del grafico: i punti {date, value} in ordine. Con `lastDays` tiene
 * solo i giorni che cadono negli ultimi N giorni di calendario a partire
 * dall'ultimo dato (finestra di calendario, non «gli ultimi N punti»: un
 * buco non allunga la finestra).
 */
export function buildChartSeries(input: WholesalePoint[], lastDays?: number): WholesaleChartPoint[] {
  const points = normalizePoints(input);
  const last = points.at(-1);
  if (!last) return [];
  const from = lastDays === undefined ? null : addDays(last.day, -(lastDays - 1));
  return points
    .filter((p) => from === null || p.day >= from)
    .map((p) => ({ date: p.day, value: p.value }));
}

// ─── Tabella mensile ────────────────────────────────────────────────────

export interface MonthMean extends MeanValue {
  /** Giorni del mese di calendario: se `days` è minore la media è parziale. */
  expectedDays: number;
}

export interface MonthlyRow {
  /** "AAAA-MM". */
  month: string;
  pun: MonthMean | null;
  igi: MonthMean | null;
}

function monthMean(points: WholesalePoint[], month: string): MonthMean | null {
  const values = points.filter((p) => p.day.startsWith(`${month}-`)).map((p) => p.value);
  const m = mean(values);
  if (m === null) return null;
  const [y, mo] = month.split("-").map(Number);
  return { value: m, days: values.length, expectedDays: daysInMonth(y, mo) };
}

/**
 * Le medie mensili degli ultimi `months` mesi di calendario (il più recente
 * per primo), terminando col mese dell'ultimo dato fra i due mercati. Un
 * mese senza giorni di un mercato è `null` (IGI prima del luglio 2023). Il
 * mese in corso è parziale e lo dice `days < expectedDays`.
 */
export function buildMonthlyTable(
  punInput: WholesalePoint[],
  igiInput: WholesalePoint[],
  months = 12
): MonthlyRow[] {
  const pun = normalizePoints(punInput);
  const igi = normalizePoints(igiInput);
  const lastDay = [pun.at(-1)?.day, igi.at(-1)?.day].filter((d): d is string => !!d).sort().at(-1);
  if (!lastDay) return [];
  let y = Number(lastDay.slice(0, 4));
  let m = Number(lastDay.slice(5, 7));
  const rows: MonthlyRow[] = [];
  for (let i = 0; i < months; i++) {
    const month = `${y}-${String(m).padStart(2, "0")}`;
    rows.push({ month, pun: monthMean(pun, month), igi: monthMean(igi, month) });
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return rows;
}
