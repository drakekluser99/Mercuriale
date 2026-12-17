import { SITE_URL } from "./site";

/**
 * La riga di citazione del riquadro «Come citare questi dati» (17 dic 2026:
 * prima era scritta a mano in CiteBox.tsx, ferma alle fonti di settembre).
 *
 * PERCHÉ in un file suo: la citazione deve nominare TUTTE le fonti primarie
 * del sito insieme a Mercuriale — «ogni dato con la sua fonte» vale anche
 * qui, e una lista scritta a mano nel componente invecchia in silenzio
 * (mancavano Eurostat dal 17 dic, GME, BFS e BCE). Con una funzione pura
 * un test controlla che le fonti nuove ci siano.
 *
 * Ordine: istituzioni nell'ordine in cui il sito le ha accolte, poi gli
 * aggregatori commerciali (Alpha Vantage) in coda.
 */
const FONTI_PRIMARIE = [
  "Commissione Europea (Weekly Oil Bulletin)",
  "EIA",
  "MIMIT",
  "ISTAT",
  "Eurostat",
  "Gestore dei Mercati Elettrici (GME)",
  "IMF PortWatch",
  "Ufficio federale di statistica (BFS)",
  "Banca Centrale Europea",
];

const AGGREGATORI = ["Alpha Vantage"];

function joinIt(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} e ${parts.at(-1)}`;
}

/** La citazione completa, con la data di consultazione già formattata. */
export function buildCitation(consultedOn: string): string {
  return (
    `Mercuriale, osservatorio aperto dei prezzi — elaborazione su dati ` +
    `${joinIt([...FONTI_PRIMARIE, ...AGGREGATORI])}. ` +
    `${SITE_URL} (consultato il ${consultedOn}).`
  );
}

/** Le fonti nominate, per i test e per chi vuole confrontarle con SOURCES. */
export const CITED_SOURCES = [...FONTI_PRIMARIE, ...AGGREGATORI];
