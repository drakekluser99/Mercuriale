import type { ReactNode } from "react";

/**
 * La "cifra chiave" che apre una sezione: un numero grande in serif e una
 * frase che dice cosa significa. Il colore lo decide il chiamante: "up" e
 * "down" solo quando il numero è una variazione; altrimenti l'accento.
 */
export function KeyFigure({
  value,
  tone = "neutral",
  children,
}: {
  value: string;
  tone?: "neutral" | "up" | "down";
  /** La frase che spiega il numero. */
  children: ReactNode;
}) {
  const toneClass = {
    neutral: "text-system-accent",
    up: "text-system-signal-up",
    down: "text-system-signal-down",
  }[tone];

  return (
    <div className="mt-4 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-5">
      <p className={`shrink-0 font-serif text-[46px] leading-tight tabular-nums sm:text-[58px] ${toneClass}`}>
        {value}
      </p>
      <p className="max-w-2xl text-[15px] leading-relaxed text-system-ink-secondary">{children}</p>
    </div>
  );
}
