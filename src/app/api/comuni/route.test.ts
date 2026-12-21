import { afterEach, describe, expect, it, vi } from "vitest";

// La cache di Next esiste solo dentro il server: qui si prova la funzione nuda.
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/fetchers/mimit", () => ({ downloadMimitFiles: vi.fn() }));
vi.mock("@/lib/fetchers/mimitComuni", () => ({ aggregateComuni: vi.fn() }));

import { downloadMimitFiles } from "@/lib/fetchers/mimit";
import { aggregateComuni } from "@/lib/fetchers/mimitComuni";
import { GET } from "./route";

type Files = Awaited<ReturnType<typeof downloadMimitFiles>>;
type Aggregate = ReturnType<typeof aggregateComuni>;

const prezzo = { avg: 1.866, min: 1.799, max: 2.1, stations: 12 };

function prepara(extractedOn: string, orfane: number) {
  vi.mocked(downloadMimitFiles).mockResolvedValue({ extractedOn } as Files);
  vi.mocked(aggregateComuni).mockReturnValue({
    comuni: [
      {
        code: "058091",
        name: "Roma",
        provinceCode: "RM",
        prices: { petrolSelf: prezzo, petrolServed: null, dieselSelf: null, dieselServed: null },
      },
    ],
    diagnostics: { stations: 12, orphanPriceRows: orfane, totalPriceRows: 100, unknownComuni: new Set() },
  } as unknown as Aggregate);
  vi.spyOn(console, "log").mockImplementation(() => {});
  return vi.spyOn(console, "error").mockImplementation(() => {});
}

afterEach(() => vi.restoreAllMocks());

describe("GET /api/comuni", () => {
  it("risponde 200 con data dell'estrazione, comuni e cache CDN", async () => {
    prepara("Estrazione del 2026-12-20", 3);
    const risposta = await GET();
    const body = await risposta.json();
    expect(risposta.status).toBe(200);
    expect(risposta.headers.get("Cache-Control")).toBe("public, s-maxage=3600, stale-while-revalidate=86400");
    expect(body.extractedOn).toBe("2026-12-20");
    expect(body.comuni).toHaveLength(1);
  });

  it.each([
    ["la data non si legge", "Estrazione", 3],
    ["più di metà dei prezzi è senza comune", "Estrazione del 2026-12-20", 51],
  ])("risponde 500 generico, senza cache, se %s", async (_caso, extractedOn, orfane) => {
    const errori = prepara(extractedOn, orfane);
    const risposta = await GET();
    expect(risposta.status).toBe(500);
    expect(risposta.headers.get("Cache-Control")).toBeNull();
    expect(Object.keys(await risposta.json())).toEqual(["error"]);
    expect(errori).toHaveBeenCalled();
  });
});
