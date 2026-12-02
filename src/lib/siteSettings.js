// Ajustes públicos del sitio (migración 0143, auditoría 453). Hoy: el modo de las decoraciones de temporada.
// El sitio los lee al abrir; el último valor se recuerda en el navegador para pintar sin esperar la red.
import { SEASONS } from "./seasons";

export const SEASON_SETTING_KEY = "season";
export const SEASON_MODE_CACHE_KEY = "acl_season_mode";

// Lo guardado ({ mode }) → "auto" | "off" | id de una temporada que existe. Cualquier otra cosa = "auto".
export function normalizeSeasonMode(value) {
  const mode = typeof value === "string" ? value : value?.mode;
  if (mode === "off" || mode === "auto") return mode;
  return SEASONS.some((s) => s.id === mode) ? mode : "auto";
}

export function readCachedSeasonMode() {
  try {
    return normalizeSeasonMode(localStorage.getItem(SEASON_MODE_CACHE_KEY));
  } catch {
    return "auto";
  }
}

export function cacheSeasonMode(mode) {
  try {
    localStorage.setItem(SEASON_MODE_CACHE_KEY, normalizeSeasonMode(mode));
  } catch {
    /* sin almacenamiento: se pide de nuevo la próxima vez */
  }
}

// Qué temporada se vería con ese modo en esa fecha (para decirlo en el panel).
export function describeSeasonMode(mode, getActive, date = new Date()) {
  const season = getActive(date, normalizeSeasonMode(mode));
  return season ? season.id : null;
}
