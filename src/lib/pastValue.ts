/**
 * "Quanto valeva N giorni fa?" su una serie di prezzi (15 set 2026).
 *
 * Serve al calcolatore d'impatto per il confronto nel tempo ("lo stesso
 * pieno un mese fa, un anno fa"). Funzione pura: riceve i punti già
 * ordinati per data, non tocca il database.
 *
 * Regole, scelte per non inventare nulla:
 * - si prende l'ultima rilevazione IN O PRIMA della data cercata, mai una
 *   successiva: "un mese fa" non può essere un dato di tre settimane fa;
 * - ma se quella rilevazione è troppo vecchia rispetto alla data cercata
 *   (più di `toleranceDays`), la risposta è `null`: un buco nello storico
 *   non diventa un confronto con un prezzo di mesi prima.
 */

import type { PricePoint } from "./priceHistory";

export function valueAtOrBefore(
  points: PricePoint[],
  target: Date,
  toleranceDays = 10,
): PricePoint | null {
  const targetIso = target.toISOString().slice(0, 10);
  let found: PricePoint | null = null;
  // I punti sono in ordine crescente: l'ultimo che non supera la data
  // cercata è quello giusto. Confronto fra stringhe ISO ("2026-08-15"):
  // funziona perché anno-mese-giorno si ordinano come testo.
  for (const p of points) {
    if (p.date <= targetIso) found = p;
    else break;
  }
  if (!found) return null;

  const gapDays =
    (Date.parse(targetIso) - Date.parse(found.date)) / (24 * 60 * 60 * 1000);
  return gapDays <= toleranceDays ? found : null;
}

/**
 * Variazione percentuale fra l'ultimo valore e quello di `days` giorni fa.
 *
 * Perché non "primo punto della finestra": con dati settimanali il primo
 * punto DENTRO gli ultimi 30 giorni può avere solo tre settimane, e la
 * stessa pagina diceva −2,6% sul tabellone e −5,3% nel pieno.
 */
export function changeSince(points: PricePoint[], now: Date, days: number): number | null {
  const last = points.at(-1);
  const past = valueAtOrBefore(points, daysBefore(now, days));
  if (!last || !past || past.value === 0 || past.date === last.date) return null;
  return ((last.value - past.value) / past.value) * 100;
}

/** Data di `days` giorni prima di `from`. */
export function daysBefore(from: Date, days: number): Date {
  return new Date(from.getTime() - days * 24 * 60 * 60 * 1000);
}
