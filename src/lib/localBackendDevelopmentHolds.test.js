import { beforeEach, describe, expect, it } from "vitest";

// Modo demo (espejo de development_holds de la migración 0159): mismas validaciones que la base, un solo apartado vigente
// por unidad, no se aparta lo que no existe ni lo vendido, y la unidad del desarrollo cambia de estatus con el apartado.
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

const DEV = "dev-privada-los-encinos";
const nextWeek = new Date(Date.now() + 7 * 86400000).toLocaleDateString("en-CA");
const unitStatus = async (number) => (await db.getDevelopmentById(DEV)).units.find((u) => u.number === number).status;

beforeEach(() => store.clear());

describe("modo demo: apartados de desarrollos", () => {
  it("trae apartados de ejemplo vigentes, los que vencen antes primero", async () => {
    const vigentes = await db.getDevelopmentHolds();
    expect(vigentes.length).toBeGreaterThanOrEqual(2);
    expect(vigentes.map((h) => h.due_date)).toEqual([...vigentes.map((h) => h.due_date)].sort());
    for (const hold of vigentes) {
      const development = await db.getDevelopmentById(hold.development_id);
      expect(development.units.find((u) => u.number === hold.unit_number).status).toBe("apartada");
    }
  });

  it("apartar deja la unidad apartada; concretar, vendida; cancelar la libera", async () => {
    const free = (await db.getDevelopmentById(DEV)).units.filter((u) => u.status === "disponible");
    const [a, b] = free;
    const hold = await db.addDevelopmentHold(DEV, a.number, { buyerName: "Ana", buyerPhone: "871 111 2222", amount: "20,000", dueDate: nextWeek });
    expect(hold).toMatchObject({ development_id: DEV, unit_number: a.number, buyer_name: "Ana", amount: 20000, status: "vigente" });
    expect(await unitStatus(a.number)).toBe("apartada");
    await expect(db.addDevelopmentHold(DEV, a.number, { buyerName: "Otro", dueDate: nextWeek })).rejects.toThrow("hold:exists");

    await db.setDevelopmentHoldStatus(hold.id, "concretado");
    expect(await unitStatus(a.number)).toBe("vendida");
    await expect(db.addDevelopmentHold(DEV, a.number, { buyerName: "Otro", dueDate: nextWeek })).rejects.toThrow("hold:sold");

    const other = await db.addDevelopmentHold(DEV, b.number, { buyerName: "Beto", dueDate: nextWeek });
    await db.setDevelopmentHoldStatus(other.id, "cancelado");
    expect(await unitStatus(b.number)).toBe("disponible");

    const mine = await db.getDevelopmentHolds(DEV);
    expect(mine.map((h) => h.id)).toEqual(expect.arrayContaining([hold.id, other.id]));
    expect((await db.getDevelopmentHolds()).some((h) => h.id === hold.id || h.id === other.id)).toBe(false);
  });

  it("valida igual que la base", async () => {
    await expect(db.addDevelopmentHold(DEV, "99-99", { buyerName: "Ana", dueDate: nextWeek })).rejects.toThrow("hold:unit");
    await expect(db.addDevelopmentHold(DEV, "3-1", { buyerName: " ", dueDate: nextWeek })).rejects.toThrow("hold:name");
    await expect(db.addDevelopmentHold(DEV, "3-1", { buyerName: "Ana", dueDate: "2020-01-01" })).rejects.toThrow("hold:pastDate");
    const hold = await db.addDevelopmentHold(DEV, "3-1", { buyerName: "Ana", dueDate: nextWeek });
    await expect(db.setDevelopmentHoldStatus(hold.id, "vigente")).rejects.toThrow("hold:status");
  });

  it("borrar el desarrollo borra sus apartados", async () => {
    await db.deleteDevelopment(DEV);
    expect((await db.getDevelopmentHolds()).some((h) => h.development_id === DEV)).toBe(false);
  });
});
