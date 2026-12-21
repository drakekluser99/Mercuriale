import { describe, expect, it } from "vitest";
import { changeSince } from "./pastValue";

// Benzina, media dei 27: valori veri di /api/history al 21 dicembre 2026.
const POINTS = [
  { date: "2026-11-09", value: 1.8122 },
  { date: "2026-11-16", value: 1.7614 },
  { date: "2026-11-23", value: 1.7125 },
  { date: "2026-11-30", value: 1.6812 },
  { date: "2026-12-07", value: 1.6849 },
  { date: "2026-12-14", value: 1.6688 },
];
const NOW = new Date("2026-12-21T12:00:00Z");

describe("changeSince", () => {
  it("parte dalla rilevazione di 30 giorni fa, non dal primo punto della finestra", () => {
    // dal 16/11, non dal 23/11 (che darebbe −2,6%)
    expect(changeSince(POINTS, NOW, 30)).toBeCloseTo(-5.26, 1);
  });

  it("senza una rilevazione abbastanza vicina non inventa", () => {
    expect(changeSince(POINTS.slice(2), NOW, 30)).toBeNull();
    expect(changeSince([], NOW, 30)).toBeNull();
  });
});
