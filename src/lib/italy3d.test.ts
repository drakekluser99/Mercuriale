import { describe, expect, it } from "vitest";
import {
  centsLabel,
  heightFraction,
  placeLabels,
  priceScale,
  project,
  rankLabel,
  scaleColor,
  searchPlaces,
  type Place,
} from "./italy3d";
import { ABOVE_HEX, BELOW_HEX, NO_DATA_FILL } from "./divergingColor";
import { contiene, puntoInterno } from "./puntoInterno.mjs";

const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;

describe("project", () => {
  it("nord in alto, est a destra, Italia alta circa 100 unità", () => {
    const [xAosta, yAosta] = project(7.3, 45.7);
    const [xLecce, yLecce] = project(18.2, 40.35);
    expect(xAosta).toBeLessThan(xLecce);
    expect(yAosta).toBeGreaterThan(yLecce);
    const height = project(12, 47.1)[1] - project(12, 35.5)[1];
    expect(height).toBeGreaterThan(90);
    expect(height).toBeLessThan(110);
  });
});

describe("priceScale", () => {
  it("senza taglio usa gli estremi veri", () => {
    expect(priceScale([1.9, 1.7, 1.8], 1.8, 0)).toEqual({ lo: 1.7, hi: 1.9, avg: 1.8, clipsLow: false, clipsHigh: false });
  });
  it("col taglio un caso isolato non schiaccia gli altri, e la scala lo dichiara", () => {
    const values = [1.43, ...Array.from({ length: 98 }, (_, i) => 1.8 + i / 1000), 2.76];
    const s = priceScale(values, 1.85)!;
    expect(s.lo).toBeGreaterThan(1.79);
    expect(s.hi).toBeLessThan(1.9);
    expect([s.clipsLow, s.clipsHigh]).toEqual([true, true]);
    expect(heightFraction(1.43, s)).toBe(0);
    expect(heightFraction(2.76, s)).toBe(1);
  });
  it("la media resta dentro la scala", () => {
    expect(priceScale([1.9, 2], 1.8)!.lo).toBe(1.8);
  });
  it("nessun valore, nessuna scala", () => {
    expect(priceScale([], 1.8)).toBeNull();
    expect(scaleColor(1.8, null)).toBe(NO_DATA_FILL);
  });
  it("sotto la media verde, sopra corallo", () => {
    const s = priceScale([1.7, 1.9], 1.8)!;
    expect(scaleColor(1.7, s)).toBe(rgb(BELOW_HEX));
    expect(scaleColor(1.9, s)).toBe(rgb(ABOVE_HEX));
  });
});

describe("centsLabel", () => {
  it("segno, virgola e niente -0", () => {
    expect(centsLabel(1.832, 1.8)).toBe("+3,2 cent");
    expect(centsLabel(1.79, 1.8)).toBe("−1 cent");
    expect(centsLabel(1.80001, 1.8)).toBe("0 cent");
  });
});

describe("rankLabel", () => {
  it("conta dal capo più vicino", () => {
    expect(rankLabel(1, 107)).toBe("la provincia più cara d'Italia");
    expect(rankLabel(33, 107)).toBe("33ª provincia più cara su 107");
    expect(rankLabel(105, 107)).toBe("3ª provincia più economica su 107");
    expect(rankLabel(107, 107)).toBe("la provincia più economica d'Italia");
  });
});

describe("placeLabels", () => {
  const view = { width: 200, height: 100 };
  const box = (id: string, x: number, y = 50) => ({ id, x, y, width: 40, height: 12 });
  it("chi viene prima vince, chi si sovrappone o esce salta", () => {
    expect([...placeLabels([box("a", 100), box("b", 110), box("c", 160), box("d", 5)], view)]).toEqual(["a", "c"]);
  });
  it("sotto i pulsanti non ci va nessuna", () => {
    expect([...placeLabels([box("a", 100), box("c", 160)], view, [{ l: 150, r: 200, t: 0, b: 100 }])]).toEqual(["a"]);
  });
});

describe("searchPlaces", () => {
  const p = (kind: Place["kind"], name: string, provinceCode = "XX"): Place => ({ kind, name, provinceCode, code: name });
  const places = [
    p("comune", "Forlimpopoli"),
    p("comune", "Forlì"),
    p("province", "Forlì-Cesena"),
    p("comune", "Milano"),
    p("province", "Milano"),
    p("comune", "Trezzano Milano"),
  ];
  it("ignora accenti e maiuscole, prima il nome identico", () => {
    expect(searchPlaces(places, "forli").map((r) => r.name)).toEqual(["Forlì", "Forlì-Cesena", "Forlimpopoli"]);
  });
  it("la provincia prima del suo comune, poi le parole interne", () => {
    expect(searchPlaces(places, "MILANO").map((r) => `${r.kind} ${r.name}`)).toEqual([
      "province Milano", "comune Milano", "comune Trezzano Milano",
    ]);
  });
  it("una lettera sola non cerca", () => {
    expect(searchPlaces(places, "m")).toEqual([]);
  });
});

describe("puntoInterno", () => {
  it("sta dentro anche a un ferro di cavallo", () => {
    const u = {
      type: "Polygon" as const,
      coordinates: [[[0, 0], [10, 0], [10, 10], [7, 10], [7, 2], [3, 2], [3, 10], [0, 10], [0, 0]]],
    };
    expect(contiene(u, [5, 5])).toBe(false);
    expect(contiene(u, puntoInterno(u))).toBe(true);
  });
});
