import { NextRequest, NextResponse } from "next/server";
import { runGmePunJob } from "@/lib/fetchers/runGmePunJob";
import { isAuthorizedCronRequest } from "@/lib/cronAuth";

/**
 * PUN elettricità (GME), media giornaliera in €/MWh (17 dic 2026).
 * Fonte: API interna di mercatoelettrico.org (vedi gmeSession.ts per
 * l'avvertenza sull'uso dei dati).
 *
 * CADENZA: ogni giorno alle 18 UTC. Il PUN di D+1 esce nel pomeriggio di D
 * (dopo l'esito del MGP), quindi a quell'ora c'è già anche «domani».
 * Si riscaricano gli ultimi 7 giorni (ritardi e revisioni).
 */

// Pagina + una chiamata + salvataggio: misurati ~2-3 s; ciascuna richiesta
// ha un timeout di 25 s (gmeSession.ts), il caso peggiore sta in 60.
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
  }

  const result = await runGmePunJob();
  if (!result.ok) {
    return NextResponse.json({ error: "Fetch fallito" }, { status: 500 });
  }
  return NextResponse.json({
    ok: true,
    saved: result.saved,
    corrections: result.corrections,
    skipped: result.skipped.length,
  });
}
