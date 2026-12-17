"use client";

/**
 * Barra di navigazione fissa in alto, su tutte le pagine del sito.
 *
 * STORIA: nata il 15 set 2026 come indice delle sezioni della home (con
 * "scrollspy": evidenziava la sezione in lettura). Dal 16 set 2026 la
 * home è divisa in pagine (vedi src/lib/siteNav.ts), quindi la barra
 * porta alle PAGINE ed evidenzia quella aperta. Niente più osservazione
 * dello scroll: basta sapere l'indirizzo corrente, che `usePathname`
 * fornisce.
 *
 * Client Component solo per `usePathname`. Le icone sono definite qui
 * dentro: le funzioni non attraversano il confine server→client (vedi
 * "Errori noti" in CLAUDE.md).
 */

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Globe2,
  Calculator,
  BarChart3,
  MapPin,
  Ship,
  Percent,
  Zap,
  TrendingUp,
  LayoutGrid,
  type LucideIcon,
} from "lucide-react";
import { PAGE_LINKS, SECTION_PAGES, sectionForPath } from "@/lib/siteNav";

const ICONS: Record<string, LucideIcon> = {
  "/": LayoutGrid,
  "/europa": Globe2,
  "/calcolatore": Calculator,
  "/materie-prime": BarChart3,
  "/italia": MapPin,
  "/traffico-marittimo": Ship,
  "/inflazione": Percent,
  "/energia": Zap,
  "/prezzi-all-ingrosso": TrendingUp,
};

const ITEMS = [
  { href: "/", label: "Panoramica", number: "00" },
  ...SECTION_PAGES.map(({ href, label, number }) => ({ href, label, number })),
];

export function SectionNav() {
  const pathname = usePathname();
  const activeSection = sectionForPath(pathname);
  const stripRef = useRef<HTMLDivElement>(null);

  // Su mobile la striscia scorre in orizzontale: portiamo in vista la voce
  // della pagina aperta, spostando solo la striscia e non la pagina.
  useEffect(() => {
    const strip = stripRef.current;
    const link = strip?.querySelector<HTMLElement>("a[aria-current]");
    if (!strip || !link) return;
    const target = link.offsetLeft - (strip.clientWidth - link.offsetWidth) / 2;
    strip.scrollTo({ left: Math.max(0, target) });
  }, [pathname]);

  return (
    <nav
      aria-label="Sezioni del sito"
      // `sticky top-0` + fondo del chrome: si legge come la continuazione
      // dell'header. Deve stare FUORI dall'header, che ha `overflow-hidden`
      // (per HeroBackdrop) e "intrappolerebbe" l'elemento sticky.
      className="sticky top-0 z-30 border-b border-system-chrome-border bg-system-chrome text-system-chrome-ink"
    >
      <div
        ref={stripRef}
        // 17 dic 2026: con l'ottava voce (08 All'ingrosso) la striscia non
        // stava più in 1327 px su PC (max-w-7xl = 1280): da `lg` padding,
        // spaziatura e tracking si stringono di poco e le nove voci tornano
        // a stare. La barra di scorrimento nativa resta nascosta: sotto
        // `lg` (e su schermi stretti) la striscia si scorre ancora col
        // touch o la rotella, e la voce attiva si porta in vista da sola.
        className="mx-auto flex max-w-7xl overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {ITEMS.map(({ href, label, number }) => {
          const Icon = ICONS[href] ?? Globe2;
          // La home è attiva solo su "/" esatto; le sezioni anche sulle
          // sotto-pagine e sulle pagine di dettaglio (/paese/italia accende
          // "Carburanti in Europa"): vedi sectionForPath in siteNav.ts.
          const isActive = href === "/" ? pathname === "/" : activeSection === href;
          // "page" solo sulla pagina esatta; su una pagina di dettaglio la
          // voce è la sezione in cui ci si trova, non la pagina corrente,
          // e per uno screen reader "true" dice proprio questo.
          const current = !isActive ? undefined : pathname === href ? "page" : "true";
          return (
            <Link
              key={href}
              href={href}
              // `aria-current="page"`: per uno screen reader, "sei qui".
              aria-current={current}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 border-l border-l-system-chrome-border px-4 py-3 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors first:border-l-0 hover:bg-white/[0.03] hover:text-system-chrome-accent sm:px-5 lg:gap-1 lg:px-1.5 lg:tracking-[0.05em] ${
                isActive
                  ? "border-b-system-chrome-accent bg-white/[0.05] text-system-chrome-accent"
                  : "border-b-transparent text-system-chrome-ink-muted"
              }`}
            >
              {href !== "/" && (
                <span aria-hidden="true" className="opacity-60">
                  {number}
                </span>
              )}
              {/* Icona solo sotto `lg` (25 set 2026): su PC le sette voci
                  stavano in 1280 px con ~7 px di margine, e una resa del
                  carattere appena diversa le faceva scorrere tagliando
                  "Panoramica". Il numero dice già quale sezione è; senza
                  icone il margine sale a ~140 px. */}
              <Icon size={13} aria-hidden="true" className="lg:hidden" />
              {label}
            </Link>
          );
        })}
        {/* Pagine secondarie solo fra `sm` e `lg`: sotto `sm` sono nel
            menu, da `lg` nell'header (HeaderPageLinks, 24 set 2026 — con
            sei sezioni qui finivano fuori schermo a 1400 px). */}
        {PAGE_LINKS.map(({ href, label }, i) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className={`hidden shrink-0 items-center whitespace-nowrap border-l border-system-chrome-border px-3 py-3 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors hover:text-system-chrome-accent sm:flex lg:hidden ${
              pathname === href ? "text-system-chrome-accent" : "text-system-chrome-ink-muted"
            } ${i === 0 ? "sm:ml-auto" : ""}`}
          >
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
