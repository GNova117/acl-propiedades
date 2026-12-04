import { useEffect, useState, useSyncExternalStore } from "react";
import { db } from "./dataStore";
import { CITIES_SETTING_KEY, getLandingCities, setLandingCities, subscribeLandingCities } from "./zoneLandingPages";

// 506: las ciudades con página propia vienen de `site_settings` (clave `cities`, se edita en /admin/sitio). Se piden una vez por
// visita; la última lista se recuerda en el navegador para que el pie y las páginas por zona no esperen la red.
const CACHE_KEY = "acl_landing_cities";
const TIMEOUT_MS = 1500;
let inFlight = null;
let loaded = false;

function applyCached() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) setLandingCities(JSON.parse(raw));
  } catch {
    /* sin almacenamiento o dato dañado: se queda la de arranque */
  }
}
applyCached();

export function cacheLandingCities(list) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(list));
  } catch {
    /* sin almacenamiento */
  }
}

function load() {
  if (loaded) return Promise.resolve();
  if (!inFlight) {
    inFlight = Promise.resolve()
      .then(() => db.getSiteSetting(CITIES_SETTING_KEY))
      .then((value) => {
        setLandingCities(value);
        cacheLandingCities(getLandingCities());
        loaded = true;
      })
      .catch(() => {})
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

// Tras guardar en el panel: se aplica la lista nueva y la próxima lectura ya la trae.
export function applySavedCities(list) {
  setLandingCities(list);
  cacheLandingCities(getLandingCities());
  loaded = true;
}

// { cities, ready }: la lista vigente y si ya llegó la de la base (o pasó 1.5 s). `ready` evita decir «no existe esa ciudad» a una
// dirección de una ciudad nueva antes de saber cuáles hay.
export function useLandingCities() {
  const cities = useSyncExternalStore(subscribeLandingCities, getLandingCities, getLandingCities);
  const [ready, setReady] = useState(loaded);
  useEffect(() => {
    if (loaded) return undefined;
    let active = true;
    const timer = setTimeout(() => active && setReady(true), TIMEOUT_MS);
    load().then(() => active && setReady(true));
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);
  return { cities, ready };
}
