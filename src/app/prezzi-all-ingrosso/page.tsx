import type { Metadata } from "next";
import { WholesaleSection } from "@/components/sections/WholesaleSection";
import { PageShell } from "@/components/site/PageShell";
import { getNow, loadWholesale } from "@/lib/dashboard";
import { sectionPage } from "@/lib/siteNav";

export const dynamic = "force-dynamic";

const PAGE = sectionPage("/prezzi-all-ingrosso");

export const metadata: Metadata = {
  title: `${PAGE.title} — Mercuriale`,
  description:
    "Quanto costa l'energia all'ingrosso in Italia: il prezzo giornaliero dell'elettricità (PUN) e del gas (IGI) in €/MWh, con medie, variazioni, minimi e massimi. Fonte: Gestore dei Mercati Elettrici (GME).",
};

/**
 * /prezzi-all-ingrosso — sezione 08 (17 dic 2026): PUN e IGI, fonte GME.
 * Schede, grafici e tabella mensile vivono in WholesaleSection.
 */
export default async function PrezziAllIngrossoPage() {
  const w = await loadWholesale();
  const now = getNow();

  return (
    <PageShell
      title={PAGE.title}
      intro="Quanto costa l'energia all'ingrosso in Italia: il prezzo dell'elettricità (PUN) e del gas (IGI) sul mercato all'ingrosso, in €/MWh."
      consultedOn={now}
    >
      <WholesaleSection
        number={PAGE.number}
        pun={w.pun}
        igi={w.igi}
        punFreshness={w.punFreshness}
        igiFreshness={w.igiFreshness}
        punCheckedAt={w.punRun?.startedAt ?? null}
        igiCheckedAt={w.igiRun?.startedAt ?? null}
        chart={w.chart}
        monthly={w.monthly}
      />
    </PageShell>
  );
}
