"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Maximize2, Minimize2, Minus, Plus, RotateCcw, RotateCw, Undo2 } from "lucide-react";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { ProvinceFuelRow } from "@/components/ItalyProvinceFuelTable";
import { decodeComune, type ComuneFuel, type ComuniResponse, type FuelMetric } from "@/lib/comuni";
import { formatFuelPrice, formatIsoDay } from "@/lib/format";
import { heightFraction, priceScale, scaleColor, type Place, type PriceScale } from "@/lib/italy3d";
import type { Poligoni } from "@/lib/puntoInterno.mjs";
import type { ItalyScene, MapLabel, MapShape, ShapeStyle, Target } from "./ItalyScene";
import { ItalyPanel, METRIC_LABEL, ProvincePanel, type Averages } from "./MapPanel";
import { PlaceSearch } from "./PlaceSearch";

/**
 * Mappa 3D dei prezzi (dic 2026): le 107 province come rilievi, più alti
 * dove si paga di più; aprendone una si vedono i suoi comuni.
 *
 * DUE LIVELLI, UN SOLO RIFERIMENTO: i colori sono sempre centrati sulla
 * media nazionale, anche dentro una provincia. Un comune verde costa meno
 * della media d'Italia, non della sua provincia: così il colore vuol dire la
 * stessa cosa a ogni zoom.
 *
 * PESO: three.js, i confini e i prezzi dei comuni si scaricano quando la
 * mappa sta per entrare in vista; i confini dei comuni solo per la provincia
 * aperta.
 *
 * GESTI: la rotella e lo scorrimento verticale col dito restano della
 * pagina. Per ingrandire: pulsanti, Ctrl + rotella, due dita, o lo schermo
 * intero, dove la mappa ha tutti i gesti per sé.
 */

const PROVINCES_URL = "/geo/italy-provinces-2025.topo.json";
const COMUNE_LABELS = 60;

type ProvinceProps = { prov_acr: string; reg_name: string };
type ComuneProps = { i: string; n: string };

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

function firstLayer<P extends object>(topology: Topology) {
  return Object.values(topology.objects)[0] as GeometryCollection<P>;
}

interface Props {
  rows: ProvinceFuelRow[];
  average: Averages;
  /** Giorno dell'estrazione delle province, "AAAA-MM-GG". */
  recordedOn: string | null;
  initialProvince: string | null;
  /** WebGL assente o file non arrivati: chi ci contiene mostra la mappa piatta. */
  onUnavailable: () => void;
}

export function ItalyMap3D({ rows, average, recordedOn, initialProvince, onUnavailable }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<ItalyScene | null>(null);

  const [metric, setMetric] = useState<FuelMetric>("petrolSelf");
  const [provinceCode, setProvinceCode] = useState<string | null>(initialProvince);
  const [comuneCode, setComuneCode] = useState<string | null>(null);
  const [hovered, setHovered] = useState<Target | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [wheelHint, setWheelHint] = useState(0);

  const [comuni, setComuni] = useState<{ extractedOn: string; list: ComuneFuel[] } | null>(null);
  const [comuniFailed, setComuniFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** Comuni della provincia aperta, compresi quelli senza distributori. */
  const [opened, setOpened] = useState<{ province: string; names: Map<string, string> } | null>(null);

  /** Provincia i cui confini non sono arrivati, con la mappa ferma sull'Italia. */
  const [shapesFailed, setShapesFailed] = useState<string | null>(null);
  const [shapesAttempt, setShapesAttempt] = useState(0);

  const rowByCode = useMemo(() => new Map(rows.map((r) => [r.provinceCode, r])), [rows]);
  const comuneByCode = useMemo(() => new Map(comuni?.list.map((c) => [c.code, c])), [comuni]);

  // ─── Navigazione ──────────────────────────────────────────────────────

  const goTo = useCallback(
    (province: string | null, comune: string | null = null) => {
      setProvinceCode(province);
      setComuneCode(comune);
      setHovered(null);
      // L'indirizzo segue la provincia aperta, così si può condividere.
      const url = new URL(window.location.href);
      const slug = province && rowByCode.get(province)?.slug;
      if (slug) url.searchParams.set("provincia", slug);
      else url.searchParams.delete("provincia");
      window.history.replaceState(null, "", url);
    },
    [rowByCode],
  );

  // La scena si crea una volta e vive a lungo: legge i gestori da qui.
  const handlers = useRef({ goTo, onUnavailable });
  useEffect(() => {
    handlers.current = { goTo, onUnavailable };
  }, [goTo, onUnavailable]);

  // ─── Scena ────────────────────────────────────────────────────────────

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const abort = new AbortController();
    let created: ItalyScene | null = null;

    const start = async () => {
      try {
        const [{ ItalyScene }, topology] = await Promise.all([
          import("./ItalyScene"),
          fetchJson<Topology>(PROVINCES_URL, abort.signal),
        ]);
        if (abort.signal.aborted) return;
        const layer = firstLayer<ProvinceProps>(topology);
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        created = new ItalyScene(
          stage,
          {
            onHover: setHovered,
            onPick: (t) => {
              if (t.layer === "province") handlers.current.goTo(t.id);
              else setComuneCode(t.id);
            },
            onPlainWheel: () => setWheelHint((n) => n + 1),
          },
          reduced,
        );
        const region = (g: unknown) => (g as { properties: ProvinceProps }).properties.reg_name;
        created.setProvinces(
          feature(topology, layer).features.map((f) => ({
            id: f.properties.prov_acr,
            geometry: f.geometry as unknown as Poligoni,
          })),
          mesh(topology, layer, (a, b) => region(a) !== region(b)).coordinates,
        );
        setScene(created);
      } catch (err) {
        if (abort.signal.aborted) return;
        console.error("Mappa 3D non disponibile:", err);
        handlers.current.onUnavailable();
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void start();
      },
      { rootMargin: "400px" },
    );
    observer.observe(stage);

    return () => {
      abort.abort();
      observer.disconnect();
      created?.dispose();
      setScene(null);
    };
  }, []);

  // ─── Prezzi dei comuni ────────────────────────────────────────────────

  useEffect(() => {
    if (!scene) return;
    const abort = new AbortController();
    fetchJson<ComuniResponse>("/api/comuni", abort.signal)
      .then((data) => setComuni({ extractedOn: data.extractedOn, list: data.comuni.map(decodeComune) }))
      .catch((err) => {
        if (abort.signal.aborted) return;
        console.error("Prezzi per comune non disponibili:", err);
        setComuniFailed(true);
      });
    return () => abort.abort();
  }, [scene, attempt]);

  // ─── Provincia aperta ─────────────────────────────────────────────────

  useEffect(() => {
    if (!scene) return;
    if (!provinceCode) {
      scene.closeProvince();
      return;
    }
    const abort = new AbortController();
    fetchJson<Topology>(`/geo/comuni/${provinceCode}.topo.json`, abort.signal)
      .then((topology) => {
        const { features } = feature(topology, firstLayer<ComuneProps>(topology));
        const shapes = features.map((f): MapShape => ({ id: f.properties.i, geometry: f.geometry as unknown as Poligoni }));
        scene.openProvince(provinceCode, shapes);
        setShapesFailed(null);
        setOpened({
          province: provinceCode,
          names: new Map(features.map((f) => [f.properties.i, f.properties.n.split("/")[0]])),
        });
      })
      .catch((err) => {
        if (abort.signal.aborted) return;
        console.error("Confini dei comuni non disponibili:", err);
        // Si torna all'Italia: altrimenti resterebbe aperta la provincia di
        // prima, accanto al pannello di un'altra.
        scene.closeProvince();
        setShapesFailed(provinceCode);
      });
    return () => abort.abort();
  }, [scene, provinceCode, shapesAttempt]);

  // ─── Scale, colori, etichette ─────────────────────────────────────────

  const avg = average[metric];
  const provinceScale = useMemo(() => {
    const values = rows.map((r) => r[metric]).filter((v): v is number => v !== null);
    return avg === null ? null : priceScale(values, avg);
  }, [rows, metric, avg]);
  const comuneScale = useMemo(() => {
    const values = comuni?.list.flatMap((c) => c.prices[metric]?.avg ?? []) ?? [];
    return avg === null ? null : priceScale(values, avg);
  }, [comuni, metric, avg]);

  const inProvince = provinceCode !== null && opened?.province === provinceCode;

  useEffect(() => {
    if (!scene) return;
    const styles = new Map<string, ShapeStyle>();
    for (const r of rows) {
      const v = r[metric];
      if (v !== null && provinceScale) {
        styles.set(r.provinceCode, { height: heightFraction(v, provinceScale), color: scaleColor(v, provinceScale) });
      }
    }
    scene.setProvinceStyles(styles);
  }, [scene, rows, metric, provinceScale]);

  const provinceComuni = useMemo(
    () => comuni?.list.filter((c) => c.provinceCode === provinceCode) ?? [],
    [comuni, provinceCode],
  );

  useEffect(() => {
    if (!scene || !inProvince) return;
    const styles = new Map<string, ShapeStyle>();
    for (const c of provinceComuni) {
      const p = c.prices[metric];
      if (p && comuneScale) {
        styles.set(c.code, { height: heightFraction(p.avg, comuneScale), color: scaleColor(p.avg, comuneScale) });
      }
    }
    scene.setComuneStyles(styles);
  }, [scene, inProvince, opened, provinceComuni, metric, comuneScale]);

  useEffect(() => scene?.setSelectedComune(comuneCode), [scene, comuneCode, opened]);
  useEffect(() => scene?.setFreeGestures(fullscreen), [scene, fullscreen]);

  const labels = useMemo((): MapLabel[] => {
    if (inProvince) {
      // Prima il comune scelto, poi i più grandi: il numero di distributori è
      // la misura di grandezza che abbiamo già.
      const size = (c: ComuneFuel) => (c.code === comuneCode ? Infinity : (c.prices[metric]?.stations ?? 0));
      return provinceComuni
        .filter((c) => c.prices[metric] !== null || c.code === comuneCode)
        .sort((a, b) => size(b) - size(a))
        .slice(0, COMUNE_LABELS)
        .map((c) => ({
          id: c.code,
          title: c.name.split("/")[0],
          detail: c.prices[metric] ? formatFuelPrice(c.prices[metric].avg) : "n.d.",
        }));
    }
    // Gli estremi per primi (sono la notizia), poi le province più grandi.
    const priced = rows.filter((r) => r[metric] !== null).sort((a, b) => (b[metric] as number) - (a[metric] as number));
    const extremes = [priced[0], priced[priced.length - 1], priced[1], priced[priced.length - 2]].filter(Boolean);
    const rest = priced
      .filter((r) => !extremes.includes(r))
      .sort((a, b) => (b.stations[metric] ?? 0) - (a.stations[metric] ?? 0));
    return [...new Set([...extremes, ...rest])].map((r) => ({
      id: r.provinceCode,
      title: r.provinceName,
      detail: formatFuelPrice(r[metric] as number),
    }));
  }, [inProvince, provinceComuni, comuneCode, metric, rows]);
  useEffect(() => scene?.setLabels(labels), [scene, labels]);

  // ─── Schermo intero ed Esc ────────────────────────────────────────────

  useEffect(() => {
    if (!fullscreen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [fullscreen]);

  const onEscape = () => {
    if (comuneCode) setComuneCode(null);
    else if (provinceCode) goTo(null);
    else if (fullscreen) setFullscreen(false);
  };

  // ─── Testi derivati ───────────────────────────────────────────────────

  const places = useMemo(
    (): Place[] => [
      ...rows.map((r): Place => ({
        kind: "province",
        code: r.provinceCode,
        name: r.provinceName,
        provinceCode: r.provinceCode,
      })),
      ...(comuni?.list ?? []).map((c): Place => ({
        kind: "comune",
        code: c.code,
        name: c.name,
        provinceCode: c.provinceCode,
      })),
    ],
    [rows, comuni],
  );

  const row = provinceCode ? rowByCode.get(provinceCode) : undefined;
  const rank = useMemo(() => {
    const mine = provinceCode ? rowByCode.get(provinceCode)?.[metric] : null;
    if (mine === null || mine === undefined) return null;
    const priced = rows.filter((r) => r[metric] !== null);
    return { position: priced.filter((r) => (r[metric] as number) > mine).length + 1, total: priced.length };
  }, [rows, rowByCode, provinceCode, metric]);

  const readout = useMemo(() => {
    if (!hovered) return null;
    if (hovered.layer === "province") {
      const r = rowByCode.get(hovered.id);
      return r ? { name: r.provinceName, price: r[metric], missing: "nessun dato" } : null;
    }
    const comune = comuneByCode.get(hovered.id);
    const name = comune?.name ?? opened?.names.get(hovered.id);
    if (!name) return null;
    return { name, price: comune?.prices[metric]?.avg ?? null, missing: "nessun impianto con questo prezzo" };
  }, [hovered, rowByCode, comuneByCode, opened, metric]);

  const scale = inProvince ? comuneScale : provinceScale;
  const highlight = (target: Target | null) => {
    setHovered(target);
    scene?.setHighlight(target);
  };

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") onEscape();
      }}
      className={`flex scroll-mt-14 flex-col border border-system-border bg-system-panel outline-none ${
        fullscreen ? "fixed inset-0 z-50 overflow-y-auto lg:overflow-hidden" : ""
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-system-border px-3 py-2.5">
        <MetricPicker metric={metric} onChange={setMetric} />
        <PlaceSearch
          places={places}
          onChoose={(p) => goTo(p.provinceCode, p.kind === "comune" ? p.code : null)}
        />
        <button
          type="button"
          onClick={() => setFullscreen(!fullscreen)}
          aria-label={fullscreen ? "Riduci" : "Schermo intero"}
          className="ml-auto inline-flex h-9 items-center gap-2 border border-system-border px-2.5 text-sm text-system-ink-secondary hover:border-system-accent hover:text-system-accent"
        >
          {fullscreen ? (
            <Minimize2 aria-hidden="true" className="size-4" />
          ) : (
            <Maximize2 aria-hidden="true" className="size-4" />
          )}
          <span className="hidden sm:inline">{fullscreen ? "Riduci" : "Schermo intero"}</span>
        </button>
      </div>

      <div className={`grid min-h-0 lg:grid-cols-[minmax(0,1fr)_350px] lg:grid-rows-[minmax(0,1fr)] ${
          fullscreen ? "lg:flex-1" : "lg:h-[700px]"
        }`}>
        <div className="flex min-h-0 min-w-0 flex-col">
          <div className="relative h-[min(58vh,440px)] min-h-0 bg-system-board lg:h-auto lg:flex-1">
            <div ref={stageRef} className="absolute inset-0 overflow-hidden" />
            {!scene && (
              <p className="absolute inset-0 grid place-items-center text-sm text-system-ink-muted">
                Carico il modello 3D…
              </p>
            )}

            <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col items-start gap-2">
                {provinceCode && (
                  <button
                    type="button"
                    onClick={() => goTo(null)}
                    className="pointer-events-auto border border-system-border bg-system-bg px-3 py-1.5 text-sm text-system-accent hover:border-system-accent"
                  >
                    ← Tutta Italia
                  </button>
                )}
                {provinceCode && shapesFailed === provinceCode && (
                  <p role="alert" className="pointer-events-auto bg-system-bg px-3 py-1.5 text-sm text-system-signal-wait">
                    La mappa di questa provincia non si è caricata.{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setShapesFailed(null);
                        setShapesAttempt(shapesAttempt + 1);
                      }}
                      className="underline underline-offset-4"
                    >
                      Riprova
                    </button>
                  </p>
                )}
                {readout && (
                  <p className="max-w-full truncate bg-system-bg px-3 py-1.5 text-sm">
                    <strong className="font-semibold">{readout.name}</strong>{" "}
                    <span className="tabular-nums text-system-ink-secondary">
                      {readout.price === null ? readout.missing : `${formatFuelPrice(readout.price)} €/L`}
                    </span>
                  </p>
                )}
              </div>
              {scene && (
                <div className="pointer-events-auto flex shrink-0 flex-col border border-system-border bg-system-bg">
                  <MapButton label="Ingrandisci" onClick={() => scene.zoom(1.5)}>
                    <Plus className="size-4" />
                  </MapButton>
                  <MapButton label="Rimpicciolisci" onClick={() => scene.zoom(1 / 1.5)}>
                    <Minus className="size-4" />
                  </MapButton>
                  <MapButton label="Ruota a sinistra" onClick={() => scene.rotate(-30)}>
                    <RotateCcw className="size-4" />
                  </MapButton>
                  <MapButton label="Ruota a destra" onClick={() => scene.rotate(30)}>
                    <RotateCw className="size-4" />
                  </MapButton>
                  <MapButton label="Vista iniziale" onClick={() => scene.resetView()}>
                    <Undo2 className="size-4" />
                  </MapButton>
                </div>
              )}
            </div>

            {wheelHint > 0 && !fullscreen && (
              // `key`: ogni giro di rotella fa ripartire la scomparsa.
              <p
                key={wheelHint}
                className="mappa3d-avviso pointer-events-none absolute inset-x-0 bottom-4 text-center text-sm"
              >
                <span className="bg-system-bg px-3 py-1.5">Per ingrandire: Ctrl + rotella, oppure i pulsanti</span>
              </p>
            )}
          </div>
          {scale && <Legend scale={scale} metric={metric} level={inProvince ? "comune" : "provincia"} />}
        </div>

        {/* `key`: cambiando provincia l'elenco riparte dall'alto. */}
        <div
          key={provinceCode ?? "italia"}
          className="min-h-0 border-t border-system-border px-4 py-4 lg:overflow-y-auto lg:border-l lg:border-t-0"
        >
          {row ? (
            <ProvincePanel
              key={row.provinceCode}
              row={row}
              rank={rank}
              averages={average}
              metric={metric}
              comuni={provinceComuni}
              comuniStatus={comuni ? "ready" : comuniFailed ? "error" : "loading"}
              comuniTotal={inProvince ? opened.names.size : null}
              selected={(comuneCode && comuneByCode.get(comuneCode)) || null}
              onComune={setComuneCode}
              onHoverComune={(code) => highlight(code ? { layer: "comune", id: code } : null)}
              onRetry={() => {
                setComuniFailed(false);
                setAttempt(attempt + 1);
              }}
            />
          ) : (
            <ItalyPanel
              rows={rows}
              averages={average}
              metric={metric}
              onProvince={(code) => {
                goTo(code);
                // Sul telefono l'elenco sta sotto la mappa: chi lo tocca deve
                // vedere la provincia che si apre.
                if ((stageRef.current?.getBoundingClientRect().top ?? 0) < 0) {
                  rootRef.current?.scrollIntoView({ block: "start" });
                }
              }}
              onHoverProvince={(code) => highlight(code ? { layer: "province", id: code } : null)}
            />
          )}
          <p className="mt-5 border-t border-system-border pt-3 text-xs leading-relaxed text-system-ink-muted">
            Dati MIMIT.{recordedOn && ` Province: estrazione del ${formatIsoDay(recordedOn)}.`}
            {comuni && ` Comuni: estrazione del ${formatIsoDay(comuni.extractedOn)}.`}
          </p>
        </div>
      </div>
      <p role="status" className="sr-only">
        {row ? `Aperta la provincia: ${row.provinceName}` : ""}
      </p>
    </div>
  );
}

function MapButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-9 place-items-center text-system-ink-secondary hover:bg-system-raised hover:text-system-accent"
    >
      {children}
    </button>
  );
}

function MetricPicker({ metric, onChange }: { metric: FuelMetric; onChange: (m: FuelMetric) => void }) {
  const diesel = metric.startsWith("diesel");
  const served = metric.endsWith("Served");
  const pick = (d: boolean, s: boolean) => onChange(`${d ? "diesel" : "petrol"}${s ? "Served" : "Self"}`);
  const group = (name: string, options: { label: string; on: boolean; go: () => void }[]) => (
    <div role="group" aria-label={name} className="flex">
      {options.map((o) => (
        <button
          key={o.label}
          type="button"
          aria-pressed={o.on}
          onClick={o.go}
          className={`relative -ml-px h-9 border px-3 text-sm first:ml-0 ${
            o.on
              ? "z-10 border-system-accent bg-system-accent text-system-bg"
              : "border-system-border text-system-ink-secondary hover:text-system-accent"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
  return (
    <div className="flex flex-wrap gap-2">
      {group("Carburante", [
        { label: "Benzina", on: !diesel, go: () => pick(false, served) },
        { label: "Gasolio", on: diesel, go: () => pick(true, served) },
      ])}
      {group("Servizio", [
        { label: "Self", on: !served, go: () => pick(diesel, false) },
        { label: "Servito", on: served, go: () => pick(diesel, true) },
      ])}
    </div>
  );
}

function Legend({ scale, metric, level }: { scale: PriceScale; metric: FuelMetric; level: "comune" | "provincia" }) {
  const { lo, hi, avg, clipsLow, clipsHigh } = scale;
  const stops = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    return `${scaleColor(lo + (hi - lo) * t, scale)} ${(t * 100).toFixed(1)}%`;
  });
  const avgAt = hi > lo ? ((avg - lo) / (hi - lo)) * 100 : 50;
  return (
    <div className="border-t border-system-border px-4 py-2.5 text-xs text-system-ink-muted">
      <div className="flex flex-wrap justify-between gap-x-4">
        <span>
          {METRIC_LABEL[metric]}, media per {level}
        </span>
        <span>più alto = più caro</span>
      </div>
      <div
        className="relative mt-1.5 h-2"
        aria-hidden="true"
        style={{ background: `linear-gradient(to right, ${stops.join(", ")})` }}
      >
        <span className="absolute -inset-y-1 w-0.5 bg-system-ink" style={{ left: `${avgAt}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between gap-2 tabular-nums">
        <span>
          {formatFuelPrice(lo)}
          {clipsLow && " o meno"}
        </span>
        <span className="text-system-ink-secondary">media Italia {formatFuelPrice(avg)} €/L</span>
        <span>
          {formatFuelPrice(hi)}
          {clipsHigh && " o più"}
        </span>
      </div>
    </div>
  );
}
