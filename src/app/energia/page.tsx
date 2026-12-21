import type { Metadata } from "next";
import { EnergySection } from "@/components/sections/EnergySection";
import { PageShell } from "@/components/site/PageShell";
import { getNow, loadEnergy } from "@/lib/dashboard";
import { sectionPage } from "@/lib/siteNav";

export const dynamic = "force-dynamic";

const PAGE = sectionPage("/energia");

export const metadata: Metadata = {
  title: `${PAGE.title} — Mercuriale`,
  description:
    "Quanto pagano le famiglie l'elettricità e il gas nei 27 paesi UE, con e senza tasse, e dove si colloca l'Italia: tabelle e storico dal 2016. Fonte: Eurostat.",
};

/**
 * /energia — sezione 07 (17 dic 2026): prezzi semestrali di luce e gas per
 * le famiglie, fonte Eurostat. Tabelle e grafico vivono in EnergySection.
 */
export default async function EnergiaPage() {
  const { electricity, gas, latestPeriod, freshness, run, chart } = await loadEnergy();
  const now = getNow();

  return (
    <PageShell
      title={PAGE.title}
      intro="Quanto pagano le famiglie l'elettricità e il gas nei 27 paesi dell'Unione Europea, quanta parte del prezzo è imposta, e come si colloca l'Italia."
      consultedOn={now}
    >
      <EnergySection
        electricity={electricity}
        gas={gas}
        latestPeriod={latestPeriod}
        freshness={freshness}
        checkedAt={run?.startedAt ?? null}
        checkFailed={run?.ok === false}
        chart={chart}
      />
    </PageShell>
  );
}
