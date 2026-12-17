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
import { formatDecimal, formatIsoDay, formatIsoDayShort, formatMwhPrice } from "@/lib/format";
import type { WholesaleChartPoint } from "@/lib/wholesaleStats";

/**
 * Grafico dello storico dei prezzi all'ingrosso (17 dic 2026, UI della
 * fase 8), sullo stile di EnergyChart: una linea sola (un grafico per
 * mercato, perché PUN e IGI hanno livelli e finestre diverse), alternativa
 * testuale e tabella dei dati chiusa sotto.
 *
 * - la finestra la dichiara il chiamante nel sottotitolo (`windowLabel`);
 * - l'asse parte da 0 per non ingigantire le oscillazioni;
 * - un giorno mancante resta un buco (`connectNulls={false}` non serve: i
 *   punti sono solo quelli presenti, la linea li unisce senza inventare);
 * - niente puntini: sono centinaia di giorni, conta la forma.
 */

const tooltipStyle = {
  borderRadius: 0,
  border: "1px solid var(--color-system-border)",
  fontSize: 12,
  fontFamily: "monospace",
};

export function WholesaleChart({
  title,
  windowLabel,
  points,
  color,
}: {
  title: string;
  /** Es. «ultimi 400 giorni»: la finestra mostrata. */
  windowLabel: string;
  points: WholesaleChartPoint[];
  /** Un token di colore, es. `var(--color-system-series-1)`. */
  color: string;
}) {
  const first = points[0];
  const last = points.at(-1);

  const summary =
    first && last
      ? `${title}, dal ${formatIsoDay(first.date)} al ${formatIsoDay(last.date)}, euro per megawattora, media giornaliera: da ${formatMwhPrice(first.value)} a ${formatMwhPrice(last.value)}.`
      : "Nessun dato nel periodo.";

  return (
    <div className="min-w-0 rounded-lg border border-system-border bg-system-surface p-4">
      <h3 className="text-sm font-semibold">
        {title}
        <span className="font-normal text-system-ink-muted"> · €/MWh, media giornaliera · {windowLabel}</span>
      </h3>

      <div role="img" aria-label={summary} className="mt-3">
        <div aria-hidden="true" className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-system-border)" vertical={false} />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                minTickGap={56}
                tick={{ fontSize: 11, fill: "var(--color-system-ink-muted)" }}
                tickFormatter={(d: string) => formatIsoDayShort(d)}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={52}
                tick={{ fontSize: 11, fill: "var(--color-system-ink-muted)" }}
                tickFormatter={(v: number) => formatDecimal(v, 0)}
                domain={[0, "auto"]}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                itemStyle={{ color: "var(--color-system-ink)" }}
                labelFormatter={(label) => formatIsoDay(String(label))}
                formatter={(value) => [
                  value === null || value === undefined ? "—" : `${formatMwhPrice(Number(value))} €/MWh`,
                  title,
                ]}
              />
              <Line
                type="linear"
                dataKey="value"
                stroke={color}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
                isAnimationActive={false}
              />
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
                <th className="px-2 py-1 font-normal">Giorno</th>
                <th className="px-2 py-1 text-right font-normal">€/MWh</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.date} className="border-t border-system-border-subtle">
                  <td className="px-2 py-1 text-system-ink-secondary">{formatIsoDay(p.date)}</td>
                  <td className="px-2 py-1 text-right">{formatMwhPrice(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
