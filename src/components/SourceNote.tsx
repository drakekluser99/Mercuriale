import type { ReactNode } from "react";
import Link from "next/link";
import { ProvenanceStamp } from "./ProvenanceStamp";
import { badgeKindsFor, KIND_LABEL, SOURCES, type SourceId } from "@/lib/sources";
import { formatDateTime } from "@/lib/format";

/**
 * Un controllo pipeline da citare in una nota "Fonte:" — l'ultima
 * esecuzione registrata in `fetch_runs` per il job di quella fonte.
 * Un array e non un valore solo perché una nota può citare più fonti con
 * cadenze diverse (es. la sezione "Carburanti al consumo" mescola UE e
 * USA). `checkedAt` è `null` quando il job non ha ancora una riga in
 * `fetch_runs` (subito dopo il primo deploy) — si mostra comunque la
 * cadenza dichiarata, non si nasconde la riga.
 */
export type PipelineCheck = {
  /** Etichetta breve della fonte in QUESTO controllo (es. "UE", "USA"). */
  label: string;
  /** Cadenza dichiarata in prosa (es. "ogni giorno"). */
  cadence: string;
  checkedAt: Date | null;
  /** L'ultima esecuzione è fallita: si dice SEMPRE, anche a nota chiusa. */
  failed?: boolean;
};

/** Dal record di `fetch_runs` al controllo da citare nella nota. */
export function pipelineCheck(
  label: string,
  cadence: string,
  run: { startedAt: Date; ok: boolean | null } | null | undefined,
): PipelineCheck {
  return { label, cadence, checkedAt: run?.startedAt ?? null, failed: run?.ok === false };
}

type SourceNoteProps = {
  /**
   * Le fonti citate in questa nota. Più di una è normale (es. "Maggiori
   * variazioni" mescola Commissione Europea ed EIA): i badge
   * si deduplicano da soli sul `kind`, quindi due fonti primarie non
   * producono due badge identici.
   */
  sources: SourceId[];
  /**
   * Quando presente, aggiunge sotto i badge una riga con l'ultima
   * esecuzione registrata del cron corrispondente — la stessa domanda a
   * cui risponde /stato-dati (che oggi va scoperta navigando lì apposta),
   * mostrata qui accanto al numero stesso invece che solo in una pagina
   * a parte. Omesso per le fonti a cadenza mista o senza
   * ancora un cron tracciato in fetch_runs.
   */
  checks?: PipelineCheck[];
  /** Nota già aperta, dove la fonte È il contenuto (es. /numeri). */
  open?: boolean;
  children: ReactNode;
};

/**
 * Nota "Fonte:" condivisa da homepage e pagine paese (prima erano due
 * implementazioni copiate a mano — una qui, una inline in
 * `/paese/[slug]/page.tsx` — che si spostano fuori sincrono a ogni modifica
 * di stile). Estratta in Fase 2 insieme alla gerarchia delle fonti, perché
 * i badge dovevano comparire in entrambi i posti.
 *
 * Il timbro di provenienza resta il primo elemento, come prima: dice "questo
 * numero ha una fonte". I badge sotto dicono *che tipo* di fonte è —
 * distinzione che l'analisi competitor isola come quella che separa un sito
 * credibile da "un altro sito con numeri".
 *
 * Dal 21 dic 2026 la nota è un <details>: chiusa mostra solo il nome delle
 * fonti, un clic apre testo completo, licenze e ultimo controllo. Erano fino
 * a quattro righe piccole sotto ogni blocco, e in home pesavano più dei
 * numeri. <details> è HTML: funziona senza JavaScript e da tastiera.
 * Un controllo fallito resta fuori dalla parte chiusa: nasconderlo sarebbe
 * il contrario di quello che promette il sito.
 */
export function SourceNote({ sources, checks, open = false, children }: SourceNoteProps) {
  const kinds = badgeKindsFor(sources);
  const failed = checks?.filter((c) => c.failed) ?? [];

  return (
    <div className="mt-3 text-xs leading-relaxed text-system-ink-muted">
      <details open={open}>
        <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 py-1 hover:text-system-ink [&::-webkit-details-marker]:hidden">
          <ProvenanceStamp size={14} className="shrink-0 text-system-accent" />
          <span>
            Fonte: {sources.map((id) => SOURCES[id].short).join(", ")}{" "}
            <span className="ml-1 text-system-accent underline underline-offset-4">dettagli</span>
          </span>
        </summary>
        <div className="ml-[20px] mt-1 max-w-3xl space-y-1.5">
          <p>{children}</p>
          <p>
            {kinds.map((kind) => KIND_LABEL[kind]).join(", ").replace(/^./, (c) => c.toUpperCase())}.
            {checks && checks.length > 0 && (
              <>
                {" "}
                {checks.map((c, i) => (
                  <span key={c.label}>
                    {i > 0 && " · "}
                    Controllo {c.label} {c.cadence}, ultimo{" "}
                    {c.checkedAt ? formatDateTime(c.checkedAt) : "non ancora registrato"}
                  </span>
                ))}
                {". "}
                <Link href="/stato-dati" className="text-system-accent hover:underline">
                  Stato dei dati
                </Link>
              </>
            )}
          </p>
        </div>
      </details>
      {failed.length > 0 && (
        <p className="mt-1 text-system-signal-wait">
          Ultimo controllo non riuscito: {failed.map((c) => c.label).join(", ")}. Qui resta l&apos;ultimo
          dato valido.{" "}
          <Link href="/stato-dati" className="underline underline-offset-4">
            Perché
          </Link>
        </p>
      )}
    </div>
  );
}
