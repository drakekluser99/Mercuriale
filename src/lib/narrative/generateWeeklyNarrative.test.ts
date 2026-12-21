import { describe, expect, it } from "vitest";
import { generateWeeklyNarrative } from "./generateWeeklyNarrative";

const row = (regionName: string, price: string, priceNet: string | null) => ({
  regionName,
  fuelType: "petrol",
  price,
  priceNet,
});
const text = (now: ReturnType<typeof row>, before: ReturnType<typeof row>) =>
  generateWeeklyNarrative([now], [before])[0]?.text;

describe("generateWeeklyNarrative", () => {
  it("tasse ferme", () => {
    expect(text(row("Italy", "1.881", "0.869"), row("Italy", "1.895", "0.880"))).toBe(
      "In Italia la benzina è scesa di 1 centesimo: le tasse sono quasi ferme.",
    );
  });
  it("carburante e tasse insieme", () => {
    expect(text(row("Finland", "1.914", "0.86"), row("Finland", "2.061", "0.98"))).toBe(
      "In Finlandia la benzina è scesa di 15 centesimi: −12 di carburante, −3 di tasse.",
    );
  });
  it("solo tasse, e senza il netto non scompone", () => {
    expect(text(row("Italy", "1.90", "0.87"), row("Italy", "1.88", "0.87"))).toContain("cambiano solo le tasse");
    expect(text(row("Italy", "1.90", null), row("Italy", "1.88", "0.87"))).toBe(
      "In Italia la benzina è salita di 2 centesimi.",
    );
  });
});
