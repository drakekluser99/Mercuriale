import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/queries", () => ({ getLatestFuelPrices: vi.fn() }));

import { getLatestFuelPrices, type LatestFuelPrice } from "@/lib/db/queries";
import { GET, OPTIONS } from "./route";

const mockedPrices = vi.mocked(getLatestFuelPrices);

const CACHE = "public, s-maxage=3600, stale-while-revalidate=86400";

function riga(overrides: Partial<LatestFuelPrice> = {}): LatestFuelPrice {
  return {
    regionName: "Italia",
    continent: "Europa",
    fuelType: "diesel",
    price: "1.750",
    priceNet: null,
    exciseEur: null,
    vatRatePercent: null,
    currency: "EUR",
    recordedAt: new Date("2026-12-20T08:00:00.000Z"),
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  mockedPrices.mockReset();
});

describe("GET /api/data", () => {
  it("risponde 200 con i prezzi, CORS aperto e cache CDN", async () => {
    mockedPrices.mockResolvedValue([
      riga(),
      riga({ regionName: "Germania", fuelType: "benzina", price: "1.810" }),
    ]);

    const risposta = await GET();
    const body = await risposta.json();

    expect(risposta.status).toBe(200);
    expect(risposta.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(risposta.headers.get("Access-Control-Allow-Methods")).toBe("GET, OPTIONS");
    expect(risposta.headers.get("Access-Control-Allow-Headers")).toBe("Content-Type");
    expect(risposta.headers.get("Cache-Control")).toBe(CACHE);

    expect(body.fuelPrices).toHaveLength(2);
    expect(body.fuelPrices[0]).toEqual({
      region: "Italia",
      continent: "Europa",
      fuelType: "diesel",
      price: 1.75,
      currency: "EUR",
      recordedAt: "2026-12-20T08:00:00.000Z",
    });
    expect(typeof body.generatedAt).toBe("string");
  });

  it("risponde 500 generico se la query fallisce, senza metterlo in cache", async () => {
    const spia = vi.spyOn(console, "error").mockImplementation(() => {});
    mockedPrices.mockRejectedValue(new Error("Neon: connection refused: dettaglio interno"));

    const risposta = await GET();
    const testo = await risposta.text();

    expect(risposta.status).toBe(500);
    expect(JSON.parse(testo)).toEqual({ error: "Dati non disponibili in questo momento" });
    expect(testo).not.toContain("Neon");
    expect(testo).not.toContain("connection");
    expect(risposta.headers.get("Cache-Control")).toBeNull();
    expect(risposta.headers.get("Access-Control-Allow-Origin")).toBe("*");
    // il dettaglio resta nel log del server
    expect(spia).toHaveBeenCalled();
  });
});

describe("OPTIONS /api/data", () => {
  it("risponde 204 con gli header CORS, senza cache", async () => {
    const risposta = OPTIONS();

    expect(risposta.status).toBe(204);
    expect(risposta.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(risposta.headers.get("Access-Control-Allow-Methods")).toBe("GET, OPTIONS");
    expect(risposta.headers.get("Cache-Control")).toBeNull();
  });
});
