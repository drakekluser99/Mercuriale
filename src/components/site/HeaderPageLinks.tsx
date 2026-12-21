"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GITHUB_URL, PAGE_LINKS } from "@/lib/siteNav";

/**
 * La riga sottile sopra la testata, da `md`: pagine del progetto e codice
 * sorgente. Su telefono stanno nel menu a colonna.
 *
 * Client Component solo per `usePathname` (la pagina aperta è evidenziata).
 */
export function HeaderPageLinks() {
  const pathname = usePathname();
  const link = "transition-colors hover:text-system-accent";
  return (
    <nav aria-label="Pagine del progetto" className="mx-auto hidden max-w-6xl px-6 pt-2.5 md:block">
      <ul className="flex justify-end gap-5 text-[13.5px] text-system-ink-muted">
        {PAGE_LINKS.map(({ href, label }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className={`${link} aria-[current]:text-system-accent`}
            >
              {label}
            </Link>
          </li>
        ))}
        <li>
          <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" className={link}>
            Codice sorgente
          </a>
        </li>
      </ul>
    </nav>
  );
}
