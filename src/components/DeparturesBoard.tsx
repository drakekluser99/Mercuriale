"use client";

/**
 * Le partenze: il tabellone in cima alla prima pagina, con i prezzi dei
 * paesi a caselle che girano come in stazione.
 *
 * Il server scrive già i valori nelle caselle. Dopo, nel browser, le facciamo
 * girare una volta alla prima visita e poi solo quando chi legge cambia
 * carburante o gruppo: girano soltanto le caselle che cambiano, così si vede
 * che cosa è cambiato. Con "meno movimento" i valori cambiano e basta.
 * Nessuna libreria: timer e Web Animations API.
 */

import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import {
  buildDepartures,
  type BoardRow,
  type DepartureCountry,
  type DepartureFuel,
  type DepartureGroup,
} from "@/lib/board";

const COLUMNS = [11, 5, 5]; // paese, prezzo, differenza: "Lussemburgo" ne ha 11
const TOTAL = COLUMNS[0] + COLUMNS[1] + COLUMNS[2];
const HEADINGS = ["Paese", "€/litro", "Differenza"];
const TONES = { up: "text-system-signal-up", down: "text-system-signal-down", neutral: "" };
const FUELS: [DepartureFuel, string][] = [["petrol", "Benzina"], ["diesel", "Diesel"]];
const GROUPS: [DepartureGroup, string][] = [["vicini", "Qui vicino"], ["economici", "I meno cari"], ["cari", "I più cari"]];

let alreadyFlipped = false;

/** Una cifra gira fra cifre, una lettera fra lettere. */
function randomLike(final: string): string {
  const set = /\d/.test(final) ? "0123456789" : "ABCDEFGHILMNOPRSTUVZ";
  return set[Math.floor(Math.random() * set.length)];
}

const cells = (row: BoardRow) => [row.label, row.value, row.note];

/** La riga detta a voce: chi usa un lettore di schermo non sente le lettere. */
function spoken(row: BoardRow): string {
  const price = `${row.label}, ${row.value} euro al litro`;
  if (row.home || row.note === "") return price;
  if (row.tone === "neutral") return `${price}, come in Italia`;
  return `${price}, ${row.note.slice(1)} euro in ${row.tone === "up" ? "più" : "meno"} che in Italia`;
}

export function DeparturesBoard({
  countries,
  children,
}: {
  countries: DepartureCountry[];
  /** Il titolo, scritto dalla pagina: sta sulla stessa riga dei pulsanti. */
  children: ReactNode;
}) {
  const [fuel, setFuel] = useState<DepartureFuel>("petrol");
  const [group, setGroup] = useState<DepartureGroup>("vicini");
  const rows = useMemo(() => buildDepartures(countries, fuel, group), [countries, fuel, group]);

  const box = useRef<HTMLUListElement>(null);
  const timers = useRef(new Set<number>());
  /** I caratteri mostrati prima, casella per casella; null alla prima volta. */
  const before = useRef<string[] | null>(null);

  // Ferma i timer e rimette in ogni casella il suo carattere vero.
  const stop = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current.clear();
    box.current?.querySelectorAll<HTMLElement>("i[data-c]").forEach((el) => {
      el.textContent = el.dataset.c ?? "";
    });
  }, []);

  // useLayoutEffect e non useEffect: parte prima che il browser disegni,
  // altrimenti il valore nuovo si vedrebbe per un istante e poi girerebbe.
  useLayoutEffect(() => {
    const tiles = [...(box.current?.querySelectorAll<HTMLElement>("i[data-c]") ?? [])];
    const old = before.current;
    before.current = tiles.map((el) => el.dataset.c ?? " ");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm || (old === null && alreadyFlipped)) return;

    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.current.delete(id);
        fn();
      }, ms);
      timers.current.add(id);
    };
    tiles.forEach((el, i) => {
      const final = el.dataset.c ?? " ";
      if (old && old[i] === final) return;
      if (!old && final === " ") return; // alla prima visita le vuote restano ferme
      if (old) el.textContent = old[i] ?? " ";
      let steps = 3 + Math.floor(Math.random() * 4);
      const step = () => {
        alreadyFlipped = true;
        const last = steps-- === 0;
        el.textContent = last ? final : randomLike(final);
        el.animate?.([{ transform: "rotateX(-90deg)" }, { transform: "rotateX(0)" }], {
          duration: 65,
          easing: "ease-out",
        });
        if (!last) later(step, 65);
      };
      // ogni casella parte un po' dopo quella alla sua sinistra: l'onda
      const wave = (i % TOTAL) * 16 + Math.floor(i / TOTAL) * 55;
      later(step, (old ? 0 : 250) + wave);
    });
    // La pulizia sta qui e non in un useEffect a parte: quello girerebbe DOPO
    // questo effetto e spegnerebbe i timer appena accesi.
    return () => {
      stop();
      // in sviluppo React monta due volte: senza, il primo giro andrebbe perso
      if (!alreadyFlipped) before.current = null;
    };
  }, [rows, stop]);

  const choose = <T,>(options: [T, string][], value: T, set: (v: T) => void, name: string) => (
    <div role="group" aria-label={name} className="flex">
      {options.map(([key, label]) => (
        <button
          key={label}
          type="button"
          aria-pressed={key === value}
          onClick={() => set(key)}
          className={`-ml-px min-h-11 cursor-pointer whitespace-nowrap border px-3 text-[15px] first:ml-0 md:px-4 ${
            key === value
              ? "relative border-system-accent text-system-accent"
              : "border-system-border text-system-ink-secondary hover:text-system-ink"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        {children}
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {choose(FUELS, fuel, setFuel, "Carburante")}
          {choose(GROUPS, group, setGroup, "Paesi")}
        </div>
      </div>
      <div className="tabellone" style={{ "--tot": TOTAL } as CSSProperties}>
        <div className="riga riga-testa" aria-hidden="true">
          {HEADINGS.map((name, i) => (
            <span key={name} style={{ "--n": COLUMNS[i] } as CSSProperties}>
              {name}
            </span>
          ))}
        </div>
        <ul ref={box}>
          {rows.map((row, r) => (
            // la chiave è il posto sul tabellone, non il paese: le caselle
            // restano ferme e cambiano lettera, come quelle vere
            <li key={r}>
              <Link href={row.href} className={`riga ${row.home ? "riga-qui" : ""}`} aria-label={spoken(row)}>
                {cells(row).map((text, i) => (
                  <span key={i} aria-hidden="true" className={`gruppo ${i === 2 ? TONES[row.tone] : ""}`}>
                    {[...(i === 0 ? text.padEnd(COLUMNS[i]) : text.padStart(COLUMNS[i]))].map((c, k) => (
                      <i key={k} data-c={c}>
                        {c}
                      </i>
                    ))}
                  </span>
                ))}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
