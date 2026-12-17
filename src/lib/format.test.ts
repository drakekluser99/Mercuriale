import { describe, expect, it } from "vitest";
import {
  currencySymbol,
  formatBillionsEur,
  formatTonnes,
  formatUpToFourDecimals,
  formatCommodityPrice,
  formatDate,
  formatDateTime,
  formatDecimal,
  formatIsoDay,
  formatFuelPrice,
  formatPercent,
  formatMwhPrice,
  formatIsoDayShort,
  fuelUnitFromCurrency,
  shortUnit,
} from "./format";

// Questi test controllano solo la FORMATTAZIONE (separatori it-IT, numero
// di decimali, segno) — non il calcolo dei valori, che è testato altrove
// (freshness/compute.test.ts, europeFuelStats.test.ts, italianFuelStats.test.ts).

describe("formatCommodityPrice", () => {
  it("usa 2 decimali e il punto come separatore delle migliaia", () => {
    // Stesso esempio del commento nel file sorgente: 13542.8209 -> "13.542,82"
    expect(formatCommodityPrice(13542.8209)).toBe("13.542,82");
  });

  it("arrotonda a 2 decimali anche con meno cifre in input", () => {
    expect(formatCommodityPrice(1.5)).toBe("1,50");
  });
});

describe("formatFuelPrice", () => {
  it("usa 3 decimali (i millesimi contano al distributore)", () => {
    expect(formatFuelPrice(1.899)).toBe("1,899");
  });

  it("riempie con zeri fino a 3 decimali", () => {
    expect(formatFuelPrice(2)).toBe("2,000");
  });
});

describe("formatPercent", () => {
  it("aggiunge il segno + per i valori positivi", () => {
    expect(formatPercent(6.2)).toBe("+6,2%");
  });

  it("usa il minus tipografico U+2212 per i valori negativi", () => {
    expect(formatPercent(-1.4)).toBe("−1,4%");
  });

  it("non mette nessun segno per lo zero", () => {
    expect(formatPercent(0)).toBe("0,0%");
  });

  it("rispetta il numero di decimali passato", () => {
    expect(formatPercent(3.14159, 2)).toBe("+3,14%");
  });
});

describe("shortUnit", () => {
  it("abbrevia un'unità nota, case-insensitive", () => {
    expect(shortUnit("dollars per barrel")).toBe("$/barile");
    expect(shortUnit("Dollars Per Barrel")).toBe("$/barile");
  });

  it("ritorna la stringa originale per un'unità non mappata (niente perso in silenzio)", () => {
    expect(shortUnit("unità mai vista prima")).toBe("unità mai vista prima");
  });
});

describe("fuelUnitFromCurrency", () => {
  it("mappa EUR e USD al simbolo + /L", () => {
    expect(fuelUnitFromCurrency("EUR")).toBe("€/L");
    expect(fuelUnitFromCurrency("USD")).toBe("$/L");
  });

  it("ripiega sul codice valuta stesso per valute non previste", () => {
    expect(fuelUnitFromCurrency("GBP")).toBe("GBP/L");
  });
});

describe("currencySymbol", () => {
  it("mappa EUR e USD al simbolo", () => {
    expect(currencySymbol("EUR")).toBe("€");
    expect(currencySymbol("USD")).toBe("$");
  });

  it("ripiega sul codice valuta per valute non previste", () => {
    expect(currencySymbol("GBP")).toBe("GBP");
  });
});

describe("formatBillionsEur", () => {
  it("converte in miliardi con 1 decimale", () => {
    expect(formatBillionsEur(26_700_000_000)).toBe("26,7 miliardi di €");
  });
});

describe("formatTonnes", () => {
  it("milioni con un decimale", () => {
    expect(formatTonnes(3_352_114)).toBe("3,4 milioni di t");
  });
  it("migliaia senza decimali", () => {
    expect(formatTonnes(52_310)).toBe("52 mila t");
  });
  it("sotto il migliaio in tonnellate", () => {
    expect(formatTonnes(850)).toBe("850 t");
    expect(formatTonnes(0)).toBe("0 t");
  });
  it("niente \"1.000 mila t\" sul confine", () => {
    expect(formatTonnes(999_600)).toBe("1,0 milioni di t");
    expect(formatTonnes(999.7)).toBe("1 mila t");
  });
});

describe("formatDate", () => {
  it("formatta in gg/mm/aaaa", () => {
    // new Date(anno, mese0-indexed, giorno) costruisce in ora locale: sia la
    // costruzione sia Intl.DateTimeFormat (senza timeZone esplicito) usano
    // lo stesso fuso della macchina che esegue il test, quindi il risultato
    // non dipende da QUALE fuso orario sia — resta "03/09/2026" ovunque.
    expect(formatDate(new Date(2026, 8, 3))).toBe("03/09/2026");
  });
});

describe("formatDateTime", () => {
  it("formatta in gg/mm/aaaa, hh:mm", () => {
    expect(formatDateTime(new Date(2026, 8, 4, 14, 32))).toBe("04/09/2026, 14:32");
  });
});

describe("formatDecimal / formatIsoDay", () => {
  it("un decimale con la virgola", () => {
    expect(formatDecimal(22 / 7)).toBe("3,1");
    expect(formatDecimal(1234.56)).toBe("1.234,6");
  });
  it("giorno ISO in formato italiano, senza fuso orario", () => {
    expect(formatIsoDay("2026-09-20")).toBe("20/09/2026");
  });
});

describe("formatUpToFourDecimals", () => {
  it("distingue correzioni di carburante che a 3 decimali sembrano identiche", () => {
    // Il caso del bug: 1.9588 -> 1.9592 mostrava "1,959 → 1,959".
    expect(formatUpToFourDecimals(1.9588, 3)).toBe("1,9588");
    expect(formatUpToFourDecimals(1.9592, 3)).not.toBe(formatUpToFourDecimals(1.9588, 3));
  });

  it("i carburanti con meno decimali restano a 3", () => {
    expect(formatUpToFourDecimals(1.9, 3)).toBe("1,900");
    expect(formatUpToFourDecimals(1.959, 3)).toBe("1,959");
  });

  it("gli indici NIC senza zeri inutili", () => {
    expect(formatUpToFourDecimals(103.6, 0)).toBe("103,6");
    expect(formatUpToFourDecimals(103.3, 0)).toBe("103,3");
    expect(formatUpToFourDecimals(103, 0)).toBe("103");
  });

  it("separatore delle migliaia e al massimo 4 decimali", () => {
    expect(formatUpToFourDecimals(13542.82091, 2)).toBe("13.542,8209");
    expect(formatUpToFourDecimals(1.5, 2)).toBe("1,50");
  });
});


describe("formatMwhPrice", () => {
  it("due decimali con la virgola italiana", () => {
    expect(formatMwhPrice(219.51)).toBe("219,51");
    expect(formatMwhPrice(72.1)).toBe("72,10");
    expect(formatMwhPrice(0)).toBe("0,00");
  });

  it("raggruppa le migliaia e mantiene il segno dei prezzi negativi", () => {
    expect(formatMwhPrice(1234.5)).toBe("1.234,50");
    expect(formatMwhPrice(-3.2)).toBe("-3,20");
  });
});

describe("formatIsoDayShort", () => {
  it("scrive il giorno con il mese abbreviato in italiano", () => {
    expect(formatIsoDayShort("2026-12-17")).toBe("17 dic 2026");
    expect(formatIsoDayShort("2023-07-05")).toBe("5 lug 2023");
  });

  it("un valore inatteso resta com'è", () => {
    expect(formatIsoDayShort("boh")).toBe("boh");
  });
});
