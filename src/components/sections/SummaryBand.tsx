import Link from "next/link";
import { SectionHeading } from "@/components/SectionHeading";
import { pipelineCheck, SourceNote } from "@/components/SourceNote";
import { formatFigureValueShort, type AnnualFigure } from "@/lib/annualFigures";
import { formatDate } from "@/lib/format";

/**
 * La sintesi della prima pagina: "cosa è cambiato" e "il numero del
 * giorno". La tabella "Maggiori variazioni" non c'è più (21 dic 2026):
 * ripeteva quasi tutto il tabellone.
 */
export function SummaryBand({
  narratives,
  figure,
  euRun,
}: {
  narratives: { kind: string; text: string; weekOf: Date }[];
  figure: AnnualFigure;
  euRun: { startedAt: Date; ok: boolean | null } | null;
}) {
  return (
    <>
      {narratives.length > 0 && (
        <section className="mt-14">
          <SectionHeading title="Cosa è cambiato questa settimana" />
          <p className="mt-1 text-sm text-system-ink-muted">
            Dal {formatDate(new Date(narratives[0].weekOf.getTime() - 7 * 86400000))} al {formatDate(narratives[0].weekOf)}.
          </p>
          <ul className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {narratives.map((n) => (
              <li key={n.kind} className="border-t border-system-border pt-3 leading-relaxed">
                {n.text}
              </li>
            ))}
          </ul>
          <SourceNote
            sources={["eu-commission"]}
            checks={[pipelineCheck("UE", "ogni giorno", euRun)]}
          >
            Fonte: Bollettino Petrolifero Settimanale, Commissione Europea ·
            confronto tra le due rilevazioni settimanali più recenti
          </SourceNote>
        </section>
      )}

      <section className="mt-14">
        <SectionHeading title="Il numero del giorno" />
        <div className="mt-4 grid gap-x-10 gap-y-3 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-end">
          <p className="whitespace-nowrap font-serif text-[clamp(46px,8vw,88px)] leading-none tabular-nums text-system-accent">
            {formatFigureValueShort(figure.value)}
          </p>
          <p className="max-w-[60ch] leading-relaxed text-system-ink-secondary">
            {figure.headline}{" "}
            <Link href="/numeri" className="text-system-accent underline underline-offset-4">
              Tutti i numeri
            </Link>
          </p>
        </div>
        <SourceNote sources={[figure.sourceId]}>
          Fonte: {figure.sourceTitle} · dati {figure.year} · dato annuale, cambia
          ogni giorno la cifra mostrata, non il suo valore
        </SourceNote>
      </section>
    </>
  );
}
