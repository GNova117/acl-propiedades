import { describe, expect, it } from "vitest";
import { DASHBOARD_BLOCKS, moveBlock, normalizeLayout, toggleBlock } from "./dashboardLayout";

describe("orden del Panel principal (929)", () => {
  it("sin nada guardado salen todos en su orden", () => {
    expect(normalizeLayout(null)).toEqual({ order: DASHBOARD_BLOCKS, hidden: [] });
  });
  it("ignora bloques desconocidos y añade al final los que faltan", () => {
    expect(normalizeLayout({ order: ["panels", "otro"], hidden: ["otro"] })).toEqual({ order: ["panels", "pending", "stats", "charts"], hidden: [] });
  });
  it("sube un bloque sin salirse de la lista y lo oculta o muestra", () => {
    const base = normalizeLayout(null);
    expect(moveBlock(base, "stats", -1).order[0]).toBe("stats");
    expect(moveBlock(base, "pending", -1)).toBe(base);
    expect(toggleBlock(toggleBlock(base, "charts"), "charts").hidden).toEqual([]);
  });
});
