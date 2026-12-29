// @ts-check
import { manifestFor } from "./manifest";

// El navegador avisa UNA vez, al cargar la página, que la app se puede instalar (`beforeinstallprompt`). Si nadie lo guarda en ese
// momento, se pierde: por eso el botón «Instalar app» del panel no salía al iniciar sesión (el aviso llegaba en la pantalla de
// login, antes de que el botón existiera). Aquí se escucha desde el arranque (main.jsx) y lo usan todos los que ofrecen instalar.
//
// El aviso es de UNA de las dos apps (ver lib/manifest.js): si llegó en el sitio público no sirve para instalar el CRM, así que se
// guarda con el manifiesto que estaba enlazado y solo se ofrece en esa misma zona.

/** @typedef {Event & { prompt: () => Promise<void> | void, userChoice: Promise<{ outcome: string }> }} InstallEvent */
/** @typedef {{ event: InstallEvent | null, manifest: string, installed: string }} InstallState */

/** @param {Window} [win] */
export function isStandalone(win = window) {
  return Boolean(win.matchMedia?.("(display-mode: standalone)").matches) || /** @type {any} */ (win.navigator).standalone === true;
}

export function createInstallStore() {
  /** @type {InstallState} */
  let state = { event: null, manifest: "", installed: "" };
  /** @type {Set<() => void>} */
  const listeners = new Set();
  /** @param {Partial<InstallState>} next */
  const set = (next) => {
    state = { ...state, ...next };
    listeners.forEach((fn) => fn());
  };

  return {
    getState: () => state,
    /** @param {() => void} fn */
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    /** @param {Window} [win] */
    start(win = window) {
      win.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault();
        const linked = win.document.querySelector('link[rel="manifest"]')?.getAttribute("href");
        set({ event: /** @type {InstallEvent} */ (event), manifest: linked || manifestFor(win.location.pathname) });
      });
      win.addEventListener("appinstalled", () => set({ event: null, installed: manifestFor(win.location.pathname) }));
    },
    // Abre la ventana de instalar del navegador. Cada aviso sirve una sola vez, aceptado o no. → "accepted" | "dismissed" | null
    async install() {
      const { event } = state;
      if (!event) return null;
      set({ event: null });
      try {
        await event.prompt();
        return (await event.userChoice).outcome;
      } catch {
        return null;
      }
    },
  };
}

export const installStore = createInstallStore();

/**
 * Lo que puede hacer quien está en `pathname` con el estado guardado.
 * @param {InstallState} state @param {string} pathname
 */
export function installStatus(state, pathname) {
  const wanted = manifestFor(pathname);
  return { canPrompt: Boolean(state.event) && state.manifest === wanted, justInstalled: state.installed === wanted };
}
