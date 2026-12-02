import { describe, expect, it } from "vitest";
import { countByZone, zoneCount, zoneTotals } from "./zoneCounts";

describe("countByZone", () => {
  it("cuenta solo lo que se ofrece (activas, disponibles o apartadas), por zona y por tipo", () => {
    const rows = [
      { zone: "Senderos", type: "casa", status: "disponible", active: true },
      { zone: "Senderos", type: "casa", status: "apartada", active: true },
      { zone: "Senderos", type: "nave_industrial", status: "disponible", active: true },
      { zone: "Senderos", type: "casa", status: "vendida", active: true },
      { zone: "Senderos", type: "casa", status: "rentada", active: true },
      { zone: "Senderos", type: "casa", status: "disponible", active: false },
      { zone: "Senderos", type: "casa", status: "disponible", active: true, deleted_at: "2026-01-01" },
      { zone: "Las Villas", type: "terreno", status: "disponible", active: true },
      { zone: "", type: "casa", status: "disponible", active: true },
    ];
    expect(countByZone(rows)).toEqual({ Senderos: { casa: 2, nave_industrial: 1 }, "Las Villas": { terreno: 1 } });
  });
  it("tolera listas vacías", () => {
    expect(countByZone(undefined)).toEqual({});
    expect(countByZone([])).toEqual({});
  });
});

describe("zoneTotals", () => {
  const counts = { Senderos: { casa: 2, nave_industrial: 1 }, "Las Villas": { terreno: 1 } };
  it("suma solo los tipos que muestra la sección", () => {
    expect(zoneTotals(counts, ["casa", "departamento", "terreno"])).toEqual({ Senderos: 2, "Las Villas": 1 });
    expect(zoneTotals(counts, ["nave_industrial"])).toEqual({ Senderos: 1, "Las Villas": 0 });
  });
  it("sin tipos suma todos y sin datos devuelve null", () => {
    expect(zoneTotals(counts, [])).toEqual({ Senderos: 3, "Las Villas": 1 });
    expect(zoneTotals(counts, null)).toEqual({ Senderos: 3, "Las Villas": 1 });
    expect(zoneTotals(null, ["casa"])).toBeNull();
  });
});

describe("zoneCount", () => {
  const totals = { Senderos: 4, "Cañada Real": 2 };
  it("busca por nombre exacto o sin acentos ni mayúsculas", () => {
    expect(zoneCount(totals, "Senderos")).toBe(4);
    expect(zoneCount(totals, "canada real")).toBe(2);
  });
  it("una zona sin propiedades vale 0 y sin datos de conteo no hay número", () => {
    expect(zoneCount(totals, "Otra")).toBe(0);
    expect(zoneCount(null, "Senderos")).toBeUndefined();
  });
});
