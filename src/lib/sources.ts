/**
 * Registro delle fonti dati del sito, con la loro "gerarchia": una fonte
 * primaria istituzionale (l'ente che pubblica il dato per legge o mandato
 * pubblico — Commissione Europea, EIA) pesa diversamente da un aggregatore
 * commerciale (che a sua volta raccoglie da altre fonti e lo rivende come
 * servizio; oggi nessuna fonte del sito lo è). Il sito non nasconde questa differenza: la rende
 * visibile accanto a ogni nota "Fonte:", con un badge.
 *
 * Un solo posto per aggiungere una fonte futura (es. MIMIT in Fase 4):
 * basta una nuova voce qui, tutto il resto del sito la eredita.
 */

export type SourceKind = "primaria" | "aggregata";

export type SourceId = "eu-commission" | "eia" | "mimit" | "adm" | "eurostat" | "bfs" | "ecb" | "imf-portwatch" | "istat";

type SourceMeta = {
  /** Nome per esteso, usato nel testo delle note "Fonte:". */
  label: string;
  /** Nome breve, per la riga "Fonte" chiusa. */
  short: string;
  kind: SourceKind;
};

export const SOURCES: Record<SourceId, SourceMeta> = {
  "eu-commission": {
    label: "Commissione Europea",
    short: "Commissione Europea",
    kind: "primaria",
  },
  eia: {
    label: "EIA (U.S. Energy Information Administration)",
    short: "EIA",
    kind: "primaria",
  },
  // Fase 4: dati stazione-per-stazione aggregati per provincia. Ente
  // pubblico con mandato di legge sulla raccolta, non un intermediario
  // commerciale — stessa categoria di Commissione Europea/EIA.
  mimit: {
    label: "MIMIT (Ministero delle Imprese e del Made in Italy)",
    short: "MIMIT",
    kind: "primaria",
  },
  // "Numero del giorno" (Fase 3): un'unica cifra annuale, non un cron —
  // vedi src/lib/annualFigures.ts. Ente pubblico con dato autoprodotto
  // (il proprio gettito), stessa categoria delle altre fonti primarie.
  adm: {
    label: "Agenzia delle Dogane e dei Monopoli",
    short: "Agenzia Dogane e Monopoli",
    kind: "primaria",
  },
  // Blocco D (15 set 2026): cifre annuali della raccolta /numeri. Dal 17 dic
  // 2026 anche i prezzi semestrali di luce e gas in casa (/energia). Ufficio
  // statistico dell'UE: fonte primaria come le altre istituzionali.
  eurostat: {
    label: "Eurostat",
    short: "Eurostat",
    kind: "primaria",
  },
  // Blocco D, parte 3: carburanti in Svizzera (prezzi mensili in CHF) e
  // cambio franco/euro per convertirli.
  bfs: {
    label: "Ufficio federale di statistica svizzero (BFS)",
    short: "Statistica svizzera (BFS)",
    kind: "primaria",
  },
  ecb: {
    label: "Banca Centrale Europea",
    short: "BCE",
    kind: "primaria",
  },
  // Traffico marittimo (24 set 2026): transiti giornalieri nei passaggi
  // obbligati. PortWatch è una piattaforma del Fondo Monetario
  // Internazionale (con l'Università di Oxford) che stima i transiti dai
  // segnali AIS delle navi: istituzione pubblica, quindi fonte primaria.
  // Il dato però è una STIMA da segnali satellitari, non un registro di
  // passaggi: lo dice la metodologia, non il badge.
  "imf-portwatch": {
    label: "IMF PortWatch (Fondo Monetario Internazionale)",
    short: "IMF PortWatch",
    kind: "primaria",
  },
  // Inflazione (24 set 2026): indice dei prezzi al consumo NIC. Istituto
  // nazionale di statistica, fonte primaria per legge.
  istat: {
    label: "ISTAT (Istituto Nazionale di Statistica)",
    short: "ISTAT",
    kind: "primaria",
  },
};

export const KIND_LABEL: Record<SourceKind, string> = {
  primaria: "fonte primaria istituzionale",
  aggregata: "aggregatore commerciale",
};

/** Etichette dei badge, deduplicate e in ordine stabile (primaria prima). */
export function badgeKindsFor(sources: SourceId[]): SourceKind[] {
  const present = new Set(sources.map((id) => SOURCES[id].kind));
  return (["primaria", "aggregata"] as const).filter((k) => present.has(k));
}
