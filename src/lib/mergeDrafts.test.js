import { describe, expect, it } from "vitest";
import { mergeDrafts } from "./mergeDrafts";

describe("mergeDrafts", () => {
  const base = { a: 100, b: 200, c: 300 };

  it("conserva lo escrito sin guardar y actualiza lo que no se tocó", () => {
    const drafts = { a: "150", b: 200, c: "333" };
    expect(mergeDrafts(drafts, base, { a: 100, b: 250, c: 300 })).toEqual({ a: "150", b: 250, c: "333" });
  });

  it("una fila que se guardó (su base ya es lo escrito) toma el valor del servidor", () => {
    expect(mergeDrafts({ a: "150" }, { a: "150" }, { a: 150 })).toEqual({ a: 150 });
  });

  it("funciona con filas de varios campos y con filas nuevas o borradas", () => {
    const rows = { z1: { built: "900", land: 0 }, z2: { built: 500, land: 100 }, gone: { built: 1, land: 1 } };
    const before = { z1: { built: 800, land: 0 }, z2: { built: 500, land: 100 }, gone: { built: 1, land: 1 } };
    const fresh = { z1: { built: 800, land: 0 }, z2: { built: 600, land: 100 }, z3: { built: 70, land: 0 } };
    expect(mergeDrafts(rows, before, fresh)).toEqual({
      z1: { built: "900", land: 0 },
      z2: { built: 600, land: 100 },
      z3: { built: 70, land: 0 },
    });
  });
});
