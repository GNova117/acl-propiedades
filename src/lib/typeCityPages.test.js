import { describe, expect, it } from "vitest";
import { listingHeading, parseTypeSlug, typeCityPages } from "./typeCityPages";

const row = (extra) => ({ status: "disponible", active: true, type: "casa", operation_type: "venta", zone: "Lerdo - Centro", ...extra });

describe("876: páginas por tipo y ciudad", () => {
  it("solo con tres o más", () => {
    expect(typeCityPages([row(), row(), row({ type: "terreno" })], "Lerdo")).toEqual([]);
    expect(typeCityPages([row(), row(), row()], "Lerdo")).toEqual([{ type: "casa", operation: "venta", count: 3, path: "/propiedades/zona/lerdo/casas-en-venta" }]);
  });
  it("lee la dirección y deja en paz las colonias", () => {
    expect(parseTypeSlug("locales-comerciales-en-renta")).toEqual({ type: "local_comercial", operation: "renta" });
    expect(parseTypeSlug("las-villas")).toBeNull();
    expect(parseTypeSlug("ranchos-en-venta")).toBeNull();
  });
});

describe("875: encabezado según los filtros", () => {
  const t = (key, values) => `${key}${values ? `(${values.what}${values.place ? `,${values.place}` : ""})` : ""}`;
  it("junta tipo, operación y lugar", () => {
    expect(listingHeading(t, { type: "casa", operation: "renta", place: "Lerdo" })).toBe("listing.place(listing.renta(listing.types.casa),Lerdo)");
    expect(listingHeading(t, {})).toBe("listing.types.any");
  });
});
