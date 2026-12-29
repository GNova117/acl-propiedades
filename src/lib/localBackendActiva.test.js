import { beforeEach, describe, expect, it } from "vitest";

// 934: prender o apagar «Activa» no debe tocar nada más de la propiedad (antes borraba videos y fotos 360°).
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
const { PROPERTIES } = await import("./seedData");

beforeEach(() => store.clear());

describe("modo demo: interruptor «Activa»", () => {
  it("solo cambia «active»: videos, fotos 360° y fotos se conservan", async () => {
    const [first] = PROPERTIES;
    store.set("acl_local_properties", JSON.stringify([{ ...first, active: true, videos: ["v1", "v2"], tour_360_images: ["t1"] }]));

    await db.setPropertyActive(first.id, false);
    const [saved] = JSON.parse(store.get("acl_local_properties"));

    expect(saved.active).toBe(false);
    expect(saved.videos).toEqual(["v1", "v2"]);
    expect(saved.tour_360_images).toEqual(["t1"]);
    expect(saved.images).toEqual(first.images);
    expect(saved.title).toBe(first.title);
  });

  it("avisa si la propiedad no existe", async () => {
    await expect(db.setPropertyActive("no-existe", true)).rejects.toThrow();
  });
});
