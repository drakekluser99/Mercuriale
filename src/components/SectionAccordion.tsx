"use client";

/**
 * "Le sezioni" a fisarmonica: sei fogli, uno aperto, gli altri mostrano nome
 * e numero. L'animazione la fa il CSS (`flex-grow`), qui si sposta solo la
 * classe. Su schermi stretti diventa un elenco (vedi globals.css).
 *
 * Col mouse basta passarci sopra, da tastiera basta il tasto Tab. Col dito:
 * il primo tocco apre, il secondo entra.
 */

import { useRef, useState } from "react";
import Link from "next/link";
import type { Sheet, SheetChart } from "@/lib/sheets";

const COLORS = { accent: "var(--color-system-accent)", muted: "var(--color-system-ink-muted)" };

function Chart({ chart }: { chart: SheetChart }) {
  // preserveAspectRatio="none": il disegno si allarga quanto il foglio
  const common = {
    className: "foglio-grafico",
    viewBox: "0 0 100 40",
    preserveAspectRatio: "none",
    role: "img",
    "aria-label": chart.alt,
  } as const;

  if (chart.kind === "bars") {
    const max = Math.max(...chart.values);
    const w = 100 / chart.values.length;
    return (
      <svg {...common}>
        {/* le colonne partono da zero: se no le differenze sembrano enormi */}
        {chart.values.map((v, i) => (
          <rect
            key={i}
            x={(i * w).toFixed(2)}
            y={(40 - (v / max) * 40).toFixed(2)}
            width={(w * 0.72).toFixed(2)}
            height={((v / max) * 40).toFixed(2)}
            fill={i === chart.highlight ? COLORS.accent : "var(--color-system-sea)"}
          />
        ))}
      </svg>
    );
  }

  const all = chart.lines.flatMap((l) => l.values).filter((v): v is number => v !== null);
  const lo = Math.min(...all, chart.floor ?? Infinity);
  const hi = Math.max(...all);
  return (
    <svg {...common}>
      {chart.lines.map((line, n) => (
        <polyline
          key={n}
          points={line.values
            .map((v, i) =>
              v === null
                ? null
                : `${((i / Math.max(1, line.values.length - 1)) * 100).toFixed(1)},${(38 - ((v - lo) / (hi - lo || 1)) * 36).toFixed(1)}`,
            )
            .filter(Boolean)
            .join(" ")}
          fill="none"
          stroke={line.dashed ? COLORS.muted : COLORS.accent}
          strokeWidth="1.8"
          strokeDasharray={line.dashed ? "4 4" : undefined}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

export function SectionAccordion({ sheets }: { sheets: Sheet[] }) {
  const [open, setOpen] = useState(0);
  const touch = useRef(false);

  return (
    <div className="fisarmonica">
      {sheets.map((sheet, i) => (
        <Link
          key={sheet.href}
          href={sheet.href}
          className={`foglio ${i === open ? "foglio-aperto" : ""}`}
          onPointerDown={(e) => (touch.current = e.pointerType === "touch")}
          onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(i)}
          onFocus={() => !touch.current && setOpen(i)}
          onClick={(e) => {
            const wide = window.matchMedia("(min-width: 861px)").matches;
            if (touch.current && wide && i !== open) {
              e.preventDefault();
              setOpen(i);
            }
          }}
        >
          <span className="foglio-num">{sheet.figure}</span>
          <span className="foglio-costa" aria-hidden="true">
            {sheet.title}
          </span>
          <span className="foglio-corpo">
            <span className="foglio-titolo">{sheet.title}</span>
            <span className="foglio-testo">
              {sheet.text}
              {sheet.chartNote && <span className="max-[860px]:hidden"> {sheet.chartNote}</span>}
            </span>
            {sheet.chart && <Chart chart={sheet.chart} />}
            <span className="foglio-apri" aria-hidden="true">
              Apri la sezione
            </span>
          </span>
        </Link>
      ))}
    </div>
  );
}
