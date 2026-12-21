import { getLatestFuelPrices } from "@/lib/db/queries";

/**
 * Endpoint pubblico in sola lettura: espone in JSON gli stessi ultimi
 * prezzi mostrati sulla dashboard, per chi vuole riusarli in altri
 * progetti. CORS aperto a qualunque origine perché è pensato proprio per
 * il consumo da browser di terze parti; non c'è nessun dato personale né
 * operazione di scrittura.
 *
 * I prezzi sono i valori GREZZI come salvati dalla fonte. `price` è
 * numerico, le date sono ISO 8601 in UTC.
 *
 * Le materie prime globali (Alpha Vantage) non sono più pubblicate: i
 * termini della fonte non consentono la ridistribuzione pubblica.
 *
 * CACHE: come /api/history, i prezzi cambiano al massimo qualche volta al
 * giorno (i cron). La CDN di Vercel può tenere la risposta per un'ora
 * (`s-maxage=3600`) e servirla ancora per un giorno mentre la rinnova in
 * background (`stale-while-revalidate`). Senza, ogni richiesta pubblica
 * farebbe una query su Neon.
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
};

// Solo la risposta 200 si può mettere in cache: un errore non va tenuto in CDN.
const OK_HEADERS = { ...CORS_HEADERS, ...CACHE_HEADERS };

export const maxDuration = 10;

export async function GET() {
  try {
    const fuelPrices = await getLatestFuelPrices();

    const body = {
      generatedAt: new Date().toISOString(),
      fuelPrices: fuelPrices.map((f) => ({
        region: f.regionName,
        continent: f.continent,
        fuelType: f.fuelType,
        price: Number(f.price),
        currency: f.currency,
        recordedAt: f.recordedAt.toISOString(),
      })),
    };

    return Response.json(body, { headers: OK_HEADERS });
  } catch (err) {
    console.error("Errore in /api/data:", err);
    return Response.json(
      { error: "Dati non disponibili in questo momento" },
      { status: 500, headers: CORS_HEADERS },
    );
  }
}

// Preflight CORS: Next genererebbe un OPTIONS automatico, ma senza gli
// header Access-Control-*, quindi lo definiamo esplicitamente.
export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
