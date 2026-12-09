// Foto o video PROPIO (de La Laguna) para el primer panel de la portada del inicio. Se configura con variables de entorno
// del build (nada de esto va en el código):
//   VITE_HERO_IMAGE_URL   foto que reemplaza la de stock (https://… o una ruta del propio sitio, p. ej. /hero/laguna.jpg)
//   VITE_HERO_VIDEO_URL   video corto en bucle (.mp4 o .webm), sin sonido; se muestra encima de la foto
//   VITE_HERO_POSTER_URL  foto que se ve mientras carga el video (si no, se usa la de arriba)
// Sin ninguna, la portada se ve como siempre. Funciones puras.

const VIDEO_EXT = /\.(mp4|webm)(\?.*)?$/i;

// Solo https o rutas del propio sitio (nunca javascript:, data: ni http suelto).
export function safeMediaUrl(value) {
  const url = String(value ?? "").trim();
  if (!url) return null;
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

export function heroMedia(env = {}) {
  const image = safeMediaUrl(env.VITE_HERO_IMAGE_URL);
  const videoCandidate = safeMediaUrl(env.VITE_HERO_VIDEO_URL);
  const video = videoCandidate && VIDEO_EXT.test(videoCandidate) ? videoCandidate : null;
  const poster = safeMediaUrl(env.VITE_HERO_POSTER_URL) || image;
  return { image, video, poster };
}

// 547: la foto de stock de siempre (antes iba en Home.css como fondo de 1,800 px para cualquier pantalla).
export const STOCK_HERO_IMAGE = "https://images.unsplash.com/photo-1592595896616-c37162298647";
const HERO_WIDTHS = [640, 960, 1280, 1920];
export const HERO_SIZES = "100vw";

// La foto de la portada como <img>: { src, srcSet?, sizes? }. Si es de Unsplash, se piden varios anchos y el navegador elige
// el que le alcanza (en un celular, 960 o 1280 px en vez de 1,800) en el formato más ligero que acepte (`auto=format`).
// De otro sitio, solo `src`. Sin foto propia, la de stock.
export function heroPhoto(env = {}) {
  const url = heroMedia(env).image || STOCK_HERO_IMAGE;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { src: url };
  }
  if (parsed.hostname !== "images.unsplash.com") return { src: url };
  const at = (width) => {
    const variant = new URL(parsed.href);
    variant.searchParams.set("w", String(width));
    variant.searchParams.set("q", "75");
    variant.searchParams.set("auto", "format");
    return variant.href;
  };
  return { src: at(1280), srcSet: HERO_WIDTHS.map((width) => `${at(width)} ${width}w`).join(", "), sizes: HERO_SIZES };
}

// Encabezado `Link` para que el navegador pida la foto en cuanto llega el HTML del inicio, sin esperar a que la app la pinte
// (lo pone middleware.js solo en «/»). Con `imagesrcset`/`imagesizes` iguales a los del <img>, el navegador baja una sola vez
// la misma variante que después usa la página.
export function heroPreloadLink(photo) {
  if (!photo?.src) return null;
  const parts = [`<${photo.src}>`, "rel=preload", "as=image", "fetchpriority=high"];
  if (photo.srcSet) parts.push(`imagesrcset="${photo.srcSet}"`, `imagesizes="${photo.sizes}"`);
  return parts.join("; ");
}

// ¿Conviene reproducir el video? No con «reducir movimiento» (accesibilidad), ni con ahorro de datos, ni con conexión
// lenta: en esos casos se queda la foto.
export function shouldPlayVideo({ reducedMotion = false, saveData = false, effectiveType = "4g" } = {}) {
  if (reducedMotion || saveData) return false;
  return !["slow-2g", "2g", "3g"].includes(String(effectiveType));
}

// Lee lo del navegador (con comprobaciones: no todos los navegadores traen la API de conexión).
export function browserVideoConditions(win = typeof window !== "undefined" ? window : undefined) {
  const connection = win?.navigator?.connection;
  return {
    reducedMotion: Boolean(win?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches),
    saveData: Boolean(connection?.saveData),
    effectiveType: connection?.effectiveType || "4g",
  };
}
