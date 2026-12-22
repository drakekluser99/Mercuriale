import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CHOKEPOINTS,
  buildHistoryPageUrl,
  buildQueryUrl,
  fetchChokepointHistory,
  fetchChokepointTransits,
  parseDateOnly,
  parsePortwatchResponse,
} from "./portwatch";

const HORMUZ = CHOKEPOINTS[0];

// Riga finta con i campi elencati per il layer PortWatch. La forma di
// `date` ("AAAA-MM-GG") è quella ATTESA per esriFieldTypeDateOnly, non
// ancora vista su una risposta reale: il test fissa cosa accettiamo, non
// cosa manda la fonte.
function row(overrides: Record<string, unknown> = {}) {
  return {
    attributes: {
      date: "2026-09-15",
      year: 2026,
      month: 9,
      day: 15,
      portid: "chokepoint6",
      portname: "Strait of Hormuz",
      n_container: 10,
      n_tanker: 40,
      n_total: 95,
      capacity: 5123456.5,
      ObjectId: 1,
      ...overrides,
    },
  };
}

describe("parsePortwatchResponse", () => {
  it("legge una risposta valida", () => {
    const points = parsePortwatchResponse(
      { features: [row(), row({ date: "2026-09-14", day: 14, n_total: 0, capacity: null })] },
      HORMUZ
    );
    expect(points).toEqual([
      { chokepoint: "hormuz", date: "2026-09-15", transitCalls: 95, tradeVolumeEst: 5123456.5 },
      // Zero esplicito = dato vero; capacity null resta null, non 0.
      { chokepoint: "hormuz", date: "2026-09-14", transitCalls: 0, tradeVolumeEst: null },
    ]);
  });

  it("si ferma su un errore ArcGIS arrivato con HTTP 200", () => {
    expect(() =>
      parsePortwatchResponse({ error: { code: 400, message: "Invalid query" } }, HORMUZ)
    ).toThrow(/codice 400: Invalid query/);
  });

  it("si ferma su zero righe invece di salvare zero transiti", () => {
    expect(() => parsePortwatchResponse({ features: [] }, HORMUZ)).toThrow(/nessuna riga/);
  });

  it("si ferma se manca un campo, anche se il valore potrebbe essere null", () => {
    const r = row();
    delete (r.attributes as Record<string, unknown>).capacity;
    expect(() => parsePortwatchResponse({ features: [r] }, HORMUZ)).toThrow(
      /campi mancanti: capacity/
    );
  });

  it("si ferma se la riga è di un altro passaggio", () => {
    expect(() =>
      parsePortwatchResponse(
        { features: [row({ portname: "Bab el-Mandeb Strait", portid: "chokepoint4" })] },
        HORMUZ
      )
    ).toThrow(/altro passaggio/);
  });

  it("si ferma se il nome combacia ma l'id no (rinumerazione)", () => {
    expect(() =>
      parsePortwatchResponse({ features: [row({ portid: "chokepoint9" })] }, HORMUZ)
    ).toThrow(/altro passaggio/);
  });

  it("si ferma se date arriva in millisecondi, mostrando il valore", () => {
    expect(() =>
      parsePortwatchResponse({ features: [row({ date: 1789430400000 })] }, HORMUZ)
    ).toThrow(/date=1789430400000 \(tipo number\)/);
  });

  it("si ferma su n_total null o non intero", () => {
    expect(() => parsePortwatchResponse({ features: [row({ n_total: null })] }, HORMUZ)).toThrow(
      /n_total non valido/
    );
    expect(() => parsePortwatchResponse({ features: [row({ n_total: 3.5 })] }, HORMUZ)).toThrow(
      /n_total non valido/
    );
  });

  it("si ferma su un giorno ripetuto", () => {
    expect(() => parsePortwatchResponse({ features: [row(), row()] }, HORMUZ)).toThrow(
      /compare due volte/
    );
  });
});

describe("parseDateOnly", () => {
  it("accetta AAAA-MM-GG coerente con year/month/day", () => {
    expect(parseDateOnly("2026-09-15", 2026, 9, 15)).toBe("2026-09-15");
  });

  it("rifiuta se year/month/day raccontano un altro giorno", () => {
    expect(parseDateOnly("2026-09-15", 2026, 9, 14)).toBeNull();
  });

  it("rifiuta date impossibili invece di farle slittare", () => {
    expect(parseDateOnly("2026-02-31", 2026, 2, 31)).toBeNull();
  });

  it("rifiuta formati diversi", () => {
    expect(parseDateOnly("15/09/2026", 2026, 9, 15)).toBeNull();
    expect(parseDateOnly("2026-09-15T00:00:00Z", 2026, 9, 15)).toBeNull();
  });
});

describe("buildQueryUrl", () => {
  it("filtra sul nome esatto, dal più recente, senza geometria", () => {
    const url = new URL(buildQueryUrl(HORMUZ, 60));
    expect(url.searchParams.get("where")).toBe("portname = 'Strait of Hormuz'");
    expect(url.searchParams.get("orderByFields")).toBe("date DESC");
    expect(url.searchParams.get("resultRecordCount")).toBe("60");
    expect(url.searchParams.get("outFields")).toBe("*");
    expect(url.searchParams.get("outSR")).toBe("4326");
    expect(url.searchParams.get("f")).toBe("json");
  });
});

// Una riga valida per il giorno `i` dopo il 1/1/2019.
function dayRow(i: number) {
  const d = new Date(Date.UTC(2019, 0, 1 + i));
  return row({
    date: d.toISOString().slice(0, 10),
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  });
}

/**
 * Finto servizio ArcGIS con `total` righe: risponde al conteggio e alle
 * pagine leggendo resultOffset/resultRecordCount dall'URL, come quello vero.
 * `ignoreOffset` simula un servizio che restituisce sempre la prima pagina.
 */
function fakeService(total: number, opts: { declared?: number; ignoreOffset?: boolean } = {}) {
  const all = Array.from({ length: total }, (_, i) => dayRow(i));
  return vi.fn(async (input: string | URL) => {
    const url = new URL(String(input));
    if (url.searchParams.get("returnCountOnly") === "true") {
      return Response.json({ count: opts.declared ?? total });
    }
    const offset = opts.ignoreOffset ? 0 : Number(url.searchParams.get("resultOffset"));
    const size = Number(url.searchParams.get("resultRecordCount"));
    const features = all.slice(offset, offset + size);
    return Response.json({ features, exceededTransferLimit: offset + size < total });
  });
}

describe("fetchChokepointHistory", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("scorre le pagine fino alla fine e controlla il totale", async () => {
    vi.stubGlobal("fetch", fakeService(25));
    const out = await fetchChokepointHistory(HORMUZ, 10);
    expect(out.points).toHaveLength(25);
    expect(out.pages).toBe(3);
    expect(out.points[0].date).toBe("2019-01-01");
    expect(out.points.at(-1)?.date).toBe("2019-01-25");
  });

  it("finisce bene anche quando il totale è un multiplo esatto della pagina", async () => {
    vi.stubGlobal("fetch", fakeService(20));
    const out = await fetchChokepointHistory(HORMUZ, 10);
    expect(out.points).toHaveLength(20);
  });

  it("si ferma se le righe ricevute non sono quelle dichiarate", async () => {
    vi.stubGlobal("fetch", fakeService(25, { declared: 26 }));
    await expect(fetchChokepointHistory(HORMUZ, 10)).rejects.toThrow(/la fonte ne dichiara 26/);
  });

  it("si ferma se il servizio ignora l'offset (stesso giorno in due pagine)", async () => {
    vi.stubGlobal("fetch", fakeService(25, { ignoreOffset: true }));
    await expect(fetchChokepointHistory(HORMUZ, 10)).rejects.toThrow(/due pagine diverse/);
  });

  it("chiede lo storico dal giorno più vecchio, con l'offset", () => {
    const url = new URL(buildHistoryPageUrl(HORMUZ, 2000, 1000));
    expect(url.searchParams.get("orderByFields")).toBe("date ASC");
    expect(url.searchParams.get("resultOffset")).toBe("2000");
    expect(url.searchParams.get("resultRecordCount")).toBe("1000");
  });
});

// Il punto non è `AbortSignal.timeout` (lo fa Node): è che il fetch riceva un
// segnale, tenga `cache: "no-store"` e che il timeout arrivi in italiano e non
// come errore HTTP.
function erroreNominato(nome: string): Error {
  const e = new Error("The operation was aborted");
  e.name = nome;
  return e;
}

describe("timeout sulle chiamate PortWatch", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("fetchChokepointTransits: passa signal e mantiene cache no-store", async () => {
    const spia = vi.fn(async () => Response.json({ features: [] }));
    vi.stubGlobal("fetch", spia);
    await fetchChokepointTransits(HORMUZ, 5).catch(() => undefined);
    const [, init] = spia.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.cache).toBe("no-store");
  });

  it("fetchChokepointTransits: TimeoutError diventa un messaggio italiano, non HTTP", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(erroreNominato("TimeoutError")));
    const p = fetchChokepointTransits(HORMUZ, 5);
    await expect(p).rejects.toThrow("PortWatch (Strait of Hormuz): nessuna risposta entro 8 secondi");
    await expect(p).rejects.not.toThrow(/HTTP/);
  });

  it("fetchChokepointHistory: timeout sul conteggio e su ogni pagina, con cache no-store", async () => {
    const spia = fakeService(25);
    vi.stubGlobal("fetch", spia);
    await fetchChokepointHistory(HORMUZ, 10);
    expect(spia).toHaveBeenCalledTimes(4); // conteggio + 3 pagine, invariato
    for (const [, init] of spia.mock.calls as unknown as [string, RequestInit][]) {
      expect(init.signal).toBeInstanceOf(AbortSignal);
      expect(init.cache).toBe("no-store");
    }
  });

  it("fetchChokepointHistory: AbortError sul conteggio e su una pagina dà messaggi distinti", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(erroreNominato("AbortError")));
    await expect(fetchChokepointHistory(HORMUZ, 10)).rejects.toThrow(
      "PortWatch (Strait of Hormuz): conteggio: nessuna risposta entro 8 secondi",
    );

    const base = fakeService(25);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        if (new URL(String(input)).searchParams.get("returnCountOnly") === "true") {
          return base(input);
        }
        throw erroreNominato("TimeoutError");
      }),
    );
    await expect(fetchChokepointHistory(HORMUZ, 10)).rejects.toThrow(
      "PortWatch (Strait of Hormuz): pagina 1: nessuna risposta entro 8 secondi",
    );
  });
});

// Il tetto di 8 s sul `fetch` non basta: la fonte può mandare le intestazioni e
// fermarsi mentre si legge il corpo. Il messaggio deve restare quello italiano
// con la fonte giusta, altrimenti in `fetch_runs.error_text` arriva un
// AbortError nudo.
function rispostaCheSiFerma(): Response {
  return {
    ok: true,
    status: 200,
    json: async () => {
      throw erroreNominato("AbortError");
    },
  } as unknown as Response;
}

describe("corpo della risposta sotto timeout (PortWatch)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("fetchChokepointTransits: il corpo che si ferma dà un messaggio italiano", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => rispostaCheSiFerma()));
    await expect(fetchChokepointTransits(HORMUZ, 5)).rejects.toThrow(
      "PortWatch (Strait of Hormuz): la risposta ha smesso di arrivare dopo 8 secondi",
    );
  });

  it("fetchChokepointHistory: conteggio e pagina si distinguono anche sul corpo", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => rispostaCheSiFerma()));
    await expect(fetchChokepointHistory(HORMUZ, 10)).rejects.toThrow(
      "PortWatch (Strait of Hormuz): conteggio: la risposta ha smesso di arrivare dopo 8 secondi",
    );

    const base = fakeService(25);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        if (new URL(String(input)).searchParams.get("returnCountOnly") === "true") {
          return base(input);
        }
        return rispostaCheSiFerma();
      }),
    );
    await expect(fetchChokepointHistory(HORMUZ, 10)).rejects.toThrow(
      "PortWatch (Strait of Hormuz): pagina 1: la risposta ha smesso di arrivare dopo 8 secondi",
    );
  });

  it("un errore di lettura diverso dal timeout passa inalterato", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          ({
            ok: true,
            status: 200,
            json: async () => {
              throw new SyntaxError("Unexpected token <");
            },
          }) as unknown as Response,
      ),
    );
    await expect(fetchChokepointTransits(HORMUZ, 5)).rejects.toThrow(SyntaxError);
  });
});

describe("«troppe richieste» di PortWatch", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const troppe = () =>
    Response.json({ error: { code: 429, message: "Unable to perform query. Too many requests." } });

  it("aspetta e riprova, anche se il 429 è dentro una risposta 200", async () => {
    vi.useFakeTimers();
    const spia = vi
      .fn()
      .mockResolvedValueOnce(troppe())
      .mockResolvedValueOnce(new Response("", { status: 429 }))
      .mockResolvedValueOnce(Response.json({ features: [row()] }));
    vi.stubGlobal("fetch", spia);
    const esito = fetchChokepointTransits(HORMUZ, 5);
    await vi.advanceTimersByTimeAsync(25_000);
    expect(await esito).toHaveLength(1);
    expect(spia).toHaveBeenCalledTimes(3);
  });

  it("dopo tre tentativi si ferma con un messaggio chiaro", async () => {
    vi.useFakeTimers();
    const spia = vi.fn(async () => troppe());
    vi.stubGlobal("fetch", spia);
    const esito = expect(fetchChokepointTransits(HORMUZ, 5)).rejects.toThrow(
      "PortWatch (Strait of Hormuz): troppe richieste (429), anche dopo 3 tentativi",
    );
    await vi.advanceTimersByTimeAsync(25_000);
    await esito;
    expect(spia).toHaveBeenCalledTimes(3);
  });
});
