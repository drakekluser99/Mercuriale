import Link from "next/link";
import { EnergyChart } from "@/components/EnergyChart";
import { EnergyTable } from "@/components/EnergyTable";
import { FreshnessBadge } from "@/components/FreshnessBadge";
import { KeyFigure } from "@/components/KeyFigure";
import { SectionHeading } from "@/components/SectionHeading";
import { ReadingGuide } from "@/components/ReadingGuide";
import { SourceNote } from "@/components/SourceNote";
import { EmptyState, NO_DATA_YET } from "@/components/site/PageShell";
import type { FreshnessState } from "@/lib/freshness/config";
import { formatEnergyPrice, formatPercent, formatSemester } from "@/lib/format";
import {
  formatRank,
  type EnergyChartPoint,
  type EnergyFuelSummary,
} from "@/lib/householdEnergyStats";

/**
 * Contenuto della pagina /energia (17 dic 2026, sezione 07), separato dalla
 * pagina che legge il database: così si mostra anche con dati finti per la
 * verifica visiva dal cloud, come InflationSection.
 */

const pct = (v: number | null) => (v === null ? "—" : formatPercent(v, 0).replace("+", ""));
const price = (v: number | null) => (v === null ? "—" : `${formatEnergyPrice(v)} €/kWh`);

function FuelCard({ title, summary }: { title: string; summary: EnergyFuelSummary }) {
  const rows: { label: string; value: string }[] = [
    { label: "Italia, con tasse", value: price(summary.italy?.withTax ?? null) },
    { label: "Italia, senza tasse", value: price(summary.italy?.withoutTax ?? null) },
    { label: "Quota di imposte in Italia", value: pct(summary.italy?.taxShare ?? null) },
    { label: "Media UE27, con tasse", value: price(summary.eu.withTax) },
    { label: "Media UE27, senza tasse", value: price(summary.eu.withoutTax) },
    { label: "Quota di imposte, media UE27", value: pct(summary.eu.taxShare) },
  ];
  return (
    <article className="rounded-lg border border-system-border bg-system-surface p-5">
      <h3 className="text-base font-semibold text-system-ink">{title}</h3>
      <p className="mt-3 font-mono text-3xl font-semibold tabular-nums tracking-tight text-system-ink">
        {summary.italy?.withTax != null ? formatEnergyPrice(summary.italy.withTax) : "—"}
        <span className="ml-2 text-base font-normal text-system-ink-muted">€/kWh in Italia</span>
      </p>
      <p className="mt-2 text-sm text-system-ink-secondary">
        {summary.italyRank ? (
          <>
            Posizione dell&apos;Italia per prezzo con tasse:{" "}
            <strong>{formatRank(summary.italyRank)}</strong> (fra i Paesi con
            dato).
          </>
        ) : (
          "Posizione dell'Italia non disponibile."
        )}
        {summary.italy?.deltaVsEu != null && (
          <> Rispetto alla media UE27: {formatPercent(summary.italy.deltaVsEu, 0)}.</>
        )}
      </p>
      <dl className="mt-4 divide-y divide-system-border-subtle text-sm">
        {rows.map((r) => (
          <div key={r.label} className="flex items-baseline justify-between gap-3 py-1.5">
            <dt className="text-system-ink-secondary">{r.label}</dt>
            <dd className="whitespace-nowrap font-mono tabular-nums text-system-ink">{r.value}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

export function EnergySection({
  electricity,
  gas,
  latestPeriod,
  freshness,
  checkedAt,
  checkFailed = false,
  chart,
}: {
  electricity: EnergyFuelSummary;
  gas: EnergyFuelSummary;
  latestPeriod: string | null;
  freshness: FreshnessState | null;
  /** Ultima esecuzione del cron, per la nota «Fonte». */
  checkedAt: Date | null;
  /** L'ultima esecuzione del cron è fallita. */
  checkFailed?: boolean;
  chart: { electricity: EnergyChartPoint[]; gas: EnergyChartPoint[] };
}) {
  const hasData = electricity.period !== null || gas.period !== null;
  const itWith = electricity.italy?.withTax ?? null;
  const euWith = electricity.eu.withTax;

  return (
    <section>
      <SectionHeading title="Luce e gas in casa" />
      {itWith !== null && euWith !== null && electricity.period && (
        <KeyFigure value={`${formatEnergyPrice(itWith)} €/kWh`}>
          Il prezzo dell&apos;elettricità per una famiglia italiana, tasse
          comprese, nel {formatSemester(electricity.period)}: la media dei 27
          paesi UE è {formatEnergyPrice(euWith)} €/kWh (
          {formatPercent(((itWith / euWith) - 1) * 100, 0)}).
        </KeyFigure>
      )}
      <ReadingGuide>
        Due volte l&apos;anno Eurostat pubblica quanto pagano le famiglie
        per l&apos;elettricità e per il gas, in euro per kilowattora, con
        tutte le tasse e gli oneri e al netto di essi. Qui i prezzi sono
        quelli di una famiglia con consumo medio (elettricità 2.500–4.999
        kWh l&apos;anno, gas 20–199 GJ l&apos;anno). La quota di imposte è
        la parte del prezzo che non è energia: uno meno il rapporto fra il
        prezzo senza tasse e quello con tasse.
      </ReadingGuide>

      {!hasData ? (
        <EmptyState label={NO_DATA_YET} />
      ) : (
        <>
          {latestPeriod && (
            <p className="mt-4 flex flex-wrap items-center gap-2 text-xs text-system-ink-muted">
              Ultimo semestre pubblicato: {formatSemester(latestPeriod)}
              {freshness && <FreshnessBadge state={freshness} />}
            </p>
          )}
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <FuelCard title="Elettricità" summary={electricity} />
            <FuelCard title="Gas" summary={gas} />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <EnergyTable title="Elettricità, Paese per Paese" summary={electricity} />
            <EnergyTable title="Gas, Paese per Paese" summary={gas} />
          </div>
          <p className="mt-3 max-w-3xl text-xs leading-relaxed text-system-ink-muted">
            Un trattino vuol dire che la fonte non ha il dato, non che il
            prezzo sia zero.
            {gas.missing.length > 0 && (
              <>
                {" "}
                Per il gas mancano: {gas.missing.join(", ")}. Cipro e Malta
                non hanno una rete del gas e non compaiono nella fonte; per la
                Finlandia la fonte non pubblica valori. La posizione
                dell&apos;Italia è calcolata solo fra i Paesi con dato.
              </>
            )}
            {electricity.missing.length > 0 && (
              <> Per l&apos;elettricità mancano: {electricity.missing.join(", ")}.</>
            )}{" "}
            Lo scostamento dalla media UE27 è sul prezzo con tasse.
          </p>

          {(chart.electricity.length > 0 || chart.gas.length > 0) && (
            <div className="mt-6 grid gap-6 xl:grid-cols-2">
              {chart.electricity.length > 0 && (
                <EnergyChart title="Elettricità dal 2016" points={chart.electricity} />
              )}
              {chart.gas.length > 0 && <EnergyChart title="Gas dal 2016" points={chart.gas} />}
            </div>
          )}
        </>
      )}

      <SourceNote
        sources={["eurostat"]}
        checks={[{ label: "Eurostat", cadence: "ogni giorno", checkedAt, failed: checkFailed }]}
      >
        Fonte: Eurostat, prezzi dell&apos;elettricità (nrg_pc_204) e del gas
        (nrg_pc_202) per i consumatori domestici, semestrali, in €/kWh · fascia
        «consumo medio» · la «media UE27» è l&apos;aggregato calcolato da
        Eurostat, non una media nostra · il dato esce circa tre mesi e mezzo dopo la
        fine del semestre; il sito controlla ogni giorno se è uscito il semestre nuovo ·
        dati ripubblicati come Eurostat li pubblica: la Commissione Europea ne autorizza
        il riuso, commerciale e non, con la citazione della fonte, e Eurostat non è
        responsabile dell&apos;uso che ne facciamo ·{" "}
        <Link
          href="/metodologia#luce-e-gas"
          className="text-system-accent underline decoration-dotted underline-offset-2 hover:decoration-solid"
        >
          metodo e limiti
        </Link>
      </SourceNote>
    </section>
  );
}
