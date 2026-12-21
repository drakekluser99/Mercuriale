/**
 * Genera i confini dei COMUNI usati dalla mappa 3D di /italia (dic 2026).
 *
 *   node scripts/build-comuni-geo.mjs <comuni.geojson> <anagrafica.csv>
 *
 * Non gira nella build: i file prodotti sono nel repo, e si rifanno a mano
 * solo quando cambiano i confini.
 *
 * INGRESSI
 * - comuni.geojson: `geojson/limits_IT_municipalities.geojson` dal tag
 *   2025-10-10 di openpolis/geojson-italy (confini ISTAT, CC-BY 4.0). Stessa
 *   edizione della mappa delle province, per lo stesso motivo: il MIMIT usa
 *   ancora le sigle sarde 2016–2025.
 * - anagrafica.csv: `anagrafica_impianti_attivi.csv` del MIMIT. Serve solo a
 *   trovare i nomi di comune che ISTAT non ha più (comuni fusi).
 *
 * USCITE
 * - public/geo/comuni/<SIGLA>.topo.json, uno per provincia: il browser scarica
 *   solo la provincia che si apre.
 * - src/data/comuni.json: registro letto dal server, `comuni` =
 *   [codice ISTAT, nome, sigla] e `alias` = "NOME VECCHIO|SIGLA" → codice.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { feature } from "topojson-client";
import { chiaveNome } from "../src/lib/chiaveNome.mjs";
import { contiene, polygonsOf, puntoInterno } from "../src/lib/puntoInterno.mjs";

const [, , comuniPath, anagraficaPath] = process.argv;
if (!comuniPath || !anagraficaPath) {
  console.error("Uso: node scripts/build-comuni-geo.mjs <comuni.geojson> <anagrafica.csv>");
  process.exit(1);
}

const OUT_GEO = "public/geo/comuni";
const OUT_REGISTRY = "src/data/comuni.json";

// ─── Provincia di ogni comune ───────────────────────────────────────────

const provTopo = JSON.parse(fs.readFileSync("public/geo/italy-provinces-2025.topo.json", "utf8"));
const provinces = feature(provTopo, Object.values(provTopo.objects)[0]).features;
const codes = new Set(provinces.map((p) => p.properties.prov_acr));

const source = JSON.parse(fs.readFileSync(comuniPath, "utf8"));
let reassigned = 0;
for (const f of source.features) {
  const p = f.properties;
  let prov = p.prov_acr;
  // In Sardegna il file dei comuni ha le sigle storiche (OT, OG, VS, CI) e
  // confini provinciali diversi dai 107 della mappa: lì decide la posizione.
  if (p.reg_name === "Sardegna" || !codes.has(prov)) {
    const pt = puntoInterno(f.geometry);
    let hit = provinces.find((q) => contiene(q.geometry, pt));
    if (!hit) {
      // Un'isola minore può mancare dalla mappa semplificata: vince la
      // provincia col vertice più vicino.
      let min = Infinity;
      for (const q of provinces)
        for (const poly of polygonsOf(q.geometry))
          for (const [x, y] of poly[0]) {
            const d = (x - pt[0]) ** 2 + (y - pt[1]) ** 2;
            if (d < min) [min, hit] = [d, q];
          }
    }
    if (hit.properties.prov_acr !== prov) reassigned++;
    prov = hit.properties.prov_acr;
  }
  f.properties = { i: p.com_istat_code, n: p.name, prov };
}

// ─── Registro e nomi che ISTAT non ha più ───────────────────────────────

const comuni = source.features
  .map((f) => [f.properties.i, f.properties.n, f.properties.prov])
  .sort((a, b) => a[0].localeCompare(b[0]));
const known = new Set();
for (const [, name, prov] of comuni)
  for (const n of [name, ...name.split("/")]) known.add(`${chiaveNome(n)}|${prov}`);

const alias = {};
const unresolved = [];
for (const line of fs.readFileSync(anagraficaPath, "utf8").split(/\r?\n/).slice(2)) {
  if (!line) continue;
  // Dal fondo, come in mimit.ts: alcuni indirizzi contengono un `|`.
  const r = line.split("|");
  const [name, prov, lat, lon] = r.slice(-4).map((s) => s.trim());
  const key = `${chiaveNome(name)}|${prov}`;
  if (!codes.has(prov) || known.has(key) || alias[key]) continue;
  const pt = [Number(lon), Number(lat)];
  const hit = source.features.find((f) => contiene(f.geometry, pt));
  if (hit && hit.properties.prov === prov) alias[key] = hit.properties.i;
  else unresolved.push(`${key} (${lat}, ${lon}) → ${hit?.properties.n ?? "fuori"} ${hit?.properties.prov ?? ""}`);
}

fs.mkdirSync(path.dirname(OUT_REGISTRY), { recursive: true });
fs.writeFileSync(
  OUT_REGISTRY,
  `{"alias":${JSON.stringify(alias)},\n"comuni":[\n${comuni.map((c) => JSON.stringify(c)).join(",\n")}\n]}\n`,
);

// ─── Semplificazione, un file per provincia ─────────────────────────────

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "comuni-"));
fs.writeFileSync(path.join(tmp, "in.json"), JSON.stringify(source));
fs.rmSync(OUT_GEO, { recursive: true, force: true });
fs.mkdirSync(OUT_GEO, { recursive: true });
// `keep-shapes`: nessun comune sparisce, per piccolo che sia. Si semplifica
// PRIMA di dividere, così i confini in comune restano identici.
execFileSync(
  process.env.MAPSHAPER ?? "npx",
  [
    ...(process.env.MAPSHAPER ? [] : ["-y", "mapshaper@0.6"]),
    path.join(tmp, "in.json"),
    "-simplify", "weighted", "4%", "keep-shapes",
    "-clean",
    "-split", "prov",
    "-filter-fields", "i,n",
    "-o", OUT_GEO, "format=topojson", "singles", "quantization=4000", "extension=.topo.json", "force",
  ],
  { stdio: "inherit", shell: process.platform === "win32" },
);
fs.rmSync(tmp, { recursive: true, force: true });

const files = fs.readdirSync(OUT_GEO);
const bytes = files.reduce((s, f) => s + fs.statSync(path.join(OUT_GEO, f)).size, 0);
console.log(`${comuni.length} comuni, ${files.length} province, ${Math.round(bytes / 1024)} KB`);
console.log(`Sardegna: ${reassigned} comuni con la sigla corretta per posizione`);
console.log(`Alias: ${Object.keys(alias).length}, non risolti: ${unresolved.length}`);
for (const u of unresolved) console.log("  ", u);
