"use client";

/**
 * La barra delle sezioni sotto la testata, su computer e tablet (da `md`).
 * Sta fissa in alto mentre si scorre e segna la pagina aperta. Su telefono
 * c'è il menu a colonna (MobileNav).
 *
 * Client Component solo per `usePathname`.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, sectionForPath } from "@/lib/siteNav";

export function SectionNav() {
  const pathname = usePathname();
  const activeSection = sectionForPath(pathname);

  return (
    <nav aria-label="Sezioni del sito" className="sticky top-0 z-30 hidden bg-system-bg md:block">
      <ul className="mx-auto flex max-w-6xl flex-wrap justify-center border-b border-system-border border-t-[3px] border-t-system-border-strong [border-top-style:double]">
        {NAV_ITEMS.map(({ href, label }) => {
          // La home è attiva solo su "/" esatto; le sezioni anche sulle
          // pagine di dettaglio (/paese/italia accende "Europa").
          const isActive = href === "/" ? pathname === "/" : activeSection === href;
          // "page" solo sulla pagina esatta; su un dettaglio "true".
          const current = !isActive ? undefined : pathname === href ? "page" : "true";
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current}
                className={`block border-b-[3px] px-4 pb-2 pt-2.5 text-[15px] transition-colors hover:text-system-ink ${
                  isActive
                    ? "border-system-accent text-system-ink"
                    : "border-transparent text-system-ink-muted"
                }`}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
