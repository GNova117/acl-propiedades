import { describe, expect, it, vi } from "vitest";
import { createInstallStore, installStatus } from "./installPrompt";
import { ADMIN_MANIFEST, PUBLIC_MANIFEST } from "./manifest";

const fakeWindow = (pathname, manifest) => {
  const win = new EventTarget();
  win.location = { pathname };
  win.document = { querySelector: () => ({ getAttribute: () => manifest }) };
  return win;
};
const promptEvent = (outcome = "accepted") =>
  Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt: vi.fn(), userChoice: Promise.resolve({ outcome }) });

describe("installPrompt", () => {
  it("guarda el aviso que llega en el login y sirve al entrar al panel, una sola vez", async () => {
    const win = fakeWindow("/admin/login", ADMIN_MANIFEST);
    const store = createInstallStore();
    const listener = vi.fn();
    store.start(win);
    store.subscribe(listener);
    const event = promptEvent();
    win.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(installStatus(store.getState(), "/admin")).toEqual({ canPrompt: true, justInstalled: false });

    expect(await store.install()).toBe("accepted");
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(installStatus(store.getState(), "/admin").canPrompt).toBe(false);
    expect(await store.install()).toBeNull();
  });

  it("el aviso de la app pública no se ofrece como si fuera el del CRM, ni al revés", () => {
    const win = fakeWindow("/", PUBLIC_MANIFEST);
    const store = createInstallStore();
    store.start(win);
    win.dispatchEvent(promptEvent());
    expect(installStatus(store.getState(), "/propiedades").canPrompt).toBe(true);
    expect(installStatus(store.getState(), "/admin").canPrompt).toBe(false);
  });

  it("al terminar de instalar deja de ofrecerla solo en esa zona", () => {
    const win = fakeWindow("/admin/descargar", ADMIN_MANIFEST);
    const store = createInstallStore();
    store.start(win);
    win.dispatchEvent(promptEvent());
    win.dispatchEvent(new Event("appinstalled"));
    expect(installStatus(store.getState(), "/admin")).toEqual({ canPrompt: false, justInstalled: true });
    expect(installStatus(store.getState(), "/").justInstalled).toBe(false);
  });
});
