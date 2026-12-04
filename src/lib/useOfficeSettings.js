import { useEffect, useSyncExternalStore } from "react";
import { db } from "./dataStore";
import { getOfficeVersion, subscribeOffice } from "./office";
import { OFFICE_SETTING_KEY, applyOfficeSettings } from "./officeSettings";

// 456: los datos del negocio vienen de `site_settings` (clave `office`, se editan en /admin/sitio). Se piden una vez por visita; lo
// último que se supo se recuerda en el navegador y se aplica al abrir, así el teléfono y el horario no esperan la red.
const CACHE_KEY = "acl_office_settings";
let inFlight = null;
let loaded = false;

function applyCached() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) applyOfficeSettings(JSON.parse(raw));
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
      .then(() => db.getSiteSetting(OFFICE_SETTING_KEY))
      .then((value) => {
        applyOfficeSettings(value);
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
export function applySavedOffice(value) {
  applyOfficeSettings(value);
  cache(value);
  loaded = true;
}

// `load()` pide una sola vez por visita; esto además vuelve a pintar a quien lo use cuando cambian los datos. Devuelve un número que cambia con ellos.
export function useOfficeSettings() {
  useEffect(() => {
    load();
  }, []);
  return useSyncExternalStore(subscribeOffice, getOfficeVersion, getOfficeVersion);
}
