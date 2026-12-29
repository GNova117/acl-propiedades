// Grupo A de la auditoría 586-1219: fallas que ve el cliente.
import { describe, expect, it } from "vitest";
import { compareCredits } from "./creditCompare";
import { accentPattern } from "./propertySearch";
import { developmentJsonLd, propertyListingJsonLd, stateOfCity } from "./structuredData";
import { planNotifications } from "../../supabase/functions/alertas-propiedades/index.ts";

const matches = (query, zone) => new RegExp(accentPattern(query), "i").test(zone);

describe("zonas con y sin acentos (629, 809)", () => {
  it("encuentra en los dos sentidos y trata los signos como texto", () => {
    expect(matches("Torreon", "Torreón - Centro")).toBe(true);
    expect(matches("gómez palacio", "Gomez Palacio")).toBe(true);
    expect(matches("Senderos (I)", "Torreón - Senderos (I)")).toBe(true);
    expect(matches("Lerdo", "Torreón")).toBe(false);
  });
});

describe("datos para Google (859, 860, 861)", () => {
  it("Gómez Palacio y Lerdo son Durango", () => {
    expect(stateOfCity("Gómez Palacio")).toBe("Durango");
    expect(stateOfCity("Lerdo")).toBe("Durango");
    expect(stateOfCity("Torreón")).toBe("Coahuila");
    const listing = propertyListingJsonLd({ property: { zone: "Lerdo - Centro", price: 1 }, url: "u" });
    expect(listing.address.addressRegion).toBe("Durango");
    const development = developmentJsonLd({ development: { zone: "Gómez Palacio" }, stats: {}, url: "u" });
    expect(development.about.address.addressRegion).toBe("Durango");
  });

  it("una renta dice que el precio es por mes", () => {
    const rent = propertyListingJsonLd({ property: { price: 12000, operation_type: "renta" }, url: "u" });
    expect(rent.offers.priceSpecification.unitCode).toBe("MON");
    const sale = propertyListingJsonLd({ property: { price: 900000, operation_type: "venta" }, url: "u" });
    expect(sale.offers.priceSpecification).toBeUndefined();
  });
});

describe("aviso de una renta (821)", () => {
  it("dice «al mes»", () => {
    const [notice] = planNotifications({
      alerts: [{ id: "a", active: true, kind: "available", property_id: "p", name: "Ana", created_at: "2026-01-01" }],
      properties: [{ id: "p", title: "Depa", price: 12000, operation_type: "renta", created_at: "2026-01-01" }],
      deliveries: [],
    });
    expect(notice.aviso).toContain("al mes");
  });
});

describe("comparador (740, 744)", () => {
  const base = { price: 1500000, salary: 20000, ssv: 0 };
  const infonavit = (input) => compareCredits(input).options.find((o) => o.key === "infonavit");

  it("pide el sexo solo cuando cambia el plazo", () => {
    expect(infonavit({ ...base, age: 35, sex: "" }).available).toBe(true);
    expect(infonavit({ ...base, age: 50, sex: "" })).toMatchObject({ available: false, needsSex: true });
    expect(infonavit({ ...base, age: 50, sex: "mujer" }).available).toBe(true);
  });

  it("no marca como mejor una opción que no alcanza", () => {
    const result = compareCredits({ ...base, age: 35, sex: "hombre" });
    expect(result.options.find((o) => o.key === "infonavit").coversAll).toBe(false);
    expect(Object.values(result.best)).not.toContain("infonavit");
  });
});
