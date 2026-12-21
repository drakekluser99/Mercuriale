/**
 * Formattazione per la UI in italiano: numeri con separatori it-IT e
 * unità/valute abbreviate.
 *
 * Perché un layer dedicato: con l'aumentare delle fonti le conversioni e
 * la formattazione tendevano a sparpagliarsi nei componenti (ognuno con
 * il suo `toFixed`). Qui stanno in un posto solo. NON si tocca il dato
 * grezzo: `price_history`, `retail_fuel_prices` e `/api/data` restano
 * con valore e unità esatti della fonte. Questo modulo serve solo alla
 * leggibilità, e l'unità originale va comunque tenuta raggiungibile
 * dall'utente (es. nel `title` della cella).
 */

function nf(digits: number): Intl.NumberFormat {
  return new Intl.NumberFormat("it-IT", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    // `true` e non il default "auto": in italiano si raggruppa anche il
    // migliaio a 4 cifre ("3.158,27"), l'euristica "min2" di Intl lo
    // ometterebbe sotto le 10.000.
    useGrouping: true,
  });
}

/**
 * Prezzo carburante: 3 decimali. Al distributore i millesimi di
 * euro/litro sono significativi, quindi non li tronchiamo a 2.
 */
export function formatFuelPrice(value: number): string {
  return nf(3).format(value);
}

/**
 * Numero generico con `digits` decimali (es. medie di navi al giorno:
 * 3.142857 -> "3,1"). Per prezzi e percentuali ci sono le funzioni
 * dedicate qui sopra e sotto.
 */
export function formatDecimal(value: number, digits = 1): string {
  return nf(digits).format(value);
}

/**
 * Valore di una correzione (vecchio → nuovo) con fino a 4 decimali, per
 * distinguere due valori vicini: il registro `data_corrections` tiene
 * 4 decimali, e a 3 un 1.9588 → 1.9592 sembrava "1,959 → 1,959".
 * `minDigits` è il minimo di decimali da mostrare: 3 per i carburanti
 * (millesimi di €/L), 2 per i prezzi di mercato, 0 per gli indici NIC
 * (103,6 resta "103,6", 103 resta "103", niente zeri di riempimento).
 * Non per le percentuali: quelle passano da `formatPercent`.
 */
export function formatUpToFourDecimals(value: number, minDigits = 0): string {
  return new Intl.NumberFormat("it-IT", {
    minimumFractionDigits: minDigits,
    maximumFractionDigits: 4,
    useGrouping: true,
  }).format(value);
}

/**
 * Percentuale con segno esplicito e minus tipografico
 * (es. "+6,2%", "−1,4%"). Il segno "−" (U+2212) non "-": si allinea
 * meglio in `tabular-nums` ed è quello corretto per un numero negativo.
 */
export function formatPercent(value: number, digits = 1): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${nf(digits).format(Math.abs(value))}%`;
}

/**
 * Abbreviazione di un'unità così come la scrive la fonte. Le stringhe
 * possibili sono poche e note (vedi i fetcher
 * carburanti) — mappa esplicita. Se arriva un'unità non prevista si
 * ritorna la stringa originale: meglio "brutta ma completa" che
 * un'informazione persa in silenzio.
 */
const UNIT_LABELS: Record<string, string> = {
  "dollars per barrel": "$/barile",
  "dollars per million btu": "$/MMBtu",
  "dollar per metric ton": "$/t",
  "dollars per metric ton": "$/t",
  "cents per pound": "¢/lb",
  "cents per kg": "¢/kg",
  "eur/l": "€/L",
  "usd/l": "$/L",
};

export function shortUnit(unit: string): string {
  return UNIT_LABELS[unit.toLowerCase()] ?? unit;
}

/** "€/L" / "$/L" a partire dal codice ISO 4217 della valuta. */
export function fuelUnitFromCurrency(currency: string): string {
  const symbol =
    currency === "EUR" ? "€" : currency === "USD" ? "$" : currency;
  return `${symbol}/L`;
}

/** Solo il simbolo della valuta ("€" / "$"), per contesti dove l'unità
 *  "per litro" è già chiara dall'intestazione di colonna. */
export function currencySymbol(currency: string): string {
  return currency === "EUR" ? "€" : currency === "USD" ? "$" : currency;
}

/**
 * Importo in euro espresso in miliardi, con un decimale (es. 26700000000 ->
 * "26,7 miliardi di €"). Pensato per il "numero del giorno" (Fase 3):
 * una cifra istituzionale annuale, non un prezzo — non riusa `nf(2)` come
 * i prezzi perché un miliardo con 2 decimali ("26,70 miliardi") implica
 * una precisione che una cifra di bilancio dichiarata "circa" non ha.
 */
export function formatBillionsEur(valueEur: number): string {
  const billions = valueEur / 1_000_000_000;
  return `${nf(1).format(billions)} miliardi di €`;
}

/**
 * Tonnellate con la scala adatta al valore (es. carico stimato delle navi
 * in un passaggio marittimo): 3.352.114 -> "3,4 milioni di t",
 * 52.310 -> "52 mila t", 850 -> "850 t". Un decimale sui milioni e
 * nessuno sotto: è una STIMA della fonte, e "3.352.114 t" suggerirebbe
 * una precisione al chilo che non ha. Con Hormuz quasi chiuso (1–7 navi
 * al giorno) il valore scende a decine di migliaia: "0,05 milioni di t"
 * sarebbe illeggibile, da qui la scala che cambia.
 */
export function formatTonnes(tonnes: number): string {
  const abs = Math.abs(tonnes);
  // Soglie a 999.500 e 999,5 e non a 1.000.000 e 1.000: altrimenti
  // l'arrotondamento produce "1.000 mila t" invece di "1,0 milioni di t".
  if (abs >= 999_500) return `${nf(1).format(tonnes / 1_000_000)} milioni di t`;
  if (abs >= 999.5) return `${nf(0).format(tonnes / 1_000)} mila t`;
  return `${nf(0).format(tonnes)} t`;
}

/**
 * Data in formato it-IT (es. "03/09/2026"). Era definita solo dentro
 * page.tsx: spostata qui perché ora serve anche alle pagine /paese/[slug],
 * ed è comunque formattazione — lo stesso motivo per cui vive questo file.
 */
export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

/**
 * Data + ora it-IT (es. "04/09/2026, 14:32"). Come `formatDate`, esisteva
 * come tre copie identiche (page.tsx, stato-dati/page.tsx) prima di finire
 * qui — serve ovunque un timestamp di ESECUZIONE (non solo il giorno del
 * dato) conta: due run nello stesso giorno vanno distinguibili.
 */
export function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/**
 * Un giorno "AAAA-MM-GG" in formato it-IT ("20/09/2026"), senza passare
 * da `Date`: così non c'è nessun fuso orario che possa spostarlo al
 * giorno prima (i giorni PortWatch sono date pure, senza ora).
 */
export function formatIsoDay(day: string): string {
  const [y, m, d] = day.split("-");
  return `${d}/${m}/${y}`;
}

const MONTH_NAMES_IT = [
  "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
  "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
];

/**
 * Un mese "AAAA-MM" in parole ("agosto 2026"), per i dati mensili (ISTAT).
 * Come `formatIsoDay`, senza passare da `Date`: un mese è un'etichetta,
 * non un istante, e nessun fuso orario deve poterlo spostare.
 */
export function formatMonthYear(month: string): string {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!m) return month;
  return `${MONTH_NAMES_IT[Number(m[2]) - 1]} ${m[1]}`;
}

/**
 * "a" + mese in parole, con la d eufonica davanti alla stessa vocale:
 * "ad agosto 2026", "ad aprile 2026", ma "a settembre 2026", "a ottobre
 * 2026" (l'uso corrente la mette solo davanti a "a"). Scritto "a agosto"
 * nella prima versione della pagina /inflazione, corretto il 24/9.
 */
export function formatAtMonth(month: string): string {
  const words = formatMonthYear(month);
  return words.startsWith("a") ? `ad ${words}` : `a ${words}`;
}

/**
 * Prezzo dell'energia in casa, €/kWh a 4 decimali come li pubblica
 * Eurostat (0,3142): a due decimali Italia e media UE sembrerebbero
 * quasi uguali.
 */
export function formatEnergyPrice(value: number): string {
  return nf(4).format(value);
}

/** "2026-S1" → "primo semestre 2026"; un valore inatteso resta com'è. */
export function formatSemester(period: string): string {
  const m = /^(\d{4})-S([12])$/.exec(period);
  if (!m) return period;
  return `${m[2] === "1" ? "primo" : "secondo"} semestre ${m[1]}`;
}

const MONTH_SHORT_IT = [
  "gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic",
];

/**
 * Un giorno "AAAA-MM-GG" in breve per l'asse di un grafico ("17 dic 2026").
 * Come `formatIsoDay`, senza passare da `Date`. Un valore inatteso resta com'è.
 */
export function formatIsoDayShort(day: string): string {
  const m = /^(\d{4})-(0[1-9]|1[0-2])-(\d{2})$/.exec(day);
  if (!m) return day;
  return `${Number(m[3])} ${MONTH_SHORT_IT[Number(m[2]) - 1]} ${m[1]}`;
}

/** "lunedì 21 dicembre 2026", per la testata. Ora di Roma: il server è in UTC. */
export function formatLongDate(date: Date): string {
  return new Intl.DateTimeFormat("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Rome",
  }).format(date);
}

/** "14 dicembre 2026" (data di un dato: nel database è mezzanotte UTC). */
export function formatDayMonthYear(date: Date): string {
  return new Intl.DateTimeFormat("it-IT", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}
