import { describe, expect, it } from "vitest";
import { buildBoard, buildDepartures, taxHeadline, type BoardInput, type DepartureCountry } from "./board";

const base: BoardInput = {
  petrol: 1.669,
  petrolChange: -2.6,
  diesel: 1.857,
  dieselChange: 0.4,
  italy: 1.881,
  italyDiff: 0.212,
  usPetrol: 0.896,
  usChange: null,
  ship: { name: "Hormuz", mean7: 3.71, deviationPct: -95.2 },
};

describe("buildBoard", () => {
  it("scrive prezzi, variazioni e toni", () => {
    const rows = buildBoard(base);
    expect(rows.map((r) => [r.label, r.value, r.note, r.tone])).toEqual([
      ["Benzina UE", "1,669 €", "−2,6% 30 gg", "down"],
      ["Diesel UE", "1,857 €", "+0,4% 30 gg", "up"],
      ["Benzina Italia", "1,881 €", "+0,212 su UE", "up"],
      ["Benzina USA", "0,896 $", "", "neutral"],
      ["Navi a Hormuz", "3,7 navi", "95% in meno", "neutral"],
    ]);
  });

  it("dice n.d. quando il dato manca, senza inventare note", () => {
    const rows = buildBoard({ ...base, italy: null, italyDiff: null, ship: null });
    expect(rows[2]).toMatchObject({ value: "n.d.", note: "", tone: "neutral" });
    expect(rows[4]).toMatchObject({ label: "Traffico navi", value: "n.d." });
  });

  it("accorcia il nome di un passaggio che non sta nelle caselle", () => {
    const rows = buildBoard({ ...base, ship: { name: "Bab el-Mandeb", mean7: 33, deviationPct: 12 } });
    expect(rows[4]).toMatchObject({ label: "Bab el-Mandeb", note: "12% in più" });
  });
});

describe("buildDepartures", () => {
  const country = (slug: string, petrol: number | null): DepartureCountry => ({
    slug, name: slug[0].toUpperCase() + slug.slice(1), petrol, diesel: petrol === null ? null : petrol + 0.2,
  });
  // dieci paesi da 1,10 a 2,00, l'Italia a 1,95: seconda fra le più care
  const many = [
    ...Array.from({ length: 10 }, (_, i) => country(`p${i}`, 1.1 + i * 0.1)),
    country("italia", 1.95),
  ];

  it("mostra sempre otto paesi più l'Italia, anche quando l'Italia è fra i più cari", () => {
    for (const group of ["economici", "cari"] as const) {
      const rows = buildDepartures(many, "petrol", group);
      expect(rows).toHaveLength(9);
      expect(new Set(rows.map((r) => r.key)).size).toBe(9);
      expect(rows.filter((r) => r.home).map((r) => r.key)).toEqual(["italia"]);
    }
    expect(buildDepartures(many, "petrol", "cari")[0].key).toBe("p9");
    expect(buildDepartures(many, "petrol", "economici")[0].key).toBe("p0");
  });

  it("scrive la differenza con l'Italia, con segno e colore dopo l'arrotondamento", () => {
    const rows = buildDepartures(
      [country("italia", 1.881), country("austria", 1.6), country("grecia", 1.883), country("malta", 1.99)],
      "petrol", "vicini"
    );
    expect(rows.map((r) => [r.key, r.value, r.note, r.tone])).toEqual([
      ["austria", "1,600", "−0,28", "down"],
      ["italia", "1,881", "qui", "neutral"],
      ["grecia", "1,883", "0,00", "neutral"],
      ["malta", "1,990", "+0,11", "up"],
    ]);
  });

  it("salta i paesi senza prezzo e, senza l'Italia, non inventa differenze", () => {
    const rows = buildDepartures([country("francia", 1.8), country("spagna", null)], "petrol", "vicini");
    expect(rows.map((r) => [r.key, r.note])).toEqual([["francia", ""]]);
  });
});

describe("taxHeadline", () => {
  it("dice «metà» solo quando è vero", () => {
    expect(taxHeadline(50.1)).toBe("Metà di un litro di benzina se ne va in imposte");
    expect(taxHeadline(58)).toMatch(/^Più di metà/);
    expect(taxHeadline(41.6)).toContain("42 per cento");
  });
});
