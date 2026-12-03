import { beforeEach, describe, expect, it } from "vitest";

// 466, modo demo (espejo de la migración 0150): operaciones compartidas con otras inmobiliarias.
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

const form = { property_label: "Casa en Lerdo", partner_name: "Inmobiliaria Norte", role: "traen_comprador", partner_pct: 50 };

describe("modo demo: operaciones compartidas (466)", () => {
  it("guarda, lista (la más nueva primero), actualiza y borra", async () => {
    const a = await db.addSharedOperation(form);
    await new Promise((r) => setTimeout(r, 5));
    const b = await db.addSharedOperation({ ...form, partner_name: "Asesor Sur" });
    expect((await db.getSharedOperations()).map((r) => r.id)).toEqual([b.id, a.id]);

    const cerrada = await db.updateSharedOperation(a.id, { ...form, status: "cerrada", commission_amount: 80000 });
    expect(cerrada).toMatchObject({ status: "cerrada", commission_amount: 80000, paid_on: null });

    await db.deleteSharedOperation(b.id);
    expect((await db.getSharedOperations()).map((r) => r.id)).toEqual([a.id]);
  });

  it("rechaza lo que la base rechazaría", async () => {
    await expect(db.addSharedOperation({ ...form, partner_pct: 0 })).rejects.toThrow("range");
    await expect(db.addSharedOperation({ ...form, status: "cerrada" })).rejects.toThrow("needed");
    await expect(db.addSharedOperation({ ...form, status: "pagada", commission_amount: 10 })).rejects.toThrow("required");
    await expect(db.updateSharedOperation("no-existe", form)).rejects.toThrow("no encontrada");
  });
});
