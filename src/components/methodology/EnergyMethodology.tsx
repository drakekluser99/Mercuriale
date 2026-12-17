/**
 * Metodologia di «Luce e gas in casa» (17 dic 2026, UI della fase 7).
 * Prosa: i fatti sulla fonte vengono dalla verifica sul dataset del
 * 17/12/2026 (vedi il commento in testa a src/lib/fetchers/eurostatEnergy.ts,
 * che va tenuto allineato).
 */

const text = "text-sm leading-relaxed text-system-ink-secondary";

function SubHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="mt-6 text-sm font-semibold text-system-ink first:mt-0">{children}</h3>;
}

export function EnergyMethodology() {
  return (
    <div>
      <SubHeading>Cosa si misura</SubHeading>
      <p className={`mt-2 ${text}`}>
        Il prezzo che una <strong>famiglia</strong> paga per un kilowattora di
        elettricità e di gas, nei 27 Stati UE, come lo pubblica Eurostat in due
        dataset: <strong>nrg_pc_204</strong> per l&apos;elettricità (fascia di
        consumo 2.500–4.999 kWh l&apos;anno, KWH2500-4999) e{" "}
        <strong>nrg_pc_202</strong> per il gas (fascia 20–199 GJ l&apos;anno,
        GJ20-199, già espressa in kWh). È la fascia del «consumo medio» di una
        famiglia, non il prezzo di ogni contratto: chi consuma molto di più o
        molto di meno, o ha una tariffa diversa, paga un prezzo diverso.
      </p>

      <SubHeading>Con tasse e senza tasse</SubHeading>
      <p className={`mt-2 ${text}`}>
        Ogni prezzo è in <strong>€/kWh</strong> in due versioni: con tutte le
        tasse e gli oneri (I_TAX, quello che si paga davvero) e senza (X_TAX).
        La <strong>quota di imposte</strong> è calcolata da Mercuriale: uno
        meno il rapporto fra il prezzo senza tasse e quello con tasse. Include
        tutto ciò che Eurostat conta come tasse e oneri, che cambia da Paese a
        Paese: i numeri dicono quanto del prezzo non è energia, non quanto
        ciascuno Stato incassa.
      </p>

      <SubHeading>La media UE27</SubHeading>
      <p className={`mt-2 ${text}`}>
        La «media UE27» è l&apos;aggregato <strong>EU27_2020</strong> che
        Eurostat pubblica e calcola con i propri pesi: Mercuriale non la
        ricalcola e non la confronta con la «media dei 27» semplice dei
        carburanti, che è un&apos;altra cosa. Lo scostamento dell&apos;Italia
        dalla media è sul prezzo con tasse. La posizione dell&apos;Italia (per
        esempio «8ª più cara su 27») conta solo i Paesi che hanno il dato.
      </p>

      <SubHeading>Quando esce e come lo controlliamo</SubHeading>
      <p className={`mt-2 ${text}`}>
        I dati sono <strong>semestrali</strong> (primo e secondo semestre di
        ogni anno), dal primo semestre 2016. Escono con un ritardo lungo: il
        primo semestre 2026, datato 1 gennaio, è stato pubblicato il 19
        ottobre 2026, circa 291 giorni dopo, cioè circa tre mesi e mezzo dopo
        la fine del semestre. Il sito controlla Eurostat ogni giorno e
        riscrive anche gli ultimi tre anni, per prendere le revisioni (le
        correzioni sono visibili in «Stato dei dati»). Il badge di freschezza
        scatta oltre 475 giorni dalla data del dato più 45 di tolleranza: un
        semestre è «aggiornato» finché non è tempo che esca il successivo.
      </p>

      <SubHeading>Limiti da conoscere</SubHeading>
      <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed text-system-ink-secondary">
        <li>
          Il <strong>gas non esiste per Cipro e Malta</strong> (senza rete del
          gas, non compaiono nella fonte) e <strong>manca per la
          Finlandia</strong>, presente ma senza valori: nelle tabelle hanno un
          trattino, non zero.
        </li>
        <li>
          La <strong>Polonia</strong> ha dei buchi dal primo semestre 2024 e
          la <strong>Grecia</strong> manca nel secondo semestre 2017: nel
          grafico e nelle tabelle il buco resta un buco, senza interpolare.
        </li>
        <li>
          Sono prezzi di una fascia di consumo precisa e per l&apos;uso
          domestico: non valgono per le imprese né per tutte le famiglie.
        </li>
        <li>
          Eurostat può rivedere i dati già pubblicati: se succede, il sito
          aggiorna il valore e registra la correzione.
        </li>
      </ul>
    </div>
  );
}
