import type { ReactNode } from "react";

/**
 * "Come si legge": la spiegazione di una sezione, chiusa finché non serve.
 * Chi torna ogni settimana vuole il numero; chi arriva la prima volta la apre.
 */
export function ReadingGuide({ children }: { children: ReactNode }) {
  return (
    <details className="mt-4 max-w-3xl text-sm">
      <summary className="w-fit cursor-pointer py-1 text-system-accent underline-offset-4 hover:underline">
        Come si legge
      </summary>
      <p className="mt-1 leading-relaxed text-system-ink-secondary">{children}</p>
    </details>
  );
}
