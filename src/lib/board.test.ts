import { describe, expect, it } from "vitest";
import { buildBoard, taxHeadline, type BoardInput } from "./board";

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

describe("taxHeadline", () => {
  it("dice «metà» solo quando è vero", () => {
    expect(taxHeadline(50.1)).toBe("Metà di un litro di benzina se ne va in imposte");
    expect(taxHeadline(58)).toMatch(/^Più di metà/);
    expect(taxHeadline(41.6)).toContain("42 per cento");
  });
});
