import { formatEnergyPrice, formatPercent } from "@/lib/format";
import { ITALY_GEO, type EnergyFuelSummary } from "@/lib/householdEnergyStats";

/**
 * Tabella dei 27 Paesi per un combustibile (17 dic 2026): dal più caro al
 * più economico, prezzo con tasse. Un Paese senza dato mostra un trattino,
 * mai 0. Componente senza stato (Server Component): 27 righe non hanno
 * bisogno di ricerca né di espansione. Su telefono lo scostamento dalla
 * media UE sta sotto il prezzo, e la colonna «Senza tasse» resta.
 */
export function EnergyTable({ title, summary }: { title: string; summary: EnergyFuelSummary }) {
  const dash = <span aria-label="dato non disponibile">—</span>;
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-system-border bg-system-surface">
      <h3 className="px-3 pt-4 text-sm font-semibold sm:px-4">
        {title}
        <span className="font-normal text-system-ink-muted"> · €/kWh, dal più caro</span>
      </h3>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-system-border text-left font-mono text-xs uppercase tracking-wider text-system-ink-secondary">
              <th className="px-3 py-2 font-medium sm:px-4">Paese</th>
              <th className="px-2 py-2 text-right font-medium">Con tasse</th>
              <th className="px-2 py-2 text-right font-medium">Senza tasse</th>
              <th className="px-3 py-2 text-right font-medium sm:px-4">Quota imposte</th>
            </tr>
          </thead>
          <tbody>
            {summary.countries.map((c) => (
              <tr
                key={c.geo}
                className={`border-b border-system-border-subtle last:border-0 ${
                  c.geo === ITALY_GEO ? "bg-system-panel font-semibold" : ""
                }`}
              >
                <td className="px-3 py-2 sm:px-4">{c.name}</td>
                <td className="whitespace-nowrap px-2 py-2 text-right align-top font-mono tabular-nums">
                  {c.withTax !== null ? formatEnergyPrice(c.withTax) : dash}
                  {c.deltaVsEu !== null && (
                    <span className="block text-xs font-normal text-system-ink-muted">
                      {formatPercent(c.deltaVsEu, 0)} vs media UE
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap px-2 py-2 text-right align-top font-mono tabular-nums">
                  {c.withoutTax !== null ? formatEnergyPrice(c.withoutTax) : dash}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right align-top font-mono tabular-nums sm:px-4">
                  {c.taxShare !== null ? `${formatPercent(c.taxShare, 0).replace("+", "")}` : dash}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-system-border text-system-ink-secondary">
              <td className="px-3 py-2 sm:px-4">Media UE27</td>
              <td className="px-2 py-2 text-right font-mono tabular-nums">
                {summary.eu.withTax !== null ? formatEnergyPrice(summary.eu.withTax) : dash}
              </td>
              <td className="px-2 py-2 text-right font-mono tabular-nums">
                {summary.eu.withoutTax !== null ? formatEnergyPrice(summary.eu.withoutTax) : dash}
              </td>
              <td className="px-3 py-2 text-right font-mono tabular-nums sm:px-4">
                {summary.eu.taxShare !== null ? `${formatPercent(summary.eu.taxShare, 0).replace("+", "")}` : dash}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
