import { beforeEach, describe, expect, it } from "vitest";

// 464, modo demo: las preferencias de avisos se guardan limpias en el navegador.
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

describe("modo demo: mis avisos (464)", () => {
  it("sin nada guardado no hay avisos silenciados", async () => {
    expect(await db.getNotificationPrefs()).toEqual({ muted: [] });
  });
  it("guarda lo silenciado y descarta lo desconocido o repetido", async () => {
    await db.saveNotificationPrefs(["push_messages", "inventado", "push_messages", "digest_agenda"]);
    expect(await db.getNotificationPrefs()).toEqual({ muted: ["push_messages", "digest_agenda"] });
    await db.saveNotificationPrefs([]);
    expect(await db.getNotificationPrefs()).toEqual({ muted: [] });
  });
});
