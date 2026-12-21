import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchAndAggregateMimit } from "./mimit";

// I due CSV del Ministero: il tetto di 15 s vale sul `fetch`, ma il file può
// smettere di arrivare mentre si legge il corpo. Qui si fissa il messaggio per
// esteso (fonte compresa) e si lascia il meccanismo a `conTimeout.test.ts`.
function erroreNominato(nome: string): Error {
  const e = new Error("The operation was aborted");
  e.name = nome;
  return e;
}

function rispostaCheSiFerma(): Response {
  return {
    ok: true,
    status: 200,
    arrayBuffer: async () => {
      throw erroreNominato("AbortError");
    },
  } as unknown as Response;
}

describe("corpo dei CSV MIMIT sotto timeout", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("anagrafica: il file che si ferma nomina la fonte", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) =>
        String(input).includes("anagrafica") ? rispostaCheSiFerma() : new Response("x"),
      ),
    );
    await expect(fetchAndAggregateMimit()).rejects.toThrow(
      "anagrafica MIMIT: il file ha smesso di arrivare dopo 15 secondi",
    );
  });

  it("prezzi: idem, con la sua etichetta", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) =>
        String(input).includes("prezzo") ? rispostaCheSiFerma() : new Response("x"),
      ),
    );
    await expect(fetchAndAggregateMimit()).rejects.toThrow(
      "prezzi MIMIT: il file ha smesso di arrivare dopo 15 secondi",
    );
  });

  it("un errore HTTP resta un errore HTTP, non un timeout", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 503 })),
    );
    await expect(fetchAndAggregateMimit()).rejects.toThrow(/Anagrafica MIMIT: HTTP 503/);
  });
});
