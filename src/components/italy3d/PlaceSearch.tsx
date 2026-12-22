"use client";

import { useId, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { searchPlaces, type Place } from "@/lib/italy3d";

/**
 * "Cerca una provincia o un comune": casella con elenco di suggerimenti,
 * usabile tutta da tastiera (frecce, Invio, Esc). È anche la strada per chi
 * non può usare il modello 3D col mouse.
 */
export function PlaceSearch({
  places,
  onChoose,
}: {
  places: Place[];
  onChoose: (place: Place) => void;
}) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const results = useMemo(() => searchPlaces(places, query), [places, query]);
  const showList = open && query.trim().length >= 2;

  const choose = (place: Place) => {
    onChoose(place);
    setQuery("");
    setOpen(false);
  };

  return (
    <div className="relative min-w-48 flex-1 sm:max-w-72">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-system-ink-muted"
      />
      <input
        type="search"
        role="combobox"
        aria-label="Cerca una provincia o un comune"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
        placeholder="Cerca provincia o comune"
        autoComplete="off"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (results.length === 0) return;
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((active + step + results.length) % results.length);
          } else if (e.key === "Enter" && showList && results[active]) {
            e.preventDefault();
            choose(results[active]);
          } else if (e.key === "Escape" && query) {
            // Il primo Esc svuota la casella, non chiude la provincia aperta.
            e.stopPropagation();
            setQuery("");
          }
        }}
        className="h-9 w-full border border-system-border bg-system-bg pl-8 pr-2 text-sm text-system-ink placeholder:text-system-ink-muted"
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Risultati"
          className="absolute inset-x-0 top-full z-20 mt-1 border border-system-border bg-system-board shadow-lg"
        >
          {results.map((place, i) => (
            <li
              key={`${place.kind}-${place.code}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // `mousedown` e non `click`: il clic toglie prima il focus alla
              // casella, che chiuderebbe l'elenco sotto il dito.
              onMouseDown={(e) => {
                e.preventDefault();
                choose(place);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-baseline justify-between gap-3 px-3 py-2 text-sm ${
                i === active ? "bg-system-raised text-system-ink" : "text-system-ink-secondary"
              }`}
            >
              <span className="truncate">{place.name}</span>
              <span className="shrink-0 text-xs text-system-ink-muted">
                {place.kind === "province" ? "provincia" : `comune, ${place.provinceCode}`}
              </span>
            </li>
          ))}
          {results.length === 0 && (
            <li className="px-3 py-2 text-sm text-system-ink-muted">Nessun comune con distributori con questo nome</li>
          )}
        </ul>
      )}
    </div>
  );
}
