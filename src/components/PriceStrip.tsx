/**
 * La striscia sotto il tabellone: medie UE, Italia, USA e navi, con la
 * variazione. Sono le righe che prima stavano nel tabellone; qui sono testo
 * fermo, perché di cose che girano ne basta una per pagina.
 */
import Link from "next/link";
import type { BoardRow } from "@/lib/board";

const TONES = { up: "text-system-signal-up", down: "text-system-signal-down", neutral: "text-system-ink-muted" };

export function PriceStrip({ rows }: { rows: BoardRow[] }) {
  return (
    <ul className="grid border-b border-system-border md:grid-cols-5">
      {rows.map((row) => (
        <li key={row.key} className="border-t border-system-border md:border-l md:border-t-0 md:first:border-l-0 md:first:[&>a]:pl-0">
          <Link
            href={row.href}
            className="grid grid-cols-[1fr_auto_7.5rem] items-baseline gap-x-3 py-2.5 hover:bg-system-panel md:block md:px-4 md:py-3.5"
          >
            <span className="text-sm text-system-ink-muted md:block">{row.label}</span>
            <span className="font-serif text-xl tabular-nums md:block md:text-[26px] md:leading-tight">{row.value}</span>
            <span className={`text-right text-sm tabular-nums md:block md:text-left ${TONES[row.tone]}`}>{row.note}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
