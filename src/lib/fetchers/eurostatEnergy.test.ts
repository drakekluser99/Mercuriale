import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertCoverage,
  buildEurostatUrl,
  cronSincePeriod,
  EU_MEMBER_GEOS,
  fetchEurostatEnergy,
  parseEurostatEnergy,
  periodOf,
  periodToDate,
  type HouseholdEnergyPoint,
} from "./eurostatEnergy";

// Risposte VERE di Eurostat (17/12/2026), ridotte ai due ultimi semestri
// (2025-S2 e 2026-S1) con tutti i Paesi e le due versioni di tasse. I test
// fissano cosa manda davvero la fonte, non cosa ci aspettiamo che mandi.
const read = (name: string) =>
  JSON.parse(readFileSync(join(__dirname, "fixtures", name), "utf8")) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ELEC = () => read("eurostat-nrg-pc-204-2026-s1.json");
const GAS = () => read("eurostat-nrg-pc-202-2026-s1.json");

// Indice piatto di una cella, calcolato qui per conto suo (le sole tre
// dimensioni con più di una categoria: tax, geo, time, in quest'ordine).
// Così i test che sporcano un valore non dipendono da numeri magici.
function cell(d: Record<string, any>, geo: string, tax: string, time: string): string { // eslint-disable-line @typescript-eslint/no-explicit-any
  const idx = (id: string, name: string) => d.dimension[id].category.index[name] as number;
  const [nGeo, nTime] = [d.size[d.id.indexOf("geo")], d.size[d.id.indexOf("time")]];
  return String((idx("tax", tax) * nGeo + idx("geo", geo)) * nTime + idx("time", time));
}

const find = (
  points: HouseholdEnergyPoint[],
  geo: string,
  taxIncluded: boolean,
  period: string
) => points.find((p) => p.geo === geo && p.taxIncluded === taxIncluded && p.period === period);

describe("parseEurostatEnergy — elettricità, risposta vera", () => {
  const points = parseEurostatEnergy(ELEC(), "electricity");

  it("legge i valori noti: Italia 0,3142 e UE27 0,2832 con tasse, 2026-S1", () => {
    expect(find(points, "IT", true, "2026-S1")?.price).toBe(0.3142);
    expect(find(points, "EU27_2020", true, "2026-S1")?.price).toBe(0.2832);
  });

  it("distingue con e senza tasse e i due semestri", () => {
    // Valori riletti a parte dall'API con query per singolo Paese.
    expect(find(points, "IT", false, "2026-S1")?.price).toBe(0.2356);
    expect(find(points, "IT", true, "2025-S2")?.price).toBe(0.2966);
    expect(find(points, "EL", true, "2026-S1")?.price).toBe(0.2401);
  });

  it("tiene i 27 Stati membri e l'aggregato UE27: 28 × 2 tasse × 2 semestri", () => {
    expect(points).toHaveLength(112);
    const geos = new Set(points.map((p) => p.geo));
    expect(geos.size).toBe(28);
    expect(geos.has("EU27_2020")).toBe(true);
    for (const g of Object.keys(EU_MEMBER_GEOS)) expect(geos.has(g)).toBe(true);
  });

  it("scarta ciò che non è UE27 (zona euro, Regno Unito, Balcani…)", () => {
    const geos = new Set(points.map((p) => p.geo));
    for (const out of ["EA", "UK", "NO", "TR", "XK", "AL"]) expect(geos.has(out)).toBe(false);
  });

  it("marca ogni punto come elettricità e non ha duplicati", () => {
    expect(points.every((p) => p.fuelType === "electricity")).toBe(true);
    const keys = points.map((p) => `${p.geo}|${p.taxIncluded}|${p.period}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("passa il controllo di copertura", () => {
    expect(() => assertCoverage(points, "electricity")).not.toThrow();
  });
});

describe("parseEurostatEnergy — gas, risposta vera", () => {
  const points = parseEurostatEnergy(GAS(), "gas");

  it("legge l'Italia: 0,1137 con tasse e 0,0778 senza, 2026-S1", () => {
    expect(find(points, "IT", true, "2026-S1")?.price).toBe(0.1137);
    expect(find(points, "IT", false, "2026-S1")?.price).toBe(0.0778);
    expect(find(points, "IT", true, "2025-S2")?.price).toBe(0.1481);
    expect(find(points, "EU27_2020", true, "2026-S1")?.price).toBe(0.1103);
  });

  it("non inventa i Paesi senza gas: Cipro e Malta non ci sono, la Finlandia non ha valori", () => {
    const geos = new Set(points.map((p) => p.geo));
    for (const g of ["CY", "MT", "FI"]) expect(geos.has(g)).toBe(false);
    expect(points).toHaveLength(96); // 24 Stati con dati + UE27 → 25 × 2 × 2, meno la Polonia, senza valori in questi due semestri
  });

  it("passa il controllo di copertura", () => {
    expect(() => assertCoverage(points, "gas")).not.toThrow();
  });
});

describe("parseEurostatEnergy — risposte malformate", () => {
  it("rifiuta un elenco di Paesi a cui manca uno Stato che deve esserci", () => {
    const d = ELEC();
    // Toglie Cipro dall'elenco: dimensione e size coerenti, ma Cipro
    // per l'elettricità deve esserci.
    delete d.dimension.geo.category.index.CY;
    d.dimension.geo.category.index = Object.fromEntries(
      Object.keys(d.dimension.geo.category.index).map((k, i) => [k, i])
    );
    d.size[d.id.indexOf("geo")] -= 1;
    d.value = {};
    expect(() => parseEurostatEnergy(d, "electricity")).toThrow(/Paesi assenti.*CY/);
  });

  it("rifiuta una fascia di consumo diversa", () => {
    const d = ELEC();
    d.dimension.nrg_cons.category.index = { "KWH1000-2499": 0 };
    expect(() => parseEurostatEnergy(d, "electricity")).toThrow(/nrg_cons.*KWH2500-4999/);
  });

  it("rifiuta un'unità diversa da kWh", () => {
    const d = GAS();
    d.dimension.unit.category.index = { GJ_GCV: 0 };
    expect(() => parseEurostatEnergy(d, "gas")).toThrow(/unit.*KWH/);
  });

  it("rifiuta il dataset sbagliato per il combustibile", () => {
    expect(() => parseEurostatEnergy(GAS(), "electricity")).toThrow(/siec/);
  });

  it("rifiuta una categoria di tasse sconosciuta", () => {
    const d = ELEC();
    d.dimension.tax.category.index = { X_TAX: 0, I_VAT: 1 };
    expect(() => parseEurostatEnergy(d, "electricity")).toThrow(/tax.*I_VAT/);
  });

  it("rifiuta un periodo che non è AAAA-SN", () => {
    const d = ELEC();
    d.dimension.time.category.index = { "2025-B2": 0, "2026-S1": 1 };
    expect(() => parseEurostatEnergy(d, "electricity")).toThrow(/periodo non/);
  });

  it("rifiuta un valore non numerico per un Paese UE e dice quale", () => {
    const d = ELEC();
    d.value[cell(d, "IT", "I_TAX", "2026-S1")] = "0,3142";
    expect(() => parseEurostatEnergy(d, "electricity")).toThrow(/IT 2026-S1.*"0,3142"/);
  });

  it("rifiuta zero, negativi e prezzi fuori scala (errore di unità)", () => {
    for (const bad of [0, -0.1, 31.42]) {
      const d = ELEC();
      d.value[cell(d, "IT", "I_TAX", "2026-S1")] = bad;
      expect(() => parseEurostatEnergy(d, "electricity")).toThrow(/non plausibile/);
    }
  });

  it("ignora uno zero di un Paese fuori perimetro (Albania nel gas vero ha 0)", () => {
    const d = GAS();
    expect(Object.keys(d.dimension.geo.category.index)).toContain("AL");
    d.value[cell(d, "AL", "I_TAX", "2026-S1")] = 0;
    expect(() => parseEurostatEnergy(d, "gas")).not.toThrow();
  });

  it("tratta null come osservazione mancante, non come errore", () => {
    const d = ELEC();
    d.value[cell(d, "IT", "I_TAX", "2026-S1")] = null;
    const points = parseEurostatEnergy(d, "electricity");
    expect(find(points, "IT", true, "2026-S1")).toBeUndefined();
    expect(points).toHaveLength(111);
  });

  it("rifiuta un indice di value fuori dalla griglia", () => {
    const d = ELEC();
    d.value["99999"] = 0.2;
    expect(() => parseEurostatEnergy(d, "electricity")).toThrow(/fuori dalla griglia/);
  });

  it("rifiuta una risposta senza nessun prezzo UE", () => {
    const d = ELEC();
    d.value = {};
    expect(() => parseEurostatEnergy(d, "electricity")).toThrow(/nessun prezzo/);
  });

  it("rifiuta ciò che non è JSON-stat 2.0, riportando l'errore della fonte", () => {
    expect(() => parseEurostatEnergy({ error: [{ status: 400, label: "Bad request" }] }, "gas")).toThrow(
      /non è un dataset JSON-stat 2\.0.*Bad request/
    );
    expect(() => parseEurostatEnergy("ciao", "gas")).toThrow(/non è un oggetto JSON/);
    expect(() => parseEurostatEnergy(null, "gas")).toThrow(/non è un oggetto JSON/);
  });

  it("rifiuta se size non corrisponde alle dimensioni", () => {
    const d = ELEC();
    d.size = [1, 1];
    expect(() => parseEurostatEnergy(d, "electricity")).toThrow(/size/);
  });
});

describe("assertCoverage", () => {
  it("fallisce se mancano Italia o UE27, con o senza tasse", () => {
    const points = parseEurostatEnergy(ELEC(), "electricity").filter(
      (p) => !(p.geo === "IT" && !p.taxIncluded)
    );
    expect(() => assertCoverage(points, "electricity")).toThrow(/IT senza tasse/);
    expect(() => assertCoverage([], "gas")).toThrow(/nessun prezzo/);
  });
});

describe("periodi", () => {
  it("S1 è il 1 gennaio, S2 il 1 luglio, a mezzanotte UTC", () => {
    expect(periodToDate("2026-S1").toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(periodToDate("2025-S2").toISOString()).toBe("2025-07-01T00:00:00.000Z");
  });

  it("rifiuta un periodo non valido", () => {
    for (const bad of ["2026-S3", "2026-01", "2026S1", "26-S1"]) {
      expect(() => periodToDate(bad)).toThrow(/periodo non valido/);
    }
  });

  it("periodOf è l'inverso di periodToDate", () => {
    expect(periodOf(periodToDate("2026-S2"))).toBe("2026-S2");
    expect(periodOf(new Date("2026-06-30T23:59:59Z"))).toBe("2026-S1");
  });

  it("il cron chiede 3 anni indietro nello stesso semestre", () => {
    expect(cronSincePeriod(new Date("2026-12-17T16:00:00Z"))).toBe("2023-S2");
    expect(cronSincePeriod(new Date("2027-02-01T16:00:00Z"))).toBe("2024-S1");
  });
});

describe("buildEurostatUrl", () => {
  it("elettricità: dataset, fascia, unità, valuta e entrambe le tasse in una richiesta", () => {
    const u = new URL(buildEurostatUrl("electricity", "2016-S1"));
    expect(u.pathname.endsWith("/data/nrg_pc_204")).toBe(true);
    expect(u.searchParams.get("nrg_cons")).toBe("KWH2500-4999");
    expect(u.searchParams.get("unit")).toBe("KWH");
    expect(u.searchParams.get("currency")).toBe("EUR");
    expect(u.searchParams.getAll("tax")).toEqual(["I_TAX", "X_TAX"]);
    expect(u.searchParams.get("sinceTimePeriod")).toBe("2016-S1");
    expect(u.searchParams.get("format")).toBe("JSON");
  });

  it("gas: dataset e fascia propri", () => {
    const u = new URL(buildEurostatUrl("gas", "2023-S2"));
    expect(u.pathname.endsWith("/data/nrg_pc_202")).toBe(true);
    expect(u.searchParams.get("nrg_cons")).toBe("GJ20-199");
  });

  it("rifiuta un periodo di partenza non valido", () => {
    expect(() => buildEurostatUrl("gas", "2016")).toThrow(/sinceTimePeriod/);
  });
});

describe("fetchEurostatEnergy", () => {
  afterEach(() => vi.unstubAllGlobals());

  const respond = (body: unknown, status = 200) =>
    new Response(typeof body === "string" ? body : JSON.stringify(body), { status });

  it("scarica entrambi i dataset e restituisce i punti di tutti e due", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      respond(String(url).includes("nrg_pc_204") ? ELEC() : GAS())
    );
    vi.stubGlobal("fetch", fetchMock);
    const points = await fetchEurostatEnergy("2025-S2");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(points).toHaveLength(112 + 96);
    expect(new Set(points.map((p) => p.fuelType))).toEqual(new Set(["electricity", "gas"]));
  });

  it("HTTP 500: errore che dice dataset e codice", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => respond("Internal error", 500)));
    await expect(fetchEurostatEnergy("2025-S2")).rejects.toThrow(/nrg_pc_20[24]: HTTP 500 — Internal error/);
  });

  it("risposta non JSON anche con HTTP 200: errore esplicito", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => respond("<html>manutenzione</html>")));
    await expect(fetchEurostatEnergy("2025-S2")).rejects.toThrow(/non è JSON.*manutenzione/);
  });

  it("se UN dataset fallisce, fallisce tutto (nessun aggiornamento a metà)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        String(url).includes("nrg_pc_204") ? respond(ELEC()) : respond("giù", 503)
      )
    );
    await expect(fetchEurostatEnergy("2025-S2")).rejects.toThrow(/nrg_pc_202: HTTP 503/);
  });

  it("passa un AbortSignal con timeout alla richiesta", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return respond(String(_url).includes("nrg_pc_204") ? ELEC() : GAS());
    });
    vi.stubGlobal("fetch", fetchMock);
    await fetchEurostatEnergy("2025-S2");
    expect(fetchMock).toHaveBeenCalled();
  });

  it("traduce il timeout in un messaggio italiano con dataset e secondi", async () => {
    const timeout = Object.assign(new Error("The operation was aborted due to timeout"), {
      name: "TimeoutError",
    });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(timeout));
    await expect(fetchEurostatEnergy("2025-S2", 5000)).rejects.toThrow(
      /nrg_pc_20[24]: nessuna risposta entro 5 secondi/
    );
  });
});
