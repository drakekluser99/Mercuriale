/**
 * Chiave per confrontare i nomi dei comuni fra MIMIT ("FORLI'") e ISTAT
 * ("Forlì"): maiuscolo, senza accenti, ogni altro segno diventa spazio.
 *
 * È un `.mjs` e non un `.ts` perché la usano sia il server sia
 * scripts/build-comuni-geo.mjs: due copie potrebbero divergere, e allora
 * un comune perderebbe i suoi prezzi senza nessun errore.
 *
 * @param {string} nome
 * @returns {string}
 */
export function chiaveNome(nome) {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}
