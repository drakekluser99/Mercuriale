/**
 * `fetch` con un tetto di tempo esplicito e un errore leggibile.
 *
 * Perché non basta `maxDuration` della route: quando la funzione viene uccisa
 * dalla piattaforma il run resta "interrotto" e in `fetch_runs.error_text` non
 * arriva niente di utile. Con il timeout il run fallisce in modo pulito con
 * "la fonte X non ha risposto entro N secondi" e il cron del giorno dopo riprova.
 *
 * Stessa forma di `fetchEia` in `eiaUs.ts`, che era già scritto così.
 *
 * `leggiBodyConTimeout` copre il secondo tempo: il segnale vale anche mentre si
 * legge il corpo, così un server che manda le intestazioni e poi si ferma
 * produce un messaggio leggibile invece di un `AbortError` nudo.
 * `leggiJsonConTimeout` e `leggiTestoConTimeout` fanno lo stesso per le letture
 * `res.json()` e `res.text()`.
 */

export interface TimeoutFonte {
  /** Nome leggibile della fonte, per il messaggio d'errore. */
  fonte: string;
  /** Tetto in millisecondi. */
  ms: number;
}

/**
 * Legge il corpo della risposta con lo stesso tetto di tempo: il segnale resta
 * attivo finché il corpo non è consumato, ma se scade qui l'errore nasce fuori
 * dal `fetch` e senza questo wrapper avrebbe un messaggio generico.
 */
export async function leggiBodyConTimeout(
  risposta: Response,
  { fonte, ms }: TimeoutFonte,
): Promise<ArrayBuffer> {
  try {
    return await risposta.arrayBuffer();
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError")
    ) {
      throw new Error(
        `${fonte}: il file ha smesso di arrivare dopo ${ms / 1000} secondi`,
      );
    }
    throw err;
  }
}

function eTempoScaduto(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === "TimeoutError" || err.name === "AbortError")
  );
}

/**
 * Come `leggiBodyConTimeout`, ma per `res.json()`. Solo il tempo scaduto viene
 * riscritto: un JSON non valido resta l'errore di parsing originale.
 */
export async function leggiJsonConTimeout<T>(
  risposta: Response,
  { fonte, ms }: TimeoutFonte,
): Promise<T> {
  try {
    return (await risposta.json()) as T;
  } catch (err) {
    if (eTempoScaduto(err)) {
      throw new Error(
        `${fonte}: la risposta ha smesso di arrivare dopo ${ms / 1000} secondi`,
      );
    }
    throw err;
  }
}

/** Come `leggiBodyConTimeout`, ma per `res.text()`. */
export async function leggiTestoConTimeout(
  risposta: Response,
  { fonte, ms }: TimeoutFonte,
): Promise<string> {
  try {
    return await risposta.text();
  } catch (err) {
    if (eTempoScaduto(err)) {
      throw new Error(
        `${fonte}: la risposta ha smesso di arrivare dopo ${ms / 1000} secondi`,
      );
    }
    throw err;
  }
}

export async function fetchConTimeout(
  url: string,
  { fonte, ms }: TimeoutFonte,
  // Opzioni extra del fetch (es. `cache: "no-store"`); il `signal` è sempre nostro.
  init: Omit<RequestInit, "signal"> = {},
): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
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
