import { and, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { wholesalePrices } from "@/lib/db/schema";
import {
  isCorrection,
  latestOf,
  logCorrectionIfChanged,
  toNumberOrNull,
  type CorrectionCandidate,
} from "./correctionsLog";

/**
 * Salva i prezzi all'ingrosso GME (PUN e IGI) in `wholesale_prices`. Stesso
 * schema di saveHouseholdEnergyPrices: INSERT a blocchi con upsert sul
 * vincolo unico (mercato, giorno). Il cron richiede ogni giorno gli ultimi
 * giorni (PUN) o gli ultimi due mesi (IGI): le righe già salvate si
 * riscrivono, nessuna si duplica.
 *
 * Con `logCorrections` legge, con UNA query, le righe già salvate nello
 * stesso intervallo e registra in `data_corrections` le revisioni del GME.
 * Solo nel cron: il backfill è la prima scrittura dello storico.
 *
 * `saved` conta le righe TOCCATE (convenzione di `points_saved`).
 */
const CHUNK_SIZE = 500;
const TABLE = "wholesale_prices";

export type WholesaleMarket = "pun" | "igi";

export type WholesalePoint = { recordedAt: Date; price: number };

export type SavedWholesaleRow = { recordedAt: Date; price: string };

const MARKET_LABEL: Record<WholesaleMarket, string> = {
  pun: "PUN elettricità (media giornaliera)",
  igi: "IGI gas (PSV)",
};

/**
 * Confronta i punti in arrivo con le righe già salvate. Pura: elenca i
 * candidati (uno per punto già presente); che siano DAVVERO diversi lo
 * decide `isCorrection`/`logCorrectionIfChanged`, con la sua tolleranza.
 */
export function compareWithSaved(
  market: WholesaleMarket,
  points: readonly WholesalePoint[],
  saved: readonly SavedWholesaleRow[],
  source: string,
  runId: number | null
): CorrectionCandidate[] {
  const byTime = new Map(saved.map((r) => [r.recordedAt.getTime(), r]));
  const candidates: CorrectionCandidate[] = [];
  for (const p of points) {
    const old = byTime.get(p.recordedAt.getTime());
    if (!old) continue;
    candidates.push({
      tableName: TABLE,
      entityLabel: MARKET_LABEL[market],
      field: "price",
      oldValue: toNumberOrNull(old.price),
      newValue: p.price,
      recordedAt: p.recordedAt,
      source,
      runId,
    });
  }
  return candidates;
}

export async function saveWholesalePrices(
  market: WholesaleMarket,
  points: readonly WholesalePoint[],
  source: string,
  runId: number | null,
  { logCorrections }: { logCorrections: boolean }
): Promise<{ saved: number; corrections: number; latestRecordedAt: Date | null }> {
  if (points.length === 0) return { saved: 0, corrections: 0, latestRecordedAt: null };

  const dates = points.map((p) => p.recordedAt);
  const first = new Date(Math.min(...dates.map((d) => d.getTime())));
  const latestRecordedAt = latestOf(dates);

  let candidates: CorrectionCandidate[] = [];
  if (logCorrections) {
    // Una query sola per tutto l'intervallo: con il driver neon-http ogni
    // query è una richiesta HTTP.
    const existing = await db
      .select({ recordedAt: wholesalePrices.recordedAt, price: wholesalePrices.price })
      .from(wholesalePrices)
      .where(
        and(
          eq(wholesalePrices.market, market),
          gte(wholesalePrices.recordedAt, first),
          lte(wholesalePrices.recordedAt, latestRecordedAt!)
        )
      );
    candidates = compareWithSaved(market, points, existing, source, runId);
  }

  const retrievedAt = new Date();
  let saved = 0;
  for (let i = 0; i < points.length; i += CHUNK_SIZE) {
    const chunk = points.slice(i, i + CHUNK_SIZE);
    await db
      .insert(wholesalePrices)
      .values(
        chunk.map((p) => ({
          market,
          price: p.price.toFixed(2),
          recordedAt: p.recordedAt,
          retrievedAt,
          fetchRunId: runId,
          source,
        }))
      )
      .onConflictDoUpdate({
        target: [wholesalePrices.market, wholesalePrices.recordedAt],
        set: {
          // `excluded.*`: ogni riga dell'INSERT ha il suo valore (vedi
          // CLAUDE.md, savePricePointsBulk).
          price: sql`excluded.price`,
          retrievedAt: sql`excluded.retrieved_at`,
          // Il backfill scrive senza run e non cancella l'id del cron.
          fetchRunId: sql`coalesce(excluded.fetch_run_id, ${wholesalePrices.fetchRunId})`,
        },
      });
    saved += chunk.length;
  }

  // Le correzioni si registrano DOPO il salvataggio: il logging non fa mai
  // fallire il fetch (vedi correctionsLog.ts).
  let corrections = 0;
  for (const c of candidates.filter(isCorrection)) {
    corrections++;
    await logCorrectionIfChanged(c);
  }

  return { saved, corrections, latestRecordedAt };
}
