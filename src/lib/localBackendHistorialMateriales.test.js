import { beforeEach, describe, expect, it } from "vitest";

// 452, modo demo (espejo de la migración 0147): cada cambio de precio del catálogo de materiales queda en un historial.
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

beforeEach(() => store.clear());

describe("modo demo: historial de precios de materiales (452)", () => {
  it("registra el alta, los cambios de precio y no registra renombres ni el mismo precio", async () => {
    const m = await db.addMaterialCatalogItem({ name: "Cemento", unit: "saco", unit_price_internal: 200, unit_price_external: 250 });
    expect(await db.getMaterialPriceHistory()).toHaveLength(1);

    await db.updateMaterialCatalogItem(m.id, { name: "Cemento gris", unit: "saco", unit_price_internal: 200, unit_price_external: 250 });
    expect(await db.getMaterialPriceHistory()).toHaveLength(1);

    await db.updateMaterialCatalogItem(m.id, { name: "Cemento gris", unit: "saco", unit_price_internal: 230, unit_price_external: 250 });
    const history = await db.getMaterialPriceHistory();
    expect(history).toHaveLength(2);
    expect(history[0]).toMatchObject({ material_id: m.id, unit_price_internal: 230, previous_internal: 200 });
  });

  it("al borrar el material se borra su historial", async () => {
    const m = await db.addMaterialCatalogItem({ name: "Arena", unit: "m3", unit_price_internal: 100, unit_price_external: 120 });
    await db.updateMaterialCatalogItem(m.id, { name: "Arena", unit: "m3", unit_price_internal: 150, unit_price_external: 120 });
    await db.deleteMaterialCatalogItem(m.id);
    expect(await db.getMaterialPriceHistory()).toEqual([]);
  });
});
