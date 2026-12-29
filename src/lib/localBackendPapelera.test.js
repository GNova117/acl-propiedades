import { beforeEach, describe, expect, it } from "vitest";

// Modo demo: papelera de clientes, documentos y mensajes (986, 1006, 1017), precio al vender (1080) y último administrador (1161).
const store = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
  dispatchEvent: () => true,
};
globalThis.localStorage = globalThis.window.localStorage;

const { localBackend: db } = await import("./localBackend");
const { mainAfterRemove } = await import("./imageOrder");

beforeEach(() => store.clear());

describe("papelera", () => {
  it("un cliente sale de la lista, se ve en la papelera y regresa", async () => {
    const client = await db.addClient({ name: "Ana Prueba", type: "comprador" });
    await db.trashClient(client.id);
    expect((await db.getClients()).map((c) => c.id)).not.toContain(client.id);
    expect((await db.getClients({ trashed: true })).map((c) => c.id)).toEqual([client.id]);
    await db.restoreClient(client.id);
    expect((await db.getClients()).map((c) => c.id)).toContain(client.id);
  });

  it("un mensaje en la papelera no cuenta como nuevo", async () => {
    await db.submitContactMessage({ name: "Beto", email: "beto@ejemplo.mx", message: "Hola" });
    const [message] = await db.getContactMessages();
    await db.trashContactMessage(message.id);
    expect(await db.getContactMessages()).toEqual([]);
    expect(await db.countNewContactMessages()).toBe(0);
    await db.restoreContactMessage(message.id);
    expect(await db.countNewContactMessages()).toBe(1);
  });

  it("un documento va a la papelera y regresa; borrarlo para siempre lo quita", async () => {
    store.set("acl_local_client_documents", JSON.stringify([{ id: "d1", client_id: "c1", doc_type: "ine", file_path: "data:,x", captured_at: "2026-01-01" }]));
    await db.trashClientDocument("d1");
    expect(await db.getClientDocuments("c1")).toEqual([]);
    await db.restoreClientDocument("d1");
    expect(await db.getClientDocuments("c1")).toHaveLength(1);
    await db.trashClientDocument("d1");
    await db.deleteTrashedClientDocument("d1");
    expect(await db.getTrashedClientDocuments("c1")).toEqual([]);
  });
});

describe("otras protecciones", () => {
  it("la venta guarda el precio de lista de ese día", async () => {
    const [property] = await db.getProperties({});
    const venta = await db.saveVenta(property.id, { advisor_id: null, fecha_venta: "2026-12-29" });
    expect(venta.precio_lista).toBe(property.price);
  });

  it("no se puede quitar al último administrador", async () => {
    const access = await db.getAccess();
    const admins = access.filter((a) => a.role?.sections?.includes("roles"));
    for (const a of admins.slice(1)) await db.deleteAccess(a.id);
    await expect(db.deleteAccess(admins[0].id)).rejects.toThrow("al menos un administrador");
  });

  it("al quitar una foto, la principal sigue siendo la misma", () => {
    expect(mainAfterRemove(3, 1)).toBe(2);
    expect(mainAfterRemove(1, 3)).toBe(1);
    expect(mainAfterRemove(2, 2)).toBe(0);
  });
});
