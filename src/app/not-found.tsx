import Link from "next/link";
import { PageShell } from "@/components/site/PageShell";

/** La pagina "non trovata", con testata e menu come tutte le altre. */
export default function NotFound() {
  return (
    <PageShell narrow title="Pagina non trovata" intro="A questo indirizzo non c'è niente.">
      <p>
        <Link href="/" className="text-system-accent underline underline-offset-4">
          Torna alla prima pagina
        </Link>
      </p>
    </PageShell>
  );
}
