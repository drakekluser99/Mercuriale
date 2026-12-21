"use client";

/**
 * Il menu da telefono: una colonna che entra da sinistra, con una pillola
 * che scorre fino alla voce scelta prima di chiudersi.
 *
 * È un <dialog> aperto con `showModal()`: Esc, fuoco della tastiera e sfondo
 * inattivo li gestisce il browser.
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Globe2,
  Fuel,
  MapPin,
  Ship,
  Percent,
  Zap,
  Newspaper,
  type LucideIcon,
} from "lucide-react";
import { GITHUB_URL, NAV_ITEMS, PAGE_LINKS, sectionForPath } from "@/lib/siteNav";

const ICONS: Record<string, LucideIcon> = {
  "/": Newspaper,
  "/europa": Globe2,
  "/italia": MapPin,
  "/traffico-marittimo": Ship,
  "/inflazione": Percent,
  "/energia": Zap,
  "/calcolatore": Fuel,
};

const ROW = 46; // altezza di una voce (h-11) più lo spazio fra due (gap-0.5)

export default function MobileNav() {
  const pathname = usePathname();
  const active = pathname === "/" ? "/" : sectionForPath(pathname);
  const activeIndex = NAV_ITEMS.findIndex((i) => i.href === active);
  const [picked, setPicked] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const index = picked ?? activeIndex;

  const close = () => dialog.current?.close();
  const open = () => {
    setPicked(null);
    dialog.current?.showModal();
  };
  // La pillola scorre, poi il menu si chiude; la pagina intanto cambia.
  const pick = (i: number) => {
    setPicked(i);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(close, 380);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        className="flex items-center gap-2.5 border border-system-border px-3.5 py-2 text-sm"
      >
        <span aria-hidden="true" className="block h-2.5 w-4 border-y-2 border-current" />
        Menu
      </button>

      <dialog
        ref={dialog}
        aria-label="Menu"
        // un tocco sullo sfondo arriva al <dialog> stesso, non ai figli
        onClick={(e) => e.target === dialog.current && close()}
        className="menu-colonna m-0 h-full max-h-full w-[min(300px,86vw)] overflow-y-auto border-0 bg-system-panel p-0 text-system-ink backdrop:bg-black/70"
      >
        <div className="px-3.5 py-4">
          <div className="mb-3.5 flex items-center justify-between">
            <span className="font-serif text-[34px] italic leading-none">Mercuriale</span>
            <button type="button" onClick={close} className="border border-system-border px-3 py-1.5 text-sm">
              Chiudi
            </button>
          </div>
          <nav aria-label="Sezioni" className="relative">
            {index >= 0 && (
              <span
                aria-hidden="true"
                className="absolute left-0 top-0 h-11 w-full rounded-[10px] bg-system-accent transition-transform duration-300 ease-out"
                style={{ transform: `translateY(${index * ROW}px)` }}
              />
            )}
            <ul className="relative flex flex-col gap-0.5">
              {NAV_ITEMS.map(({ href, label }, i) => {
                const Icon = ICONS[href] ?? Globe2;
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={() => pick(i)}
                      aria-current={href === active ? "page" : undefined}
                      className={`flex h-11 items-center gap-3 px-3 transition-colors delay-150 ${
                        i === index ? "font-semibold text-system-bg" : "text-system-ink-muted"
                      }`}
                    >
                      <Icon size={20} strokeWidth={1.6} aria-hidden="true" />
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <ul className="mt-3 border-t border-system-border pt-3">
            {PAGE_LINKS.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  onClick={close}
                  aria-current={pathname === href ? "page" : undefined}
                  className="block px-3 py-2.5 text-system-ink-muted aria-[current]:text-system-accent"
                >
                  {label}
                </Link>
              </li>
            ))}
            <li>
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={close}
                className="block px-3 py-2.5 text-system-ink-muted"
              >
                Codice sorgente
              </a>
            </li>
          </ul>
        </div>
      </dialog>
    </div>
  );
}
