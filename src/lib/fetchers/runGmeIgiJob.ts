import { cronIgiMonths, fetchGmeIgi } from "./gmeIgi";
import { saveWholesalePrices } from "./saveWholesalePrices";
import { startFetchRun, finishFetchRun, errorMessage } from "./fetchRunLog";

// Tre richieste in fila (pagina + due mesi) devono stare nei 30 s di
// `maxDuration` della rotta: 9 s l'una, in pratica rispondono in ~1 s.
const IGI_CRON_TIMEOUT_MS = 9_000;

export const GME_IGI_SOURCE = "gme_igi";
export const GME_IGI_JOB = "fetch-igi-gas";

export type GmeIgiJobResult =
  | { ok: true; runId: number | null; saved: number; corrections: number; latestRecordedAt: Date | null }
  | { ok: false; runId: number | null; error: string };

/**
 * Un'esecuzione completa del cron IGI (GME): mese corrente e precedente
 * (mese su mese, per catturare le revisioni), salvataggio, record in
 * `fetch_runs`. Usata anche da `backfill-gme-igi.ts --cron`. Non lancia.
 *
 * Il mese precedente ha sempre dati (dal luglio 2023): se entrambi i mesi
 * tornano vuoti la fonte è guasta o cambiata, e il run è rosso. Il mese
 * corrente vuoto da solo non lo è (il giorno 1, prima della pubblicazione).
 */
export async function runGmeIgiJob(now: Date = new Date()): Promise<GmeIgiJobResult> {
  const runId = await startFetchRun(GME_IGI_SOURCE, GME_IGI_JOB);
  try {
    const points = await fetchGmeIgi(cronIgiMonths(now), IGI_CRON_TIMEOUT_MS);
    if (points.length === 0) throw new Error("GME indice IGI: nessun dato per il mese corrente né per il precedente (risposte vuote)");
    const { saved, corrections, latestRecordedAt } = await saveWholesalePrices(
      "igi",
      points.map((p) => ({ recordedAt: p.recordedAt, price: p.price })),
      GME_IGI_SOURCE,
      runId,
      { logCorrections: true }
    );
    await finishFetchRun(runId, { ok: true, pointsSaved: saved, latestRecordedAt });
    return { ok: true, runId, saved, corrections, latestRecordedAt };
  } catch (err) {
    console.error(`Errore nel cron ${GME_IGI_JOB}:`, err);
    const error = errorMessage(err);
    await finishFetchRun(runId, { ok: false, errorText: error });
    return { ok: false, runId, error };
  }
}
