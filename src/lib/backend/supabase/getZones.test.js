import { describe, expect, it, vi } from "vitest";

// Una tabla de zonas falsa que, como PostgREST con max-rows = 1000, nunca devuelve más de 1000 filas por consulta.
const TOTAL = 1648;
const rows = Array.from({ length: TOTAL }, (_, i) => ({ id: i + 1, name: `Zona ${String(i).padStart(4, "0")}` }));
const query = {
  select: () => query,
  order: () => query,
  range: async (from, to) => ({ data: rows.slice(from, Math.min(to, from + 999) + 1), error: null }),
};
vi.mock("../../supabaseClient", () => ({ supabase: { from: () => query } }));

const { catalogMethods } = await import("./catalog.js");

describe("getZones", () => {
  it("trae todas las zonas aunque pasen de las 1000 que da una sola consulta", async () => {
    const zones = await catalogMethods.getZones();
    expect(zones).toHaveLength(TOTAL);
    expect(zones.at(-1).name).toBe("Zona 1647");
  });
});
