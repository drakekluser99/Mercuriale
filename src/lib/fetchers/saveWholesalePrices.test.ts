import { describe, expect, it, vi } from "vitest";

// Il modulo importa il client del database, che al caricamento vuole
// DATABASE_URL: qui si prova solo la parte pura.
vi.mock("@/lib/db/client", () => ({ db: {} }));

import { isCorrection } from "./correctionsLog";
import { compareWithSaved } from "./saveWholesalePrices";

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe("compareWithSaved (prezzi all'ingrosso)", () => {
  it("un giorno non ancora salvato non produce candidati", () => {
    expect(compareWithSaved("pun", [{ recordedAt: day("2026-12-16"), price: 238.83 }], [], "gme_pun", 1)).toEqual([]);
  });

  it("un prezzo già salvato e rivisto è una correzione, con etichetta e giorno", () => {
    const c = compareWithSaved(
      "pun",
      [{ recordedAt: day("2026-12-15"), price: 229.5 }],
      [{ recordedAt: day("2026-12-15"), price: "228.82" }],
      "gme_pun",
      7
    );
    expect(c).toHaveLength(1);
    expect(isCorrection(c[0])).toBe(true);
    expect(c[0]).toMatchObject({
      tableName: "wholesale_prices",
      entityLabel: "PUN elettricità (media giornaliera)",
      field: "price",
      oldValue: 228.82,
      newValue: 229.5,
      source: "gme_pun",
      runId: 7,
    });
    expect(c[0].recordedAt.toISOString()).toBe("2026-12-15T00:00:00.000Z");
  });

  it("lo stesso prezzo ripubblicato non è una correzione", () => {
    const c = compareWithSaved("igi", [{ recordedAt: day("2026-11-01"), price: 108.55 }], [{ recordedAt: day("2026-11-01"), price: "108.55" }], "gme_igi", 1);
    expect(c).toHaveLength(1);
    expect(c.some(isCorrection)).toBe(false);
    expect(c[0].entityLabel).toBe("IGI gas (PSV)");
  });
});
