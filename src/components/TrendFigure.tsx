/**
 * Un grafico a linea disegnato dal server, senza JavaScript: la figura della
 * prima pagina. L'SVG si allarga quanto serve; le scritte sono HTML, così non
 * si deformano. Per esplorare i periodi c'è il grafico di /europa.
 */
import { formatDecimal, formatFuelPrice } from "@/lib/format";

export function TrendFigure({ points, name }: { points: { date: string; value: number }[]; name: string }) {
  if (points.length < 2) return null;
  const values = points.map((p) => p.value);
  const step = 0.2;
  const lo = Math.floor(Math.min(...values) / step) * step;
  const hi = Math.max(Math.ceil(Math.max(...values) / step) * step, lo + step);
  const time = (d: string) => Date.parse(d);
  const t0 = time(points[0].date);
  const t1 = time(points[points.length - 1].date);
  const x = (d: string) => ((time(d) - t0) / (t1 - t0 || 1)) * 100;
  const y = (v: number) => 100 - ((v - lo) / (hi - lo)) * 100;
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  const years: { year: string; at: number }[] = [];
  for (let year = new Date(t0).getUTCFullYear() + 1; year <= new Date(t1).getUTCFullYear(); year++) {
    years.push({ year: String(year), at: x(`${year}-01-01`) });
  }
  const last = points[points.length - 1];

  return (
    <div className="relative mb-6 ml-10 mt-3 h-56">
      {ticks.map((v) => (
        <div key={v} className="absolute inset-x-0 border-t border-dashed border-system-border" style={{ top: `${y(v)}%` }}>
          <span className="absolute -left-10 -top-2 text-xs tabular-nums text-system-ink-muted">
            {formatDecimal(v, 2)}
          </span>
        </div>
      ))}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full overflow-visible"
        role="img"
        aria-label={`${name}: da ${formatFuelPrice(points[0].value)} a ${formatFuelPrice(last.value)} €/L, minimo ${formatFuelPrice(Math.min(...values))}, massimo ${formatFuelPrice(Math.max(...values))}`}
      >
        <polyline
          points={points.map((p) => `${x(p.date).toFixed(2)},${y(p.value).toFixed(2)}`).join(" ")}
          fill="none"
          stroke="var(--color-system-accent)"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {years.map(({ year, at }) => (
        <span key={year} className="absolute -bottom-6 -translate-x-1/2 text-xs text-system-ink-muted" style={{ left: `${at}%` }}>
          {year}
        </span>
      ))}
    </div>
  );
}
