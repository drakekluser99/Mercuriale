import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchUsFuelPrices } from "./eiaUs";

// Righe finte nella forma dell'API v2 dell'EIA, ordinate per periodo
// decrescente come le chiede il fetcher (sort desc). Il valore della
// settimana 14/12 è quello vero letto il 17/12/2026 (benzina 3,393 $/gal,
// diesel 5,015 $/gal); la riga del 7/12 serve a verificare che vinca la
// più recente.
function eiaRows() {
  return [
    {
      period: "2026-12-14",
      duoarea: "NUS",
      product: "EPD2D",
      "product-name": "No 2 Diesel Low Sulfur",
      value: "5.015",
      units: "$/GAL",
    },
    {
      period: "2026-12-14",
      duoarea: "NUS",
      product: "EPMR",
      "product-name": "Regular Gasoline",
      value: "3.393",
      units: "$/GAL",
    },
    {
      period: "2026-12-07",
      duoarea: "NUS",
      product: "EPMR",
      "product-name": "Regular Gasoline",
      value: "3.200",
      units: "$/GAL",
    },
  ];
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchUsFuelPrices", () => {
  it("prende la settimana più recente per prodotto e converte in $/litro", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ response: { data: eiaRows() } })
    );
    vi.stubGlobal("fetch", fetchMock);

    const points = await fetchUsFuelPrices("chiave-di-prova");

    expect(points).toHaveLength(2);
    const petrol = points.find((p) => p.fuelType === "petrol")!;
    const diesel = points.find((p) => p.fuelType === "diesel")!;
    // 3,393 $/gal / 3,785411784 = 0,89633… $/litro
    expect(petrol.pricePerLiter).toBeCloseTo(0.89633, 4);
    expect(petrol.date).toBe("2026-12-14");
    expect(petrol.currency).toBe("USD");
    // 5,015 $/gal / 3,785411784 = 1,32482… $/litro
    expect(diesel.pricePerLiter).toBeCloseTo(1.32482, 4);
    expect(diesel.date).toBe("2026-12-14");

    // La richiesta parte con un AbortSignal (timeout di 45 s): è ciò che
    // impedisce alla funzione di essere uccisa dal tetto di piattaforma
    // lasciando il run "interrotto" senza messaggio.
    const [, init] = fetchMock.mock.calls[0];
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("dice leggibile un timeout dell'API invece di lasciarlo anonimo", async () => {
    const timeout = Object.assign(
      new Error("The operation was aborted due to timeout"),
      { name: "TimeoutError" }
    );
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(timeout));

    await expect(fetchUsFuelPrices("chiave-di-prova")).rejects.toThrow(
      "EIA API: nessuna risposta entro 45 secondi"
    );
  });

  it("segnala un errore HTTP della fonte", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({}, 503))
    );

    await expect(fetchUsFuelPrices("chiave-di-prova")).rejects.toThrow(
      "EIA API ha risposto HTTP 503"
    );
  });
});

describe("errori dell'API EIA", () => {
  it("riporta il codice dell'EIA, mai il messaggio (potrebbe contenere la chiave)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ error: { code: "API_KEY_INVALID", message: "chiave-segreta" } }, 403),
      ),
    );
    const err: Error = await fetchUsFuelPrices("chiave-segreta").then(
      () => new Error("doveva fallire"),
      (e) => e,
    );
    expect(err.message).toBe("EIA API ha risposto HTTP 403 (API_KEY_INVALID)");
  });

  it("senza un corpo JSON resta il solo stato HTTP", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 403 })));
    await expect(fetchUsFuelPrices("x")).rejects.toThrow(/^EIA API ha risposto HTTP 403$/);
  });
});
