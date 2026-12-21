import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getLatestItalianFuelPrices, getLatestFetchRuns } from "@/lib/db/queries";
import { computeItalianFuelStats, rankByPrice } from "@/lib/italianFuelStats";
import { ALL_PROVINCES, provinceForSlug } from "@/lib/provinces";
import { formatFuelPrice, formatDate, currencySymbol } from "@/lib/format";
import { computeFreshness, getFreshnessConfig } from "@/lib/freshness/compute";
import { SystemCard } from "@/components/SystemCard";
import { pipelineCheck, SourceNote } from "@/components/SourceNote";
import { KeyFigure } from "@/components/KeyFigure";
import { SectionHeading } from "@/components/SectionHeading";
import { PageShell } from "@/components/site/PageShell";
import { getNow } from "@/lib/dashboard";
import { sectionPage } from "@/lib/siteNav";

// Stesso motivo di /paese/[slug]: il dato arriva da un cron (per ora uno
// script lanciato a mano, vedi CLAUDE.md), non dalla build. `force-dynamic`
// legge il database a ogni richiesta invece di congelare il prezzo del
// giorno in cui la pagina è stata generata.
export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Pre-genera le 107 pagine provincia al build (gli slug, non il contenuto
 * — vedi il commento su force-dynamic sopra). Stesso ruolo di
 * generateStaticParams in /paese/[slug]: dice a Next che questi URL
 * esistono, così un link a /provincia/milano non è una route "a sorpresa".
 */
export async function generateStaticParams() {
  return ALL_PROVINCES.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const province = provinceForSlug(slug);
  if (!province) return {};
  const title = `Prezzo della benzina a ${province.name}, self e servito — Mercuriale`;
  const description = `Il prezzo medio di benzina e gasolio a ${province.name}, self-service e servito, a confronto con la media nazionale. Fonte: MIMIT, dati stazione per stazione aggiornati ogni giorno.`;
  return {
    title,
    description,
    openGraph: { title, description },
  };
}

// La pagina di una provincia è un dettaglio della sezione "Province
// italiane" (25 set 2026): stessa cornice, stesso numero, link di ritorno
// alla mappa e alla classifica da cui ci si arriva.
const ITALY = sectionPage("/italia");
const BACK_LINK = { href: ITALY.href, label: ITALY.label };
const INTRO =
  "Prezzo medio di benzina e gasolio, self-service e servito, dai prezzi che ogni distributore della provincia comunica al Ministero, a confronto con la media nazionale.";

/** Ordinale italiano al femminile ("1ª", "12ª", "107ª") — concorda con
 *  "provincia". Era "12°", che concorda con "posto" ma non con la frase. */
function ordinal(n: number): string {
  return `${n}ª`;
}

export default async function ProvincePage({ params }: PageProps) {
  const { slug } = await params;
  const provinceRoute = provinceForSlug(slug);
  if (!provinceRoute) notFound();

  const [fuelPrices, fetchRuns] = await Promise.all([
    getLatestItalianFuelPrices(),
    getLatestFetchRuns(),
  ]);
  // Stesso riuso di /paese/[slug]: l'ultima esecuzione registrata del cron
  // MIMIT, mostrata accanto al dato invece che solo su /stato-dati. Prima
  // di oggi (7/9/2026) questa riga non esisteva qui perché il cron MIMIT
  // non scriveva ancora in fetch_runs — ora scrive, quindi il dato non è
  // più "inventato" come lo sarebbe stato prima.
  const mimitRun = fetchRuns.find((r) => r.job === "fetch-mimit-prices");
  const { provinces, average } = computeItalianFuelStats(fuelPrices);
  const province = provinces.find(
    (p) => p.provinceCode === provinceRoute.code
  );

  // Lo slug è valido (una delle 107 province) ma potremmo non avere ancora
  // un prezzo per lei — es. il cron non ha ancora girato per la prima
  // volta su questa provincia specifica. Pagina onesta invece di un 404,
  // stesso principio di /paese/[slug].
  if (!province) {
    return (
      <PageShell
        title={`Benzina e gasolio a ${provinceRoute.name}`}
        intro={INTRO}
        backLink={BACK_LINK}
        consultedOn={getNow()}
      >
        <section>
          <SectionHeading title={`Prezzi a ${provinceRoute.name}`} />
          <p className="mt-4 text-sm leading-relaxed text-system-ink-secondary">
            Non abbiamo ancora un prezzo registrato per {provinceRoute.name}.
            Il dataset del MIMIT potrebbe non avere ancora impianti
            classificati per questa provincia nell&apos;ultima estrazione.
          </p>
        </section>
      </PageShell>
    );
  }

  const petrolRanks = rankByPrice(provinces, "petrol", "self");
  const petrolRank = petrolRanks.get(province.provinceCode) ?? null;

  const vsAveragePetrolSelf =
    province.petrolSelf !== null && average.petrolSelf !== null
      ? province.petrolSelf - average.petrolSelf
      : null;

  const freshnessConfig = getFreshnessConfig("mimit");
  const freshnessState = province.recordedAt
    ? computeFreshness(province.recordedAt, freshnessConfig)
    : "non_aggiornato";

  return (
    <PageShell
      title={`Benzina e gasolio a ${province.provinceName}`}
      intro={INTRO}
      backLink={BACK_LINK}
      consultedOn={getNow()}
    >
      <section>
        <SectionHeading title={`Prezzi a ${province.provinceName}`} />
        {/* La frase che prima stava nell'header è la cifra chiave, come
            nelle pagine di sezione. */}
        {province.petrolSelf !== null ? (
          <KeyFigure value={`${formatFuelPrice(province.petrolSelf)} €/L`}>
            il prezzo medio della benzina self a {province.provinceName}
            {petrolRank
              ? `: la ${ordinal(petrolRank.rank)} provincia più cara su ${petrolRank.total}`
              : ""}
            .
          </KeyFigure>
        ) : (
          <p className="mt-4 text-sm leading-relaxed text-system-ink-secondary">
            Non abbiamo ancora un prezzo self registrato per questa provincia.
          </p>
        )}

        {freshnessState !== "aggiornato" && (
          <p className="mt-4 rounded-md border border-system-signal-wait/40 bg-system-surface px-4 py-3 text-xs text-system-signal-wait">
            {freshnessState === "non_aggiornato"
              ? "Dato non aggiornato"
              : "In attesa dell'aggiornamento"}
            : l&apos;ultima rilevazione è del{" "}
            {province.recordedAt ? formatDate(province.recordedAt) : "—"}.
          </p>
        )}

        {/* Tre schede in una riga da `lg`, due da `md`, una sotto l'altra
            sul telefono: benzina, gasolio e il confronto con la media. */}
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <FuelStatCard
            label="Benzina"
            self={province.petrolSelf}
            served={province.petrolServed}
            selfStations={province.petrolSelfStations}
            servedStations={province.petrolServedStations}
            avgSelf={average.petrolSelf}
            currency="EUR"
          />
          <FuelStatCard
            label="Gasolio"
            self={province.dieselSelf}
            served={province.dieselServed}
            selfStations={province.dieselSelfStations}
            servedStations={province.dieselServedStations}
            avgSelf={average.dieselSelf}
            currency="EUR"
          />
          <SystemCard
            eyebrow="Confronto"
            title={`${province.provinceName} rispetto alla media nazionale`}
          >
            <p className="text-sm leading-relaxed text-system-ink-secondary">
              {vsAveragePetrolSelf !== null && average.petrolSelf !== null ? (
                <>
                  Il self a {province.provinceName} costa{" "}
                  <strong
                    className={
                      vsAveragePetrolSelf >= 0
                        ? "text-system-signal-up"
                        : "text-system-signal-down"
                    }
                  >
                    {vsAveragePetrolSelf >= 0 ? "+" : "−"}
                    {formatFuelPrice(Math.abs(vsAveragePetrolSelf))} €/L
                  </strong>{" "}
                  rispetto alla media nazionale pesata sul numero di impianti (
                  {formatFuelPrice(average.petrolSelf)} €/L).
                </>
              ) : (
                "Il confronto con la media nazionale non è disponibile per questa estrazione."
              )}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-system-ink-muted">
              Media PESATA sul numero di impianti di ogni provincia, non una
              media semplice fra le 107: una provincia con centinaia di
              distributori non deve contare quanto una con poche decine.
            </p>
          </SystemCard>
        </div>

        <p className="mt-4 text-sm">
          <Link
            href={`/italia?provincia=${provinceRoute.slug}`}
            className="text-system-accent underline hover:no-underline"
          >
            I comuni di {province.provinceName} nel modello 3D
          </Link>
        </p>

        {/* Nota a tutta larghezza sotto le schede: non è un dato, spiega
            perché un dato manca. */}
        <p className="mt-4 text-sm leading-relaxed text-system-ink-secondary">
          <strong className="text-system-ink">Perché qui non c&apos;è la quota fiscale.</strong>{" "}
          L&apos;accisa sui carburanti è uguale in tutta Italia: non varia da
          provincia a provincia, quindi scomporla qui ripeterebbe lo stesso
          numero 107 volte invece di dire qualcosa di nuovo su{" "}
          {province.provinceName}. La trovi già calcolata nella{" "}
          <Link href="/paese/italia" className="text-system-accent underline hover:no-underline">
            pagina dell&apos;Italia
          </Link>
          .
        </p>

        <SourceNote
          sources={["mimit"]}
          checks={[
            pipelineCheck("MIMIT", "ogni giorno", mimitRun),
          ]}
        >
          Fonte: MIMIT, anagrafica e prezzi stazione per stazione · Ultima
          rilevazione:{" "}
          {province.recordedAt ? formatDate(province.recordedAt) : "—"}
        </SourceNote>
      </section>
    </PageShell>
  );
}

function FuelStatCard({
  label,
  self,
  served,
  selfStations,
  servedStations,
  avgSelf,
  currency,
}: {
  label: string;
  self: number | null;
  served: number | null;
  selfStations: number | null;
  servedStations: number | null;
  avgSelf: number | null;
  currency: string;
}) {
  const symbol = currencySymbol(currency);
  const diff = self !== null && served !== null ? served - self : null;

  return (
    <SystemCard eyebrow={label}>
      <div className="space-y-2 text-sm">
        <Row
          label="Self"
          value={self !== null ? `${formatFuelPrice(self)} ${symbol}/L` : "—"}
          strong
        />
        <Row
          label="Servito"
          value={served !== null ? `${formatFuelPrice(served)} ${symbol}/L` : "—"}
        />
        {diff !== null && (
          <Row
            label="Differenza servito−self"
            value={`+${formatFuelPrice(diff)} ${symbol}/L`}
            muted
          />
        )}
        <Row
          label="Media nazionale (self)"
          value={avgSelf !== null ? `${formatFuelPrice(avgSelf)} ${symbol}/L` : "—"}
          muted
        />
        <Row
          label="Campione"
          value={`${selfStations ?? "—"} self · ${servedStations ?? "—"} servito`}
          muted
        />
      </div>
    </SystemCard>
  );
}

function Row({
  label,
  value,
  strong,
  muted,
}: {
  label: string;
  value: string;
  strong?: boolean;
  muted?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-system-ink-secondary">{label}</span>
      <span
        className={`font-mono tabular-nums ${
          strong
            ? "text-base font-semibold text-system-ink"
            : muted
              ? "text-xs text-system-ink-muted"
              : "text-system-ink"
        }`}
      >
        {value}
      </span>
    </div>
  );
}
