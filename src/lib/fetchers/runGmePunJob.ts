import { cronPunRange, fetchGmePun, type PunSkippedDay } from "./gmePun";
import { saveWholesalePrices } from "./saveWholesalePrices";
import { startFetchRun, finishFetchRun, errorMessage } from "./fetchRunLog";

export const GME_PUN_SOURCE = "gme_pun";
export const GME_PUN_JOB = "fetch-pun-prices";

export type GmePunJobResult =
  | { ok: true; runId: number | null; saved: number; corrections: number; latestRecordedAt: Date | null; skipped: PunSkippedDay[] }
  | { ok: false; runId: number | null; error: string };

/**
 * Un'esecuzione completa del cron PUN (GME): apre il record in
 * `fetch_runs`, scarica gli ultimi 7 giorni fino a domani, salva le medie
 * giornaliere dei giorni completi, chiude il record. Usata anche da
 * `backfill-gme-pun.ts --cron`. Non lancia: restituisce l'esito.
 *
 * I giorni incompleti (di solito «domani» a metà pubblicazione) vengono
 * scartati e restituiti in `skipped`, non sono un errore. Se NESSUN giorno è
 * completo invece sì: vorrebbe dire che la fonte è cambiata.
 */
export async function runGmePunJob(now: Date = new Date()): Promise<GmePunJobResult> {
  const runId = await startFetchRun(GME_PUN_SOURCE, GME_PUN_JOB);
  try {
    const { from, to } = cronPunRange(now);
    const { points, skipped } = await fetchGmePun(from, to);
    if (points.length === 0) {
      throw new Error(
        `GME prezzi PUN: nessun giorno completo nell'intervallo (scartati: ${skipped.map((s) => `${s.date} ${s.hours}/${s.expected} ore`).join(", ") || "nessuno"})`
      );
    }
    const { saved, corrections, latestRecordedAt } = await saveWholesalePrices(
      "pun",
      points.map((p) => ({ recordedAt: p.recordedAt, price: p.price })),
      GME_PUN_SOURCE,
      runId,
      { logCorrections: true }
    );
    await finishFetchRun(runId, { ok: true, pointsSaved: saved, latestRecordedAt });
    return { ok: true, runId, saved, corrections, latestRecordedAt, skipped };
  } catch (err) {
    console.error(`Errore nel cron ${GME_PUN_JOB}:`, err);
    const error = errorMessage(err);
    await finishFetchRun(runId, { ok: false, errorText: error });
    return { ok: false, runId, error };
  }
}
