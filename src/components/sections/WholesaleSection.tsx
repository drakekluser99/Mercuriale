import Link from "next/link";
import { FreshnessBadge } from "@/components/FreshnessBadge";
import { KeyFigure } from "@/components/KeyFigure";
import { SectionHeading } from "@/components/SectionHeading";
import { SourceNote } from "@/components/SourceNote";
import { WholesaleChart } from "@/components/WholesaleChart";
import { EmptyState, NO_DATA_YET } from "@/components/site/PageShell";
import type { FreshnessState } from "@/lib/freshness/config";
import { formatDate, formatIsoDay, formatMwhPrice, formatPercent } from "@/lib/format";
import type {
  MarketSummary,
  MeanValue,
  MonthMean,
  MonthlyRow,
  WholesaleChartPoint,
  YearMean,
} from "@/lib/wholesaleStats";

/**
 * Contenuto della pagina /prezzi-all-ingrosso (17 dic 2026, sezione 08),
 * separato dalla pagina che legge il database: così si mostra anche con
 * dati finti per la verifica visiva, come EnergySection.
 */

const mwh = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : `${formatMwhPrice(v)} €/MWh`;
const pct = (v: number | null) => (v === null ? "—" : formatPercent(v, 1));
const days = (n: number) => `${n} ${n === 1 ? "giorno" : "giorni"}`;

function meanLabel(m: MeanValue | null): string {
  return m ? `${mwh(m.value)} (${days(m.days)})` : "—";
}

function yearLabel(m: YearMean | null): string {
  if (!m) return "—";
  return `${mwh(m.value)}${m.days < m.expectedDays ? ` (${m.days} giorni su ${m.expectedDays})` : ""}`;
}

function MarketCard({
  title,
  unitNote,
  summary,
  freshness,
  checkedAt,
}: {
  title: string;
  unitNote: string;
  summary: MarketSummary;
  freshness: FreshnessState | null;
  checkedAt: Date | null;
}) {
  const s = summary;
  const rows: { label: string; value: string; hint?: string }[] = [
    { label: "Media degli ultimi 30 giorni", value: meanLabel(s.mean30) },
    {
      label: "Rispetto a 30 giorni prima",
      value: pct(s.change30Pct),
      hint: s.change30From ? `confronto con il ${formatIsoDay(s.change30From)}` : undefined,
    },
    {
      label: "Rispetto a un anno prima",
      value: pct(s.changeYearPct),
      hint: s.changeYearFrom ? `confronto con il ${formatIsoDay(s.changeYearFrom)}` : undefined,
    },
    {
      label: "Minimo degli ultimi 365 giorni",
      value: s.min365 ? `${mwh(s.min365.value)} · ${formatIsoDay(s.min365.day)}` : "—",
    },
    {
      label: "Massimo degli ultimi 365 giorni",
      value: s.max365 ? `${mwh(s.max365.value)} · ${formatIsoDay(s.max365.day)}` : "—",
    },
    {
      label: s.meanCurrentYear ? `Media del ${s.meanCurrentYear.year} (anno in corso)` : "Media dell'anno in corso",
      value: yearLabel(s.meanCurrentYear),
    },
    {
      label: s.meanPreviousYear ? `Media del ${s.meanPreviousYear.year}` : "Media dell'anno scorso",
      value: yearLabel(s.meanPreviousYear),
    },
  ];
  return (
    <article className="rounded-lg border border-system-border bg-system-surface p-5">
      <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold text-system-ink">
        {title}
        {freshness && <FreshnessBadge state={freshness} />}
      </h3>
      <p className="mt-3 font-mono text-3xl font-semibold tabular-nums tracking-tight text-system-ink">
        {s.latest ? formatMwhPrice(s.latest.value) : "—"}
        <span className="ml-2 text-base font-normal text-system-ink-muted">€/MWh</span>
      </p>
      <p className="mt-2 text-sm text-system-ink-secondary">
        {s.latest ? `Media del ${formatIsoDay(s.latest.day)}. ` : "Nessun dato. "}
        {unitNote}
        {checkedAt && ` Ultimo controllo del sito: ${formatDate(checkedAt)}.`}
      </p>
      <dl className="mt-4 divide-y divide-system-border-subtle text-sm">
        {rows.map((r) => (
          <div key={r.label} className="flex items-baseline justify-between gap-3 py-1.5">
            <dt className="text-system-ink-secondary">
              {r.label}
              {r.hint && <span className="block text-xs text-system-ink-muted">{r.hint}</span>}
            </dt>
            <dd className="text-right font-mono tabular-nums text-system-ink">{r.value}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

const MONTHS = [
  "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
  "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
];

function monthName(month: string): string {
  const [y, m] = month.split("-");
  return `${MONTHS[Number(m) - 1]} ${y}`;
}

function MonthCell({ value }: { value: MonthMean | null }) {
  if (!value) return <span className="text-system-ink-muted">—</span>;
  return (
    <>
      {formatMwhPrice(value.value)}
      {value.days < value.expectedDays && (
        <span className="block text-xs text-system-ink-muted">{value.days} giorni su {value.expectedDays}</span>
      )}
    </>
  );
}

function MonthlyTable({ rows }: { rows: MonthlyRow[] }) {
  return (
    <div className="mt-6 min-w-0 rounded-lg border border-system-border bg-system-surface p-4">
      <h3 className="text-sm font-semibold">
        Mese per mese
        <span className="font-normal text-system-ink-muted"> · media dei giorni presenti, €/MWh</span>
      </h3>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-system-ink-muted">
            <tr>
              <th className="py-1 pr-3 font-normal">Mese</th>
              <th className="px-3 py-1 text-right font-normal">Elettricità — PUN</th>
              <th className="py-1 pl-3 text-right font-normal">Gas — IGI</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month} className="border-t border-system-border-subtle align-top">
                <td className="py-1.5 pr-3 text-system-ink-secondary">{monthName(r.month)}</td>
                <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                  <MonthCell value={r.pun} />
                </td>
                <td className="py-1.5 pl-3 text-right font-mono tabular-nums">
                  <MonthCell value={r.igi} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const subHeading = "text-sm font-semibold text-system-ink";
const prose = "mt-2 text-sm leading-relaxed text-system-ink-secondary";

export function WholesaleSection({
  number,
  pun,
  igi,
  punFreshness,
  igiFreshness,
  punCheckedAt,
  igiCheckedAt,
  chart,
  monthly,
}: {
  number: string;
  pun: MarketSummary;
  igi: MarketSummary;
  punFreshness: FreshnessState | null;
  igiFreshness: FreshnessState | null;
  /** Ultima esecuzione dei due cron, per la nota «Fonte». */
  punCheckedAt: Date | null;
  igiCheckedAt: Date | null;
  chart: { pun: WholesaleChartPoint[]; igi: WholesaleChartPoint[] };
  monthly: MonthlyRow[];
}) {
  const hasData = pun.latest !== null || igi.latest !== null;

  return (
    <section>
      <SectionHeading number={number} title="Prezzi all'ingrosso dell'energia" />
      {pun.latest && (
        <KeyFigure value={`${formatMwhPrice(pun.latest.value)} €/MWh`}>
          Il PUN, il prezzo all&apos;ingrosso dell&apos;elettricità in Italia, nella
          media del {formatIsoDay(pun.latest.day)}.{" "}
          {pun.change30Pct !== null
            ? `Rispetto a 30 giorni prima: ${formatPercent(pun.change30Pct, 1)}.`
            : "Il confronto con 30 giorni prima non è disponibile."}
        </KeyFigure>
      )}
      <p className="mt-4 max-w-3xl text-sm leading-relaxed text-system-ink-secondary">
        Quanto costa l&apos;energia all&apos;ingrosso in Italia: il prezzo
        dell&apos;elettricità (PUN) e del gas (IGI) sul mercato all&apos;ingrosso,
        in €/MWh. Sono i prezzi a cui si scambia l&apos;energia fra operatori,
        non quelli che si pagano in bolletta.
      </p>

      {!hasData ? (
        <EmptyState label={NO_DATA_YET} />
      ) : (
        <>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <MarketCard
              title="Elettricità — PUN"
              unitNote="Media semplice delle 24 ore del mercato del giorno prima."
              summary={pun}
              freshness={punFreshness}
              checkedAt={punCheckedAt}
            />
            <MarketCard
              title="Gas — IGI"
              unitNote="Italian Gas Index al PSV."
              summary={igi}
              freshness={igiFreshness}
              checkedAt={igiCheckedAt}
            />
          </div>
          <p className="mt-3 max-w-3xl text-xs leading-relaxed text-system-ink-muted">
            Un trattino vuol dire che il confronto non si può fare, non che la
            variazione sia zero. Le medie sono sui giorni presenti nella nostra
            tabella e il loro numero è scritto accanto. Il confronto a 30 giorni e
            a un anno usa il giorno indicato, o il primo successivo entro 7
            giorni; senza, resta il trattino
            {igi.latest && igi.changeYearPct === null
              ? ": per il gas l'indice esiste dal 20 luglio 2023, quindi prima non c'è storico da confrontare"
              : ""}
            .
          </p>

          {(chart.pun.length > 0 || chart.igi.length > 0) && (
            <div className="mt-6 grid gap-6 xl:grid-cols-2">
              {chart.pun.length > 0 && (
                <WholesaleChart
                  title="Elettricità — PUN"
                  windowLabel="ultimi 400 giorni"
                  points={chart.pun}
                  color="var(--color-system-series-1)"
                />
              )}
              {chart.igi.length > 0 && (
                <WholesaleChart
                  title="Gas — IGI"
                  windowLabel="dal 20 luglio 2023"
                  points={chart.igi}
                  color="var(--color-system-ink)"
                />
              )}
            </div>
          )}

          {monthly.length > 0 && <MonthlyTable rows={monthly} />}

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className={subHeading}>Cosa sono PUN e IGI</h3>
              <p className={prose}>
                Il <strong>PUN</strong> (Prezzo Unico Nazionale) è il prezzo
                all&apos;ingrosso dell&apos;elettricità in Italia, formato nel mercato del
                giorno prima. Qui è la <strong>media semplice delle 24 ore</strong>{" "}
                del giorno. L&apos;<strong>IGI</strong> (Italian Gas Index) è
                l&apos;indice del prezzo del gas al PSV, il punto di scambio
                virtuale della rete italiana. Entrambi in euro per megawattora.
              </p>
            </div>
            <div>
              <h3 className={subHeading}>Limiti</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-system-ink-secondary">
                <li>
                  Non è il prezzo in bolletta: quello aggiunge oneri, trasporto e
                  tasse.
                </li>
                <li>
                  L&apos;IGI è pubblicato dal 20 luglio 2023: prima non esiste.
                </li>
                <li>
                  Il PUN nella nostra tabella parte dal 2016 (la fonte arriva al
                  2005); i grafici mostrano solo la finestra indicata.
                </li>
                <li>
                  Nei giorni di cambio dell&apos;ora le ore sono 23 o 25, e la media
                  è sulle ore di quel giorno.
                </li>
                <li>
                  L&apos;API del GME che usiamo è pubblica ma non documentata e può
                  cambiare senza preavviso.
                </li>
              </ul>
            </div>
          </div>
        </>
      )}

      <SourceNote
        sources={["gme"]}
        checks={[
          { label: "PUN", cadence: "ogni giorno", checkedAt: punCheckedAt },
          { label: "IGI", cadence: "ogni giorno", checkedAt: igiCheckedAt },
        ]}
      >
        Fonte: Gestore dei Mercati Elettrici S.p.A. (GME), PUN Index (MGP) e
        indice IGI del gas al PSV · €/MWh, media giornaliera · dati ripubblicati
        con citazione della fonte ·{" "}
        <Link
          href="/metodologia#prezzi-all-ingrosso"
          className="text-system-accent underline decoration-dotted underline-offset-2 hover:decoration-solid"
        >
          metodo e limiti
        </Link>
      </SourceNote>
    </section>
  );
}
