/**
 * Backfill dello storico del PUN (GME, media giornaliera €/MWh) in
 * `wholesale_prices` (17 dic 2026). Fonte e avvertenza legale in
 * src/lib/fetchers/gmeSession.ts (uso personale: la ridistribuzione chiede
 * il consenso del GME, info@mercatoelettrico.org).
 *
 *   npm run backfill:pun                              # a secco: scarica dal 2016-01-01 a oggi e riepiloga
 *   npm run backfill:pun -- --save                    # come sopra, poi scrive
 *   npm run backfill:pun -- --from=2005-01-01         # parte prima (la fonte arriva al 2005)
 *   npm run backfill:pun -- --from=2020-01-01 --to=2020-12-31
 *   npm run backfill:pun -- --cron                    # esegue il cron vero (riga in fetch_runs)
 *
 * A BLOCCHI DI UN ANNO (una sessione fresca e una chiamata per blocco, ~2 s
 * e ~380 KB l'uno), con 0,4 s di pausa fra i blocchi: la fonte non dichiara
 * limiti ma si rispetta. Senza `--save` non tocca il database e non serve
 * DATABASE_URL. Idempotente: stesso upsert del cron. Non scrive in
 * `fetch_runs` né in `data_corrections` (prima scrittura, non revisione).
 *
 * I giorni con ore mancanti NON si salvano e sono elencati nel riepilogo
 * (nei giorni di cambio ora le ore attese sono 23 o 25, non 24).
 */
import "dotenv/config";
import { config } from "dotenv";

config({ path: ".env.local", override: false });

const DEFAULT_FROM = "2016-01-01";
const PAUSE_MS = 400;
const DAY = 86_400_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function argValue(args: string[], name: string): string | undefined {
  return args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
}

function parseDay(label: string, v: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) {
    throw new Error(`--${label}=${v}: atteso AAAA-MM-GG`);
  }
  return new Date(`${v}T00:00:00Z`);
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const save = args.includes("--save");

  if (args.includes("--cron")) {
    const { runGmePunJob } = await import("../src/lib/fetchers/runGmePunJob");
    const result = await runGmePunJob();
    console.log(result);
    return result.ok ? 0 : 1;
  }

  const { fetchGmePun } = await import("../src/lib/fetchers/gmePun");
  type Point = Awaited<ReturnType<typeof fetchGmePun>>["points"][number];
  type Skipped = Awaited<ReturnType<typeof fetchGmePun>>["skipped"][number];

  const from = parseDay("from", argValue(args, "from") ?? DEFAULT_FROM);
  const todayIso = new Date().toISOString().slice(0, 10);
  const to = parseDay("to", argValue(args, "to") ?? todayIso);
  if (from.getTime() > to.getTime()) throw new Error("--from è dopo --to");

  // Blocchi per anno di calendario.
  const blocks: { from: Date; to: Date }[] = [];
  for (let y = from.getUTCFullYear(); y <= to.getUTCFullYear(); y++) {
    const s = new Date(Math.max(from.getTime(), Date.UTC(y, 0, 1)));
    const e = new Date(Math.min(to.getTime(), Date.UTC(y, 11, 31)));
    blocks.push({ from: s, to: e });
  }

  console.log(`PUN GME ${from.toISOString().slice(0, 10)} → ${to.toISOString().slice(0, 10)}: ${blocks.length} blocchi annuali`);
  const points: Point[] = [];
  const skipped: Skipped[] = [];
  const holes: string[] = [];
  for (let i = 0; i < blocks.length; i++) {
    if (i > 0) await sleep(PAUSE_MS);
    const b = blocks[i];
    const label = `${b.from.toISOString().slice(0, 10)} → ${b.to.toISOString().slice(0, 10)}`;
    const r = await fetchGmePun(b.from, b.to, 45_000);
    points.push(...r.points);
    skipped.push(...r.skipped);

    // Giorni del blocco che la fonte non ha proprio restituito (l'ultimo
    // giorno può non esserci ancora: è normale per il blocco corrente).
    const have = new Set([...r.points.map((p) => p.date), ...r.skipped.map((s) => s.date)]);
    const missing: string[] = [];
    for (let t = b.from.getTime(); t <= b.to.getTime(); t += DAY) {
      const d = new Date(t).toISOString().slice(0, 10);
      if (!have.has(d)) missing.push(d);
    }
    holes.push(...missing);
    console.log(
      `  ${label}: ${r.points.length} giorni completi` +
        (r.skipped.length ? `, ${r.skipped.length} scartati (ore mancanti)` : "") +
        (missing.length ? `, ${missing.length} assenti dalla fonte` : "")
    );
  }

  console.log(`\nTotale: ${points.length} giorni completi.`);
  if (skipped.length) {
    console.log(`Giorni SCARTATI per ore mancanti (${skipped.length}):`);
    for (const s of skipped) console.log(`  ${s.date}: ${s.hours}/${s.expected} ore`);
  }
  if (holes.length) {
    const shown = holes.length > 30 ? [...holes.slice(0, 30), `… (+${holes.length - 30})`] : holes;
    console.log(`Giorni ASSENTI dalla fonte (${holes.length}): ${shown.join(", ")}`);
  }
  const last = points.at(-1);
  if (last) console.log(`Ultimo giorno: ${last.date}, ${last.price} €/MWh (${last.hours} ore)`);

  if (!save) {
    console.log(`\nNiente scritto (manca --save). ${points.length} righe pronte.`);
    return 0;
  }
  if (points.length === 0) {
    console.error("\n--save rifiutato: nessun giorno completo da scrivere.");
    return 1;
  }

  // Import dinamico: il client del database vuole DATABASE_URL, che senza
  // --save non serve.
  const { saveWholesalePrices } = await import("../src/lib/fetchers/saveWholesalePrices");
  const { GME_PUN_SOURCE } = await import("../src/lib/fetchers/runGmePunJob");
  const result = await saveWholesalePrices(
    "pun",
    points.map((p) => ({ recordedAt: p.recordedAt, price: p.price })),
    GME_PUN_SOURCE,
    null,
    { logCorrections: false }
  );
  console.log(
    `\nScritte ${result.saved} righe in wholesale_prices (market=pun, ultimo giorno: ${result.latestRecordedAt?.toISOString().slice(0, 10) ?? "—"}).`
  );
  return 0;
}

// `process.exitCode` e non `process.exit()`: vedi backfill-nic.ts.
main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
