import Link from "next/link";
import { SummaryBand } from "@/components/sections/SummaryBand";
import { PageShell } from "@/components/site/PageShell";
import { SectionAccordion } from "@/components/SectionAccordion";
import { SectionHeading } from "@/components/SectionHeading";
import { SourceNote } from "@/components/SourceNote";
import { TickerBoard } from "@/components/TickerBoard";
import { TrendFigure } from "@/components/TrendFigure";
import { taxHeadline } from "@/lib/board";
import { getNow, loadFuel, loadSheets, loadSummary, loadTrend } from "@/lib/dashboard";
import { formatDate, formatDayMonthYear, formatDecimal, formatFuelPrice } from "@/lib/format";

export const dynamic = "force-dynamic";

/**
 * PRIMA PAGINA, impaginata come un bollettino: il tabellone dei prezzi, il
 * titolo del giorno con la sua cifra, "Le sezioni" a fisarmonica e, in
 * fondo, le rubriche da leggere.
 *
 * I dati arrivano da src/lib/dashboard.ts, lo stesso modulo che usano le
 * pagine di sezione: i numeri qui sono per costruzione gli stessi.
 */
export default async function Home() {
  const [summary, fuel, trend, sheets] = await Promise.all([
    loadSummary(),
    loadFuel(),
    loadTrend(),
    loadSheets(),
  ]);
  const now = getNow();
  const { lastUpdated, sourcesOnline, sourcesTotal, failedRuns } = summary;
  const { petrol, petrolNet } = fuel.average;
  const share = fuel.euTaxShare;
  const stopped = sourcesTotal - sourcesOnline;

  return (
    <PageShell
      consultedOn={now}
      edition={lastUpdated ? `Settimana del ${formatDayMonthYear(lastUpdated)}` : undefined}
    >
      {lastUpdated && (
        <>
          <TickerBoard rows={summary.board} />
          <p className="mb-9 mt-2.5 text-sm text-system-ink-muted">
            Carburanti al {formatDate(lastUpdated)}.{" "}
            {stopped > 0 ? (
              <Link href="/stato-dati" className="text-system-signal-up underline underline-offset-4">
                {stopped === 1 ? "Una fonte è ferma" : `${stopped} fonti sono ferme`}
              </Link>
            ) : failedRuns > 0 ? (
              <Link href="/stato-dati" className="text-system-signal-wait underline underline-offset-4">
                {failedRuns === 1
                  ? "Una raccolta non è riuscita all'ultimo tentativo"
                  : `${failedRuns} raccolte non sono riuscite all'ultimo tentativo`}
              </Link>
            ) : (
              <>Fonti nei tempi: {sourcesOnline} su {sourcesTotal}.</>
            )}
          </p>
        </>
      )}

      <section aria-labelledby="apertura">
        <h1 id="apertura" className="text-balance text-[clamp(34px,5.4vw,66px)] leading-[1.04]">
          {share === null ? "Prezzi dei carburanti e dell'energia" : taxHeadline(share)}
        </h1>
        {share !== null && petrol !== null && petrolNet !== null && (
          <p className="mt-4 max-w-[60ch] font-serif text-xl leading-normal text-system-ink-muted md:text-[22px]">
            Nella media dei 27 paesi dell&apos;Unione Europea, {formatFuelPrice(petrol - petrolNet)} € su{" "}
            {formatFuelPrice(petrol)} € per litro sono accisa, IVA e altre voci.
          </p>
        )}
        <div className="mt-6 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-end">
          {share !== null && petrol !== null && petrolNet !== null && (
            <div>
              <p className="font-serif text-[clamp(90px,11.5vw,150px)] leading-[0.9] tabular-nums text-system-accent">
                {formatDecimal(share)}%
              </p>
              <div aria-hidden="true" className="mb-2 mt-4 flex h-3.5">
                <i className="bg-system-ink" style={{ flex: 100 - share }} />
                <i className="bg-system-accent" style={{ flex: share }} />
              </div>
              <p className="flex justify-between gap-4 text-sm text-system-ink-muted">
                <span>Carburante {formatFuelPrice(petrolNet)} €</span>
                <span>Imposte {formatFuelPrice(petrol - petrolNet)} €</span>
              </p>
            </div>
          )}
          {trend.length > 1 && (
            <figure className="border-t border-system-border-strong pt-2.5">
              <figcaption className="text-sm text-system-ink-muted">
                Benzina, media dei 27 paesi UE, €/L dal {new Date(trend[0].date).getUTCFullYear()}
              </figcaption>
              <TrendFigure points={trend} name="Benzina, media dei 27" />
            </figure>
          )}
        </div>
        <SourceNote sources={["eu-commission"]}>
          Fonte: Bollettino Petrolifero Settimanale, Commissione Europea · media semplice dei 27 paesi
        </SourceNote>
      </section>

      <section aria-labelledby="sezioni-titolo" className="mt-14">
        <SectionHeading id="sezioni-titolo" title="Le sezioni" />
        <div className="mt-4">
          <SectionAccordion sheets={sheets} />
        </div>
      </section>

      <SummaryBand
        narratives={summary.narratives}
        figure={summary.figure}
        euRun={fuel.runs.eu}
      />
    </PageShell>
  );
}
