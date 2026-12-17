/**
 * GME — PUN Index GME (prezzo unico nazionale dell'elettricità, mercato del
 * giorno prima MGP), media GIORNALIERA in €/MWh.
 *
 * Fonte: API JSON interna `GmeEsitiPrezziME/API/item/GetMEPrezzi` del sito
 * mercatoelettrico.org; sessione, token e avvertenza legale (uso personale,
 * ridistribuzione solo con consenso scritto: info@mercatoelettrico.org,
 * citare «Gestore dei Mercati Energetici S.p.A.») in gmeSession.ts.
 *
 * Verificato il 17/12/2026: con `Granularita=h` la fonte restituisce una riga
 * per ora {df: AAAAMMGG, h: 1-24, p: €/MWh, qh}; `Granularita=g` torna vuoto,
 * quindi il giornaliero si calcola qui. Le righe vere di 2 giorni stanno in
 * `fixtures/gme-pun-2026-12-15_16.json`.
 *
 * METODO DEL VALORE SALVATO (da dichiarare nella UI): MEDIA ARITMETICA
 * SEMPLICE dei prezzi orari del giorno, NON pesata sui volumi, arrotondata
 * a 2 decimali. Non si salvano le ore (lo storico dal 2005 sarebbero 175k
 * righe, inutili per i grafici).
 *
 * `df` è la data del flusso in ora italiana, senza ora né fuso: la si
 * tratta come data di calendario e si salva a mezzanotte UTC dello stesso
 * giorno (nessuna conversione di fuso, quindi nessuno slittamento di giorno).
 *
 * GIORNO COMPLETO = tutte le ore del giorno. Nei due cambi d'ora italiani il
 * giorno ha 23 ore (ultima domenica di marzo) o 25 (ultima domenica di
 * ottobre): verificato sulla fonte (29/3/2026 → 23 righe, 25/10/2026 → 25).
 * Un giorno con meno ore del dovuto non è mediabile: si SCARTA e va nel
 * rapporto (`skipped`), non si salva una media su un campione parziale. Un
 * giorno con più ore del dovuto, un'ora ripetuta, una fuori da 1..N o un
 * prezzo non numerico sono invece risposte incoerenti: errore, non si
 * salva niente.
 */
import { GME_TIMEOUT_MS, gmeGetJson, isoToDate, openGmeSession, ymdToIso, type GmeModule } from "./gmeSession";

export const PUN_MODULE: GmeModule = {
  label: "prezzi PUN",
  path: "/DesktopModules/GmeEsitiPrezziME/API/item/GetMEPrezzi",
  moduleId: "530",
  tabId: "48",
};

export type PunDailyPoint = {
  /** "AAAA-MM-GG", giorno italiano. */
  date: string;
  /** Mezzanotte UTC di `date`. */
  recordedAt: Date;
  /** Media semplice delle ore, €/MWh, 2 decimali. */
  price: number;
  /** Quante ore ha fatto la media (= ore del giorno). */
  hours: number;
};

export type PunSkippedDay = { date: string; hours: number; expected: number };

export type PunParseResult = { points: PunDailyPoint[]; skipped: PunSkippedDay[] };

// Un PUN fuori da questi estremi è un errore di unità o di parsing, non un
// prezzo (il massimo storico orario è ~870 €/MWh nel 2022; il minimo ha un
// tetto a zero). I limiti sono larghi apposta.
const MIN_PRICE = -500;
const MAX_PRICE = 4000;

/** L'ultima domenica del mese (0-based) come giorno del mese. */
function lastSunday(year: number, month: number): number {
  const last = new Date(Date.UTC(year, month + 1, 0));
  return last.getUTCDate() - last.getUTCDay();
}

/**
 * Ore del giorno di calendario italiano: 23 l'ultima domenica di marzo,
 * 25 l'ultima di ottobre, 24 negli altri giorni (regola UE in vigore dal
 * 1996; la fonte parte dal 2005).
 */
export function expectedHours(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  if (m === 3 && d === lastSunday(y, 2)) return 23;
  if (m === 10 && d === lastSunday(y, 9)) return 25;
  return 24;
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Risposta di `GetMEPrezzi` (ore) → una media per giorno completo. Pura:
 * niente rete, niente database. Una risposta vuota NON è un errore qui (un
 * intervallo senza dati ancora pubblicati è normale): lo decide chi chiama.
 */
export function parseGmePun(json: unknown): PunParseResult {
  const where = "GME prezzi PUN";
  if (!Array.isArray(json)) {
    throw new Error(`${where}: la risposta non è un array JSON (trovato ${json === null ? "null" : typeof json}): ${JSON.stringify(json)?.slice(0, 200)}`);
  }

  const byDay = new Map<string, Map<number, number>>();
  json.forEach((row: unknown, i: number) => {
    if (typeof row !== "object" || row === null) throw new Error(`${where}: riga ${i} non è un oggetto`);
    const r = row as Record<string, unknown>;
    for (const f of ["df", "h", "p"]) {
      if (!(f in r)) throw new Error(`${where}: riga ${i} senza il campo "${f}" (campi: ${Object.keys(r).join(", ")})`);
    }
    const date = ymdToIso(`${where}, riga ${i}`, r.df);
    if (typeof r.h !== "number" || !Number.isInteger(r.h)) throw new Error(`${where}: ${date}, riga ${i}, ora non valida ${JSON.stringify(r.h)}`);
    if (typeof r.p !== "number" || !Number.isFinite(r.p) || r.p < MIN_PRICE || r.p > MAX_PRICE) {
      throw new Error(`${where}: ${date} ora ${r.h}, prezzo non plausibile ${JSON.stringify(r.p)} (atteso €/MWh fra ${MIN_PRICE} e ${MAX_PRICE})`);
    }
    const day = byDay.get(date) ?? new Map<number, number>();
    if (day.has(r.h)) throw new Error(`${where}: ${date} ora ${r.h} ripetuta`);
    day.set(r.h, r.p);
    byDay.set(date, day);
  });

  const points: PunDailyPoint[] = [];
  const skipped: PunSkippedDay[] = [];
  for (const date of [...byDay.keys()].sort()) {
    const day = byDay.get(date)!;
    const expected = expectedHours(date);
    for (const h of day.keys()) {
      if (h < 1 || h > expected) {
        throw new Error(`${where}: ${date} ha l'ora ${h} ma il giorno ha ${expected} ore`);
      }
    }
    if (day.size < expected) {
      skipped.push({ date, hours: day.size, expected });
      continue;
    }
    const sum = [...day.values()].reduce((a, b) => a + b, 0);
    points.push({ date, recordedAt: isoToDate(date), price: round2(sum / day.size), hours: day.size });
  }
  return { points, skipped };
}

const ymd = (d: Date) => d.toISOString().slice(0, 10).replaceAll("-", "");

/**
 * Scarica i giorni da `from` a `to` (compresi, date UTC a mezzanotte) con
 * UNA sessione fresca e UNA chiamata. Se la fonte non restituisce nessuna
 * riga: errore (per il cron è un guasto; il backfill, che sa di chiedere
 * intervalli che possono essere vuoti, lo vede dal messaggio).
 */
export async function fetchGmePun(from: Date, to: Date, timeoutMs = GME_TIMEOUT_MS): Promise<PunParseResult> {
  if (from.getTime() > to.getTime()) throw new Error(`GME prezzi PUN: intervallo al contrario (${ymd(from)} > ${ymd(to)})`);
  const session = await openGmeSession(timeoutMs);
  const json = await gmeGetJson(
    session,
    PUN_MODULE,
    { DataInizio: ymd(from), DataFine: ymd(to), Granularita: "h", Mercato: "MGP", Zona: "PUN", Tipologia: "PUN" },
    timeoutMs
  );
  const result = parseGmePun(json);
  if (Array.isArray(json) && json.length === 0) {
    throw new Error(`GME prezzi PUN: nessun dato per ${ymd(from)}–${ymd(to)} (risposta vuota)`);
  }
  return result;
}

/**
 * Intervallo del cron: gli ultimi 7 giorni (ritardi e revisioni) fino a
 * domani compreso. Il PUN del giorno D+1 esce nel pomeriggio di D: se
 * domani non c'è ancora, la fonte semplicemente non lo restituisce.
 */
export function cronPunRange(now: Date): { from: Date; to: Date } {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const DAY = 86_400_000;
  return { from: new Date(today - 7 * DAY), to: new Date(today + DAY) };
}
