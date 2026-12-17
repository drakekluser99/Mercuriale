/**
 * GME (Gestore dei Mercati Energetici) — sessione per l'API JSON interna
 * del sito mercatoelettrico.org. Usata da gmePun.ts e gmeIgi.ts.
 *
 * FONTE E AVVERTENZA LEGALE. L'API NON è documentata ma è pubblica e senza
 * login (rapporto di ricerca «mercuriale-pun-psv-fonti», verificato il
 * 17/12/2026): si legge la pagina del PUN, che imposta un cookie di sessione
 * e contiene in chiaro un `__RequestVerificationToken`, poi si chiamano i
 * moduli JSON con cookie + token + gli header `ModuleId`/`TabId` del modulo.
 * Il disclaimer del GME consente la riproduzione «esclusivamente per uso
 * personale, in nessun caso a fini commerciali, salvo consenso scritto»,
 * citando la fonte «Gestore dei Mercati Energetici S.p.A.». Per
 * ripubblicare i dati su un sito pubblico serve il consenso del GME (mail a
 * info@mercatoelettrico.org): è una decisione di Yuri, il codice non la
 * blocca. Essendo un'API interna può cambiare senza preavviso: per questo
 * tutto passa da qui, e ogni anomalia è un errore che dice cosa non torna.
 *
 * In Node `fetch` NON tiene i cookie da solo (a differenza di
 * `requests.Session` del POC): i `Set-Cookie` della pagina si rimandano a
 * mano nell'header `Cookie`. Senza cookie la fonte risponde 401. Ogni
 * chiamata prende una sessione fresca, il token non si memorizza.
 */

const BASE = "https://www.mercatoelettrico.org";
// Pagina «porta d'ingresso»: ha il token, e il token vale per tutti i moduli
// (la pagina dell'IGI invece non ce l'ha).
const PAGE_URL = `${BASE}/it-it/Home/Esiti/Elettricita/MGP/Esiti/PUN`;
// User-Agent onesto, con l'indirizzo del progetto (verificato: la fonte lo
// accetta come un browser).
const USER_AGENT = "Mercuriale/1.0 (osservatorio prezzi; +https://mercuriale.vercel.app)";

export const GME_TIMEOUT_MS = 25_000;

export type GmeSession = { cookie: string; token: string };

/**
 * Dalla risposta della pagina: il cookie da rimandare e il token. Pura.
 * `setCookies` sono le righe `Set-Cookie` (una per elemento).
 */
export function parseGmeSession(html: string, setCookies: readonly string[]): GmeSession {
  const m = /__RequestVerificationToken[^>]*\bvalue="([^"]+)"/.exec(html);
  if (!m) {
    throw new Error(
      "GME: nella pagina del PUN non c'è il __RequestVerificationToken " +
        `(pagina di ${html.length} caratteri): la fonte ha cambiato la pagina?`
    );
  }
  // Nome → valore; se un cookie è impostato più volte vale l'ultimo.
  const jar = new Map<string, string>();
  for (const line of setCookies) {
    const pair = line.split(";")[0];
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
  if (jar.size === 0) {
    throw new Error("GME: la pagina del PUN non ha impostato nessun cookie di sessione (senza cookie la fonte risponde 401)");
  }
  const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  return { cookie, token: m[1] };
}

/** fetch con timeout; il timeout diventa un messaggio in italiano (come eurostatEnergy.ts). */
async function timedFetch(url: string, init: RequestInit, what: string, timeoutMs: number): Promise<Response> {
  try {
    return await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new Error(`GME ${what}: nessuna risposta entro ${timeoutMs / 1000} secondi`);
    }
    throw err;
  }
}

/** Apre una sessione fresca: pagina HTML → cookie + token. */
export async function openGmeSession(timeoutMs = GME_TIMEOUT_MS): Promise<GmeSession> {
  const res = await timedFetch(PAGE_URL, { headers: { "User-Agent": USER_AGENT, Accept: "text/html" } }, "pagina del PUN", timeoutMs);
  if (!res.ok) throw new Error(`GME pagina del PUN: HTTP ${res.status}`);
  const html = await res.text();
  return parseGmeSession(html, res.headers.getSetCookie());
}

export type GmeModule = {
  /** Per i messaggi d'errore, es. "prezzi PUN". */
  label: string;
  path: string;
  moduleId: string;
  tabId: string;
};

/** GET JSON di un modulo con la sessione data. Errori: HTTP, non JSON. */
export async function gmeGetJson(
  session: GmeSession,
  mod: GmeModule,
  params: Record<string, string>,
  timeoutMs = GME_TIMEOUT_MS
): Promise<unknown> {
  const url = `${BASE}${mod.path}?${new URLSearchParams(params).toString()}`;
  const res = await timedFetch(
    url,
    {
      headers: {
        "User-Agent": USER_AGENT,
        Cookie: session.cookie,
        RequestVerificationToken: session.token,
        ModuleId: mod.moduleId,
        TabId: mod.tabId,
        userid: "-1",
        Accept: "application/json, text/plain, */*",
      },
    },
    mod.label,
    timeoutMs
  );
  const text = await res.text();
  if (!res.ok) throw new Error(`GME ${mod.label}: HTTP ${res.status} — ${text.slice(0, 200)}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`GME ${mod.label}: la risposta non è JSON — inizia con: ${JSON.stringify(text.slice(0, 200))}`);
  }
}

/** Data AAAAMMGG (numero della fonte) → "AAAA-MM-GG"; errore se non è un giorno del calendario. */
export function ymdToIso(where: string, value: unknown): string {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new Error(`${where}: data non valida ${JSON.stringify(value)} (atteso un numero AAAAMMGG)`);
  }
  const s = String(value);
  if (!/^\d{8}$/.test(s)) throw new Error(`${where}: data non valida ${JSON.stringify(value)} (atteso AAAAMMGG)`);
  const iso = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) {
    throw new Error(`${where}: la data ${s} non esiste nel calendario`);
  }
  return iso;
}

/** "AAAA-MM-GG" → mezzanotte UTC di quel giorno (la `recorded_at` di tutta la fase 8). */
export function isoToDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}
