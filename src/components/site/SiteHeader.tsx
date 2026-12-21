import Link from "next/link";
import MobileNav from "@/components/MobileNav";
import { SectionNav } from "@/components/SectionNav";
import { HeaderPageLinks } from "@/components/site/HeaderPageLinks";

/**
 * La testata, come quella di un giornale: il nome in corsivo al centro,
 * sotto la barra delle sezioni. Il nome è il marchio: niente simbolo, e
 * non è un heading (l'h1 di ogni pagina descrive il contenuto).
 *
 * `edition` è la riga di destra: la settimana dei dati in prima pagina, la
 * data di consultazione nelle altre.
 */
export function SiteHeader({ edition }: { edition: string }) {
  return (
    <>
      <HeaderPageLinks />
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 border-b-[3px] border-system-border-strong px-5 py-3 [border-bottom-style:double] md:grid md:grid-cols-[1fr_auto_1fr] md:items-end md:border-b-0 md:px-6">
        <p className="hidden pb-2 text-sm text-system-ink-muted md:block">
          Osservatorio aperto dei prezzi
        </p>
        <Link href="/">
          <p className="font-serif text-[44px] italic leading-none md:text-[clamp(56px,8vw,88px)]">
            Mercuriale
          </p>
        </Link>
        <p className="hidden pb-2 text-right text-sm text-system-ink-muted md:block">{edition}</p>
        <MobileNav />
      </header>
      {/* Fuori dalla testata, così può restare fissa in alto. */}
      <SectionNav />
    </>
  );
}
