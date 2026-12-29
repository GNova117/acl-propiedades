import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HOME_DESCRIPTION, HOME_TITLE, INDUSTRIAL_DESCRIPTION, PAGE_DESCRIPTIONS, PAGE_TITLES, cityDescription, colonyDescription } from "./siteCopy";
import es from "../i18n/locales/es.json";

const indexHtml = readFileSync(new URL("../../index.html", import.meta.url), "utf8");

describe("el texto del inicio es el mismo en index.html, el inicio y las vistas previas", () => {
  it("index.html", () => {
    expect(indexHtml).toContain(`<meta name="description" content="${HOME_DESCRIPTION}" />`);
    expect(indexHtml).toContain(`<title>${HOME_TITLE}</title>`);
  });
  it("el español del inicio", () => {
    expect(es.home.seoDescription).toBe(HOME_DESCRIPTION);
    expect(es.home.seoTitle).toBe(HOME_TITLE);
  });
  it("no anuncia naves industriales mientras ese apartado esté en «Próximamente»", () => {
    expect(HOME_DESCRIPTION.toLowerCase()).not.toContain("naves");
  });
});

describe("566: las descripciones propias de las páginas son las mismas en la página y en la vista previa", () => {
  const fill = (text, values) => text.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);
  it("el español de cada página dice lo mismo que siteCopy", () => {
    expect(es.properties.seoDescription).toBe(PAGE_DESCRIPTIONS["/propiedades"]);
    expect(es.properties.landSeoDescription).toBe(PAGE_DESCRIPTIONS["/terrenos"]);
    expect(es.properties.commercialSeoDescription).toBe(PAGE_DESCRIPTIONS["/locales-comerciales"]);
    expect(es.contact.seoDescription).toBe(PAGE_DESCRIPTIONS["/contacto"]);
    expect(es.buyerGuide.seoDescription).toBe(PAGE_DESCRIPTIONS["/guia-del-comprador"]);
    expect(fill(es.properties.zoneSeoDescription, { city: "Torreón" })).toBe(cityDescription("Torreón"));
    expect(fill(es.properties.colonySeoDescription, { colony: "Las Villas", city: "Torreón" })).toBe(colonyDescription("Las Villas", "Torreón"));
    expect(es.properties.rentsSeoDescription).toBe(PAGE_DESCRIPTIONS["/rentas"]);
    expect(es.sellHome.seoDescription).toBe(PAGE_DESCRIPTIONS["/vende-tu-casa"]);
    expect(es.creditSim.seoDescription).toBe(PAGE_DESCRIPTIONS["/simulador-credito"]);
    expect(es.terms.seoDescription).toBe(PAGE_DESCRIPTIONS["/terminos-y-condiciones"]);
    expect(es.properties.industrialSeoDescription).toBe(INDUSTRIAL_DESCRIPTION);
    expect(es.contact.seoTitle).toBe(PAGE_TITLES["/contacto"]);
    expect(es.about.seoTitle).toBe(PAGE_TITLES["/nosotros"]);
    expect(es.blog.seoTitle).toBe(PAGE_TITLES["/blog"]);
  });
  it("miden lo que Google muestra (entre 120 y 160 caracteres) y no anuncian naves industriales", () => {
    const all = [...Object.values(PAGE_DESCRIPTIONS), cityDescription("Torreón"), colonyDescription("Las Villas", "Torreón")];
    for (const text of all) {
      expect(text.length).toBeGreaterThanOrEqual(120);
      expect(text.length).toBeLessThanOrEqual(160);
      expect(text.toLowerCase()).not.toContain("naves");
    }
  });
});
