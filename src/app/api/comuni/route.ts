import { unstable_cache } from "next/cache";
import { NextResponse } from "next/server";
import registry from "@/data/comuni.json";
import { encodeComune, type ComuniResponse } from "@/lib/comuni";
import { downloadMimitFiles } from "@/lib/fetchers/mimit";
import { aggregateComuni } from "@/lib/fetchers/mimitComuni";
import { parseExtractedOn } from "@/lib/fetchers/mimitExtractedOn";

/**
 * GET /api/comuni — benzina e gasolio per comune, per la mappa 3D di
 * /italia. La chiede il browser solo quando la mappa è in vista.
 *
 * Non legge il database: scarica i due file del MIMIT e li aggrega. Per non
 * farlo a ogni visita ci sono DUE cache:
 * - `unstable_cache`: il risultato vale 6 ore ed è condiviso fra tutte le
 *   richieste. È quella che protegge il MIMIT, perché non dipende dall'URL:
 *   aggiungere `?x=1` all'indirizzo aggira la CDN ma non questa. Se il
 *   rinnovo fallisce resta l'ultimo risultato buono.
 * - la CDN di Vercel, come per /api/data.
 *
 * La data dell'estrazione viaggia con i dati: può essere di un giorno più
 * recente di quella delle province (che si aggiornano col cron), e la mappa
 * le scrive entrambe.
 */

export const dynamic = "force-dynamic";
// I due file del MIMIT si scaricano in parallelo, con un tetto di 40 s l'uno
// (mimit.ts). Questo numero deve restare più alto: se scadesse prima lui,
// Vercel ucciderebbe la funzione e nel log non resterebbe quale file era lento.
export const maxDuration = 90;

// Stessa soglia del cron delle province: oltre, è il formato che è cambiato.
const MAX_ORPHAN_SHARE = 0.5;

const loadComuni = unstable_cache(
  async (): Promise<ComuniResponse> => {
    const files = await downloadMimitFiles();
    const extractedOn = parseExtractedOn(files.extractedOn);
    if (!extractedOn) {
      throw new Error(`Data di estrazione MIMIT non riconosciuta: ${JSON.stringify(files.extractedOn)}`);
    }

    const { comuni, diagnostics } = aggregateComuni(files, registry);
    console.log(
      `[comuni] estrazione=${files.extractedOn} comuni=${comuni.length} impianti=${diagnostics.stations} ` +
        `orfane=${diagnostics.orphanPriceRows}/${diagnostics.totalPriceRows} ` +
        `nomiSconosciuti=${diagnostics.unknownComuni.size} ${[...diagnostics.unknownComuni].slice(0, 10).join(", ")}`,
    );
    if (
      comuni.length === 0 ||
      diagnostics.orphanPriceRows > diagnostics.totalPriceRows * MAX_ORPHAN_SHARE
    ) {
      throw new Error("Troppi prezzi MIMIT senza comune: probabile cambio di formato");
    }
    return {
      extractedOn: extractedOn.toISOString().slice(0, 10),
      comuni: comuni.map(encodeComune),
    };
  },
  ["comuni-v1"],
  { revalidate: 6 * 60 * 60 },
);

export async function GET() {
  try {
    return NextResponse.json(await loadComuni(), {
      headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
    });
  } catch (err) {
    console.error("Errore in /api/comuni:", err);
    return NextResponse.json(
      { error: "Prezzi per comune non disponibili in questo momento" },
      { status: 500 },
    );
  }
}
