import { describe, expect, it } from "vitest";
import { GITHUB_URL, SECTION_PAGES, sectionForPath, sectionPage } from "./siteNav";

describe("sectionForPath", () => {
  it("riconosce la pagina di sezione e le sue sotto-pagine", () => {
    expect(sectionForPath("/europa")).toBe("/europa");
    expect(sectionForPath("/italia/qualcosa")).toBe("/italia");
  });

  it("porta le pagine di dettaglio alla loro sezione", () => {
    expect(sectionForPath("/paese/italia")).toBe("/europa");
    expect(sectionForPath("/provincia/milano")).toBe("/italia");
  });

  it("non confonde un prefisso con una sezione", () => {
    // "/italiana" comincia con "/italia" ma non è una sua sotto-pagina.
    expect(sectionForPath("/italiana")).toBeNull();
    expect(sectionForPath("/paese")).toBeNull();
  });

  it("home e pagine secondarie non hanno sezione", () => {
    expect(sectionForPath("/")).toBeNull();
    expect(sectionForPath("/metodologia")).toBeNull();
  });

  it("riconosce /energia e le sue sotto-pagine", () => {
    expect(sectionForPath("/energia")).toBe("/energia");
    expect(sectionForPath("/energia/qualcosa")).toBe("/energia");
    expect(sectionForPath("/energiaverde")).toBeNull();
  });
});

describe("SECTION_PAGES", () => {
  it("ha sei sezioni numerate da 01 a 06, in ordine, con indirizzi unici", () => {
    expect(SECTION_PAGES.map((p) => p.number)).toEqual(["01", "02", "03", "04", "05", "06"]);
    expect(new Set(SECTION_PAGES.map((p) => p.href)).size).toBe(SECTION_PAGES.length);
  });

  it("la sezione 06 è «Luce e gas in casa» con etichetta corta per la barra", () => {
    const energia = sectionPage("/energia");
    expect(energia.number).toBe("06");
    expect(energia.title).toBe("Luce e gas in casa");
    expect(energia.label).toBe("Energia");
  });
});

describe("GITHUB_URL", () => {
  it("punta al repository Mercuriale, non al vecchio nome", () => {
    expect(GITHUB_URL).toBe("https://github.com/drakekluser99/Mercuriale");
  });
});
