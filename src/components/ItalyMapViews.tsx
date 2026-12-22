"use client";

import { useState } from "react";
import { ItalyMap3D } from "@/components/italy3d/ItalyMap3D";
import type { Averages } from "@/components/italy3d/MapPanel";
import type { ProvinceFuelRow } from "@/components/ItalyProvinceFuelTable";
import { ItalyProvinceMap } from "@/components/ItalyProvinceMap";

/**
 * Le due viste della stessa mappa: il modello 3D e quella piatta. La piatta
 * non è un ripiego nascosto: è navigabile da tastiera provincia per
 * provincia, funziona senza WebGL e pesa poco.
 */
export function ItalyMapViews({
  rows,
  average,
  recordedOn,
  initialProvince,
}: {
  rows: ProvinceFuelRow[];
  average: Averages;
  recordedOn: string | null;
  initialProvince: string | null;
}) {
  const [view, setView] = useState<"3d" | "flat">("3d");
  const [unavailable, setUnavailable] = useState(false);
  const [province, setProvince] = useState(initialProvince);

  const show = (next: "3d" | "flat") => {
    if (next === view) return;
    if (next === "3d") {
      // Tornando al modello si riapre la provincia di prima: l'indirizzo la
      // ricorda ancora, perché è il modello stesso a scriverla lì.
      const slug = new URLSearchParams(window.location.search).get("provincia");
      setProvince(rows.find((r) => r.slug === slug)?.provinceCode ?? null);
    }
    setView(next);
  };

  return (
    <div className="mt-5">
      <div role="group" aria-label="Vista della mappa" className="mb-3 flex gap-5 text-[15px]">
        {(["3d", "flat"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            disabled={v === "3d" && unavailable}
            onClick={() => show(v)}
            className={`border-b-2 pb-1 disabled:opacity-50 ${
              view === v
                ? "border-system-accent text-system-ink"
                : "border-transparent text-system-ink-muted hover:text-system-accent"
            }`}
          >
            {v === "3d" ? "Modello 3D" : "Mappa piatta"}
          </button>
        ))}
      </div>
      {unavailable && (
        <p className="mb-3 text-sm text-system-signal-wait">
          Il modello 3D non si può mostrare su questo dispositivo: ecco la mappa piatta.
        </p>
      )}
      {view === "3d" ? (
        <ItalyMap3D
          rows={rows}
          average={average}
          recordedOn={recordedOn}
          initialProvince={province}
          onUnavailable={() => {
            setUnavailable(true);
            setView("flat");
          }}
        />
      ) : (
        <div className="mx-auto max-w-2xl">
          <ItalyProvinceMap rows={rows} average={average} />
        </div>
      )}
    </div>
  );
}
