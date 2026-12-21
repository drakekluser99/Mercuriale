"use client";

/**
 * Il tabellone in cima alla prima pagina, a caselle che girano come in
 * stazione. Il server scrive già i valori nelle caselle; dopo, nel browser,
 * le facciamo girare una volta sola (non a ogni ritorno sulla pagina, e mai
 * con "meno movimento"). Nessuna libreria: timer e Web Animations API.
 */

import { useCallback, useEffect, useRef, type CSSProperties } from "react";
import Link from "next/link";
import type { BoardRow } from "@/lib/board";

const MIN_COLUMNS = [14, 8, 12]; // voce, valore, nota
const HEADINGS = ["Voce", "Prezzo", "Variazione"];
const TONES = { up: "text-system-signal-up", down: "text-system-signal-down", neutral: "" };

let alreadyFlipped = false;

/** Una cifra gira fra cifre, una lettera fra lettere. */
function randomLike(final: string): string {
  const set = /\d/.test(final) ? "0123456789" : "ABCDEFGHILMNOPRSTUVZ";
  return set[Math.floor(Math.random() * set.length)];
}

export function TickerBoard({ rows }: { rows: BoardRow[] }) {
  const box = useRef<HTMLDivElement>(null);
  const timers = useRef(new Set<number>());
  const cells = (row: BoardRow) => [row.label, row.value, row.note];
  const columns = MIN_COLUMNS.map((min, i) => Math.max(min, ...rows.map((r) => cells(r)[i].length)));

  // Ferma i timer e rimette in ogni casella il suo carattere vero.
  const stop = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current.clear();
    box.current?.querySelectorAll<HTMLElement>("i[data-c]").forEach((el) => {
      el.textContent = el.dataset.c ?? "";
    });
  }, []);

  const flip = useCallback(() => {
    stop();
    const later = (fn: () => void, ms: number) => timers.current.add(window.setTimeout(fn, ms));
    box.current?.querySelectorAll<HTMLElement>("i[data-c]").forEach((el) => {
      const final = el.dataset.c ?? "";
      if (final.trim() === "") return; // le caselle vuote restano ferme
      let steps = 3 + Math.floor(Math.random() * 4);
      const step = () => {
        alreadyFlipped = true;
        const last = steps-- === 0;
        el.textContent = last ? final : randomLike(final);
        el.animate?.([{ transform: "rotateX(-90deg)" }, { transform: "rotateX(0)" }], {
          duration: 70,
          easing: "ease-out",
        });
        if (!last) later(step, 75);
      };
      // ogni casella parte un po' dopo quella alla sua sinistra: l'onda
      later(() => {
        el.textContent = " ";
        later(step, Number(el.dataset.pos) * 22);
      }, 250);
    });
  }, [stop]);

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!alreadyFlipped && !calm) flip();
    return stop;
  }, [flip, stop]);

  const size = {
    "--tot": columns[0] + columns[1] + columns[2],
    "--tot-stretto": Math.max(columns[0], columns[1] + columns[2]),
  } as CSSProperties;

  return (
    <div ref={box} className="tabellone" style={size}>
      <div className="riga riga-testa" aria-hidden="true">
        {HEADINGS.map((name, i) => (
          <span key={name} style={{ "--n": columns[i] } as CSSProperties}>
            {name}
          </span>
        ))}
      </div>
      <ul>
        {rows.map((row, r) => {
          let position = r * 4;
          return (
            <li key={row.key}>
              {/* chi usa un lettore di schermo sente una frase, non le lettere */}
              <Link href={row.href} className="riga" aria-label={[row.label, row.value, row.note].filter(Boolean).join(", ")}>
                {cells(row).map((text, i) => (
                  <span key={i} aria-hidden="true" className={`gruppo ${i === 2 ? TONES[row.tone] : ""}`}>
                    {/* padEnd: caselle vuote fino in fondo alla colonna */}
                    {[...text.padEnd(columns[i])].map((c, k) => (
                      <i key={`${k}${c}`} data-c={c} data-pos={position++}>
                        {c}
                      </i>
                    ))}
                  </span>
                ))}
              </Link>
            </li>
          );
        })}
      </ul>
      {/* Solo per chi vede: rifà il giro. */}
      <button
        type="button"
        onClick={flip}
        aria-hidden="true"
        tabIndex={-1}
        className="mt-1 block cursor-pointer text-[13px] text-system-accent underline underline-offset-4 motion-reduce:hidden"
      >
        Rifai il giro
      </button>
    </div>
  );
}
