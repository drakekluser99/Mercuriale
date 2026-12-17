import { describe, expect, it } from "vitest";
import { buildCitation, CITED_SOURCES } from "./citation";

describe("buildCitation", () => {
  const c = buildCitation("17 dicembre 2026");

  it("nomina le fonti aggiunte dopo settembre (Eurostat, GME, BFS, BCE)", () => {
    expect(c).toContain("Eurostat");
    expect(c).toContain("Gestore dei Mercati Elettrici (GME)");
    expect(c).toContain("Ufficio federale di statistica (BFS)");
    expect(c).toContain("Banca Centrale Europea");
  });

  it("tiene le fonti storiche e l'aggregatore in coda", () => {
    for (const f of ["Commissione Europea (Weekly Oil Bulletin)", "EIA", "MIMIT", "ISTAT", "IMF PortWatch"]) {
      expect(c).toContain(f);
    }
    expect(c.endsWith("e Alpha Vantage. https://mercuriale.vercel.app (consultato il 17 dicembre 2026).")).toBe(true);
  });

  it("usa la data di consultazione ricevuta e non ne inventa una", () => {
    expect(buildCitation("1 gennaio 2027")).toContain("(consultato il 1 gennaio 2027)");
    expect(c).not.toContain("2027");
  });

  it("elenca ogni fonte una sola volta", () => {
    expect(new Set(CITED_SOURCES).size).toBe(CITED_SOURCES.length);
  });
});
