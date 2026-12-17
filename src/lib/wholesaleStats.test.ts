import { describe, expect, it } from "vitest";
import {
  addDays,
  buildChartSeries,
  buildMonthlyTable,
  changePct,
  normalizePoints,
  sameDayLastYear,
  summarizeMarket,
  type WholesalePoint,
} from "./wholesaleStats";

/** Serie giornaliera continua da `from` per `n` giorni, valore = f(indice). */
function series(from: string, n: number, f: (i: number) => number): WholesalePoint[] {
  return Array.from({ length: n }, (_, i) => ({ day: addDays(from, i), value: f(i) }));
}

describe("addDays / sameDayLastYear", () => {
  it("somma giorni attraversando mesi e anni, anche all'indietro", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
  });

  it("lo stesso giorno dell'anno prima; il 29 febbraio diventa il 28", () => {
    expect(sameDayLastYear("2026-12-17")).toBe("2025-12-17");
    expect(sameDayLastYear("2024-02-29")).toBe("2023-02-28");
  });
});

describe("normalizePoints", () => {
  it("ordina, toglie i doppioni (vale l'ultimo) e scarta i valori non finiti", () => {
    const out = normalizePoints([
      { day: "2026-01-02", value: 2 },
      { day: "2026-01-01", value: 1 },
      { day: "2026-01-02", value: 3 },
      { day: "2026-01-03", value: Number.NaN },
    ]);
    expect(out).toEqual([
      { day: "2026-01-01", value: 1 },
      { day: "2026-01-02", value: 3 },
    ]);
  });
});

describe("changePct", () => {
  it("calcola la variazione percentuale", () => {
    expect(changePct(110, 100)).toBeCloseTo(10);
    expect(changePct(90, 100)).toBeCloseTo(-10);
  });

  it("con base zero, negativa o non finita è null", () => {
    expect(changePct(10, 0)).toBeNull();
    expect(changePct(10, -5)).toBeNull();
    expect(changePct(10, Number.NaN)).toBeNull();
  });
});

describe("summarizeMarket", () => {
  it("con lo storico vuoto restituisce tutto null, senza errori", () => {
    const s = summarizeMarket([]);
    expect(s.latest).toBeNull();
    expect(s.mean30).toBeNull();
    expect(s.change30Pct).toBeNull();
    expect(s.changeYearPct).toBeNull();
    expect(s.min365).toBeNull();
    expect(s.max365).toBeNull();
    expect(s.meanCurrentYear).toBeNull();
    expect(s.meanPreviousYear).toBeNull();
  });

  it("ultimo valore con la sua data, anche se i punti arrivano in disordine", () => {
    const s = summarizeMarket([
      { day: "2026-12-17", value: 219.51 },
      { day: "2026-12-16", value: 200 },
    ]);
    expect(s.latest).toEqual({ day: "2026-12-17", value: 219.51 });
  });

  it("media degli ultimi 30 giorni sui giorni presenti, contandoli", () => {
    // 2026-11-18 → 2026-12-17 sono 30 giorni, valori 1..30 dentro la finestra.
    const pts = series("2026-10-01", 78, (i) => i + 1);
    const s = summarizeMarket(pts);
    expect(s.latest?.day).toBe("2026-12-17");
    expect(s.mean30?.days).toBe(30);
    // gli ultimi 30 valori sono 49..78: media 63,5
    expect(s.mean30?.value).toBeCloseTo(63.5);
  });

  it("con buchi la media di 30 giorni conta solo i giorni effettivi", () => {
    const s = summarizeMarket([
      { day: "2026-12-01", value: 100 },
      { day: "2026-12-10", value: 200 },
      { day: "2026-12-17", value: 300 },
    ]);
    expect(s.mean30).toEqual({ value: 200, days: 3 });
  });

  it("variazione a 30 giorni sul giorno esatto", () => {
    const pts = series("2026-11-01", 47, () => 100);
    pts[pts.length - 1] = { day: "2026-12-17", value: 120 };
    const s = summarizeMarket(pts);
    expect(s.change30Pct).toBeCloseTo(20);
    expect(s.change30From).toBe("2026-11-17");
  });

  it("variazione a 30 giorni: se il giorno manca prende il primo successivo", () => {
    const s = summarizeMarket([
      { day: "2026-11-19", value: 100 }, // il 17 e il 18 mancano
      { day: "2026-12-17", value: 150 },
    ]);
    expect(s.change30Pct).toBeCloseTo(50);
    expect(s.change30From).toBe("2026-11-19");
  });

  it("variazione a 30 giorni: oltre la tolleranza di 7 giorni non c'è confronto", () => {
    const s = summarizeMarket([
      { day: "2026-11-30", value: 100 }, // 13 giorni dopo il 17/11
      { day: "2026-12-17", value: 150 },
    ]);
    expect(s.change30Pct).toBeNull();
    expect(s.change30From).toBeNull();
  });

  it("con un solo punto non ci sono variazioni né errori", () => {
    const s = summarizeMarket([{ day: "2026-12-17", value: 72.08 }]);
    expect(s.latest?.value).toBe(72.08);
    expect(s.change30Pct).toBeNull();
    expect(s.changeYearPct).toBeNull();
    expect(s.mean30).toEqual({ value: 72.08, days: 1 });
  });

  it("variazione sull'anno prima, con il giorno di confronto", () => {
    const pts = series("2025-12-01", 382, (i) => 100 + i);
    const s = summarizeMarket(pts);
    // ultimo: 2026-12-17 (indice 381 → 481); un anno prima: 2025-12-17 (indice 16 → 116)
    expect(s.changeYearFrom).toBe("2025-12-17");
    expect(s.changeYearPct).toBeCloseTo(((481 - 116) / 116) * 100);
  });

  it("IGI senza anno prima (storico dal 20 luglio 2023): la variazione annua è null", () => {
    const pts = series("2026-06-01", 200, () => 80);
    const s = summarizeMarket(pts);
    expect(s.changeYearPct).toBeNull();
    expect(s.changeYearFrom).toBeNull();
    // ma le altre misure ci sono
    expect(s.mean30).not.toBeNull();
    expect(s.min365?.value).toBe(80);
  });

  it("IGI che inizia pochi giorni dopo la data dell'anno prima: accetta il primo giorno entro 7", () => {
    const s = summarizeMarket([
      { day: "2025-12-20", value: 50 },
      { day: "2026-12-17", value: 100 },
    ]);
    expect(s.changeYearPct).toBeCloseTo(100);
  });

  it("minimo e massimo degli ultimi 365 giorni, con la data; ignora ciò che è più vecchio", () => {
    const pts: WholesalePoint[] = [
      { day: "2025-01-10", value: 1 }, // fuori finestra: non conta come minimo
      { day: "2026-03-01", value: 40 },
      { day: "2026-06-15", value: 300 },
      { day: "2026-12-17", value: 120 },
    ];
    const s = summarizeMarket(pts);
    expect(s.min365).toEqual({ day: "2026-03-01", value: 40 });
    expect(s.max365).toEqual({ day: "2026-06-15", value: 300 });
  });

  it("a parità di valore vince il primo giorno", () => {
    const s = summarizeMarket([
      { day: "2026-05-01", value: 10 },
      { day: "2026-05-02", value: 10 },
      { day: "2026-12-17", value: 50 },
    ]);
    expect(s.min365?.day).toBe("2026-05-01");
  });

  it("media dell'anno in corso (parziale) e dell'anno scorso, con giorni presenti e attesi", () => {
    const pts = [
      ...series("2025-01-01", 365, () => 100),
      ...series("2026-01-01", 351, () => 200), // fino al 17 dicembre
    ];
    const s = summarizeMarket(pts);
    expect(s.latest?.day).toBe("2026-12-17");
    expect(s.meanCurrentYear).toEqual({ year: 2026, value: 200, days: 351, expectedDays: 365 });
    expect(s.meanPreviousYear).toEqual({ year: 2025, value: 100, days: 365, expectedDays: 365 });
  });

  it("anno scorso senza dati (IGI appena nato): meanPreviousYear è null", () => {
    const s = summarizeMarket(series("2026-03-01", 30, () => 70));
    expect(s.meanCurrentYear?.year).toBe(2026);
    expect(s.meanPreviousYear).toBeNull();
  });

  it("anno scorso parziale: dichiara i giorni mancanti", () => {
    const pts = [...series("2025-07-20", 165, () => 90), ...series("2026-01-01", 10, () => 95)];
    const s = summarizeMarket(pts);
    expect(s.meanPreviousYear?.days).toBe(165);
    expect(s.meanPreviousYear!.days).toBeLessThan(s.meanPreviousYear!.expectedDays);
  });

  it("base zero nel confronto: la variazione è null, non Infinity", () => {
    const s = summarizeMarket([
      { day: "2026-11-17", value: 0 },
      { day: "2026-12-17", value: 10 },
    ]);
    expect(s.change30Pct).toBeNull();
    expect(s.change30From).toBeNull();
  });
});

describe("buildChartSeries", () => {
  it("restituisce punti {date, value} in ordine", () => {
    const out = buildChartSeries([
      { day: "2026-01-02", value: 2 },
      { day: "2026-01-01", value: 1 },
    ]);
    expect(out).toEqual([
      { date: "2026-01-01", value: 1 },
      { date: "2026-01-02", value: 2 },
    ]);
  });

  it("la finestra è di giorni di calendario che finiscono all'ultimo dato", () => {
    const out = buildChartSeries(series("2026-01-01", 100, (i) => i), 10);
    expect(out).toHaveLength(10);
    expect(out[0].date).toBe(addDays(out.at(-1)!.date, -9));
  });

  it("un buco non allunga la finestra", () => {
    const out = buildChartSeries(
      [
        { day: "2026-12-01", value: 1 },
        { day: "2026-12-17", value: 2 },
      ],
      5
    );
    expect(out).toEqual([{ date: "2026-12-17", value: 2 }]);
  });

  it("serie vuota → array vuoto", () => {
    expect(buildChartSeries([])).toEqual([]);
    expect(buildChartSeries([], 400)).toEqual([]);
  });
});

describe("buildMonthlyTable", () => {
  it("12 mesi, il più recente per primo, con giorni presenti e attesi", () => {
    const pun = series("2025-12-01", 382, () => 100); // fino al 17/12/2026
    const rows = buildMonthlyTable(pun, [], 12);
    expect(rows).toHaveLength(12);
    expect(rows[0].month).toBe("2026-12");
    expect(rows[0].pun).toEqual({ value: 100, days: 17, expectedDays: 31 });
    expect(rows[1].month).toBe("2026-11");
    expect(rows[1].pun).toEqual({ value: 100, days: 30, expectedDays: 30 });
    expect(rows[11].month).toBe("2026-01");
  });

  it("attraversa il cambio d'anno", () => {
    const rows = buildMonthlyTable(series("2026-01-01", 20, () => 1), [], 3);
    expect(rows.map((r) => r.month)).toEqual(["2026-01", "2025-12", "2025-11"]);
    expect(rows[1].pun).toBeNull();
  });

  it("l'IGI manca nei mesi prima del 2023-07: cella null, non zero", () => {
    const igi = series("2023-07-20", 12, () => 30);
    const rows = buildMonthlyTable([], igi, 3);
    expect(rows.map((r) => r.month)).toEqual(["2023-07", "2023-06", "2023-05"]);
    expect(rows[0].igi).toEqual({ value: 30, days: 12, expectedDays: 31 });
    expect(rows[1].igi).toBeNull();
  });

  it("febbraio bisestile ha 29 giorni attesi", () => {
    const rows = buildMonthlyTable(series("2024-02-01", 29, () => 5), [], 1);
    expect(rows[0].pun).toEqual({ value: 5, days: 29, expectedDays: 29 });
  });

  it("senza nessun dato non c'è nessuna riga", () => {
    expect(buildMonthlyTable([], [])).toEqual([]);
  });
});
