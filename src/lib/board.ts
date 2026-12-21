/**
 * Le righe del tabellone dei paesi, della striscia sotto e il titolo sulle
 * imposte. Funzioni pure: ricevono numeri già calcolati, restituiscono testi.
 */
import { formatDecimal, formatFuelPrice, formatPercent } from "@/lib/format";

export type BoardRow = {
  key: string;
  href: string;
  label: string;
  value: string;
  note: string;
  /** `up`/`down` solo per i prezzi: corallo se sale, verde se scende. */
  tone: "up" | "down" | "neutral";
  /** La riga dell'Italia sul tabellone dei paesi: caselle più chiare. */
  home?: boolean;
};

export type BoardInput = {
  /** Medie UE a 27 in €/L e variazione percentuale negli ultimi 30 giorni. */
  petrol: number | null;
  petrolChange: number | null;
  diesel: number | null;
  dieselChange: number | null;
  /** Benzina in Italia e scarto dalla media UE. */
  italy: number | null;
  italyDiff: number | null;
  /** Benzina USA in $/L. */
  usPetrol: number | null;
  usChange: number | null;
  /** Il passaggio marittimo più lontano dal normale. */
  ship: { name: string; mean7: number; deviationPct: number } | null;
};

const MISSING = "n.d.";

function price(value: number | null, symbol: string): string {
  return value === null ? MISSING : `${formatFuelPrice(value)} ${symbol}`;
}

function change(pct: number | null): Pick<BoardRow, "note" | "tone"> {
  if (pct === null) return { note: "", tone: "neutral" };
  return { note: `${formatPercent(pct)} 30 gg`, tone: pct > 0 ? "up" : pct < 0 ? "down" : "neutral" };
}

export function buildBoard(d: BoardInput): BoardRow[] {
  const diff = d.italyDiff;
  const rows: BoardRow[] = [
    { key: "benzina", href: "/europa", label: "Benzina UE", value: price(d.petrol, "€"), ...change(d.petrolChange) },
    { key: "diesel", href: "/europa", label: "Diesel UE", value: price(d.diesel, "€"), ...change(d.dieselChange) },
    {
      key: "italia",
      href: "/paese/italia",
      label: "Benzina Italia",
      value: price(d.italy, "€"),
      note: diff === null ? "" : `${diff >= 0 ? "+" : "−"}${formatFuelPrice(Math.abs(diff))} su UE`,
      tone: diff === null || diff === 0 ? "neutral" : diff > 0 ? "up" : "down",
    },
    { key: "usa", href: "/europa", label: "Benzina USA", value: price(d.usPetrol, "$"), ...change(d.usChange) },
  ];

  const ship = d.ship;
  if (!ship) {
    rows.push({ key: "navi", href: "/traffico-marittimo", label: "Traffico navi", value: MISSING, note: "", tone: "neutral" });
    return rows;
  }
  const points = Math.round(Math.abs(ship.deviationPct));
  const long = `Navi a ${ship.name}`;
  rows.push({
    key: "navi",
    href: "/traffico-marittimo",
    // il tabellone ha 14 caselle per la voce: i nomi lunghi vanno da soli
    label: long.length <= 14 ? long : ship.name,
    value: `${formatDecimal(ship.mean7)} navi`,
    note: points === 0 ? "nella norma" : `${points}% in ${ship.deviationPct < 0 ? "meno" : "più"}`,
    // neutro apposta: "meno navi" non è una buona notizia da colorare di verde
    tone: "neutral",
  });
  return rows;
}

export type DepartureCountry = { slug: string; name: string; petrol: number | null; diesel: number | null };
export type DepartureFuel = "petrol" | "diesel";
export type DepartureGroup = "vicini" | "economici" | "cari";

/** Confinanti e mete di viaggio frequenti dall'Italia: una scelta nostra. */
const NEARBY = ["francia", "austria", "slovenia", "croazia", "germania", "spagna", "grecia", "malta"];
/** Paesi mostrati oltre all'Italia. */
const OTHERS = 8;

/**
 * Le partenze: otto paesi più l'Italia, che c'è sempre perché è il termine
 * di paragone. In ordine di prezzo: dal più basso, o dal più alto per "cari".
 */
export function buildDepartures(
  countries: DepartureCountry[],
  fuel: DepartureFuel,
  group: DepartureGroup
): BoardRow[] {
  const priced = countries
    .map((c) => ({ ...c, price: c[fuel] }))
    .filter((c): c is typeof c & { price: number } => c.price !== null)
    .sort((a, b) => a.price - b.price);
  const italy = priced.find((c) => c.slug === "italia");
  // L'Italia esce PRIMA del taglio a otto: quando è fra le più care
  // occuperebbe un posto due volte e il tabellone avrebbe una riga in meno.
  const others = priced.filter((c) => c.slug !== "italia");
  const picked =
    group === "vicini"
      ? others.filter((c) => NEARBY.includes(c.slug))
      : group === "economici"
        ? others.slice(0, OTHERS)
        : others.slice(-OTHERS);
  const shown = [...picked, ...(italy ? [italy] : [])].sort((a, b) =>
    group === "cari" ? b.price - a.price : a.price - b.price
  );

  return shown.map((c) => {
    const base = {
      key: c.slug,
      href: `/paese/${c.slug}`,
      // undici caselle: è l'unico nome dei 27 che non ci sta
      label: c.slug === "repubblica-ceca" ? "Rep. Ceca" : c.name,
      value: formatFuelPrice(c.price),
    };
    if (c.slug === "italia") return { ...base, note: "qui", tone: "neutral", home: true };
    if (!italy) return { ...base, note: "", tone: "neutral" };
    // Si arrotonda prima di scegliere segno e colore: "+0,00" in corallo
    // direbbe una differenza che la riga non mostra.
    const cents = Math.round((c.price - italy.price) * 100);
    const sign = cents > 0 ? "+" : cents < 0 ? "−" : "";
    return {
      ...base,
      note: `${sign}${formatDecimal(Math.abs(cents) / 100, 2)}`,
      tone: cents > 0 ? "up" : cents < 0 ? "down" : "neutral",
    };
  });
}

/** Il titolo sulle imposte, scelto in base alla quota di imposte di oggi. */
export function taxHeadline(share: number): string {
  const n = Math.round(share);
  if (n >= 47 && n <= 53) return "Metà di un litro di benzina se ne va in imposte";
  if (n > 53) return "Più di metà di un litro di benzina se ne va in imposte";
  return `Imposte: il peso su un litro di benzina è al ${n} per cento`;
}
