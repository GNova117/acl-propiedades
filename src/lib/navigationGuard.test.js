import { describe, expect, it, vi } from "vitest";
import { guardNavigation, watchBack } from "./navigationGuard";

// Historial de mentira: entradas con `idx`, como las anota el router, y popstate asíncrono como en el navegador.
function setup({ dirty = true, answer = true } = {}) {
  const entries = [{ path: "/admin", idx: 0 }, { path: "/admin/clientes/nuevo", idx: 1 }];
  let at = 1;
  const listeners = [];
  const win = {
    get location() {
      return { pathname: entries[at].path };
    },
    history: {
      get state() {
        return { idx: entries[at].idx };
      },
      go: (delta) => {
        queueMicrotask(() => {
          at += delta;
          const event = { stopped: false, stopImmediatePropagation() { this.stopped = true; } };
          for (const listener of listeners) {
            listener(event);
            if (event.stopped) return;
          }
        });
      },
    },
    addEventListener: (_type, fn) => listeners.push(fn),
  };
  // Como en el sitio: primero el oyente de arranque y después el del router; corren en orden de registro.
  const routerSaw = [];
  watchBack(win);
  win.addEventListener("popstate", () => routerSaw.push(entries[at].path));
  const navigator = {
    push: vi.fn((to) => {
      entries.splice(at + 1, entries.length, { path: to, idx: at + 1 });
      at += 1;
    }),
    replace: vi.fn(),
  };
  const push = navigator.push;
  const state = { dirty };
  const ask = vi.fn(() => Promise.resolve(answer));
  const release = guardNavigation({ navigator, isDirty: () => state.dirty, ask, win });
  return { win, navigator, push, ask, release, state, routerSaw, path: () => entries[at].path };
}
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("guardNavigation", () => {
  it("pregunta antes de ir a otra pantalla y solo va si la persona acepta", async () => {
    const no = setup({ answer: false });
    no.navigator.push("/admin/propiedades");
    await flush();
    expect(no.ask).toHaveBeenCalledTimes(1);
    expect(no.path()).toBe("/admin/clientes/nuevo");

    const yes = setup();
    yes.navigator.push("/admin/propiedades");
    await flush();
    expect(yes.path()).toBe("/admin/propiedades");
  });

  it("sin cambios, en la misma pantalla o hacia el inicio de sesión no pregunta", () => {
    const clean = setup({ dirty: false });
    clean.navigator.push("/admin/propiedades");
    expect(clean.path()).toBe("/admin/propiedades");

    const same = setup();
    same.navigator.push("/admin/clientes/nuevo?paso=2");
    same.navigator.push("/admin/login");
    expect(same.ask).not.toHaveBeenCalled();
    expect(same.push).toHaveBeenCalledTimes(2);
  });

  it("«Atrás»: se queda si contesta que no", async () => {
    const t = setup({ answer: false });
    t.win.history.go(-1);
    await flush();
    await flush();
    expect(t.ask).toHaveBeenCalledTimes(1);
    expect(t.path()).toBe("/admin/clientes/nuevo");
    expect(t.routerSaw).toEqual([]);
  });

  it("«Atrás»: regresa de verdad si contesta que sí", async () => {
    const t = setup();
    t.win.history.go(-1);
    await flush();
    await flush();
    expect(t.path()).toBe("/admin");
    expect(t.routerSaw).toEqual(["/admin"]);
  });

  it("al quitarlo deja el historial como estaba", () => {
    const t = setup();
    t.release();
    expect(t.navigator.push).toBe(t.push);
    t.navigator.push("/admin/propiedades");
    expect(t.ask).not.toHaveBeenCalled();
  });
});
