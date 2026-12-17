import { cronSincePeriod, fetchEurostatEnergy } from "./eurostatEnergy";
import { saveHouseholdEnergyPrices } from "./saveHouseholdEnergyPrices";
import { startFetchRun, finishFetchRun, errorMessage } from "./fetchRunLog";

export const EUROSTAT_ENERGY_SOURCE = "eurostat_energy";
export const EUROSTAT_ENERGY_JOB = "fetch-eurostat-energy";

export type EurostatEnergyJobResult =
  | { ok: true; runId: number | null; saved: number; corrections: number; latestRecordedAt: Date | null }
  | { ok: false; runId: number | null; error: string };

/**
 * Un'esecuzione completa del cron: apre il record in `fetch_runs`,
 * scarica, salva, chiude il record con l'esito. Separata dalla route per
 * lo stesso motivo di runNicJob: la usa anche lo script di backfill
 * (`--cron`), così la prova a mano esegue lo STESSO codice.
 *
 * Non lancia: restituisce l'esito, già registrato in `fetch_runs`.
 */
export async function runEurostatEnergyJob(now: Date = new Date()): Promise<EurostatEnergyJobResult> {
  const runId = await startFetchRun(EUROSTAT_ENERGY_SOURCE, EUROSTAT_ENERGY_JOB);
  try {
    // Prima si scarica e si controlla tutto (due dataset, Paesi chiave
    // presenti), poi si scrive: una risposta incompleta non arriva al database.
    const points = await fetchEurostatEnergy(cronSincePeriod(now));
    const { saved, corrections, latestRecordedAt } = await saveHouseholdEnergyPrices(
      points,
      EUROSTAT_ENERGY_SOURCE,
      runId,
      { logCorrections: true }
    );
    await finishFetchRun(runId, { ok: true, pointsSaved: saved, latestRecordedAt });
    return { ok: true, runId, saved, corrections, latestRecordedAt };
  } catch (err) {
    console.error(`Errore nel cron ${EUROSTAT_ENERGY_JOB}:`, err);
    const error = errorMessage(err);
    await finishFetchRun(runId, { ok: false, errorText: error });
    return { ok: false, runId, error };
  }
}
