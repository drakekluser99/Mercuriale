import { describe, expect, it, vi } from "vitest";

// Il modulo importa il client del database, che al caricamento vuole
// DATABASE_URL: qui si prova solo la parte pura.
vi.mock("@/lib/db/client", () => ({ db: {} }));

import { isCorrection } from "./correctionsLog";
import type { HouseholdEnergyPoint } from "./eurostatEnergy";
import { compareWithSaved, type SavedEnergyRow } from "./saveHouseholdEnergyPrices";

const point = (over: Partial<HouseholdEnergyPoint> = {}): HouseholdEnergyPoint => ({
  geo: "IT",
  fuelType: "electricity",
  taxIncluded: true,
  price: 0.3142,
  period: "2026-S1",
  ...over,
});

// Come arriva dal database: `numeric` letto da Drizzle è una stringa.
const saved = (over: Partial<SavedEnergyRow> = {}): SavedEnergyRow => ({
  geo: "IT",
  fuelType: "electricity",
  taxIncluded: true,
  recordedAt: new Date("2026-01-01T00:00:00Z"),
  price: "0.3142",
  ...over,
});

describe("compareWithSaved (energia famiglie)", () => {
  it("un punto non ancora salvato non produce candidati", () => {
    expect(compareWithSaved([point()], [], "eurostat_energy", 1)).toEqual([]);
  });

  it("un prezzo già salvato e rivisto è una correzione, con etichetta e data del semestre", () => {
    const c = compareWithSaved([point({ price: 0.3199 })], [saved()], "eurostat_energy", 7);
    expect(c).toHaveLength(1);
    expect(isCorrection(c[0])).toBe(true);
    expect(c[0]).toMatchObject({
      tableName: "household_energy_prices",
      field: "price",
      oldValue: 0.3142,
      newValue: 0.3199,
      source: "eurostat_energy",
      runId: 7,
    });
    expect(c[0].recordedAt.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(c[0].entityLabel).toBe("Elettricità famiglie IT (con tasse)");
  });

  it("lo stesso prezzo ripubblicato non è una correzione", () => {
    const c = compareWithSaved([point()], [saved()], "eurostat_energy", 1);
    expect(c.some(isCorrection)).toBe(false);
  });

  it("confronta solo la stessa serie: combustibile e tasse diversi non si mescolano", () => {
    const c = compareWithSaved(
      [point({ fuelType: "gas", price: 0.1137 }), point({ taxIncluded: false, price: 0.2966 })],
      [saved()],
      "eurostat_energy",
      1
    );
    expect(c).toEqual([]);
  });
});
