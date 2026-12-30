import { describe, expect, it } from "vitest";
import { similarSales } from "./closedSales";

const properties = [
  { id: "a", zone: "Torreón - Centro", area_m2: 100, price: 1000000 },
  { id: "b", zone: "Torreón - Centro", area_m2: 200, price: 2000000 },
  { id: "c", zone: "Torreón - Norte", area_m2: 100, price: 900000 },
  { id: "d", zone: "Lerdo - Centro", area_m2: 100, price: 800000 },
];
const ventas = properties.map((p) => ({ id: `v-${p.id}`, property_id: p.id, fecha_venta: "2026-05-01" }));

describe("similarSales", () => {
  it("prefiere la misma zona y la superficie más cercana, y deja fuera otras ciudades", () => {
    const out = similarSales({ ventas, properties, zone: "Torreón - Centro", builtArea: 190 });
    expect(out.map((s) => s.property.id)).toEqual(["b", "a", "c"]);
  });

  it("usa el precio de cierre cuando existe", () => {
    const [first] = similarSales({ ventas: [{ id: "v", property_id: "a", final_price: 950000 }], properties, zone: "Torreón - Centro" });
    expect(first.price).toBe(950000);
    expect(first.perM2).toBe(9500);
  });

  it("sin zona no compara", () => {
    expect(similarSales({ ventas, properties })).toEqual([]);
  });
});
