/**
 * Backfill dello storico dei prezzi di luce e gas per le famiglie
 * (Eurostat `nrg_pc_204` e `nrg_pc_202`), dal 2016-S1 (17 dic 2026).
 *
 *   npm run backfill:eurostat-energy                # DUE richieste, controlla e STAMPA (non scrive)
 *   npm run backfill:eurostat-energy -- --save      # come sopra, poi scrive in household_energy_prices
 *   npm run backfill:eurostat-energy -- --cron      # esegue il cron vero (riga in fetch_runs)
 *
 * L'API è pubblica e senza limiti dichiarati, e lo storico intero pesa
 * 25-30 KB: niente file di appoggio come per ISTAT, si riscarica ogni volta.
 *
 * Senza `--save` non tocca il database e non serve DATABASE_URL. Stampa,
 * per combustibile: punti ricevuti, Paesi coperti e semestri mancanti.
 * I buchi dell'Italia e dell'aggregato UE27 bloccano `--save`; quelli degli
 * altri Paesi sono lacune note della fonte (gas: Cipro e Malta assenti,
 * Finlandia senza valori, Polonia e Grecia incomplete) e vengono solo
 * elencati.
 *
 * Idempotente: stesso upsert del cron. Non scrive in `fetch_runs` né in
 * `data_corrections`, come gli altri backfill (prima scrittura, non una
 * revisione).
 */
import "dotenv/config";
import { config } from "dotenv";

config({ path: ".env.local", override: false });

const FROM = "2016-S1";

// I semestri da `from` a `to` compresi: "2016-S1", "2016-S2", "2017-S1"…
function periodsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, s] = [Number(from.slice(0, 4)), Number(from.slice(6))];
  const [ty, ts] = [Number(to.slice(0, 4)), Number(to.slice(6))];
  while (y < ty || (y === ty && s <= ts)) {
    out.push(`${y}-S${s}`);
    if (s === 2) [y, s] = [y + 1, 1];
    else s = 2;
  }
  return out;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const save = args.includes("--save");

  // --cron: lo STESSO codice della route, riga in fetch_runs compresa.
  if (args.includes("--cron")) {
    const { runEurostatEnergyJob } = await import("../src/lib/fetchers/runEurostatEnergyJob");
    const result = await runEurostatEnergyJob();
    console.log(result);
    return result.ok ? 0 : 1;
  }

  const { fetchEurostatEnergy, FUEL_TYPES, FUELS, EU_AGGREGATE, EU_MEMBER_GEOS } = await import(
    "../src/lib/fetchers/eurostatEnergy"
  );

  console.log(`Due richieste a Eurostat (elettricità, gas) dal ${FROM}…`);
  const points = await fetchEurostatEnergy(FROM, 45_000);

  const gaps: string[] = [];
  for (const fuel of FUEL_TYPES) {
    const rows = points.filter((p) => p.fuelType === fuel);
    const periods = [...new Set(rows.map((p) => p.period))].sort();
    const last = periods.at(-1)!;
    const all = periodsBetween(FROM, last);
    console.log(`\n${FUELS[fuel].label} (${FUELS[fuel].dataset}): ${rows.length} punti, ${FROM} → ${last}`);

    const expectedGeos = [EU_AGGREGATE, ...Object.keys(EU_MEMBER_GEOS)];
    const noData = expectedGeos.filter((g) => !rows.some((p) => p.geo === g));
    console.log(`  Paesi con dati: ${expectedGeos.length - noData.length}/${expectedGeos.length}` +
      (noData.length ? ` — senza nessun valore: ${noData.join(", ")}` : ""));

    for (const taxIncluded of [true, false]) {
      for (const geo of expectedGeos) {
        const have = new Set(rows.filter((p) => p.geo === geo && p.taxIncluded === taxIncluded).map((p) => p.period));
        if (have.size === 0) continue;
        const missing = all.filter((p) => !have.has(p));
        if (missing.length === 0) continue;
        const key = geo === "IT" || geo === EU_AGGREGATE ? "BLOCCA" : "nota";
        console.log(`  [${key}] ${geo} ${taxIncluded ? "con" : "senza"} tasse: ${have.size}/${all.length} semestri, mancano ${missing.join(", ")}`);
        if (key === "BLOCCA") gaps.push(`${fuel} ${geo}`);
      }
    }
    const it = rows.find((p) => p.geo === "IT" && p.taxIncluded && p.period === last);
    const eu = rows.find((p) => p.geo === EU_AGGREGATE && p.taxIncluded && p.period === last);
    console.log(`  Prova a occhio ${last}, con tasse: Italia ${it?.price ?? "—"}, UE27 ${eu?.price ?? "—"} €/kWh`);
  }

  if (!save) {
    console.log(`\nNiente scritto (manca --save). ${points.length} righe pronte.`);
    return 0;
  }
  if (gaps.length > 0) {
    console.error(`\n--save rifiutato: buchi nelle serie chiave (${gaps.join(", ")}).`);
    return 1;
  }

  // Import dinamico: il client del database vuole DATABASE_URL, che senza
  // --save non serve.
  const { saveHouseholdEnergyPrices } = await import("../src/lib/fetchers/saveHouseholdEnergyPrices");
  const { EUROSTAT_ENERGY_SOURCE } = await import("../src/lib/fetchers/runEurostatEnergyJob");
  const result = await saveHouseholdEnergyPrices(points, EUROSTAT_ENERGY_SOURCE, null, { logCorrections: false });
  console.log(
    `\nScritte ${result.saved} righe in household_energy_prices ` +
      `(ultimo semestre: ${result.latestRecordedAt?.toISOString().slice(0, 10) ?? "—"}).`
  );
  return 0;
}

// `process.exitCode` e non `process.exit()`: vedi backfill-nic.ts (chiudere
// di colpo mentre la connessione si sta chiudendo fa stampare un errore
// a Node su Windows, dopo che le righe sono già scritte).
main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
