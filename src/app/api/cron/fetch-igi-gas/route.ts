import { NextRequest, NextResponse } from "next/server";
import { runGmeIgiJob } from "@/lib/fetchers/runGmeIgiJob";
import { isAuthorizedCronRequest } from "@/lib/cronAuth";

/**
 * Indice IGI del gas al PSV (GME), €/MWh giornaliero (17 dic 2026).
 * Fonte: API interna di mercatoelettrico.org (vedi gmeSession.ts per
 * l'avvertenza sull'uso dei dati).
 *
 * CADENZA: ogni giorno alle 17 UTC. L'indice si forma nella fascia
 * 17:15–17:30 (ora italiana) e il giorno stesso è già pubblicato; si
 * riscaricano mese corrente e precedente per le revisioni.
 */

// Pagina + due chiamate (due mesi) + salvataggio: ~2-3 s. Tre richieste
// con timeout di 9 s l'una (runGmeIgiJob.ts) stanno nei 30 s.
export const maxDuration = 30;

export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
  }

  const result = await runGmeIgiJob();
  if (!result.ok) {
    return NextResponse.json({ error: "Fetch fallito" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, saved: result.saved, corrections: result.corrections });
}
