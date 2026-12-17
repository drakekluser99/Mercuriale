import { and, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { householdEnergyPrices } from "@/lib/db/schema";
import {
  isCorrection,
  latestOf,
  logCorrectionIfChanged,
  toNumberOrNull,
  type CorrectionCandidate,
} from "./correctionsLog";
import { periodToDate, type HouseholdEnergyPoint } from "./eurostatEnergy";

/**
 * Salva i prezzi energia delle famiglie (Eurostat) in
 * `household_energy_prices`. Stesso schema di saveNicPoints: INSERT a
 * blocchi con upsert sul vincolo unico (Paese, combustibile, tasse,
 * semestre). Il cron richiede ogni giorno gli ultimi anni: le righe già
 * salvate si riscrivono, nessuna si duplica.
 *
 * Prima di scrivere legge, con UNA query, le righe già salvate per gli
 * stessi semestri, per registrare in `data_corrections` le revisioni di
 * Eurostat (un prezzo già salvato che la fonte ripubblica diverso). Solo nel
 * cron (`logCorrections: true`): il backfill è la prima scrittura dello
 * storico, non una revisione.
 *
 * `saved` conta le righe TOCCATE, non quelle nuove (convenzione di
 * `points_saved`); per sapere se è uscito un semestre nuovo si guarda
 * `latestRecordedAt`.
 */
const CHUNK_SIZE = 500;
const TABLE = "household_energy_prices";

export type SavedEnergyRow = {
  geo: string;
  fuelType: string;
  taxIncluded: boolean;
  recordedAt: Date;
  price: string;
};

const rowKey = (geo: string, fuelType: string, taxIncluded: boolean, recordedAt: Date) =>
  `${geo}|${fuelType}|${taxIncluded}|${recordedAt.toISOString()}`;

/**
 * Confronta i punti in arrivo con le righe già salvate. Pura: elenca i
 * candidati (uno per punto già presente); che siano DAVVERO diversi lo
 * decide `logCorrectionIfChanged`, con la sua tolleranza.
 */
export function compareWithSaved(
  points: readonly HouseholdEnergyPoint[],
  saved: readonly SavedEnergyRow[],
  source: string,
  runId: number | null
): CorrectionCandidate[] {
  const byKey = new Map(saved.map((r) => [rowKey(r.geo, r.fuelType, r.taxIncluded, r.recordedAt), r]));
  const candidates: CorrectionCandidate[] = [];
  for (const p of points) {
    const recordedAt = periodToDate(p.period);
    const old = byKey.get(rowKey(p.geo, p.fuelType, p.taxIncluded, recordedAt));
    if (!old) continue;
    candidates.push({
      tableName: TABLE,
      entityLabel: `${p.fuelType === "gas" ? "Gas" : "Elettricità"} famiglie ${p.geo} (${p.taxIncluded ? "con tasse" : "senza tasse"})`,
      field: "price",
      oldValue: toNumberOrNull(old.price),
      newValue: p.price,
      recordedAt,
      source,
      runId,
    });
  }
  return candidates;
}

export async function saveHouseholdEnergyPrices(
  points: readonly HouseholdEnergyPoint[],
  source: string,
  runId: number | null,
  { logCorrections }: { logCorrections: boolean }
): Promise<{ saved: number; corrections: number; latestRecordedAt: Date | null }> {
  if (points.length === 0) return { saved: 0, corrections: 0, latestRecordedAt: null };

  const dates = points.map((p) => periodToDate(p.period));
  const first = new Date(Math.min(...dates.map((d) => d.getTime())));
  const latestRecordedAt = latestOf(dates);
  const geos = [...new Set(points.map((p) => p.geo))];
  const fuels = [...new Set(points.map((p) => p.fuelType))];

  // Una query sola per tutte le righe del periodo: con il driver neon-http
  // ogni query è una richiesta HTTP.
  const existing = await db
    .select({
      geo: householdEnergyPrices.geo,
      fuelType: householdEnergyPrices.fuelType,
      taxIncluded: householdEnergyPrices.taxIncluded,
      recordedAt: householdEnergyPrices.recordedAt,
      price: householdEnergyPrices.price,
    })
    .from(householdEnergyPrices)
    .where(
      and(
        inArray(householdEnergyPrices.geo, geos),
        inArray(householdEnergyPrices.fuelType, fuels),
        gte(householdEnergyPrices.recordedAt, first),
        lte(householdEnergyPrices.recordedAt, latestRecordedAt!)
      )
    );
  const candidates = compareWithSaved(points, existing, source, runId);

  const retrievedAt = new Date();
  let saved = 0;
  for (let i = 0; i < points.length; i += CHUNK_SIZE) {
    const chunk = points.slice(i, i + CHUNK_SIZE);
    await db
      .insert(householdEnergyPrices)
      .values(
        chunk.map((p) => ({
          geo: p.geo,
          fuelType: p.fuelType,
          taxIncluded: p.taxIncluded,
          price: p.price.toString(),
          period: p.period,
          recordedAt: periodToDate(p.period),
          retrievedAt,
          fetchRunId: runId,
          source,
        }))
      )
      .onConflictDoUpdate({
        target: [
          householdEnergyPrices.geo,
          householdEnergyPrices.fuelType,
          householdEnergyPrices.taxIncluded,
          householdEnergyPrices.recordedAt,
        ],
        set: {
          // `excluded.*`: ogni riga dell'INSERT ha il suo valore (vedi
          // CLAUDE.md, savePricePointsBulk).
          price: sql`excluded.price`,
          retrievedAt: sql`excluded.retrieved_at`,
          // Il backfill scrive senza run e non cancella l'id del cron.
          fetchRunId: sql`coalesce(excluded.fetch_run_id, ${householdEnergyPrices.fetchRunId})`,
        },
      });
    saved += chunk.length;
  }

  // Le correzioni si registrano DOPO il salvataggio: il logging non fa mai
  // fallire il fetch (vedi correctionsLog.ts).
  let corrections = 0;
  if (logCorrections) {
    for (const c of candidates.filter(isCorrection)) {
      corrections++;
      await logCorrectionIfChanged(c);
    }
  }

  return { saved, corrections, latestRecordedAt };
}
