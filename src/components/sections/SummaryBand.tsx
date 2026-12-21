import Link from "next/link";
import { SectionHeading } from "@/components/SectionHeading";
import { SourceNote } from "@/components/SourceNote";
import {
  formatFigureValueShort,
  otherFigures,
  type AnnualFigure,
} from "@/lib/annualFigures";
import { formatDate, formatFuelPrice, formatPercent, shortUnit } from "@/lib/format";
import type { PriceMover } from "@/lib/priceHistory";

/**
 * La sintesi della prima pagina: "cosa è cambiato", "maggiori variazioni" e
 * "il numero del giorno", una sotto l'altra come rubriche di un bollettino.
 */
export function SummaryBand({
  narratives,
  topMovers,
  figure,
  euRunAt,
}: {
  narratives: { kind: string; text: string; weekOf: Date }[];
  topMovers: (PriceMover & { windowDays: number })[];
  figure: AnnualFigure;
  euRunAt: Date | null;
}) {
  return (
    <>
      {narratives.length > 0 && (
        <section className="mt-14">
          <SectionHeading title="Cosa è cambiato questa settimana" />
          <p className="mt-1 text-sm text-system-ink-muted">
            Settimana del {formatDate(narratives[0].weekOf)}, rispetto alla precedente.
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
            checks={[{ label: "UE", cadence: "ogni giorno", checkedAt: euRunAt }]}
          >
            Fonte: Bollettino Petrolifero Settimanale, Commissione Europea ·
            confronto tra le due rilevazioni settimanali più recenti
          </SourceNote>
        </section>
      )}

      {topMovers.length > 0 && (
        <section className="mt-14">
          <SectionHeading title="Maggiori variazioni in 30 giorni" />
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-[15px] tabular-nums">
              <thead>
                <tr className="border-b border-system-border-strong text-left text-[13.5px] text-system-ink-muted">
                  <th className="py-2 pr-3 font-medium">Serie</th>
                  <th className="px-3 py-2 text-right font-medium">Da</th>
                  <th className="px-3 py-2 text-right font-medium">A</th>
                  <th className="py-2 pl-3 text-right font-medium">Variazione</th>
                </tr>
              </thead>
              <tbody>
                {topMovers.map((m) => (
                  <tr key={m.key} className="border-b border-system-border">
                    <td className="py-2.5 pr-3">
                      {m.label}
                      <span className="block text-xs text-system-ink-muted">
                        {m.points} rilevazioni in {m.windowDays} giorni
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      {formatFuelPrice(m.first)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      {formatFuelPrice(m.last)} {shortUnit(m.unit)}
                    </td>
                    {/* corallo se sale, verde se scende, come sulle mappe */}
                    <td
                      className={`whitespace-nowrap py-2.5 pl-3 text-right font-semibold ${
                        m.changePct >= 0 ? "text-system-signal-up" : "text-system-signal-down"
                      }`}
                    >
                      {formatPercent(m.changePct)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <SourceNote sources={["eu-commission", "eia"]}>
            Fonte: come le rispettive sezioni (Commissione Europea ed EIA per i
            carburanti) · variazione calcolata sui soli dati disponibili nella
            finestra, non sull&apos;intero storico
          </SourceNote>
        </section>
      )}

      <section className="mt-14">
        <SectionHeading title="Il numero del giorno" />
        <div className="mt-4 grid gap-x-10 gap-y-8 lg:grid-cols-2">
          <div>
            <p className="font-serif text-[clamp(46px,8vw,72px)] leading-tight tabular-nums text-system-accent">
              {formatFigureValueShort(figure.value)}
            </p>
            <p className="mt-2 leading-relaxed text-system-ink-secondary">{figure.headline}</p>
            <Link
              href={`/numeri#${figure.id}`}
              className="mt-3 inline-block text-system-accent underline underline-offset-4"
            >
              Tutti i numeri
            </Link>
          </div>
          <div>
            <h3 className="text-xl">Nei prossimi giorni</h3>
            <ul className="mt-2">
              {otherFigures(figure).map((f) => (
                <li key={f.id} className="border-b border-system-border">
                  <Link href={`/numeri#${f.id}`} className="flex items-baseline gap-4 py-2 hover:text-system-accent">
                    <span className="w-28 shrink-0 font-semibold tabular-nums">
                      {formatFigureValueShort(f.value)}
                    </span>
                    <span className="text-sm leading-snug text-system-ink-muted">
                      {f.shortLabel} · {f.year}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <SourceNote sources={[figure.sourceId]}>
          Fonte: {figure.sourceTitle} · dati {figure.year} · dato annuale, cambia
          ogni giorno la cifra mostrata, non il suo valore
        </SourceNote>
      </section>
    </>
  );
}
