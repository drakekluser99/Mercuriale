@AGENTS.md

# Mercuriale — contesto del progetto

Mercuriale è un osservatorio aperto dei prezzi: carburanti al consumo (Europa, Italia, Svizzera, USA), luce e gas per le famiglie, inflazione in Italia, traffico marittimo nei passaggi obbligati e le cifre annuali della raccolta «Numeri». Regola cardine: **ogni numero ha fonte, data e limiti dichiarati**; quando un dato non è aggiornato, il sito lo dice invece di nasconderlo dietro un valore che sembra vivo.

Il nome viene dal *mercuriale*, il listino ufficiale dei prezzi all'ingrosso che le Camere di Commercio pubblicavano: la stessa cosa che fa questo sito. Il sito si è chiamato «Prezzario» fino al 3 set 2026 (nome abbandonato: in Italia il prezzario è l'elenco legale dei prezzi unitari delle opere pubbliche). Il repository GitHub è `drakekluser99/Mercuriale`; resta `commodity-tracker` solo il campo `name` di `package.json`, insieme ad alcuni nomi di file e variabili interne.

La storia delle sessioni e delle fasi di sviluppo non sta in questo file: qui ci sono solo regole e architettura attive.

## Stack

- Next.js 16 (App Router) + TypeScript, Tailwind CSS 4 (token in `src/app/globals.css`)
- Grafici con Recharts, mappe con react-simple-maps
- Drizzle ORM + Neon Postgres (`@neondatabase/serverless`, driver `neon-http`)
- Deploy su Vercel, collegato a GitHub (`drakekluser99/Mercuriale`), automatico su `main`; produzione solo dopo il merge in `main` (un push fa una Preview)
- CI GitHub Actions (`.github/workflows/ci.yml`, Node 22) a ogni push/PR: `npm ci` → `npx next typegen` → `npx tsc --noEmit` → `npm run lint` → `npm test`; `main` è protetto e accetta solo merge con CI verde
- Test: Vitest (`npm test`, config in `vitest.config.ts` con `vite-tsconfig-paths` per l'alias `@/*`); copre funzioni pure, parser di fonti (fixture vere in `src/lib/fetchers/fixtures/`) e route con query mockate
- `overrides` in `package.json`: `d3-color: ^3.1.0` (transitiva di react-simple-maps). Non togliere senza motivo
- Identità Git del repo: `drakekluser99@gmail.com`
- `.npmrc`: `legacy-peer-deps=true` (react-simple-maps dichiara peer React ≤18, funziona con React 19)

## Architettura

### Pagine (`src/app/`)

- `/` — prima pagina impaginata come un bollettino: «Le partenze», il tabellone a caselle con i prezzi dei paesi (`DeparturesBoard`, righe da `buildDepartures` in `src/lib/board.ts`: otto paesi più l'Italia, che è il termine di paragone), la striscia con medie UE, Italia, USA e navi (`PriceStrip`, righe da `buildBoard`), quota di imposte e figura a 5 anni (`TrendFigure`), «Le sezioni» a fisarmonica (`SectionAccordion`, dati da `loadSheets` in `dashboard.ts`), sintesi della settimana e numero del giorno (`SummaryBand`, `weekly_narratives`)
- Sezioni (`SECTION_PAGES` e `NAV_ITEMS` in `src/lib/siteNav.ts`; barra, menu, footer e sitemap si alimentano da lì; il numero resta nel dato ma non si mostra): `/europa` 01 (carburanti UE, mappa), `/calcolatore` 02 (costo di un pieno o 100 km), `/italia` 03 (le 107 province), `/traffico-marittimo` 04, `/inflazione` 05, `/energia` 06 (luce e gas per le famiglie)
- Dettaglio: `/paese/[slug]` (27 paesi UE, `generateStaticParams`, appartiene a `/europa`), `/provincia/[slug]` (107 province, appartiene a `/italia`). Per la sezione di un percorso: `sectionForPath()`
- Servizio: `/metodologia`, `/glossario`, `/numeri` (cifre annuali ADM/Eurostat), `/stato-dati` (ultima esecuzione dei cron, `fetch_runs`, `data_corrections`)
- Attributi speciali dell'App Router: `icon.svg`, `apple-icon.svg`, `opengraph-image.tsx` (Satori: niente Tailwind, solo stili inline, `display:flex` esplicito; il marchio è ridisegnato là dentro); `twitter.card = summary_large_image`
- Font: Newsreader (`font-serif`: nome in testata, titoli, cifre grandi) e IBM Plex Sans (tutto il resto, anche `font-mono`, che oggi è un alias di Plex Sans), caricati in `layout.tsx`; Plex con pesi espliciti (non è variable font su Google Fonts)

### API

- `GET /api/data` (`src/app/api/data/route.ts`): JSON con gli ultimi prezzi carburanti (stessi dati della home, da `getLatestFuelPrices()`), CORS aperto (`*`) + `OPTIONS` esplicito; valori GREZZI; `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400` sulla 200 (la CDN di Vercel può tenerla un'ora); `try/catch` → `500` `{ error }` generico, dettaglio solo in `console.error`, senza cache
- `GET /api/history?kind=fuel|chokepoints&window=1m|3m|1a|5a|10a` (`src/app/api/history/route.ts`): serie per i grafici, parametri validati contro elenchi chiusi (400 se invalidi), stessa cache CDN, `try/catch` → 500
- `GET /api/comuni` (`src/app/api/comuni/route.ts`): prezzi per comune per la mappa 3D di `/italia`. NON legge il database: scarica i due file MIMIT e li aggrega (`mimitComuni.ts`), con `unstable_cache` di 6 ore più la CDN. La sua data può essere più recente di quella delle province, che seguono il cron: la mappa le scrive entrambe
- `GET /api/cron/*`: 7 route protette da `CRON_SECRET` (`Authorization: Bearer`, `isAuthorizedCronRequest` in `src/lib/cronAuth.ts`), schedulate in `vercel.json`

### Cron (Vercel Hobby: max 1 esecuzione al giorno per job, precisione oraria ±59 min; job diversi vanno distanziati di ORE, espressioni sub-giornaliere come `*/30 * * * *` fanno fallire il deploy)

- `fetch-eu-fuel-prices` — 15 UTC ogni giorno (bollettino UE settimanale; controllo giornaliero per non perdere la settimana se slitta) + genera la narrativa settimanale
- `fetch-us-fuel-prices` — 23 UTC ogni giorno (EIA, settimanale)
- `fetch-mimit-prices` — 05 UTC ogni giorno (MIMIT, Italia provincia)
- `fetch-ch-fuel-prices` — 09 UTC nei giorni 1-10 del mese (BFS + BCE, mensile)
- `fetch-chokepoint-transits` — 15 UTC ogni giorno (IMF PortWatch)
- `fetch-istat-nic` — 11 UTC ogni giorno (ISTAT NIC, mensile)
- `fetch-eurostat-energy` — 16 UTC ogni giorno (Eurostat luce/gas, semestrale)

Ogni run apre/chiude un record in `fetch_runs` (`src/lib/fetchers/fetchRunLog.ts`: il logging non fa mai fallire il fetch; `startFetchRun` torna `null` se il DB è giù, `finishFetchRun` è no-op su `null`). `ok: true` = «nessuna eccezione», non «tutto salvato»: `points_saved` conta righe toccate dall'upsert, non date nuove — la freschezza si guarda su `max(recorded_at)`. Ogni valore ripubblicato diverso dalla fonte finisce in `data_corrections` (`correctionsLog.ts`).

### Dati (`src/lib/db/schema.ts`, migrazioni in `drizzle/`)

Tabelle in uso: `regions`, `retail_fuel_prices` (UE+US; `price_net`, `excise_eur`, `vat_rate_percent` nullable, valorizzate solo dal bollettino UE), `weekly_narratives`, `provinces`, `retail_fuel_prices_it`, `eu_weighted_averages`, `swiss_fuel_prices`, `chokepoint_transits`, `consumer_price_index`, `household_energy_prices`, `fetch_runs`, `data_corrections`.
Dichiarate ma NON più usate: `commodities`, `price_history` (materie prime, ritirate il 18/12/2026: la fonte non consentiva la ridistribuzione pubblica). La dichiarazione resta di proposito: non generare migrazioni che le cancellino; le righe restano nel database.

- I vincoli `UNIQUE` (es. `regions.name`; `retail_fuel_prices (region_id, fuel_type, recorded_at)`) sono il bersaglio degli upsert dei fetcher: senza vincolo `onConflictDoNothing`/`onConflictDoUpdate` non scatta e nascono duplicati.
- Colonne FK: `integer`, non `serial`.
- `recorded_at` (data DEL DATO) ≠ `retrieved_at` (quando il fetcher l'ha acquisito).
- Migrazioni non automatiche: dopo `schema.ts` → `npm run db:generate` → `npm run db:migrate`; il deploy Vercel non le esegue. Se il DB è indietro rispetto ai fetcher, i cron falliscono.
- Dopo una migrazione che aggiunge colonne, il backfill NON gira da solo: va rilanciato a mano.
- `src/lib/db/queries.ts`: query di lettura; non filtrano per data (l'ultimo valore è «per sempre»). La freschezza la dice il modello in `src/lib/freshness/`: 3 stati (`aggiornato`/`in_attesa`/`non_aggiornato`), `FRESHNESS_CONFIG` in `config.ts` con una entry per fonte (`eu_weekly_oil_bulletin`, `eia_us`, `mimit`, `bfs_lik`, `imf_portwatch`, `istat_nic`, `eurostat_energy`); `getFreshnessConfig` lancia un errore esplicito se manca la entry — mai default silenziosi. Se cambi la cadenza di una fonte, aggiorna anche lì.

### Fonti e fetcher (`src/lib/fetchers/`)

- `euOilBulletinHistory.ts` — Commissione Europea, file storico «Price developments 2005 onwards» (~4,3 MB; fogli prezzi, netto, IVA, accise): è il fetcher UE in uso dal cron. Parsing per chiave esatta (`IT_price_with_tax_euro95`), `latestOnly` per il cron, scomposizione accisa/IVA (fogli A EVENTI con celle unite, lookup «as-of»). `maxDuration` della rotta: 60 s.
- `euOilBulletin.ts` — parser del vecchio bollettino settimanale: NON collegato al cron; lo usa `scripts/inspect-eu-bulletin.ts` come ripiego.
- `eiaUs.ts` — EIA, carburanti USA (API REST, `EIA_API_KEY`).
- `mimit.ts` — MIMIT: due file XLSX (anagrafica + prezzi), aggregazione per provincia; rifiuta di scrivere se più del 50% delle righe prezzo è orfana; data dell'estrazione in `mimitExtractedOn.ts` (ISO o gg/mm/aaaa; se non si legge, il run fallisce — mai `new Date()` di ripiego).
- `mimitComuni.ts` — stessi file MIMIT aggregati per comune (`aggregateComuni`, pura): lega i nomi del MIMIT ai codici ISTAT con `src/data/comuni.json`, compresi i comuni fusi (`alias`); i nomi sconosciuti si contano nel log, non si indovinano.
- `swissFuelPrices.ts` — BFS (carburanti Svizzera, franchi) + BCE (cambio CHF/EUR, media mensile).
- `portwatch.ts` — IMF PortWatch (transiti giornalieri per Hormuz, Bab el-Mandeb, Suez).
- `istatNic.ts` — ISTAT indice NIC (inflazione).
- `eurostatEnergy.ts` — Eurostat nrg_pc_204 / nrg_pc_202 (luce e gas famiglie, 27 paesi).
- `conTimeout.ts` — ogni fetch passa da `fetchConTimeout`, ogni lettura del corpo da `leggiJsonConTimeout` / `leggiTestoConTimeout` / `leggiBodyConTimeout`: timeout espliciti, errori leggibili. Nessun `fetch` o lettura del corpo fuori dagli helper.
- Persistenza: `saveEuFuelPrices`, `saveUsFuelPrices`, `saveMimitPrices`, `saveSwissFuelPrices`, `saveChokepointTransits`, `saveNicPoints`, `saveHouseholdEnergyPrices`, `saveEuWeightedAverages`, `saveWeeklyNarrative`, `saveRetailFuelBulk` (inserimenti a blocchi di 500, deduplica prima dell'INSERT), `correctionsLog.ts`.
- Job composti: `runChokepointTransitsJob.ts`, `runEurostatEnergyJob.ts`, `runNicJob.ts`.
- Base giuridica di ogni fonte: `docs/fonti-e-licenze.md`. Una fonte nuova entra solo con licenza verificata e ok di Yuri.

### Calcoli, componenti, servizi

- Funzioni pure (testate): `format.ts`, `europeFuelStats.ts` (media UE27 ponderata, quota fiscale, accisa, IVA, altre imposte), `italianFuelStats.ts`, `italy3d.ts` (proiezione, scala prezzi della mappa, etichette, ricerca), `comuni.ts` (formato di `/api/comuni`), `householdEnergyStats.ts`, `swissFuel.ts`, `inflation.ts`, `nicSplice.ts`, `inflationChart.ts`, `shippingChart.ts`, `chokepointHistory.ts`, `chokepointStatus.ts`, `priceHistory.ts` (`groupFuelHistory`, `priceMovers`), `historyWindows.ts`, `annualFigures.ts`, `countries.ts`/`countryNames.ts`, `provinces.ts`, `citation.ts`, `dashboard.ts` (dati della home), `sectionHighlights.ts`, `board.ts` (tabellone dei paesi, striscia, titolo sulle imposte), `sheets.ts` (tipi della fisarmonica), `divergingColor.ts`, `siteNav.ts` (sezioni, `PAGE_LINKS`, `GITHUB_URL`, `sectionForPath`), `sources.ts` (registro fonti `SOURCES`).
- Componenti principali: `SiteHeader`/`SiteFooter`/`PageShell`/`SectionNav`/`MobileNav` (cornice e navigazione, su tutte le pagine; `PageShell narrow` per quelle di servizio), `DeparturesBoard`, `PriceStrip`, `TrendFigure`, `SectionAccordion`, `EuropeFuelMap`, `FuelPriceTable`, `FuelImpactCalculator`, `ItalyMapViews` (modello 3D `italy3d/ItalyMap3D` o mappa piatta `ItalyProvinceMap`)/`ItalyProvinceFuelTable`, `ChokepointMap`/`ChokepointCard`/`ShippingHistoryChart`, `InflationChart`/`InflationCard`, `EnergyChart`/`EnergyTable`, `PriceHistoryChart`, `SourceNote`, `FreshnessBadge`, `ProvenanceStamp` (timbro «fonte»), `SystemCard`, `DownloadDataButtons`, `CopyButton`, `CiteBox`. Il marchio è la sola scritta «Mercuriale» (`app/wordmarkPath.ts` per l'anteprima social).
- Mappa 3D (`src/components/italy3d/`): `ItalyScene.ts` è il motore three.js, senza React; `ItalyMap3D.tsx` lo monta e tiene lo stato; `MapPanel.tsx` è il pannello dati. three.js si scarica solo quando la mappa entra in vista. La mappa piatta resta come alternativa accessibile e come ripiego senza WebGL. La rotella da sola scorre la pagina: lo zoom vuole Ctrl, i pulsanti, due dita o lo schermo intero.
- Confini dei comuni: `public/geo/comuni/<SIGLA>.topo.json` e `src/data/comuni.json`, generati a mano da `scripts/build-comuni-geo.mjs` (istruzioni in testa al file). Usano le sigle sarde 2016–2025 come il MIMIT: vanno rifatti insieme alla mappa delle province.
- `src/lib/site.ts`: `SITE_URL`, contatti.
- Script: `npm run backfill:*` (storico; idempotenti; `--save` per scrivere), `npm run inspect:*` (lettura senza scrittura), `scripts/chokepoint-baselines.ts`.

## Convenzioni di stile del codice

- Commenti in italiano, spiegano il «perché» non il «cosa».
- Formattazione di numeri/unità/valute nella UI: sempre via `src/lib/format.ts` (separatori it-IT). Mai `toFixed` col punto nei componenti. Il dato grezzo (DB, `/api/data`, export CSV/JSON) non si formatta; l'unità originale della fonte resta nel `title`.
- Palette «petrolio»: token `system-*` in `src/app/globals.css` (`@theme` di Tailwind 4), mai hex a mano nelle classi. `system-accent` = marca e azioni; il significato sta in `system-signal-up` (corallo: salita/sopra media), `system-signal-down` (verde: discesa/sotto media), `system-signal-wait` (ambra: `in_attesa`). Serie dei grafici: `system-series-1..3` (controllate per il daltonismo sul fondo `system-surface`). Eccezione voluta: i colori SVG grezzi dentro le mappe e in `opengraph-image.tsx`/icone.
- Un solo fondo scuro su tutte le pagine (`color-scheme: dark`): niente `prefers-color-scheme`, niente sezioni chiare.
- Impaginazione da bollettino: filetto doppio (`.filetto`, `SectionHeading`), titoli in serif, angoli vivi (i token `radius` sono 0), etichette scritte normali (niente maiuscoletto spaziato).
- Animazioni: solo a partire da uno stato già visibile, mai `opacity: 0` in attesa di scroll/observer. Il tabellone gira una volta per visita e a ogni cambio di carburante o gruppo, solo nelle caselle che cambiano (timer + Web Animations API, il testo vero è già nell'HTML); la fisarmonica si muove in CSS; tutto spento (non rallentato) sotto `prefers-reduced-motion: reduce`. Niente GIF o immagini decorative.
- Ogni sezione dati ha sotto la nota «Fonte: …» (`SourceNote`): non rimuoverle. È un `<details>`: chiusa mostra il nome delle fonti, aperta licenze e ultimo controllo; un controllo fallito si vede sempre.
- Poco testo in vista: spiegazioni in `ReadingGuide` («Come si legge») o nella nota «Fonte», mai ripetute in ogni riga di una tabella.
- «Variazione in N giorni»: sempre `changeSince` / `valueAtOrBefore` (`pastValue.ts`), mai il primo punto di una finestra.
- `SystemCard` è riservato a contenuti speciali (oggi la scheda di ogni fonte in `/metodologia`): non usarlo per card generiche.
- Font numeri: `font-mono tabular-nums`.

## Errori noti e già risolti (non ripeterli)

- **Server Component → Client Component**: mai passare funzioni o icone lucide come prop a un componente `"use client"` (errore solo a runtime, non lo vede né `tsc` né `eslint`). Se serve un'icona in un client component, definiscila lì.
- **`lucide-react` 1.34 non ha icone di brand** (Linkedin, Github…): serve una SVG inline con `fill="currentColor"`.
- **`drizzle-kit` non legge `.env.local`**: lo carica `drizzle.config.ts` con `dotenv`.
- **Colonne FK: `integer`, non `serial`**; `drizzle-kit generate` non rileva `serial`→`integer` (aggiungere `DROP DEFAULT` a mano alla migrazione).
- **`npm audit`**: verificare se c'è un fix non-breaking prima di ignorare; se il fix è breaking e il rischio non è applicabile, documentarlo nel commit.
- **Cron su Vercel Hobby**: precisione oraria (±59 min), max una esecuzione al giorno per job; espressioni sub-giornaliere fanno fallire il deploy.
- **HTTP 200 non basta**: una fonte può rispondere 200 con un errore o un limite nel corpo (es. ArcGIS/PortWatch `{ error }`, un rate limit al posto dei dati). Controllare il corpo; `points_saved` sotto l'atteso è il segnale a valle.
- **`getLatestFuelPrices` non filtra per data**: mostra l'ultimo valore salvato anche se vecchio; la freschezza la dice `src/lib/freshness/`.
- **`CRON_SECRET` fail closed**: il controllo sta solo in `src/lib/cronAuth.ts`; nega se il segreto manca e confronta gli SHA-256 con `timingSafeEqual` (l'`undefined` interpolato in un template literal diventerebbe la stringa `"undefined"`).
- **`regions.name` senza `UNIQUE`**: i fetcher inserivano una regione nuova a ogni run e l'upsert su `retail_fuel_prices` non scattava mai. Ora c'è il vincolo (migrazione `0005`) e i fetcher passano `onConflictDoNothing({ target: regions.name })` esplicito.
- **`.env.local` su PowerShell 5.1**: `"CHIAVE=x" > .env.local` lo scrive in UTF-16LE e `dotenv` non legge nulla; `Set-Content -Encoding utf8` aggiunge un BOM. Scrivere con `[System.IO.File]::WriteAllLines(...)` (UTF-8 senza BOM) e verificare il primo byte (`0x44` per `DATABASE_URL`; `0xEF` = BOM, `0xFF` = UTF-16).
- **Variabili `Secret` su Vercel write-only**: non si rileggono e non si riconvertono in Config; `vercel env pull` lega la cartella a un progetto (rischio organizzazione sbagliata). Se una variabile risulta assente a runtime nonostante la UI, cancellare e ricreare digitando il nome a mano (carattere invisibile), e verificare con una route di debug `!!process.env.X` e la lunghezza, mai il valore.
- **Segreti fuori dal repo**: prima di `git add -A`/commit leggere `git status` per intero e cercare file con `env`, `secret`, `key` nel nome; `.gitignore` copre `.env*` e `/Claude outputs/`, ma un file `.env*` senza punto iniziale non è coperto da `.env*`.
- **Data MIMIT**: il formato reale è «Estrazione del 2026-09-14» (ISO); un parser con ripiego silenzioso su `new Date()` duplicava righe a ogni run. Regola: un parser senza il dato vero davanti non deve avere ripieghi silenziosi; se la data non si legge, il run fallisce.
- **Prima di `git push origin main`**: controllare `git status` (branch corrente) — da un altro branch pusha il ref locale `main`, vecchio, e il rifiuto `fetch first` è fuorviante.
- **`npx tsc` su una copia nuova**: prima `npx next typegen` (senza, mancano i tipi generati come `LayoutProps`).
- **`adm.gov.it` e `finanze.gov.it`** rispondono 403 al fetch automatico: per i loro dati, citare dalla stampa specializzata e linkare la pagina istituzionale come `sourceUrl`.

## Workflow con l'utente

- Prima di committare, sempre: `npx next typegen` (se i tipi mancano), `npx tsc --noEmit`, `npm run lint`, `npm test`. Per le modifiche al confine Server/Client, guardare la pagina con `npm run dev`. La CI ripete gli stessi passi su Node 22.
- Si lavora su branch dedicati e Pull Request verso `main` (nessun push diretto): si aspetta la CI verde, il merge è di Yuri. Messaggi di commit in italiano; un commit per tema.
- `commit` → locale; `push` → Preview Vercel; merge in `main` → produzione. Dopo il push, Vercel ridispiega da solo.
- Test: solo funzioni pure/parser (fixture vere) e route con `vi.mock("@/lib/db/queries")`; niente test di componenti React.
- Documentazione: `README.md` (sezioni, fonti, sviluppo, API, variabili), `docs/fonti-e-licenze.md` (base di licenza delle fonti), `CONTRIBUTING.md`, `SECURITY.md`.
- Dati e cifre: non promettere numeri senza fonte, data e limiti dichiarati (è il principio del progetto e quello che leggono gli estranei).
