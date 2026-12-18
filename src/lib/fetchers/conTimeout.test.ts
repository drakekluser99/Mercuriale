import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchConTimeout, leggiBodyConTimeout } from "./conTimeout";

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
