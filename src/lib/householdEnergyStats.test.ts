import { describe, expect, it } from "vitest";
import {
  buildEnergyChart,
  deltaVsEuPct,
  energyTaxShare,
  formatRank,
  summarizeHouseholdEnergy,
  type HouseholdEnergyRow,
} from "./householdEnergyStats";
import { formatEnergyPrice, formatSemester } from "./format";

const row = (
  geo: string,
  fuelType: "electricity" | "gas",
  taxIncluded: boolean,
  price: number,
  period = "2026-S1",
): HouseholdEnergyRow => ({ geo, fuelType, taxIncluded, price, period });

describe("energyTaxShare", () => {
  it("è uno meno il rapporto senza/con tasse, in percentuale", () => {
    expect(energyTaxShare(0.4, 0.3)).toBeCloseTo(25, 10);
    expect(energyTaxShare(0.3142, 0.2828)).toBeCloseTo(9.99, 1);
  });
  it("manca un valore o il prezzo non è positivo → null", () => {
    expect(energyTaxShare(null, 0.3)).toBeNull();
    expect(energyTaxShare(0.4, null)).toBeNull();
    expect(energyTaxShare(0, 0)).toBeNull();
  });
});

describe("deltaVsEuPct", () => {
  it("scostamento relativo dalla media UE", () => {
    expect(deltaVsEuPct(0.33, 0.3)).toBeCloseTo(10, 10);
    expect(deltaVsEuPct(0.27, 0.3)).toBeCloseTo(-10, 10);
  });
  it("con un dato mancante o media non positiva → null", () => {
    expect(deltaVsEuPct(null, 0.3)).toBeNull();
    expect(deltaVsEuPct(0.3, null)).toBeNull();
    expect(deltaVsEuPct(0.3, 0)).toBeNull();
  });
});

describe("summarizeHouseholdEnergy", () => {
  const rows: HouseholdEnergyRow[] = [
    row("IT", "electricity", true, 0.3142),
    row("IT", "electricity", false, 0.2),
    row("DE", "electricity", true, 0.4),
    row("DE", "electricity", false, 0.25),
    row("FR", "electricity", true, 0.2),
    row("EU27_2020", "electricity", true, 0.2832),
    row("EU27_2020", "electricity", false, 0.2),
    // semestre precedente: Polonia c'è solo qui, non deve contare
    row("PL", "electricity", true, 0.9, "2025-S2"),
    row("IT", "electricity", true, 0.1, "2025-S2"),
    // gas: Italia sola, senza Finlandia/Cipro/Malta
    row("IT", "gas", true, 0.1),
    row("IT", "gas", false, 0.08),
  ];

  it("ordina i Paesi per prezzo con tasse decrescente, i senza dato in fondo", () => {
    const s = summarizeHouseholdEnergy(rows, "electricity");
    expect(s.period).toBe("2026-S1");
    expect(s.countries.slice(0, 3).map((c) => c.geo)).toEqual(["DE", "IT", "FR"]);
    expect(s.countries).toHaveLength(27);
    const firstMissing = s.countries.findIndex((c) => c.withTax === null);
    expect(s.countries.slice(firstMissing).every((c) => c.withTax === null)).toBe(true);
  });

  it("un Paese assente nell'ultimo semestre resta senza dato (niente valore del semestre prima)", () => {
    const s = summarizeHouseholdEnergy(rows, "electricity");
    const pl = s.countries.find((c) => c.geo === "PL");
    expect(pl?.withTax).toBeNull();
    expect(pl?.taxShare).toBeNull();
    expect(s.missing).toContain("Polonia");
  });

  it("posizione dell'Italia fra i Paesi con dato", () => {
    const s = summarizeHouseholdEnergy(rows, "electricity");
    expect(s.italyRank).toEqual({ position: 2, total: 3 });
    expect(s.italy?.name).toBe("Italia");
    expect(s.italy?.deltaVsEu).toBeCloseTo((0.3142 / 0.2832 - 1) * 100, 10);
    expect(s.italy?.taxShare).toBeCloseTo((1 - 0.2 / 0.3142) * 100, 10);
  });

  it("la media UE ha con tasse, senza tasse e quota", () => {
    const s = summarizeHouseholdEnergy(rows, "electricity");
    expect(s.eu.withTax).toBe(0.2832);
    expect(s.eu.withoutTax).toBe(0.2);
    expect(s.eu.taxShare).toBeCloseTo((1 - 0.2 / 0.2832) * 100, 10);
  });

  it("senza media UE il confronto è null, non un numero inventato", () => {
    const s = summarizeHouseholdEnergy(rows, "gas");
    expect(s.eu.withTax).toBeNull();
    expect(s.italy?.deltaVsEu).toBeNull();
    expect(s.italyRank).toEqual({ position: 1, total: 1 });
  });

  it("senza righe: nessun periodo, nessuna posizione, 27 Paesi tutti senza dato", () => {
    const s = summarizeHouseholdEnergy([], "gas");
    expect(s.period).toBeNull();
    expect(s.italyRank).toBeNull();
    expect(s.countries).toHaveLength(27);
    expect(s.missing).toHaveLength(27);
  });
});

describe("formatRank", () => {
  it("femminile con ordinale", () => {
    expect(formatRank({ position: 8, total: 27 })).toBe("8ª più cara su 27");
    expect(formatRank({ position: 1, total: 24 })).toBe("la più cara su 24");
  });
});

describe("buildEnergyChart", () => {
  const rows: HouseholdEnergyRow[] = [
    row("IT", "electricity", true, 0.3, "2016-S2"),
    row("IT", "electricity", true, 0.29, "2016-S1"),
    row("EU27_2020", "electricity", true, 0.2, "2016-S1"),
    row("IT", "electricity", false, 0.1, "2016-S1"), // senza tasse: escluso
    row("DE", "electricity", true, 0.5, "2016-S1"), // altro Paese: escluso
    row("IT", "gas", true, 0.07, "2016-S1"), // altro combustibile: escluso
  ];

  it("ordina per semestre e lascia null dove una serie manca", () => {
    expect(buildEnergyChart(rows, "electricity")).toEqual([
      { period: "2016-S1", italy: 0.29, eu: 0.2 },
      { period: "2016-S2", italy: 0.3, eu: null },
    ]);
  });
  it("senza righe → nessun punto", () => {
    expect(buildEnergyChart([], "gas")).toEqual([]);
  });
});

describe("formattazione energia", () => {
  it("prezzo a 4 decimali con la virgola", () => {
    expect(formatEnergyPrice(0.3142)).toBe("0,3142");
    expect(formatEnergyPrice(0.3)).toBe("0,3000");
  });
  it("semestre in parole", () => {
    expect(formatSemester("2026-S1")).toBe("primo semestre 2026");
    expect(formatSemester("2025-S2")).toBe("secondo semestre 2025");
    expect(formatSemester("boh")).toBe("boh");
  });
});
