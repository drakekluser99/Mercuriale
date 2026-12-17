import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cronIgiMonths, fetchGmeIgi, parseGmeIgi } from "./gmeIgi";
import { cronPunRange, expectedHours, fetchGmePun, parseGmePun } from "./gmePun";
import { parseGmeSession, ymdToIso } from "./gmeSession";

// Risposte VERE del GME (17/12/2026): il PUN orario di 15 e 16 dicembre
// 2026 e l'IGI giornaliero di novembre 2026.
const read = (name: string) => JSON.parse(readFileSync(join(__dirname, "fixtures", name), "utf8"));
const PUN = () => read("gme-pun-2026-12-15_16.json") as { df: number; h: number; p: number; qh: number }[];
const IGI = () => read("gme-igi-2026-11.json");

afterEach(() => vi.unstubAllGlobals());

const hours = (df: number, n: number, p = 100) => Array.from({ length: n }, (_, i) => ({ df, h: i + 1, p, qh: (i + 1) * 4 }));

describe("parseGmePun — risposta vera", () => {
  it("una media per giorno, semplice sulle 24 ore e a 2 decimali", () => {
    const { points, skipped } = parseGmePun(PUN());
    expect(skipped).toEqual([]);
    expect(points.map((p) => [p.date, p.price, p.hours])).toEqual([
      ["2026-12-15", 228.82, 24],
      ["2026-12-16", 238.83, 24],
    ]);
  });

  it("la data è quella italiana senza ora: mezzanotte UTC dello stesso giorno", () => {
    const { points } = parseGmePun(PUN());
    expect(points[0].recordedAt.toISOString()).toBe("2026-12-15T00:00:00.000Z");
  });

  it("l'ordine delle righe non conta", () => {
    const a = parseGmePun(PUN());
    const b = parseGmePun(PUN().reverse());
    expect(b).toEqual(a);
  });
});

describe("parseGmePun — giorni incompleti e cambio d'ora", () => {
  it("un giorno con meno di 24 ore è scartato e riportato, l'altro si salva", () => {
    const rows = [...hours(20261215, 24, 100), ...hours(20261216, 23, 100)];
    const { points, skipped } = parseGmePun(rows);
    expect(points.map((p) => p.date)).toEqual(["2026-12-15"]);
    expect(skipped).toEqual([{ date: "2026-12-16", hours: 23, expected: 24 }]);
  });

  it("le ore attese sono 23 e 25 nei cambi d'ora, 24 altrove", () => {
    expect(expectedHours("2026-03-29")).toBe(23);
    expect(expectedHours("2026-10-25")).toBe(25);
    expect(expectedHours("2025-03-30")).toBe(23);
    expect(expectedHours("2025-10-26")).toBe(25);
    expect(expectedHours("2026-03-28")).toBe(24);
    expect(expectedHours("2026-12-15")).toBe(24);
  });

  it("29/3/2026 con 23 ore è completo; con 22 è scartato", () => {
    expect(parseGmePun(hours(20260329, 23, 80)).points).toHaveLength(1);
    const r = parseGmePun(hours(20260329, 22, 80));
    expect(r.points).toEqual([]);
    expect(r.skipped).toEqual([{ date: "2026-03-29", hours: 22, expected: 23 }]);
  });

  it("25/10/2026 con 25 ore è completo e fa la media su 25", () => {
    const rows = hours(20261025, 25, 50);
    rows[24].p = 100; // 24 ore a 50 + 1 a 100 → 52
    const { points } = parseGmePun(rows);
    expect(points[0]).toMatchObject({ date: "2026-10-25", price: 52, hours: 25 });
  });

  it("un'ora oltre il numero di ore del giorno è un errore, non un giorno scartato", () => {
    expect(() => parseGmePun(hours(20261215, 25))).toThrow(/ha l'ora 25 ma il giorno ha 24 ore/);
  });

  it("risposta vuota: nessun punto, nessun errore (lo decide chi chiama)", () => {
    expect(parseGmePun([])).toEqual({ points: [], skipped: [] });
  });
});

describe("parseGmePun — errori", () => {
  it("non un array", () => {
    expect(() => parseGmePun({ Message: "Authorization has been denied for this request." })).toThrow(/non è un array JSON/);
  });
  it("campo mancante", () => {
    expect(() => parseGmePun([{ df: 20261215, h: 1 }])).toThrow(/senza il campo "p"/);
  });
  it("ora ripetuta", () => {
    expect(() => parseGmePun([...hours(20261215, 24), { df: 20261215, h: 3, p: 1, qh: 12 }])).toThrow(/ora 3 ripetuta/);
  });
  it("prezzo non numerico o implausibile", () => {
    expect(() => parseGmePun([{ df: 20261215, h: 1, p: "215,0", qh: 4 }])).toThrow(/prezzo non plausibile/);
    expect(() => parseGmePun([{ df: 20261215, h: 1, p: 215000, qh: 4 }])).toThrow(/prezzo non plausibile/);
  });
  it("data inesistente", () => {
    expect(() => parseGmePun([{ df: 20261340, h: 1, p: 1, qh: 4 }])).toThrow(/non esiste nel calendario/);
    expect(() => ymdToIso("x", "20261215")).toThrow(/data non valida/);
  });
});

describe("parseGmeIgi — risposta vera", () => {
  it("30 giorni di novembre 2026, primo e ultimo valore come la fonte", () => {
    const pts = parseGmeIgi(IGI(), { year: 2026, month: 11 });
    expect(pts).toHaveLength(30);
    expect(pts[0]).toMatchObject({ date: "2026-11-01", price: 108.55 });
    expect(pts[0].recordedAt.toISOString()).toBe("2026-11-01T00:00:00.000Z");
    expect(pts[29]).toMatchObject({ date: "2026-11-30", price: 89.19 });
  });
  it("mese vuoto: nessun punto", () => {
    expect(parseGmeIgi([], { year: 2023, month: 3 })).toEqual([]);
  });
  it("data fuori dal mese chiesto: errore", () => {
    expect(() => parseGmeIgi(IGI(), { year: 2026, month: 10 })).toThrow(/fuori dal mese chiesto/);
  });
  it("non un array, campo mancante, valore implausibile, giorno ripetuto", () => {
    const m = { year: 2026, month: 11 };
    expect(() => parseGmeIgi({ Message: "x" }, m)).toThrow(/non è un array JSON/);
    expect(() => parseGmeIgi([{ data: 20261101 }], m)).toThrow(/senza il campo "igi"/);
    expect(() => parseGmeIgi([{ data: 20261101, igi: "108,55" }], m)).toThrow(/valore non plausibile/);
    expect(() => parseGmeIgi([{ data: 20261101, igi: 0 }], m)).toThrow(/valore non plausibile/);
    expect(() => parseGmeIgi([{ data: 20261101, igi: 1 }, { data: 20261101, igi: 2 }], m)).toThrow(/ripetuto/);
  });
});

describe("parseGmeSession", () => {
  const html = '<form><input name="__RequestVerificationToken" type="hidden" value="TOK123" /></form>';
  it("token dall'HTML e cookie dai Set-Cookie (l'ultimo valore vince, attributi tolti)", () => {
    const s = parseGmeSession(html, [
      "dnn_IsMobile=False; path=/; HttpOnly",
      ".ASPXANONYMOUS=abc; expires=Wed, 24-Feb-2027 21:03:36 GMT; path=/; HttpOnly",
      "dnn_IsMobile=True; path=/; HttpOnly",
    ]);
    expect(s).toEqual({ token: "TOK123", cookie: "dnn_IsMobile=True; .ASPXANONYMOUS=abc" });
  });
  it("token assente: errore chiaro", () => {
    expect(() => parseGmeSession("<html></html>", ["a=b"])).toThrow(/non c'è il __RequestVerificationToken/);
  });
  it("nessun cookie: errore chiaro", () => {
    expect(() => parseGmeSession(html, [])).toThrow(/nessun cookie di sessione/);
  });
});

// ---- fetch finto ------------------------------------------------------------

function pageResponse(): Response {
  const h = new Headers();
  h.append("set-cookie", "sess=S1; path=/; HttpOnly");
  return new Response('<input name="__RequestVerificationToken" type="hidden" value="TOK" />', { status: 200, headers: h });
}

describe("fetchGmePun / fetchGmeIgi (fetch finto)", () => {
  it("PUN: sessione fresca, cookie e header giusti nella chiamata JSON, parametri in AAAAMMGG", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.includes("/it-it/Home/") ? pageResponse() : new Response(JSON.stringify(PUN()), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);
    const r = await fetchGmePun(new Date("2026-12-15T00:00:00Z"), new Date("2026-12-16T00:00:00Z"));
    expect(r.points).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toContain("DataInizio=20261215&DataFine=20261216&Granularita=h&Mercato=MGP&Zona=PUN&Tipologia=PUN");
    expect(init.headers).toMatchObject({ Cookie: "sess=S1", RequestVerificationToken: "TOK", ModuleId: "530", TabId: "48", userid: "-1" });
  });

  it("IGI: un mese per chiamata con ModuleId 13351 / TabId 2254, una sola sessione", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.includes("/it-it/Home/") ? pageResponse() : new Response(JSON.stringify(IGI()), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);
    const pts = await fetchGmeIgi([{ year: 2026, month: 11 }]);
    expect(pts).toHaveLength(30);
    const [url, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toContain("Anno=2026&Mese=11&Dettaglio=G");
    expect(init.headers).toMatchObject({ ModuleId: "13351", TabId: "2254" });
  });

  it("PUN: risposta vuota = errore che lo dice", async () => {
    vi.stubGlobal("fetch", async (url: string) => (url.includes("/it-it/Home/") ? pageResponse() : new Response("[]", { status: 200 })));
    await expect(fetchGmePun(new Date("2026-12-15T00:00:00Z"), new Date("2026-12-16T00:00:00Z"))).rejects.toThrow(/nessun dato per 20261215–20261216/);
  });

  it("HTTP 401 della chiamata JSON: errore con stato e corpo", async () => {
    vi.stubGlobal("fetch", async (url: string) =>
      url.includes("/it-it/Home/") ? pageResponse() : new Response('{"Message":"Authorization has been denied for this request."}', { status: 401 })
    );
    await expect(fetchGmePun(new Date("2026-12-15T00:00:00Z"), new Date("2026-12-15T00:00:00Z"))).rejects.toThrow(/prezzi PUN: HTTP 401 — .*Authorization/);
  });

  it("corpo non JSON: errore con l'inizio del corpo", async () => {
    vi.stubGlobal("fetch", async (url: string) => (url.includes("/it-it/Home/") ? pageResponse() : new Response("<html>manutenzione</html>", { status: 200 })));
    await expect(fetchGmeIgi([{ year: 2026, month: 11 }])).rejects.toThrow(/indice IGI: la risposta non è JSON — inizia con: "<html>manutenzione/);
  });

  it("pagina senza token: errore, nessuna chiamata JSON", async () => {
    const fetchMock = vi.fn(async () => new Response("<html></html>", { status: 200, headers: { "set-cookie": "a=b" } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchGmeIgi([{ year: 2026, month: 11 }])).rejects.toThrow(/__RequestVerificationToken/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("pagina con HTTP 503: errore con lo stato", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
    await expect(fetchGmeIgi([{ year: 2026, month: 11 }])).rejects.toThrow(/pagina del PUN: HTTP 503/);
  });

  it("timeout: messaggio in italiano con i secondi", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    });
    await expect(fetchGmePun(new Date("2026-12-15T00:00:00Z"), new Date("2026-12-16T00:00:00Z"), 25_000)).rejects.toThrow(
      "GME pagina del PUN: nessuna risposta entro 25 secondi"
    );
  });

  it("intervallo al contrario: errore prima di ogni richiesta", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchGmePun(new Date("2026-12-16T00:00:00Z"), new Date("2026-12-15T00:00:00Z"))).rejects.toThrow(/intervallo al contrario/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("intervalli del cron", () => {
  it("PUN: da 7 giorni fa a domani", () => {
    const { from, to } = cronPunRange(new Date("2026-12-17T18:00:00Z"));
    expect(from.toISOString()).toBe("2026-12-10T00:00:00.000Z");
    expect(to.toISOString()).toBe("2026-12-18T00:00:00.000Z");
  });
  it("IGI: mese precedente e corrente, anche a cavallo d'anno", () => {
    expect(cronIgiMonths(new Date("2026-12-17T17:00:00Z"))).toEqual([{ year: 2026, month: 11 }, { year: 2026, month: 12 }]);
    expect(cronIgiMonths(new Date("2027-01-02T17:00:00Z"))).toEqual([{ year: 2026, month: 12 }, { year: 2027, month: 1 }]);
  });
});
