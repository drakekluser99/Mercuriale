import { PageShell } from "@/components/site/PageShell";
import { SectionHeading } from "@/components/SectionHeading";
import Link from "next/link";

export const metadata = {
  title: "Glossario — Mercuriale",
};

export default function Glossario() {
  return (
    <PageShell
      narrow
      title="Glossario"
      intro={
        <>
              I termini che compaiono sulla dashboard, spiegati in parole
              semplici. Se un dato ti sembra strano — un valore fermo da
              settimane, una cadenza che non capisci — qui trovi il perché.
        </>
      }
    >
      <div className="space-y-10">
        <Section
         
          title="Weekly Oil Bulletin (Commissione Europea)"
        >
          <p className="text-sm leading-relaxed text-system-ink-secondary">
            È il bollettino settimanale con cui la Commissione Europea
            pubblica i prezzi medi al consumo di benzina e diesel — tasse
            incluse — per ciascuno dei 27 Stati membri. I dati sono
            comunicati dai singoli Stati e raccolti in un unico documento,
            pubblicato di norma il <strong>giovedì</strong>.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-system-ink-secondary">
            È la fonte dei prezzi carburante europei che vedi sulla mappa e
            nella tabella «Carburanti al consumo». Sono medie nazionali, non
            il prezzo di un singolo distributore.
          </p>
        </Section>

        <Section
         
          title="EIA (U.S. Energy Information Administration)"
        >
          <p className="text-sm leading-relaxed text-system-ink-secondary">
            È l&apos;ente statistico ufficiale del Dipartimento
            dell&apos;Energia degli Stati Uniti. Raccoglie e pubblica dati
            indipendenti su produzione, consumi e prezzi dell&apos;energia,
            compresi i prezzi medi settimanali di benzina e diesel al
            distributore. È la fonte dei dati USA di questo sito.
          </p>
        </Section>

        <Section
         
          title="Perché alcuni dati sono giornalieri e altri mensili"
        >
          <p className="text-sm leading-relaxed text-system-ink-secondary">
            Dipende da come nasce il prezzo alla fonte.
          </p>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-system-ink-secondary">
            <li>
              <strong>Carburanti al consumo</strong> seguono la cadenza di
              chi li rileva: settimanale sia per l&apos;UE (giovedì) sia per gli
              USA (di norma a inizio settimana, ma il giorno può slittare
              dopo una festività: per questo li controlliamo ogni giorno).
            </li>
          </ul>
        </Section>

        <Section title="I badge «in attesa» e «non aggiornato»">
          <p className="text-sm leading-relaxed text-system-ink-secondary">
            Compaiono accanto alla data di un prezzo quando
            l&apos;ultimo valore che abbiamo comincia a essere vecchio
            rispetto alla cadenza attesa per quella fonte. Sono due stadi,
            non uno: <strong>&quot;in attesa&quot;</strong> quando il
            ritardo è ancora dentro un margine di tolleranza normale (un
            weekend, una festività), <strong>&quot;non aggiornato&quot;</strong>{" "}
            quando anche quel margine è superato. In entrambi i casi non
            significa che il dato sia sbagliato: significa che potrebbe non
            essere quello corrente. Le soglie precise e il ragionamento
            dietro i due badge sono spiegati nella{" "}
            <Link
              href="/metodologia"
              className="text-system-accent hover:underline"
            >
              pagina Metodologia
            </Link>
            .
          </p>
        </Section>
      </div>
    </PageShell>
  );
}

function Section({
  title,
  id,
  children,
}: {
  title: string;
  /** Ancora per i link da altre pagine. */
  id?: string;
  children: React.ReactNode;
}) {
  return (
    // `scroll-mt-16`: arrivando da un link con l'ancora, il titolo non
    // finisce sotto la barra delle sezioni.
    <section id={id} className="scroll-mt-16">
      <SectionHeading title={title} />
      <div className="mt-3">{children}</div>
    </section>
  );
}
