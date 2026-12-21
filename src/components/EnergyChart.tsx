"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDecimal, formatEnergyPrice, formatSemester } from "@/lib/format";
import type { EnergyChartPoint } from "@/lib/householdEnergyStats";

/**
 * Grafico dello storico dei prezzi di luce o gas in casa (17 dic 2026,
 * UI della fase 7), sullo stile di InflationChart: due linee su un asse
 * solo (stessa unità, €/kWh con tasse), legenda scritta sopra, alternativa
 * testuale e tabella dei dati chiusa sotto.
 *
 * - Italia = linea di inchiostro più spessa, media UE27 = serie 1: colori
 *   di identità, non di segnale;
 * - un semestre mancante resta un buco (`connectNulls={false}`): la
 *   Grecia nel 2017-S2 non si inventa;
 * - l'asse parte da 0 per non ingigantire le differenze;
 * - si disegna un grafico per combustibile, non due sullo stesso asse:
 *   gas e luce hanno livelli molto diversi.
 */

const SERIES = [
  { key: "italy", name: "Italia", color: "var(--color-system-ink)", width: 2.5 },
  { key: "eu", name: "Media UE27 (Eurostat)", color: "var(--color-system-series-1)", width: 2 },
] as const;

const tooltipStyle = {
  borderRadius: 0,
  border: "1px solid var(--color-system-border)",
  background: "var(--color-system-bg)",
  color: "var(--color-system-ink)",
  fontSize: 12,
  fontFamily: "inherit",
};

/** "2026-S1" → "2026 S1" sull'asse del tempo. */
function tickLabel(period: string): string {
  return period.replace("-", " ");
}

export function EnergyChart({
  title,
  points,
}: {
  title: string;
  points: EnergyChartPoint[];
}) {
  const first = points[0];
  const last = points.at(-1);

  // Alternativa testuale: inizio e fine di ciascuna serie, senza interpretarle.
  const summary =
    first && last
      ? `${title}, da ${formatSemester(first.period)} a ${formatSemester(last.period)}, euro per kWh con le tasse. ` +
        SERIES.map((s) => {
          const a = first[s.key];
          const b = last[s.key];
          return a !== null && b !== null
            ? `${s.name}: da ${formatEnergyPrice(a)} a ${formatEnergyPrice(b)}.`
            : `${s.name}: dati incompleti nel periodo.`;
        }).join(" ")
      : "Nessun dato nel periodo.";

  return (
    <div className="min-w-0 rounded-lg border border-system-border bg-system-surface p-4">
      <h3 className="text-sm font-semibold">
        {title}
        <span className="font-normal text-system-ink-muted"> · €/kWh con tasse</span>
      </h3>

      <ul aria-label="Serie del grafico" className="mb-2 mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5 text-system-ink-secondary">
            <span
              aria-hidden="true"
              className="inline-block w-5 rounded-full"
              style={{ height: s.width, background: s.color }}
            />
            {s.name}
          </li>
        ))}
      </ul>

      <div role="img" aria-label={summary}>
        <div aria-hidden="true" className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-system-border)" vertical={false} />
              <XAxis
                dataKey="period"
                tickLine={false}
                axisLine={false}
                minTickGap={28}
                tick={{ fontSize: 11, fill: "var(--color-system-ink-muted)" }}
                tickFormatter={tickLabel}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={52}
                tick={{ fontSize: 11, fill: "var(--color-system-ink-muted)" }}
                tickFormatter={(v: number) => formatDecimal(v, 2)}
                domain={[0, "auto"]}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                itemStyle={{ color: "var(--color-system-ink)" }}
                itemSorter={(item) => SERIES.findIndex((s) => s.key === item.dataKey)}
                labelFormatter={(label) => formatSemester(String(label))}
                formatter={(value, name) => {
                  const s = SERIES.find((x) => x.key === name);
                  return [
                    value === null || value === undefined
                      ? "—"
                      : `${formatEnergyPrice(Number(value))} €/kWh`,
                    s?.name ?? String(name),
                  ];
                }}
              />
              {SERIES.map((s) => (
                <Line
                  key={s.key}
                  type="linear"
                  dataKey={s.key}
                  stroke={s.color}
                  strokeWidth={s.width}
                  dot={false}
                  activeDot={{ r: 4 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <details className="mt-3 text-xs">
        <summary className="cursor-pointer text-system-ink-secondary hover:text-system-ink">
          Vedi i dati in tabella
        </summary>
        <div className="mt-2 max-h-72 overflow-auto rounded border border-system-border-subtle">
          <table className="w-full font-mono tabular-nums">
            <thead className="sticky top-0 bg-system-surface text-left text-system-ink-muted">
              <tr>
                <th className="px-2 py-1 font-normal">Semestre</th>
                {SERIES.map((s) => (
                  <th key={s.key} className="px-2 py-1 text-right font-normal">
                    {s.key === "italy" ? "Italia" : "Media UE27"}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.period} className="border-t border-system-border-subtle">
                  <td className="px-2 py-1 text-system-ink-secondary">{p.period}</td>
                  {SERIES.map((s) => (
                    <td key={s.key} className="px-2 py-1 text-right">
                      {p[s.key] !== null ? formatEnergyPrice(p[s.key] as number) : "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
