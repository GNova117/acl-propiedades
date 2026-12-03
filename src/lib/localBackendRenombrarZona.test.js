import { beforeEach, describe, expect, it } from "vitest";

// 504, modo demo (espejo de rename_zone, migración 0146): renombrar una zona arrastra propiedades, desarrollos, alertas y prospectos.
const store = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
};
globalThis.localStorage = globalThis.window.localStorage;

const { localBackend: db } = await import("./localBackend");

const put = (key, value) => store.set(key, JSON.stringify(value));
const get = (key) => JSON.parse(store.get(key));

beforeEach(() => {
  store.clear();
  put("acl_local_zones", [
    { id: "z1", name: "Zona Vieja", price_per_m2: 1 },
    { id: "z2", name: "Zona Otra", price_per_m2: 1 },
  ]);
  put("acl_local_properties", [
    { id: "p1", zone: "Zona Vieja" },
    { id: "p2", zone: "Zona Otra" },
  ]);
  put("acl_local_developments", [{ id: "d1", zone: "Zona Vieja" }]);
  put("acl_local_property_alerts", [
    { id: "a1", criteria: { zone: "Zona Vieja", max_price: 5 } },
    { id: "a2", criteria: { zone: "Zona Otra" } },
    { id: "a3", criteria: { max_price: 9 } },
  ]);
  put("acl_local_prospectos", [
    { id: "r1", search_criteria: { zone: "Zona Vieja", type: "casa" }, interest_zones: [] },
    { id: "r2", search_criteria: {}, interest_zones: ["Zona Otra", "Zona Vieja"] },
    { id: "r3", search_criteria: { zone: "Zona Otra" }, interest_zones: ["Zona Otra"] },
  ]);
});

describe("modo demo: renombrar una zona (504)", () => {
  it("mueve todo lo que la nombra y cuenta lo movido", async () => {
    const result = await db.renameZone("z1", "  Zona Nueva ");
    expect(result.name).toBe("Zona Nueva");
    expect(result.moved).toEqual({ properties: 1, developments: 1, alerts: 1, prospects: 2 });
    expect(get("acl_local_zones").map((z) => z.name)).toEqual(["Zona Nueva", "Zona Otra"]);
    expect(get("acl_local_properties").map((p) => p.zone)).toEqual(["Zona Nueva", "Zona Otra"]);
    expect(get("acl_local_developments")[0].zone).toBe("Zona Nueva");
    expect(get("acl_local_property_alerts").map((a) => a.criteria)).toEqual([{ zone: "Zona Nueva", max_price: 5 }, { zone: "Zona Otra" }, { max_price: 9 }]);
    const prospects = get("acl_local_prospectos");
    expect(prospects[0].search_criteria).toEqual({ zone: "Zona Nueva", type: "casa" });
    expect(prospects[1].interest_zones).toEqual(["Zona Otra", "Zona Nueva"]);
    expect(prospects[2]).toEqual({ id: "r3", search_criteria: { zone: "Zona Otra" }, interest_zones: ["Zona Otra"] });
  });

  it("un nombre repetido (sin importar mayúsculas) se rechaza sin tocar nada", async () => {
    await expect(db.renameZone("z1", "zona otra")).rejects.toThrow("Ya existe una zona con ese nombre");
    expect(get("acl_local_properties")[0].zone).toBe("Zona Vieja");
    expect(get("acl_local_property_alerts")[0].criteria.zone).toBe("Zona Vieja");
  });
});
