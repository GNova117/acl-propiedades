import { useEffect } from "react";
import { db } from "./dataStore";
import { SITE_TEXTS_KEY, applySiteTexts } from "./siteTexts";

// 457: los textos editables vienen de `site_settings` (clave `texts`, se editan en /admin/sitio). Se piden una vez por visita; lo último
// que se supo se recuerda en el navegador y se aplica al abrir, así el inicio no parpadea con el texto de fábrica. Al aplicarlos,
// i18next avisa a los componentes (`react.bindI18nStore: "added"`), así que no hace falta nada más para repintar.
const CACHE_KEY = "acl_site_texts";
let inFlight = null;
let loaded = false;

function applyCached() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) applySiteTexts(JSON.parse(raw));
  } catch {
    /* sin almacenamiento o dato dañado: se queda lo de fábrica */
  }
}
applyCached();

function cache(value) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(value ?? {}));
  } catch {
    /* sin almacenamiento */
  }
}

function load() {
  if (loaded) return Promise.resolve();
  if (!inFlight) {
    inFlight = Promise.resolve()
      .then(() => db.getSiteSetting(SITE_TEXTS_KEY))
      .then(async (value) => {
        await applySiteTexts(value);
        cache(value);
        loaded = true;
      })
      .catch(() => {})
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

// Tras guardar en el panel: se aplica lo nuevo y la próxima lectura ya lo trae.
export async function applySavedSiteTexts(value) {
  await applySiteTexts(value);
  cache(value);
  loaded = true;
}

export function useSiteTexts() {
  useEffect(() => {
    load();
  }, []);
}
