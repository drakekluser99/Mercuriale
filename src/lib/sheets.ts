/**
 * I sei fogli della fisarmonica "Le sezioni": nome, cifra, una frase e un
 * piccolo grafico fatto con gli stessi dati della pagina di sezione.
 * Solo tipi: i dati si mettono insieme in src/lib/dashboard.ts.
 */
export type SheetChart =
  | { kind: "bars"; values: number[]; highlight: number; alt: string }
  | {
      kind: "lines";
      lines: { values: (number | null)[]; dashed?: boolean }[];
      /** Fondo della scala, se deve includere un valore preciso (es. 0). */
      floor?: number;
      alt: string;
    };

export type Sheet = {
  href: string;
  title: string;
  /** "—" quando il dato non c'è ancora. */
  figure: string;
  text: string;
  /** Legenda del grafico: si mostra solo dove il grafico si vede (non su telefono). */
  chartNote?: string;
  chart: SheetChart | null;
};
