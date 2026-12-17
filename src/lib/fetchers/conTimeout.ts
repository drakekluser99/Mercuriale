/**
 * `fetch` con un tetto di tempo esplicito e un errore leggibile.
 *
 * Perché non basta `maxDuration` della route: quando la funzione viene uccisa
 * dalla piattaforma il run resta "interrotto" e in `fetch_runs.error_text` non
 * arriva niente di utile. Con il timeout il run fallisce in modo pulito con
 * "la fonte X non ha risposto entro N secondi" e il cron del giorno dopo riprova.
 *
 * Stessa forma di `fetchEia` in `eiaUs.ts`, che era già scritto così.
 */

export interface TimeoutFonte {
  /** Nome leggibile della fonte, per il messaggio d'errore. */
  fonte: string;
  /** Tetto in millisecondi. */
  ms: number;
}

export async function fetchConTimeout(
  url: string,
  { fonte, ms }: TimeoutFonte,
): Promise<Response> {
  try {
    return await fetch(url, { signal: AbortSignal.timeout(ms) });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError")
    ) {
      throw new Error(`${fonte}: nessuna risposta entro ${ms / 1000} secondi`);
    }
    throw err;
  }
}
