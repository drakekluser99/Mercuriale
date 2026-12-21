import { PageShell } from "@/components/site/PageShell";
import { SourceNote } from "@/components/SourceNote";
import { ANNUAL_FIGURES, formatFigureValue } from "@/lib/annualFigures";

export const metadata = {
  title: "Numeri — Mercuriale",
  description:
    "Cifre annuali su energia, carburanti e imposte, ciascuna con fonte istituzionale, anno di riferimento e link al documento originale.",
};

/**
 * /numeri — la raccolta dei "fatti-cifra" (blocco D, 15 set 2026).
 *
 * Pagina STATICA: niente database, i dati sono in src/lib/annualFigures.ts.
 * Senza `force-dynamic` Next.js la genera una volta sola durante la build
 * e la serve già pronta: è la scelta giusta per contenuti che cambiano
 * quando cambia il codice, non a ogni visita.
 *
 * Ogni cifra ha un `id` usato come ancora (`/numeri#dipendenza-energetica-ue`):
 * il link "Tutti i numeri" della home porta direttamente alla cifra del
 * giorno, e chi scrive può citare la singola voce.
 */
export default function Numeri() {
  return (
    <PageShell
      narrow
      title="Numeri"
      intro={
        <>
              Cifre che le fonti pubbliche aggiornano una volta l&apos;anno. In
              home ne compare una al giorno; qui ci sono tutte, ciascuna con
              l&apos;anno a cui si riferisce e il link al documento da cui è
              presa. I valori sono copiati dalla fonte, non ricalcolati.
        </>
      }
    >
      <div className="space-y-10">
        {ANNUAL_FIGURES.map((f) => (
          // `scroll-mt-8`: arrivando da un'ancora, la cifra non finisce
          // attaccata al bordo superiore della finestra.
          <section key={f.id} id={f.id} className="scroll-mt-8">
            <div className="filetto pt-3">
              <p className="font-serif text-4xl tabular-nums text-system-accent sm:text-5xl">
                {formatFigureValue(f.value)}
              </p>
              <p className="mt-2 leading-relaxed text-system-ink-secondary">{f.headline}</p>
              <p className="mt-1 text-sm text-system-ink-muted">Dati {f.year}</p>
            </div>
            <SourceNote sources={[f.sourceId]} open>
              Fonte:{" "}
              <a
                href={f.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-system-accent hover:underline"
              >
                {f.sourceTitle}
              </a>{" "}
              · pubblicato {formatMonth(f.publishedIn)}
            </SourceNote>
          </section>
        ))}
      </div>
    </PageShell>
  );
}

/** "2026-03" → "marzo 2026". */
function formatMonth(yearMonth: string): string {
  const [year, month] = yearMonth.split("-").map(Number);
  return new Intl.DateTimeFormat("it-IT", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}
