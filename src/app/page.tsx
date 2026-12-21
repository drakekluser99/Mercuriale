import Link from "next/link";
import { DeparturesBoard } from "@/components/DeparturesBoard";
import { PriceStrip } from "@/components/PriceStrip";
import { SummaryBand } from "@/components/sections/SummaryBand";
import { PageShell } from "@/components/site/PageShell";
import { SectionAccordion } from "@/components/SectionAccordion";
import { SectionHeading } from "@/components/SectionHeading";
import { SourceNote } from "@/components/SourceNote";
import { TrendFigure } from "@/components/TrendFigure";
import { taxHeadline } from "@/lib/board";
import { routeForCountry } from "@/lib/countries";
import { getNow, loadFuel, loadSheets, loadSummary, loadTrend } from "@/lib/dashboard";
import { formatDate, formatDayMonthYear, formatDecimal, formatFuelPrice } from "@/lib/format";

const titleStyle = "text-balance text-[clamp(34px,3.2vw,42px)] leading-[1.04]";

export const dynamic = "force-dynamic";

/**
 * PRIMA PAGINA, impaginata come un bollettino: le partenze (il tabellone dei
 * paesi), la striscia con medie e navi, le imposte, "Le sezioni" a
 * fisarmonica e, in fondo, le rubriche da leggere.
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
  // Slug e nome italiano si risolvono qui: al browser vanno solo i numeri
  // che il tabellone mostra.
  const departures = fuel.countries.flatMap(({ countryName, petrol, diesel }) => {
    const route = routeForCountry(countryName);
    return route ? [{ slug: route.slug, name: route.italianName, petrol, diesel }] : [];
  });

  return (
    <PageShell
      consultedOn={now}
      edition={lastUpdated ? `Settimana del ${formatDayMonthYear(lastUpdated)}` : undefined}
    >
      <section aria-labelledby="partenze">
        {departures.length === 0 || !lastUpdated ? (
          <h1 id="partenze" className={titleStyle}>Prezzi dei carburanti e dell&apos;energia</h1>
        ) : (
          <>
            <DeparturesBoard countries={departures}>
              <h1 id="partenze" className={titleStyle}>Quanto costa un litro in Europa</h1>
            </DeparturesBoard>
            <p className="mt-2.5 text-sm text-system-ink-muted">
              Prezzi al {formatDate(lastUpdated)}, tasse comprese. La differenza è con l&apos;Italia, in euro al litro.{" "}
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
            <SourceNote sources={["eu-commission"]}>
              Fonte: Bollettino Petrolifero Settimanale, Commissione Europea. Sono medie nazionali: al singolo
              distributore il prezzo può essere diverso.
            </SourceNote>
            <div className="mt-6">
              <PriceStrip rows={summary.board} />
            </div>
          </>
        )}
      </section>

      <section aria-labelledby="imposte" className="mt-14">
        {share !== null && <SectionHeading id="imposte" title={taxHeadline(share)} />}
        {share !== null && petrol !== null && petrolNet !== null && (
          <p className="mt-3 max-w-[60ch] font-serif text-xl leading-normal text-system-ink-muted">
            Nella media dei 27 paesi dell&apos;Unione Europea, {formatFuelPrice(petrol - petrolNet)} € su{" "}
            {formatFuelPrice(petrol)} € per litro sono accisa, IVA e altre voci.
          </p>
        )}
        <div className="mt-6 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-end">
          {share !== null && petrol !== null && petrolNet !== null && (
            <div>
              <p className="font-serif text-[clamp(80px,9vw,120px)] leading-[0.9] tabular-nums text-system-accent">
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
