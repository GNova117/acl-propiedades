import { useEffect, useState } from "react";
import { db } from "./dataStore";
import { SEASON_SETTING_KEY, cacheSeasonMode, normalizeSeasonMode, readCachedSeasonMode } from "./siteSettings";

const TIMEOUT_MS = 1500;
let inFlight = null;
let fresh = null; // { mode, at } de esta visita

// Una sola petición por visita (la guirnalda y la lluvia la piden a la vez).
function loadSeasonMode() {
  if (fresh) return Promise.resolve(fresh.mode);
  if (!inFlight) {
    inFlight = Promise.resolve()
      .then(() => db.getSiteSetting(SEASON_SETTING_KEY))
      .then((value) => {
        const mode = normalizeSeasonMode(value);
        fresh = { mode, at: Date.now() };
        cacheSeasonMode(mode);
        return mode;
      })
      .catch(() => null)
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

// El modo de temporada del panel. Arranca con el último valor recordado (sin esperar la red) y se corrige al llegar el real;
// `settled` avisa cuando ya llegó (o pasó 1.5 s): lo usa la lluvia de partículas para no empezar con un dato viejo.
export function useSeasonMode() {
  const [state, setState] = useState(() => ({ mode: fresh?.mode ?? readCachedSeasonMode(), settled: Boolean(fresh) }));
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => active && setState((prev) => (prev.settled ? prev : { ...prev, settled: true })), TIMEOUT_MS);
    loadSeasonMode().then((mode) => {
      if (active) setState({ mode: mode ?? readCachedSeasonMode(), settled: true });
    });
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);
  return state;
}

// Tras guardar en el panel: la próxima lectura trae el valor nuevo.
export function resetSeasonModeCache() {
  fresh = null;
  inFlight = null;
}
