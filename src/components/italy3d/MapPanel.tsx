"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { ProvinceFuelRow } from "@/components/ItalyProvinceFuelTable";
import type { ComuneFuel, FuelMetric } from "@/lib/comuni";
import { formatDecimal, formatFuelPrice } from "@/lib/format";
import { centsLabel, rankLabel } from "@/lib/italy3d";

/**
 * La colonna accanto al modello 3D: classifica d'Italia, scheda della
 * provincia aperta, scheda del comune scelto. Tutto quello che si vede nel
 * modello si legge anche qui, in testo.
 */

export const METRIC_LABEL: Record<FuelMetric, string> = {
  petrolSelf: "Benzina self",
  petrolServed: "Benzina servito",
  dieselSelf: "Gasolio self",
  dieselServed: "Gasolio servito",
};

const TANK_LITRES = 50;

export type Averages = Record<FuelMetric, number | null>;

/** Scarto dalla media: colore di segnale più segno, mai solo il colore. */
function Difference({ value, reference }: { value: number; reference: number | null }) {
  if (reference === null) return null;
  const label = centsLabel(value, reference);
  const tone = label.startsWith("+")
    ? "text-system-signal-up"
    : label.startsWith("−")
      ? "text-system-signal-down"
      : "text-system-ink-muted";
  return <span className={`tabular-nums ${tone}`}>{label}</span>;
}

export function RankRow({
  name,
  note,
  value,
  reference,
  onClick,
  onHover,
  selected = false,
}: {
  name: string;
  note?: string;
  value: number;
  reference: number | null;
  onClick: () => void;
  onHover: (on: boolean) => void;
  selected?: boolean;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        onMouseEnter={() => onHover(true)}
        onMouseLeave={() => onHover(false)}
        onFocus={() => onHover(true)}
        onBlur={() => onHover(false)}
        aria-current={selected || undefined}
        className={`grid w-full grid-cols-[minmax(0,1fr)_auto_4.6rem] items-baseline gap-x-3 px-2 py-1.5 text-left text-sm hover:bg-system-raised ${
          selected ? "bg-system-raised" : ""
        }`}
      >
        <span className="flex min-w-0 items-baseline gap-1.5">
          <span className="truncate" title={name}>{name}</span>
          {note && <span className="shrink-0 text-xs text-system-ink-muted">{note}</span>}
        </span>
        <span className="font-mono tabular-nums">{formatFuelPrice(value)}</span>
        <span className="text-right text-xs">
          <Difference value={value} reference={reference} />
        </span>
      </button>
    </li>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return <h4 className="mt-5 border-t border-system-border pt-3 text-sm text-system-ink-muted">{children}</h4>;
}

function BigPrice({ value, metric }: { value: number | null; metric: FuelMetric }) {
  return (
    <p className="mt-1">
      <span className="font-serif text-[40px] leading-none tabular-nums text-system-accent">
        {value === null ? "n.d." : formatFuelPrice(value)}
      </span>
      <span className="ml-2 text-sm text-system-ink-muted">€/L, {METRIC_LABEL[metric].toLowerCase()}</span>
    </p>
  );
}

// ─── Italia ─────────────────────────────────────────────────────────────

export function ItalyPanel({
  rows,
  averages,
  metric,
  onProvince,
  onHoverProvince,
}: {
  rows: ProvinceFuelRow[];
  averages: Averages;
  metric: FuelMetric;
  onProvince: (code: string) => void;
  onHoverProvince: (code: string | null) => void;
}) {
  const sorted = rows
    .filter((r) => r[metric] !== null)
    .sort((a, b) => (b[metric] as number) - (a[metric] as number));
  const list = (items: ProvinceFuelRow[]) => (
    <ol className="-mx-2 mt-1">
      {items.map((r) => (
        <RankRow
          key={r.provinceCode}
          name={r.provinceName}
          value={r[metric] as number}
          reference={averages[metric]}
          onClick={() => onProvince(r.provinceCode)}
          onHover={(on) => onHoverProvince(on ? r.provinceCode : null)}
        />
      ))}
    </ol>
  );
  return (
    <>
      <h3 className="text-2xl">Italia</h3>
      <BigPrice value={averages[metric]} metric={metric} />
      <p className="mt-2 text-sm text-system-ink-secondary">
        Media nazionale. Scegli una provincia per aprirla nei suoi comuni.
      </p>
      <p className="mt-1 text-xs text-system-ink-muted">
        <span className="pointer-coarse:hidden">Trascina per ruotare, col tasto destro per spostare.</span>
        <span className="hidden pointer-coarse:inline">
          Un dito di lato per ruotare, due dita per ingrandire e spostare.
        </span>
      </p>
      <Heading>Dove costa di più</Heading>
      {list(sorted.slice(0, 6))}
      <Heading>Dove costa di meno</Heading>
      {list(sorted.slice(-6).reverse())}
    </>
  );
}

// ─── Provincia ──────────────────────────────────────────────────────────

export function ProvincePanel({
  row,
  rank,
  averages,
  metric,
  comuni,
  comuniStatus,
  comuniTotal,
  selected,
  onComune,
  onHoverComune,
  onRetry,
}: {
  row: ProvinceFuelRow;
  rank: { position: number; total: number } | null;
  averages: Averages;
  metric: FuelMetric;
  comuni: ComuneFuel[];
  comuniStatus: "loading" | "ready" | "error";
  /** Quanti comuni ha la provincia, distributori o no. */
  comuniTotal: number | null;
  selected: ComuneFuel | null;
  onComune: (code: string | null) => void;
  onHoverComune: (code: string | null) => void;
  onRetry: () => void;
}) {
  const [cheapFirst, setCheapFirst] = useState(true);
  const value = row[metric];
  const average = averages[metric];
  const priced = comuni
    .filter((c) => c.prices[metric] !== null)
    .sort((a, b) => (a.prices[metric]!.avg - b.prices[metric]!.avg) * (cheapFirst ? 1 : -1));

  return (
    <>
      <h3 className="text-2xl">{row.provinceName}</h3>
      <BigPrice value={value} metric={metric} />
      {value !== null && average !== null && (
        <p className="mt-2 text-sm text-system-ink-secondary">
          <Difference value={value} reference={average} /> rispetto alla media nazionale
          {rank && `, ${rankLabel(rank.position, rank.total)}`}. Un pieno da {TANK_LITRES} litri costa{" "}
          <span className="tabular-nums">{formatDecimal(value * TANK_LITRES, 2)} €</span>.
        </p>
      )}

      <table className="mt-4 w-full text-sm">
        <thead className="text-xs text-system-ink-muted">
          <tr>
            <th className="py-1 text-left font-normal">Media provinciale</th>
            <th className="py-1 text-right font-normal">€/L</th>
            <th className="py-1 text-right font-normal">impianti</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(METRIC_LABEL) as FuelMetric[]).map((m) => (
            <tr key={m} className={`border-t border-system-border-subtle ${m === metric ? "text-system-accent" : ""}`}>
              <th className="py-1 text-left font-normal">{METRIC_LABEL[m]}</th>
              <td className="py-1 text-right tabular-nums">{row[m] === null ? "n.d." : formatFuelPrice(row[m])}</td>
              <td className="py-1 text-right tabular-nums text-system-ink-muted">
                {row.stations[m] === null ? "n.d." : formatDecimal(row.stations[m], 0)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Link
        href={`/provincia/${row.slug}`}
        className="mt-2 inline-block text-sm text-system-accent underline underline-offset-4"
      >
        Pagina della provincia
      </Link>

      {selected && <ComuneCard comune={selected} metric={metric} averages={averages} onClose={() => onComune(null)} />}

      <div className="mt-5 flex items-baseline justify-between gap-3 border-t border-system-border pt-3">
        <h4 className="text-sm text-system-ink-muted">
          {comuniStatus === "ready"
            ? `${priced.length} comuni con prezzo${comuniTotal ? ` su ${comuniTotal}` : ""}`
            : "Comuni"}
        </h4>
        {priced.length > 1 && (
          <button
            type="button"
            onClick={() => setCheapFirst(!cheapFirst)}
            className="text-xs text-system-accent underline underline-offset-4"
          >
            {cheapFirst ? "Prima i più cari" : "Prima i più economici"}
          </button>
        )}
      </div>
      {comuniStatus === "loading" && <p className="mt-2 text-sm text-system-ink-muted">Carico i prezzi dei comuni…</p>}
      {comuniStatus === "error" && (
        <p className="mt-2 text-sm text-system-signal-wait">
          I prezzi per comune non sono disponibili in questo momento.{" "}
          <button type="button" onClick={onRetry} className="underline underline-offset-4">
            Riprova
          </button>
        </p>
      )}
      <ol className="-mx-2 mt-1">
        {priced.map((c) => {
          const p = c.prices[metric]!;
          return (
            <RankRow
              key={c.code}
              name={c.name}
              note={`${p.stations} imp.`}
              value={p.avg}
              reference={average}
              selected={selected?.code === c.code}
              onClick={() => onComune(c.code)}
              onHover={(on) => onHoverComune(on ? c.code : null)}
            />
          );
        })}
      </ol>
    </>
  );
}

function ComuneCard({
  comune,
  metric,
  averages,
  onClose,
}: {
  comune: ComuneFuel;
  metric: FuelMetric;
  averages: Averages;
  onClose: () => void;
}) {
  const main = comune.prices[metric];
  // Scelto dall'elenco o dalla mappa, il comune può avere la scheda fuori vista.
  const cardRef = useRef<HTMLElement>(null);
  useEffect(() => {
    // Con le graffe: nei Chrome recenti `scrollIntoView` restituisce una
    // Promise, e React la prenderebbe per la funzione di pulizia.
    void cardRef.current?.scrollIntoView({ block: "nearest" });
  }, [comune.code]);
  return (
    <section ref={cardRef} aria-label={comune.name} className="mt-5 scroll-my-4 border-l-2 border-system-accent bg-system-raised px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="font-serif text-xl">{comune.name}</h4>
        <button type="button" onClick={onClose} className="text-xs text-system-accent underline underline-offset-4">
          Chiudi
        </button>
      </div>
      {main ? (
        <p className="mt-1 text-sm text-system-ink-secondary">
          {METRIC_LABEL[metric]} a <strong className="text-system-ink">{formatFuelPrice(main.avg)} €/L</strong>,{" "}
          <Difference value={main.avg} reference={averages[metric]} /> rispetto alla media nazionale.{" "}
          {main.stations === 1
            ? "È il prezzo di un solo impianto, non una media."
            : `Da ${formatFuelPrice(main.min)} a ${formatFuelPrice(main.max)} fra ${main.stations} impianti.`}
        </p>
      ) : (
        <p className="mt-1 text-sm text-system-ink-secondary">Nessun impianto comunica questo prezzo.</p>
      )}
      <dl className="mt-3 space-y-1 text-sm">
        {(Object.keys(METRIC_LABEL) as FuelMetric[]).map((m) => (
          <div key={m} className="flex justify-between gap-2">
            <dt className="text-system-ink-muted">{METRIC_LABEL[m]}</dt>
            <dd className="tabular-nums">{comune.prices[m] ? formatFuelPrice(comune.prices[m].avg) : "n.d."}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
