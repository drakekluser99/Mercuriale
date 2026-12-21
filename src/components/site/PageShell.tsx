import type { ReactNode } from "react";
import Link from "next/link";
import { CiteBox } from "@/components/CiteBox";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { formatDate, formatLongDate } from "@/lib/format";

/**
 * Cornice comune delle pagine: testata, titolo, contenuto, "Come citare" e
 * piede.
 *
 * `consultedOn` arriva dalla pagina: la data "di consultazione" della
 * citazione è quella della richiesta. Le pagine di servizio statiche non la
 * passano (sarebbe la data della build, non di oggi). La prima pagina non passa `title`:
 * il suo h1 è il titolo di apertura, che scrive da sé.
 */
export function PageShell({
  title,
  intro,
  backLink,
  consultedOn,
  edition,
  narrow = false,
  children,
}: {
  title?: string;
  intro?: ReactNode;
  backLink?: { href: string; label: string };
  consultedOn?: Date;
  /** Riga di destra della testata; se manca, la data di oggi. */
  edition?: string;
  /** Pagine di servizio: colonna di lettura e niente "Come citare". */
  narrow?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen overflow-x-clip bg-system-bg text-system-ink">
      <SiteHeader edition={edition ?? (consultedOn ? formatLongDate(consultedOn) : "")} />
      <main className={`mx-auto px-5 py-7 md:px-6 md:py-9 ${narrow ? "max-w-3xl" : "max-w-6xl"}`}>
        {backLink && (
          <Link href={backLink.href} className="mb-3 inline-block text-[14.5px] text-system-accent hover:underline">
            ← {backLink.label}
          </Link>
        )}
        {title && (
          <header className="mb-8">
            <h1 className="text-balance text-[clamp(34px,5.4vw,60px)] leading-[1.06]">{title}</h1>
            {intro && (
              <p className="mt-3 max-w-[60ch] font-serif text-xl leading-normal text-system-ink-muted md:text-[22px]">
                {intro}
              </p>
            )}
          </header>
        )}
        {children}
        {/* "Come citare": in fondo, per chi ha già trovato il suo numero. */}
        {!narrow && consultedOn && <CiteBox consultedOn={formatDate(consultedOn)} />}
      </main>
      <SiteFooter />
    </div>
  );
}

/** Riquadro "nessun dato ancora", condiviso dalle pagine di sezione. */
export function EmptyState({ label }: { label: string }) {
  return (
    <div className="mt-4 border border-dashed border-system-border px-4 py-8 text-center text-sm text-system-ink-muted">
      {label}
    </div>
  );
}

export const NO_DATA_YET =
  "Nessun dato ancora. Il cron job non è ancora girato per questa fonte.";
