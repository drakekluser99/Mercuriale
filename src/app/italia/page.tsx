import type { Metadata } from "next";
import { ItalyMapViews } from "@/components/ItalyMapViews";
import { ItalyProvinceFuelTable } from "@/components/ItalyProvinceFuelTable";
import { KeyFigure } from "@/components/KeyFigure";
import { ReadingGuide } from "@/components/ReadingGuide";
import { SectionHeading } from "@/components/SectionHeading";
import { pipelineCheck, SourceNote } from "@/components/SourceNote";
import { EmptyState, NO_DATA_YET, PageShell } from "@/components/site/PageShell";
import { getNow, loadItaly } from "@/lib/dashboard";
import { formatFuelPrice } from "@/lib/format";
import { provinceForSlug } from "@/lib/provinces";
import { sectionPage } from "@/lib/siteNav";

export const dynamic = "force-dynamic";

const PAGE = sectionPage("/italia");

export const metadata: Metadata = {
  title: `${PAGE.title} — Mercuriale`,
  description:
    "Benzina e gasolio, self e servito, nelle 107 province italiane e nei loro comuni: mappa 3D, classifica e pagina di dettaglio. Fonte: MIMIT, aggiornamento giornaliero.",
};

/**
 * /italia — ex sezione 05 della home (16 set 2026). Collega alla UI le
 * 107 pagine /provincia/[slug] (mappa e tabella portano lì).
 *
 * `?provincia=milano` apre la mappa 3D già su quella provincia: è
 * l'indirizzo che la mappa stessa scrive mentre la si usa.
 */
export default async function ItaliaPage({ searchParams }: PageProps<"/italia">) {
  const [{ rows, recordedAt, average, spread, run }, { provincia }] = await Promise.all([
    loadItaly(),
    searchParams,
  ]);
  // Uno slug sconosciuto si ignora: la pagina resta quella dell'Italia.
  const initialProvince =
    (typeof provincia === "string" && provinceForSlug(provincia)?.code) || null;
  const now = getNow();

  return (
    <PageShell
      title={PAGE.title}
      intro="Benzina e gasolio nelle 107 province italiane e nei loro comuni, dai prezzi che ogni distributore comunica al Ministero. Clicca una provincia per aprirla."
      consultedOn={now}
    >
      <section>
        <SectionHeading title="Mappa e classifica delle province" />
        {spread && (
          <KeyFigure value={`${formatFuelPrice(spread.gap)} €/L`}>
            di differenza sulla benzina self fra la provincia più cara,{" "}
            {spread.highest.provinceName} ({formatFuelPrice(spread.highValue)} €/L),
            e la più economica, {spread.lowest.provinceName} (
            {formatFuelPrice(spread.lowValue)} €/L).
          </KeyFigure>
        )}
        {rows.length === 0 ? (
          <EmptyState label={NO_DATA_YET} />
        ) : (
          <>
            {average.petrolSelf !== null && (
              <p className="mt-4 text-sm leading-relaxed text-system-ink-secondary">
                Media nazionale self:{" "}
                <strong className="text-system-ink">
                  {formatFuelPrice(average.petrolSelf)} €/L
                </strong>{" "}
                benzina
                {average.dieselSelf !== null && (
                  <>
                    {" "}·{" "}
                    <strong className="text-system-ink">
                      {formatFuelPrice(average.dieselSelf)} €/L
                    </strong>{" "}
                    gasolio
                  </>
                )}
                , pesata sul numero di impianti di ciascuna provincia.
              </p>
            )}
            {/* La mappa a tutta larghezza, l'elenco da cercare sotto. */}
            <ItalyMapViews
              rows={rows}
              average={average}
              recordedOn={recordedAt?.toISOString().slice(0, 10) ?? null}
              initialProvince={initialProvince}
            />
            <ReadingGuide>
              Nel modello 3D una provincia è tanto più alta quanto più è cara. L&apos;altezza
              parte dal prezzo più basso, non da zero: serve a vedere chi sta sopra e chi
              sotto, non di quante volte. Verde è sotto la media nazionale, corallo sopra,
              anche quando si apre una provincia nei suoi comuni. Il prezzo di un comune è la
              media semplice dei suoi impianti; dove ce n&apos;è uno solo, è il prezzo di
              quell&apos;impianto. I comuni in tinta spenta non hanno impianti con quel prezzo.
              La scala dei colori lascia fuori il 2% più economico e il 2% più caro (Livigno,
              che è zona extradoganale, o le isole minori): il loro prezzo resta scritto.
            </ReadingGuide>
            <div className="mt-6">
              <ItalyProvinceFuelTable rows={rows} />
            </div>
          </>
        )}
        <SourceNote
          sources={["mimit"]}
          checks={[pipelineCheck("MIMIT", "ogni giorno", run)]}
        >
          Fonte: MIMIT, anagrafica e prezzi stazione per stazione, aggregati
          per provincia e per comune · aggiornamento giornaliero · confini di
          province e comuni: ISTAT (CC-BY 4.0), versione ottobre 2025 via
          geojson-italy, semplificati
        </SourceNote>
      </section>
    </PageShell>
  );
}
