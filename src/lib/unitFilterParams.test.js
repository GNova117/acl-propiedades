import { describe, expect, it } from "vitest";
import { unitFiltersFromParams, unitFiltersToParams } from "./unitFilterParams";
import { emptyUnitFilters } from "./developments";

describe("filtros de unidades en la dirección (703)", () => {
  it("sin parámetros quedan los filtros de siempre y no se escribe nada", () => {
    const filters = unitFiltersFromParams(new URLSearchParams(""), "privada");
    expect(filters).toEqual(emptyUnitFilters("privada"));
    expect(unitFiltersToParams(new URLSearchParams(""), filters, "privada").toString()).toBe("");
  });

  it("ida y vuelta, sin tocar el parámetro de la unidad abierta", () => {
    const filters = { ...emptyUnitFilters("privada"), minLand: "200", status: "", premium: true, sortBy: "price_asc" };
    const params = unitFiltersToParams(new URLSearchParams("lote=2-6"), filters, "privada");
    expect(params.toString()).toBe("lote=2-6&terreno=200&esquina=1&todos=1&orden=price_asc");
    expect(unitFiltersFromParams(params, "privada")).toEqual(filters);
  });

  it("ignora valores que no son números u órdenes de otro tipo", () => {
    const filters = unitFiltersFromParams(new URLSearchParams("precio=abc&orden=floor_desc"), "privada");
    expect(filters).toEqual(emptyUnitFilters("privada"));
  });
});
