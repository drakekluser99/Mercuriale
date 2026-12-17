import { NextRequest, NextResponse } from "next/server";
import { runEurostatEnergyJob } from "@/lib/fetchers/runEurostatEnergyJob";
import { isAuthorizedCronRequest } from "@/lib/cronAuth";

/**
 * Luce e gas in casa delle famiglie: Eurostat `nrg_pc_204` e `nrg_pc_202`
 * (17 dic 2026).
 *
 * CADENZA: ogni giorno alle 16 UTC (vercel.json), anche se il dato è
 * SEMESTRALE. Eurostat pubblica un semestre a metà del semestre dopo (2026-S1
 * uscito il 19/10/2026) e le date non sono fisse: con un controllo al
 * giorno il dato arriva il giorno stesso, e negli altri giorni l'upsert
 * riscrive le stesse righe senza novità. L'API è pubblica e senza limiti
 * dichiarati; sono due richieste da pochi KB.
 */

// Due richieste in parallelo con timeout di 20 s (eurostatEnergy.ts), più
// il salvataggio: sotto questo limite.
export const maxDuration = 30;

export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
  }

  const result = await runEurostatEnergyJob();
  if (!result.ok) {
    return NextResponse.json({ error: "Fetch fallito" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, saved: result.saved, corrections: result.corrections });
}
