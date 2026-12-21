import { describe, expect, it } from "vitest";
import registry from "@/data/comuni.json";
import { decodeComune, encodeComune } from "@/lib/comuni";
import { ALL_PROVINCES } from "@/lib/provinces";
import { aggregateComuni } from "./mimitComuni";

// Forma reale delle righe: id|gestore|bandiera|tipo|nome|indirizzo|comune|sigla|lat|lon
const impianto = (id: string, comune: string, prov: string, indirizzo = "VIA ROMA 1") =>
  `${id}|X|Y|Stradale|N|${indirizzo}|${comune}|${prov}|45.0|9.0`.split("|");
const prezzo = (id: string, fuel: string, p: string, self: "0" | "1") => [id, fuel, p, self, "18/12/2026 20:00:06"];

describe("aggregateComuni", () => {
  it("media, minimo, massimo e numero di impianti, self e servito separati", () => {
    const { comuni } = aggregateComuni(
      {
        anagraficaRows: [impianto("1", "MILANO", "MI"), impianto("2", "MILANO", "MI")],
        prezziRows: [
          prezzo("1", "Benzina", "1.800", "1"),
          prezzo("2", "Benzina", "1.900", "1"),
          prezzo("1", "Benzina", "2.100", "0"),
          prezzo("1", "Blue Diesel", "2.500", "1"),
        ],
      },
      registry,
    );
    expect(comuni).toHaveLength(1);
    expect(comuni[0]).toMatchObject({ code: "015146", name: "Milano", provinceCode: "MI" });
    expect(comuni[0].prices.petrolSelf).toEqual({ avg: expect.closeTo(1.85, 6), stations: 2, min: 1.8, max: 1.9 });
    expect(comuni[0].prices.petrolServed?.stations).toBe(1);
    // Le varianti di marca non entrano nel gasolio.
    expect(comuni[0].prices.dieselSelf).toBeNull();
  });

  it("riconosce accenti, nomi bilingui, comuni fusi e indirizzi con un |", () => {
    const { comuni, diagnostics } = aggregateComuni(
      {
        anagraficaRows: [
          impianto("1", "FORLI'", "FC"),
          impianto("2", "BOLZANO", "BZ"),
          impianto("3", "ROSSANO", "CS"),
          impianto("4", "ROMA", "RM", "VIA A | KM 3"),
        ],
        prezziRows: ["1", "2", "3", "4"].map((id) => prezzo(id, "Gasolio", "2.0", "1")),
      },
      registry,
    );
    expect(comuni.map((c) => c.name.split("/")[0]).sort()).toEqual([
      "Bolzano", "Corigliano-Rossano", "Forlì", "Roma",
    ]);
    expect(diagnostics.unknownComuni.size).toBe(0);
  });

  it("un comune sconosciuto si conta e si scarta", () => {
    const { comuni, diagnostics } = aggregateComuni(
      { anagraficaRows: [impianto("1", "ATLANTIDE", "MI")], prezziRows: [prezzo("1", "Benzina", "1.8", "1")] },
      registry,
    );
    expect(comuni).toEqual([]);
    expect([...diagnostics.unknownComuni]).toEqual(["ATLANTIDE|MI"]);
    expect(diagnostics.orphanPriceRows).toBe(1);
  });
});

describe("formato della risposta", () => {
  it("codifica e decodifica tornano allo stesso prezzo, al millesimo", () => {
    const c = {
      code: "015146",
      name: "Milano",
      provinceCode: "MI",
      prices: {
        petrolSelf: { avg: 1.85, stations: 2, min: 1.8, max: 1.9 },
        petrolServed: null,
        dieselSelf: null,
        dieselServed: { avg: 2.301, stations: 1, min: 2.301, max: 2.301 },
      },
    };
    expect(decodeComune(encodeComune(c))).toEqual(c);
  });
});

describe("registro dei comuni", () => {
  it("usa solo le 107 sigle del sito, e le copre tutte", () => {
    const used = new Set(registry.comuni.map((c) => c[2]));
    expect([...used].sort()).toEqual(ALL_PROVINCES.map((p) => p.code).sort());
  });

  it("ogni alias punta a un comune esistente", () => {
    const codes = new Set(registry.comuni.map((c) => c[0]));
    expect(Object.values(registry.alias).filter((c) => !codes.has(c))).toEqual([]);
  });
});
