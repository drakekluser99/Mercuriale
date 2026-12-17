/**
 * Backfill dello storico dell'IGI (GME, indice gas al PSV, €/MWh) in
 * `wholesale_prices` (17 dic 2026). Fonte e avvertenza legale in
 * src/lib/fetchers/gmeSession.ts (uso personale: la ridistribuzione chiede
 * il consenso del GME, info@mercatoelettrico.org).
 *
 *   npm run backfill:igi                    # a secco: dal 2023-07 a oggi, mese per mese, e riepiloga
 *   npm run backfill:igi -- --save          # come sopra, poi scrive
 *   npm run backfill:igi -- --cron          # esegue il cron vero (riga in fetch_runs)
 *
 * Il primo dato della fonte è del 20/07/2023: si parte dal luglio 2023
 * (mesi precedenti: risposta vuota). Una chiamata per mese (~1,8 KB), 0,4 s
 * di pausa fra una e l'altra. Senza `--save` non tocca il database. Idempotente.
 * Non scrive in `fetch_runs` né in `data_corrections`.
 */
import "dotenv/config";
import { config } from "dotenv";

config({ path: ".env.local", override: false });

const PAUSE_MS = 400;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const save = args.includes("--save");

  if (args.includes("--cron")) {
    const { runGmeIgiJob } = await import("../src/lib/fetchers/runGmeIgiJob");
    const result = await runGmeIgiJob();
    console.log(result);
    return result.ok ? 0 : 1;
  }

  const { fetchGmeIgi, IGI_FIRST_DATE } = await import("../src/lib/fetchers/gmeIgi");
  type Point = Awaited<ReturnType<typeof fetchGmeIgi>>[number];

  const now = new Date();
  const months: { year: number; month: number }[] = [];
  let y = Number(IGI_FIRST_DATE.slice(0, 4));
  let m = Number(IGI_FIRST_DATE.slice(5, 7));
  while (y < now.getUTCFullYear() || (y === now.getUTCFullYear() && m <= now.getUTCMonth() + 1)) {
    months.push({ year: y, month: m });
    if (m === 12) [y, m] = [y + 1, 1];
    else m++;
  }

  console.log(`IGI GME dal ${IGI_FIRST_DATE}: ${months.length} mesi`);
  const points: Point[] = [];
  const gaps: string[] = [];
  for (let i = 0; i < months.length; i++) {
    if (i > 0) await sleep(PAUSE_MS);
    // Una sessione fresca per mese: stesso codice del cron.
    const got = await fetchGmeIgi([months[i]], 30_000);
    points.push(...got);
    const label = `${months[i].year}-${String(months[i].month).padStart(2, "0")}`;
    const dim = new Date(Date.UTC(months[i].year, months[i].month, 0)).getUTCDate();
    // Giorni attesi: tutti i giorni del mese (anche il weekend), dal 20/7/2023
    // e fino a oggi.
    const isFirst = i === 0;
    const isLast = i === months.length - 1;
    const expected = isFirst ? dim - 19 : isLast ? now.getUTCDate() : dim;
    if (got.length < expected) gaps.push(`${label}: ${got.length}/${expected} giorni`);
    console.log(`  ${label}: ${got.length} giorni`);
  }

  console.log(`\nTotale: ${points.length} giorni.`);
  if (gaps.length) console.log(`Mesi con meno giorni del previsto (${gaps.length}): ${gaps.join("; ")}`);
  const last = points.at(-1);
  if (last) console.log(`Ultimo giorno: ${last.date}, ${last.price} €/MWh`);

  if (!save) {
    console.log(`\nNiente scritto (manca --save). ${points.length} righe pronte.`);
    return 0;
  }
  if (points.length === 0) {
    console.error("\n--save rifiutato: nessun dato da scrivere.");
    return 1;
  }

  const { saveWholesalePrices } = await import("../src/lib/fetchers/saveWholesalePrices");
  const { GME_IGI_SOURCE } = await import("../src/lib/fetchers/runGmeIgiJob");
  const result = await saveWholesalePrices(
    "igi",
    points.map((p) => ({ recordedAt: p.recordedAt, price: p.price })),
    GME_IGI_SOURCE,
    null,
    { logCorrections: false }
  );
  console.log(
    `\nScritte ${result.saved} righe in wholesale_prices (market=igi, ultimo giorno: ${result.latestRecordedAt?.toISOString().slice(0, 10) ?? "—"}).`
  );
  return 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
