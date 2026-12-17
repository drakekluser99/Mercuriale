/**
 * Metodologia di «Prezzi all'ingrosso» (17 dic 2026, UI della fase 8).
 * Prosa: i fatti sulla fonte vengono dalla verifica sull'API GME del
 * 17/12/2026 (vedi i commenti in src/lib/fetchers/gmePun.ts e gmeIgi.ts,
 * che vanno tenuti allineati).
 */

const text = "text-sm leading-relaxed text-system-ink-secondary";

function SubHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="mt-6 text-sm font-semibold text-system-ink first:mt-0">{children}</h3>;
}

export function WholesaleMethodology() {
  return (
    <div>
      <SubHeading>Cosa si misura</SubHeading>
      <p className={`mt-2 ${text}`}>
        Il prezzo a cui l&apos;energia si scambia <strong>all&apos;ingrosso</strong> in
        Italia, in <strong>€/MWh</strong>. Per l&apos;elettricità è il{" "}
        <strong>PUN</strong> (Prezzo Unico Nazionale): il prezzo formato dal
        mercato del giorno prima (MGP) e pubblicato dal GME come «PUN Index». Per
        il gas è l&apos;<strong>IGI</strong> (Italian Gas Index), l&apos;indice del
        prezzo del gas al PSV, il punto di scambio virtuale della rete italiana.
      </p>

      <SubHeading>Media giornaliera</SubHeading>
      <p className={`mt-2 ${text}`}>
        Il PUN si forma ogni ora. Mercuriale salva la <strong>media semplice
        delle 24 ore</strong> di ciascun giorno (non pesata sui consumi), arrotondata
        a due decimali. Nei giorni di cambio dell&apos;ora le ore sono 23 o 25, e la
        media è sulle ore effettive di quel giorno. L&apos;IGI è un valore al
        giorno, come lo pubblica il GME, anche per sabato e domenica.
      </p>

      <SubHeading>Da quando e come lo controlliamo</SubHeading>
      <p className={`mt-2 ${text}`}>
        La nostra tabella del PUN parte dal <strong>1° gennaio 2016</strong> (la
        fonte arriva al 2005, ma non serve a questa pagina). L&apos;IGI è
        pubblicato dal <strong>20 luglio 2023</strong>: prima non esiste e nessun
        confronto lo riguarda. Il sito controlla il GME ogni giorno. Il PUN del
        giorno dopo esce nel pomeriggio, quindi l&apos;ultimo valore può essere
        quello di domani; il badge di freschezza scatta se mancano più di tre giorni
        (PUN) o cinque (IGI).
      </p>

      <SubHeading>Come si leggono le cifre</SubHeading>
      <p className={`mt-2 ${text}`}>
        Le medie sono calcolate da Mercuriale sui giorni <strong>presenti</strong>
        {" "}nella tabella, e il numero di giorni è scritto accanto. Le variazioni
        confrontano l&apos;ultimo valore con quello di 30 giorni prima e dello stesso
        giorno dell&apos;anno prima; se quel giorno manca si prende il primo
        successivo entro 7 giorni, altrimenti il confronto non c&apos;è e si scrive un
        trattino. Minimo e massimo valgono per gli ultimi 365 giorni. Il grafico
        del PUN mostra gli ultimi 400 giorni, quello dell&apos;IGI tutto lo storico.
        Nessun valore è stimato o interpolato.
      </p>

      <SubHeading>Limiti da conoscere</SubHeading>
      <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed text-system-ink-secondary">
        <li>
          <strong>Non è il prezzo in bolletta.</strong> La bolletta aggiunge
          oneri di sistema, trasporto e tasse, e ogni contratto ha il suo
          prezzo; il PUN e l&apos;IGI sono il costo della sola materia prima
          all&apos;ingrosso.
        </li>
        <li>
          Una media semplice può nascondere le oscillazioni fra le ore del
          giorno: due giorni con la stessa media possono avere ore molto diverse.
        </li>
        <li>
          L&apos;API del GME che usiamo è <strong>pubblica ma non
          documentata</strong>: può cambiare senza preavviso, e in quel caso
          i dati si fermano finché il sito non viene adattato (lo si vede in
          «Stato dei dati»).
        </li>
        <li>
          Il GME può rivedere un valore già pubblicato: il sito riscrive il
          giorno e registra la correzione.
        </li>
      </ul>

      <SubHeading>Fonte e riuso</SubHeading>
      <p className={`mt-2 ${text}`}>
        Fonte: Gestore dei Mercati Elettrici S.p.A. (GME). Dati GME ripubblicati
        con citazione della fonte; il disclaimer GME consente la riproduzione
        per uso non commerciale con citazione della fonte.
      </p>
    </div>
  );
}
