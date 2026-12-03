import { beforeEach, describe, expect, it } from "vitest";

// 371, modo demo (espejo de la migración 0150): casas abiertas por propiedad.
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
const horas = (h) => new Date(Date.now() + h * 3600e3).toISOString();

beforeEach(() => {
  store.clear();
  put("acl_local_properties", [
    { id: "p1", title: "Casa libre", active: true, status: "disponible" },
    { id: "p2", title: "Casa apartada", active: true, status: "apartada" },
    { id: "p3", title: "Borrador", active: false, status: "disponible" },
  ]);
});

describe("modo demo: casas abiertas (371)", () => {
  it("guarda, lista las próximas y rechaza horarios inválidos", async () => {
    await db.addOpenHouse({ property_id: "p1", starts_at: horas(48), ends_at: horas(51), notes: " Portón azul " });
    await db.addOpenHouse({ property_id: "p1", starts_at: horas(24), ends_at: horas(26) });
    await expect(db.addOpenHouse({ property_id: "p1", starts_at: horas(5), ends_at: horas(2) })).rejects.toThrow("end_before_start");
    await expect(db.addOpenHouse({ property_id: "p1", starts_at: horas(-9), ends_at: horas(-6) })).rejects.toThrow("past");

    const lista = await db.getOpenHouses({ propertyId: "p1" });
    expect(lista).toHaveLength(2);
    expect(lista[0].starts_at < lista[1].starts_at).toBe(true); // la más próxima primero
    expect(lista[1].notes).toBe("Portón azul");
  });

  it("el inicio solo trae las de propiedades activas y disponibles, con su propiedad", async () => {
    await db.addOpenHouse({ property_id: "p1", starts_at: horas(10), ends_at: horas(12) });
    await db.addOpenHouse({ property_id: "p2", starts_at: horas(11), ends_at: horas(13) });
    await db.addOpenHouse({ property_id: "p3", starts_at: horas(12), ends_at: horas(14) });
    const inicio = await db.getUpcomingOpenHouses();
    expect(inicio.map((r) => r.property.title)).toEqual(["Casa libre"]);
  });

  it("las pasadas no salen salvo que el panel las pida; borrar la propiedad las borra", async () => {
    put("acl_local_open_houses", [{ id: "x", property_id: "p1", starts_at: horas(-30), ends_at: horas(-27) }]);
    expect(await db.getOpenHouses({ propertyId: "p1" })).toEqual([]);
    expect(await db.getOpenHouses({ propertyId: "p1", all: true })).toHaveLength(1);
    await db.deleteProperty("p1");
    expect(await db.getOpenHouses({ propertyId: "p1", all: true })).toEqual([]);
  });
});
