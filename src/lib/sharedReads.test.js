import { describe, expect, it, vi } from "vitest";
import { copyResult, isSharedRead, shareReads } from "./sharedReads";
import { isWriteMethod } from "./readOnlyMode";

// Un backend falso: cada lectura cuenta cuántas veces se llamó y responde cuando se le indica.
function fakeBackend() {
  const calls = { getProspects: 0, getProperties: 0, addProspect: 0, getCurrentSession: 0 };
  const pending = [];
  const backend = {
    rows: [{ id: 1, name: "Ana" }],
    getProspects() {
      calls.getProspects += 1;
      return new Promise((resolve) => pending.push(() => resolve(this.rows)));
    },
    getProperties(filters) {
      calls.getProperties += 1;
      return Promise.resolve([{ id: "p1", filters }]);
    },
    async addProspect(row) {
      calls.addProspect += 1;
      this.rows = [...this.rows, row];
      return row;
    },
    getCurrentSession() {
      calls.getCurrentSession += 1;
      return Promise.resolve({ user: "x" });
    },
    getUsingThis() {
      return this.getProperties({ via: "this" });
    },
    mode: "local",
  };
  const flush = () => pending.splice(0).forEach((resolve) => resolve());
  return { backend, calls, flush };
}

describe("shareReads", () => {
  it("dos lecturas iguales al mismo tiempo hacen una sola consulta", async () => {
    const { backend, calls, flush } = fakeBackend();
    const { backend: db } = shareReads(backend, { isWrite: isWriteMethod });
    const a = db.getProspects();
    const b = db.getProspects();
    await Promise.resolve();
    flush();
    expect(await a).toEqual([{ id: 1, name: "Ana" }]);
    expect(await b).toEqual([{ id: 1, name: "Ana" }]);
    expect(calls.getProspects).toBe(1);
  });

  it("cada quien recibe su propia copia (ordenar o cambiar una no afecta a la otra)", async () => {
    const { backend, flush } = fakeBackend();
    backend.rows = [{ id: 2 }, { id: 1 }];
    const { backend: db } = shareReads(backend, { isWrite: isWriteMethod });
    const a = db.getProspects();
    const b = db.getProspects();
    await Promise.resolve();
    flush();
    const [first, second] = await Promise.all([a, b]);
    first.sort((x, y) => x.id - y.id);
    first[0].name = "cambiado";
    expect(second).toEqual([{ id: 2 }, { id: 1 }]);
    expect(first).not.toBe(second);
  });

  it("no es una caché: cuando la primera ya respondió, la siguiente sale nueva", async () => {
    const { backend, calls, flush } = fakeBackend();
    const { backend: db } = shareReads(backend, { isWrite: isWriteMethod });
    const a = db.getProspects();
    await Promise.resolve();
    flush();
    await a;
    const b = db.getProspects();
    await Promise.resolve();
    flush();
    await b;
    expect(calls.getProspects).toBe(2);
  });

  it("argumentos distintos son consultas distintas", async () => {
    const { backend, calls } = fakeBackend();
    const { backend: db } = shareReads(backend, { isWrite: isWriteMethod });
    await Promise.all([db.getProperties({ activeOnly: true }), db.getProperties({ activeOnly: false }), db.getProperties({ activeOnly: true })]);
    expect(calls.getProperties).toBe(2);
  });

  it("una escritura olvida lo que iba en camino: lo que se lea después ya incluye el cambio", async () => {
    const { backend, calls, flush } = fakeBackend();
    const { backend: db } = shareReads(backend, { isWrite: isWriteMethod });
    const before = db.getProspects();
    await db.addProspect({ id: 3, name: "Luis" });
    const after = db.getProspects();
    await Promise.resolve();
    flush();
    expect(calls.getProspects).toBe(2);
    expect((await after).map((r) => r.id)).toEqual([1, 3]);
    await before;
  });

  it("forget() hace que la siguiente lectura salga nueva aunque otra vaya en camino", async () => {
    const { backend, calls, flush } = fakeBackend();
    const shared = shareReads(backend, { isWrite: isWriteMethod });
    const a = shared.backend.getProspects();
    shared.forget();
    const b = shared.backend.getProspects();
    await Promise.resolve();
    flush();
    await Promise.all([a, b]);
    expect(calls.getProspects).toBe(2);
    expect(shared.pendingCount()).toBe(0);
  });

  it("si la consulta falla, las dos se enteran y la siguiente vuelve a intentar", async () => {
    let attempt = 0;
    const backend = {
      getZones: vi.fn(() => (++attempt === 1 ? Promise.reject(new Error("sin red")) : Promise.resolve(["ok"]))),
    };
    const { backend: db } = shareReads(backend, { isWrite: isWriteMethod });
    const results = await Promise.allSettled([db.getZones(), db.getZones()]);
    expect(results.map((r) => r.status)).toEqual(["rejected", "rejected"]);
    expect(await db.getZones()).toEqual(["ok"]);
    expect(backend.getZones).toHaveBeenCalledTimes(2);
  });

  it("la sesión, los permisos y los argumentos que no son datos simples no se comparten", async () => {
    const { backend, calls } = fakeBackend();
    const { backend: db } = shareReads(backend, { isWrite: isWriteMethod });
    await Promise.all([db.getCurrentSession(), db.getCurrentSession()]);
    expect(calls.getCurrentSession).toBe(2);
    const file = new Blob(["x"]);
    await Promise.all([db.getProperties({ file }), db.getProperties({ file })]);
    expect(calls.getProperties).toBe(2);
  });

  it("la contraseña del portal se pide cada vez (cada consulta queda registrada)", async () => {
    const getClientPortalPassword = vi.fn(async () => "secreta");
    const { backend: db } = shareReads({ getClientPortalPassword }, { isWrite: isWriteMethod });
    await Promise.all([db.getClientPortalPassword("c-1"), db.getClientPortalPassword("c-1")]);
    expect(getClientPortalPassword).toHaveBeenCalledTimes(2);
  });

  it("los métodos que usan `this` pasan por las lecturas compartidas y lo demás queda igual", async () => {
    const { backend, calls } = fakeBackend();
    const { backend: db } = shareReads(backend, { isWrite: isWriteMethod });
    await Promise.all([db.getUsingThis(), db.getProperties({ via: "this" })]);
    expect(calls.getProperties).toBe(1);
    expect(db.mode).toBe("local");
    expect(db.getProspects).toBe(db.getProspects); // la misma función cada vez (dependencias estables de los efectos)
  });
});

describe("isSharedRead / copyResult", () => {
  it("solo las lecturas get… y no las de sesión", () => {
    expect(isSharedRead("getProspects")).toBe(true);
    expect(isSharedRead("getCurrentSession")).toBe(false);
    expect(isSharedRead("addProspect")).toBe(false);
    expect(isSharedRead("getter")).toBe(false);
  });

  it("copia listas y renglones, deja lo demás igual", () => {
    const row = { id: 1 };
    const date = new Date(0);
    const list = [row, 3, [1, 2]];
    const copy = copyResult(list);
    expect(copy).toEqual(list);
    expect(copy).not.toBe(list);
    expect(copy[0]).not.toBe(row);
    expect(copyResult(date)).toBe(date);
    expect(copyResult(null)).toBe(null);
    expect(copyResult(5)).toBe(5);
  });
});
