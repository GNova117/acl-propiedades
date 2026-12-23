import { describe, expect, it } from "vitest";
import { fetchAllRows } from "./fetchAll.js";

// Tabla falsa que, como la API de Supabase, nunca entrega más de 1000 filas por consulta.
const table = (total) => {
  const rows = Array.from({ length: total }, (_, id) => ({ id }));
  return () => ({ range: async (from, to) => ({ data: rows.slice(from, Math.min(to, from + 999) + 1), error: null }) });
};

describe("fetchAllRows", () => {
  it("trae todas las filas, también cuando son justo una página", async () => {
    for (const total of [0, 3, 1000, 1001, 2500]) {
      const rows = await fetchAllRows(table(total));
      expect(rows.map((r) => r.id)).toEqual(Array.from({ length: total }, (_, i) => i));
    }
  });
  it("si una página falla lanza el error en vez de entregar la lista a medias", async () => {
    const build = () => ({ range: async (from) => (from === 0 ? { data: Array(1000).fill({}), error: null } : { data: null, error: { message: "sin conexión" } }) });
    await expect(fetchAllRows(build)).rejects.toThrow("sin conexión");
  });
});
