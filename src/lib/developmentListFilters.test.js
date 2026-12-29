import { describe, expect, it } from "vitest";
import { EMPTY_LIST_FILTERS, filterDevelopmentList, listOptions } from "./developmentListFilters";

const dev = (id, zone, delivery_date, price) => ({ id, zone, delivery_date, models: [], units: price ? [{ number: "1", price, status: "disponible" }] : [] });
const list = [dev("a", "Torreón", "2027-06", 2000000), dev("b", "Lerdo", "2026-12", 1000000), dev("c", "Torreón", null, null)];
const ids = (filters) => filterDevelopmentList(list, { ...EMPTY_LIST_FILTERS, ...filters }).map((d) => d.id);

describe("filtros de la lista de desarrollos (707)", () => {
  it("ofrece las ciudades y años que hay", () => {
    expect(listOptions(list)).toEqual({ zones: ["Lerdo", "Torreón"], years: ["2026", "2027"] });
  });

  it("filtra por ciudad, año y precio", () => {
    expect(ids({ zone: "Torreón" })).toEqual(["a", "c"]);
    expect(ids({ year: "2026" })).toEqual(["b"]);
    expect(ids({ maxPrice: "1500000" })).toEqual(["b"]);
  });

  it("ordena por precio o entrega, dejando al final lo que no lo tiene", () => {
    expect(ids({ sort: "price" })).toEqual(["b", "a", "c"]);
    expect(ids({ sort: "delivery" })).toEqual(["b", "a", "c"]);
  });
});
