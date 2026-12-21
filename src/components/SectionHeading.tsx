import type { ReactNode } from "react";

/**
 * Intestazione di una parte della pagina: filetto doppio e titolo in serif,
 * come le sezioni di un giornale.
 */
export function SectionHeading({
  title,
  id,
  children,
}: {
  title: string;
  /** Per `aria-labelledby` della sezione. */
  id?: string;
  /** Elementi a destra del titolo (es. pulsanti di download). */
  children?: ReactNode;
}) {
  return (
    <div className="filetto flex flex-wrap items-center justify-between gap-3">
      <h2 id={id} className="text-[28px] leading-tight">{title}</h2>
      {children}
    </div>
  );
}
