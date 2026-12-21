"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { DownloadDataButtons } from "./DownloadDataButtons";
import { formatFuelPrice, currencySymbol } from "@/lib/format";
import { localizedCountryName } from "@/lib/countryNames";
import type { FreshnessState } from "@/lib/freshness/config";
import { FreshnessBadge } from "./FreshnessBadge";

// Colonne dell'export (CSV/JSON). Ordine = ordine nel file.
const FUEL_EXPORT_COLUMNS = [
  { key: "paese", label: "Paese" },
  { key: "carburante", label: "Carburante" },
  { key: "prezzo_litro", label: "Prezzo/litro" },
  { key: "valuta", label: "Valuta" },
  { key: "data", label: "Data" },
];

export type FuelRow = {
  regionName: string;
  fuelType: "petrol" | "diesel";
  price: string; // arriva come stringa dal DB (numeric di Postgres → string in TS)
  currency: string;
  /**
   * Data già formattata in italiano (es. "24/08/2026") dal Server Component
   * chiamante, NON un oggetto Date. Perché: il progetto ha già preso un bug
   * passando funzioni come prop da Server a Client Component — per lo stesso
   * motivo evitiamo di passare qui la funzione formatDate o un Date grezzo,
   * e formattiamo la data PRIMA, lato server, passando solo una stringa.
   */
  recordedAtFormatted: string;
  /**
   * Freschezza del dato, già calcolata lato server (15 set 2026). Facoltativa:
   * senza, la riga mostra solo la data come prima.
   */
  freshness?: FreshnessState;
};

type FuelPriceTableProps = {
  continentLabel: string;
  fuels: FuelRow[];
  /** Quanti paesi mostrare in anteprima (metà più economici, metà più cari) */
  previewRegionsCount?: number;
};

/**
 * Tabella carburanti con ricerca live ed elenco compresso.
 *
 * Perché non mostriamo tutte le righe subito: con 27 paesi × 2 carburanti
 * (54 righe) per la sola Europa, e Oceania/LatAm in arrivo, una tabella
 * piatta scorre all'infinito senza dare un punto di ingresso utile.
 * Di default mostriamo solo gli "estremi" (i paesi più economici e più
 * cari), che sono l'informazione più interessante a colpo d'occhio — il
 * resto è raggiungibile cercando o espandendo.
 *
 * Ordinamento: i paesi sono sempre ordinati per prezzo medio (benzina +
 * diesel) crescente (`regions`, sotto) — è quello che rende "estremi"
 * ben definiti (i primi/ultimi N invece di una scelta arbitraria).
 *
 * Tre modalità di visualizzazione, mutuamente esclusive (`visibleRegions`):
 * ricerca attiva → solo i risultati che matchano il nome paese, ignorando
 * espanso/compresso; nessuna ricerca + compresso (default) → anteprima
 * "metà più economici, metà più cari"; nessuna ricerca + espanso (dopo
 * "Mostra tutti") → l'elenco completo. Se i paesi totali sono ≤
 * `previewRegionsCount` (`needsControls` = false, es. Nord America con
 * solo gli USA), ricerca e pulsante scompaiono: con pochi paesi sarebbero
 * inutili, si mostra sempre tutto.
 */
export function FuelPriceTable({
  continentLabel,
  fuels,
  previewRegionsCount = 6,
}: FuelPriceTableProps) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);

  // Raggruppiamo le righe per paese e calcoliamo il prezzo medio (benzina
  // + diesel), che ci serve per ordinare dal più economico al più caro.
  // useMemo evita di ricalcolare questo lavoro a ogni render se `fuels`
  // non cambia (es. quando l'utente digita nella ricerca, cambia solo
  // `query`, non i dati grezzi).
  const regions = useMemo(() => {
    const byRegion = new Map<string, FuelRow[]>();
    for (const row of fuels) {
      const existing = byRegion.get(row.regionName) ?? [];
      existing.push(row);
      byRegion.set(row.regionName, existing);
    }

    return Array.from(byRegion.entries())
      .map(([regionName, rows]) => {
        const avgPrice =
          rows.reduce((sum, r) => sum + parseFloat(r.price), 0) / rows.length;
        return { regionName, rows, avgPrice };
      })
      .sort((a, b) => a.avgPrice - b.avgPrice);
  }, [fuels]);

  // Tutte le righe del continente, nell'ordine più economico → più caro,
  // pronte per l'export. Indipendente da ricerca/espansione: il file
  // contiene sempre il dataset completo mostrato in questa tabella.
  const exportRows = useMemo(
    () =>
      regions.flatMap(({ regionName, rows }) =>
        rows.map((f) => ({
          paese: regionName,
          carburante: f.fuelType === "petrol" ? "Benzina" : "Diesel",
          prezzo_litro: parseFloat(f.price).toFixed(3),
          valuta: f.currency,
          data: f.recordedAtFormatted,
        })),
      ),
    [regions],
  );

  // Tutte le righe con la stessa data e lo stesso stato (il caso normale: il
  // bollettino esce per tutti insieme): si dice una volta sopra la tabella
  // invece che su ogni riga.
  const shared =
    fuels.length > 0 &&
    fuels.every(
      (f) =>
        f.recordedAtFormatted === fuels[0].recordedAtFormatted &&
        f.freshness === fuels[0].freshness,
    )
      ? fuels[0]
      : null;

  const totalRegions = regions.length;
  // Se ci sono pochi paesi (es. Nord America con solo gli USA), la ricerca
  // e il pulsante "mostra tutti" sarebbero inutili: mostriamo tutto senza
  // fronzoli.
  const needsControls = totalRegions > previewRegionsCount;

  const searchedRegions = useMemo(() => {
    if (!query.trim()) return null; // null = nessuna ricerca attiva
    const q = query.trim().toLowerCase();
    // Match sia sul nome grezzo (inglese, come da fonte) sia su quello
    // localizzato in italiano: digitando "Germania" o "Germany" si trova
    // lo stesso paese.
    return regions.filter(
      (r) =>
        r.regionName.toLowerCase().includes(q) ||
        localizedCountryName(r.regionName).toLowerCase().includes(q),
    );
  }, [regions, query]);

  const visibleRegions = useMemo(() => {
    if (searchedRegions !== null) return searchedRegions;
    if (!needsControls || expanded) return regions;

    // Anteprima: metà dai più economici, metà dai più cari. Con
    // previewRegionsCount=6 sono 3 + 3. Se i due gruppi si sovrappongono
    // (dataset piccolo) il Set toglie i duplicati.
    const half = Math.ceil(previewRegionsCount / 2);
    const cheapest = regions.slice(0, half);
    const priciest = regions.slice(-half);
    const seen = new Set<string>();
    return [...cheapest, ...priciest].filter((r) => {
      if (seen.has(r.regionName)) return false;
      seen.add(r.regionName);
      return true;
    });
  }, [regions, searchedRegions, needsControls, expanded, previewRegionsCount]);

  return (
    <div className="overflow-hidden rounded-lg border border-system-border bg-system-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-system-border bg-system-bg px-4 py-2">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-system-ink-secondary">
            {continentLabel}
          </span>
          <DownloadDataButtons
            filenameBase={`mercuriale-carburanti-${continentLabel
              .toLowerCase()
              .replace(/\s+/g, "-")}`}
            columns={FUEL_EXPORT_COLUMNS}
            rows={exportRows}
          />
        </div>

        {needsControls && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <div className="relative w-full sm:w-auto">
              <Search
                className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-system-ink-muted"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cerca paese..."
                aria-label={`Cerca paese in ${continentLabel}`}
                className="w-full rounded-md border border-system-border bg-system-surface py-1 pl-7 pr-2 text-xs text-system-ink placeholder:text-system-ink-muted focus:border-system-accent focus:outline-none sm:w-auto"
              />
            </div>
            {searchedRegions === null && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="whitespace-nowrap font-mono text-xs text-system-accent hover:underline"
              >
                {expanded
                  ? "Mostra solo estremi ↑"
                  : `Mostra tutti (${totalRegions}) →`}
              </button>
            )}
          </div>
        )}
      </div>

      {(shared || (needsControls && searchedRegions === null && !expanded)) && (
        <p className="flex flex-wrap items-center gap-2 border-b border-system-border-subtle px-4 py-2 text-xs text-system-ink-muted">
          {shared && (
            <>
              Dati del {shared.recordedAtFormatted}
              {shared.freshness && <FreshnessBadge state={shared.freshness} />}
            </>
          )}
          {needsControls && searchedRegions === null && !expanded && (
            <span>I più economici e i più cari</span>
          )}
        </p>
      )}

      {visibleRegions.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-system-ink-muted">
          Nessun paese trovato per &quot;{query}&quot;
        </p>
      ) : (
        <div className="overflow-x-auto">
          {/* Su telefono (sotto `sm`) carburante e data non hanno una colonna
              propria: vanno in una seconda riga sotto il paese. Con quattro
              colonne la tabella era larga 480 px e la data finiva fuori
              schermo. Da `sm` in su resta la tabella a quattro colonne. */}
          <table className="w-full text-sm sm:min-w-[480px]">
            <thead>
              <tr className="border-b border-system-border text-left font-mono text-xs text-system-ink-secondary">
                <th className="px-3 py-3 font-medium sm:px-4">Regione</th>
                <th className="hidden px-4 py-3 font-medium sm:table-cell">Carburante</th>
                <th className="px-3 py-3 text-right font-medium sm:px-4">Prezzo / litro</th>
                {!shared && (
                  <th className="hidden px-4 py-3 text-right font-medium sm:table-cell">Data</th>
                )}
              </tr>
            </thead>
            <tbody>
              {visibleRegions.flatMap(({ regionName, rows }) =>
                rows.map((f) => (
                  <tr
                    key={`${regionName}-${f.fuelType}`}
                    className="border-b border-system-border-subtle transition-colors last:border-0 hover:bg-system-bg"
                  >
                    <td className="px-3 py-3 sm:px-4">
                      {localizedCountryName(regionName)}
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-system-ink-muted sm:hidden">
                        {f.fuelType === "petrol" ? "Benzina" : "Diesel"}
                        {!shared && <> · {f.recordedAtFormatted}</>}
                        {!shared && f.freshness && <FreshnessBadge state={f.freshness} />}
                      </span>
                    </td>
                    <td className="hidden px-4 py-3 text-system-ink-secondary capitalize sm:table-cell">
                      {f.fuelType === "petrol" ? "Benzina" : "Diesel"}
                    </td>
                    <td
                      className="whitespace-nowrap px-3 py-3 text-right align-top font-mono tabular-nums sm:px-4 sm:align-middle"
                      title={`Valore grezzo della fonte: ${f.price} ${f.currency}/litro`}
                    >
                      {formatFuelPrice(parseFloat(f.price))}{" "}
                      <span className="text-xs text-system-ink-muted">
                        {currencySymbol(f.currency)}
                      </span>
                    </td>
                    {!shared && (
                      <td className="hidden px-4 py-3 text-right text-system-ink-muted sm:table-cell">
                        <span className="inline-flex items-center gap-2">
                          {f.freshness && <FreshnessBadge state={f.freshness} />}
                          {f.recordedAtFormatted}
                        </span>
                      </td>
                    )}
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
