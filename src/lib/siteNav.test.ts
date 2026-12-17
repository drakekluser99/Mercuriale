import { describe, expect, it } from "vitest";
import { SECTION_PAGES, sectionForPath, sectionPage } from "./siteNav";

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

  it("riconosce /prezzi-all-ingrosso e le sue sotto-pagine", () => {
    expect(sectionForPath("/prezzi-all-ingrosso")).toBe("/prezzi-all-ingrosso");
    expect(sectionForPath("/prezzi-all-ingrosso/x")).toBe("/prezzi-all-ingrosso");
    expect(sectionForPath("/prezzi-all-ingrossoo")).toBeNull();
  });

  it("riconosce /energia e le sue sotto-pagine", () => {
    expect(sectionForPath("/energia")).toBe("/energia");
    expect(sectionForPath("/energia/qualcosa")).toBe("/energia");
    expect(sectionForPath("/energiaverde")).toBeNull();
  });
});

describe("SECTION_PAGES", () => {
  it("ha otto sezioni numerate da 01 a 08, in ordine, con indirizzi unici", () => {
    expect(SECTION_PAGES.map((p) => p.number)).toEqual(["01", "02", "03", "04", "05", "06", "07", "08"]);
    expect(new Set(SECTION_PAGES.map((p) => p.href)).size).toBe(SECTION_PAGES.length);
  });

  it("la sezione 07 è «Luce e gas in casa» con etichetta corta per la barra", () => {
    const energia = sectionPage("/energia");
    expect(energia.number).toBe("07");
    expect(energia.title).toBe("Luce e gas in casa");
    expect(energia.label).toBe("Energia");
  });

  it("la sezione 08 è «Prezzi all'ingrosso dell'energia» con etichetta corta", () => {
    const p = sectionPage("/prezzi-all-ingrosso");
    expect(p.number).toBe("08");
    expect(p.title).toBe("Prezzi all'ingrosso dell'energia");
    expect(p.label).toBe("All'ingrosso");
  });
});
