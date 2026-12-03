import { beforeEach, describe, expect, it } from "vitest";

// 451, modo demo (espejo de la función edge avance-obra y de la migración 0151): enlace de avance de obra para el cliente.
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
  put("acl_local_remodel_projects", [{ id: "rp1", name: "Cocina y baño", area_m2: 40, notes: "interno: el cliente es difícil", materials: [{ name: "Cemento" }] }]);
  put("acl_local_remodel_progress", [
    { id: "e1", remodel_project_id: "rp1", entry_type: "avance", file_path: "data:image/png;base64,AAA", note: "Piso listo", created_at: "2026-12-01T10:00:00Z" },
    { id: "e2", remodel_project_id: "rp1", entry_type: "recibo", file_path: "data:image/png;base64,BBB", note: "Cemento $4,500", created_at: "2026-12-02T10:00:00Z" },
    { id: "e3", remodel_project_id: "rp1", entry_type: "avance", file_path: "data:image/png;base64,CCC", note: null, created_at: "2026-12-03T10:00:00Z" },
  ]);
});

describe("modo demo: avance de obra para el cliente (451)", () => {
  it("el cliente ve solo las fotos de avance, en orden, con el nombre del proyecto", async () => {
    const link = await db.createRemodelShareLink("rp1", 30);
    const seen = await db.getPublicRemodelProgress(link.token);
    expect(seen.project).toEqual({ name: "Cocina y baño" });
    expect(seen.entries.map((e) => e.id)).toEqual(["e1", "e3"]);
    const text = JSON.stringify(seen);
    expect(text).not.toContain("Cemento");
    expect(text).not.toContain("difícil");
    expect(text).not.toContain("BBB");
  });

  it("un enlace revocado, vencido, inventado o mal formado no muestra nada", async () => {
    const link = await db.createRemodelShareLink("rp1", 30);
    await db.revokeRemodelShareLink(link.token);
    expect(await db.getPublicRemodelProgress(link.token)).toBeNull();

    const vivo = await db.createRemodelShareLink("rp1", 30);
    put("acl_local_remodel_share_links", get("acl_local_remodel_share_links").map((l) => (l.token === vivo.token ? { ...l, expires_at: "2020-01-01T00:00:00Z" } : l)));
    expect(await db.getPublicRemodelProgress(vivo.token)).toBeNull();

    expect(await db.getPublicRemodelProgress("0123456789abcdef0123456789abcdef")).toBeNull();
    expect(await db.getPublicRemodelProgress("corto")).toBeNull();
  });

  it("lista los enlaces del proyecto y los borra con él", async () => {
    await db.createRemodelShareLink("rp1", 90);
    await db.createRemodelShareLink("rp1", 30);
    expect(await db.getRemodelShareLinks("rp1")).toHaveLength(2);
    expect(await db.getRemodelShareLinks("otro")).toHaveLength(0);
    await db.deleteRemodelProject("rp1");
    expect(await db.getRemodelShareLinks("rp1")).toHaveLength(0);
  });
});
