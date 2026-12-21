import { ImageResponse } from "next/og";
import { WORDMARK } from "./wordmarkPath";

/**
 * Immagine di anteprima per social e chat (Open Graph + Twitter card).
 *
 * Il nome del file è una convenzione dell'App Router: Next trova
 * `opengraph-image.tsx` dentro src/app/, esegue il default export a build
 * time e ne pubblica il PNG, aggiungendo da sé i meta tag `og:image` e
 * `twitter:image`. Per questo in layout.tsx non c'è nessuna dichiarazione
 * di immagine: sarebbe un doppione.
 *
 * `ImageResponse` renderizza JSX con Satori, che è un motore di layout
 * ridotto, non un browser. Tre conseguenze pratiche da ricordare quando si
 * modifica questo file:
 *   - niente CSS esterno, niente Tailwind: solo `style` inline;
 *   - ogni contenitore con più di un figlio vuole `display: "flex"`
 *     esplicito, altrimenti il render fallisce;
 *   - le famiglie di font vanno caricate a mano. Qui non lo facciamo: il
 *     testo usa il fallback di sistema, che non è IBM Plex ma è comunque
 *     un grottesco neutro, e caricare il woff2 di Plex significherebbe una
 *     fetch di rete in fase di build per un'immagine che si guarda a
 *     200 px di larghezza in una timeline.
 *
 * La scritta è il marchio: qui entra come tracciato SVG (wordmarkPath.ts).
 */
export const alt = "Mercuriale · Prezzi dei carburanti e dell'energia";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Gli stessi valori di globals.css, ripetuti perché le custom property CSS
// non arrivano fin qui.
const BG = "#0e2127";
const ACCENT = "#5fd6c4";
const INK = "#e9f2f1";
const INK_MUTED = "#9dbcbe";

export default function OpenGraphImage() {
  const width = 760;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: BG,
          padding: "0 90px",
        }}
      >
        <div style={{ display: "flex", fontSize: 30, color: INK_MUTED }}>
          Osservatorio aperto dei prezzi
        </div>
        <svg
          width={width}
          height={Math.round((width * WORDMARK.height) / WORDMARK.width)}
          viewBox={`0 0 ${WORDMARK.width} ${WORDMARK.height}`}
          style={{ marginTop: 28 }}
        >
          <path fill={INK} d={WORDMARK.d} />
        </svg>
        {/* il filetto doppio della testata */}
        <div style={{ display: "flex", width: "100%", height: 3, backgroundColor: INK_MUTED, marginTop: 40 }} />
        <div style={{ display: "flex", width: "100%", height: 2, backgroundColor: INK_MUTED, marginTop: 4 }} />
        <div style={{ display: "flex", fontSize: 36, color: ACCENT, marginTop: 44 }}>
          Prezzi dei carburanti e dell&apos;energia
        </div>
        <div style={{ display: "flex", fontSize: 26, color: INK_MUTED, marginTop: 14 }}>
          Ogni dato con la sua fonte, la sua data e i suoi limiti dichiarati.
        </div>
      </div>
    ),
    size,
  );
}
