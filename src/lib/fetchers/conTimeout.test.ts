import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchConTimeout,
  leggiBodyConTimeout,
  leggiJsonConTimeout,
  leggiTestoConTimeout,
} from "./conTimeout";

// Il punto del test non è `AbortSignal.timeout` (lo fa Node): è che l'errore
// arrivi con un messaggio leggibile in `fetch_runs.error_text`, invece del
// generico "This operation was aborted".

const veroFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = veroFetch;
  vi.restoreAllMocks();
});

describe("fetchConTimeout", () => {
  it("passa un signal al fetch", async () => {
    const spia = vi.fn().mockResolvedValue(new Response("ok"));
    globalThis.fetch = spia as unknown as typeof fetch;

    await fetchConTimeout("https://example.invalid/x", { fonte: "prova", ms: 1000 });

    expect(spia).toHaveBeenCalledTimes(1);
    const [, init] = spia.mock.calls[0];
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("trasforma TimeoutError in un messaggio con fonte e secondi", async () => {
    const errore = new Error("The operation was aborted");
    errore.name = "TimeoutError";
    globalThis.fetch = vi.fn().mockRejectedValue(errore) as unknown as typeof fetch;

    await expect(
      fetchConTimeout("https://example.invalid/x", { fonte: "bollettino UE", ms: 15_000 }),
    ).rejects.toThrow("bollettino UE: nessuna risposta entro 15 secondi");
  });

  it("tratta anche AbortError allo stesso modo", async () => {
    const errore = new Error("aborted");
    errore.name = "AbortError";
    globalThis.fetch = vi.fn().mockRejectedValue(errore) as unknown as typeof fetch;

    await expect(
      fetchConTimeout("https://example.invalid/x", { fonte: "tabella BFS 42", ms: 30_000 }),
    ).rejects.toThrow("tabella BFS 42: nessuna risposta entro 30 secondi");
  });

  it("traduce il timeout che scatta mentre si legge il corpo", async () => {
    const errore = new Error("aborted");
    errore.name = "AbortError";
    const risposta = {
      arrayBuffer: () => Promise.reject(errore),
    } as unknown as Response;

    await expect(
      leggiBodyConTimeout(risposta, { fonte: "storico bollettino UE", ms: 30_000 }),
    ).rejects.toThrow("storico bollettino UE: il file ha smesso di arrivare dopo 30 secondi");
  });

  it("restituisce i byte quando il corpo arriva", async () => {
    const risposta = {
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
    } as unknown as Response;

    const buffer = await leggiBodyConTimeout(risposta, { fonte: "prova", ms: 1000 });
    expect(buffer.byteLength).toBe(8);
  });

  it("lascia passare gli altri errori senza riscriverli", async () => {
    globalThis.fetch = vi
      .fn()
      .mockRejectedValue(new TypeError("fetch failed")) as unknown as typeof fetch;

    await expect(
      fetchConTimeout("https://example.invalid/x", { fonte: "prova", ms: 1000 }),
    ).rejects.toThrow("fetch failed");
  });
});

function erroreNome(nome: string): Error {
  const e = new Error("aborted");
  e.name = nome;
  return e;
}

describe("leggiJsonConTimeout", () => {
  it("traduce il timeout che scatta mentre si legge il JSON", async () => {
    const risposta = {
      json: () => Promise.reject(erroreNome("TimeoutError")),
    } as unknown as Response;

    await expect(
      leggiJsonConTimeout(risposta, { fonte: "catalogo BFS", ms: 15_000 }),
    ).rejects.toThrow("catalogo BFS: la risposta ha smesso di arrivare dopo 15 secondi");
  });

  it("tratta anche AbortError allo stesso modo", async () => {
    const risposta = {
      json: () => Promise.reject(erroreNome("AbortError")),
    } as unknown as Response;

    await expect(
      leggiJsonConTimeout(risposta, { fonte: "EIA API", ms: 45_000 }),
    ).rejects.toThrow("EIA API: la risposta ha smesso di arrivare dopo 45 secondi");
  });

  it("restituisce il JSON quando il corpo arriva", async () => {
    const risposta = new Response(JSON.stringify({ data: [1, 2] }));

    const json = await leggiJsonConTimeout<{ data: number[] }>(risposta, {
      fonte: "prova",
      ms: 1000,
    });
    expect(json).toEqual({ data: [1, 2] });
  });

  it("lascia passare gli errori non di tempo senza riscriverli", async () => {
    const risposta = {
      json: () => Promise.reject(new TypeError("terminated")),
    } as unknown as Response;

    await expect(
      leggiJsonConTimeout(risposta, { fonte: "prova", ms: 1000 }),
    ).rejects.toThrow("terminated");
  });

  it("lascia intatto l'errore di un JSON malformato", async () => {
    const risposta = new Response("{non json");

    const atteso = await new Response("{non json").json().catch((e: Error) => e);
    await expect(
      leggiJsonConTimeout(risposta, { fonte: "prova", ms: 1000 }),
    ).rejects.toMatchObject({ name: "SyntaxError", message: atteso.message });
  });
});

describe("leggiTestoConTimeout", () => {
  it("traduce il timeout che scatta mentre si legge il testo", async () => {
    const risposta = {
      text: () => Promise.reject(erroreNome("TimeoutError")),
    } as unknown as Response;

    await expect(
      leggiTestoConTimeout(risposta, { fonte: "ISTAT NIC", ms: 8000 }),
    ).rejects.toThrow("ISTAT NIC: la risposta ha smesso di arrivare dopo 8 secondi");
  });

  it("tratta anche AbortError allo stesso modo", async () => {
    const risposta = {
      text: () => Promise.reject(erroreNome("AbortError")),
    } as unknown as Response;

    await expect(
      leggiTestoConTimeout(risposta, { fonte: "cambio BCE CHF/EUR", ms: 15_000 }),
    ).rejects.toThrow("cambio BCE CHF/EUR: la risposta ha smesso di arrivare dopo 15 secondi");
  });

  it("restituisce il testo quando il corpo arriva", async () => {
    const testo = await leggiTestoConTimeout(new Response("a,b\n1,2"), {
      fonte: "prova",
      ms: 1000,
    });
    expect(testo).toBe("a,b\n1,2");
  });

  it("lascia passare gli errori non di tempo senza riscriverli", async () => {
    const risposta = {
      text: () => Promise.reject(new TypeError("terminated")),
    } as unknown as Response;

    await expect(
      leggiTestoConTimeout(risposta, { fonte: "prova", ms: 1000 }),
    ).rejects.toThrow("terminated");
  });
});
