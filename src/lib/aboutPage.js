// @ts-check
// «Nosotros»: el mapa de los municipios donde se trabaja y los textos que se escriben como lista (valores, certificaciones).
import { slugify } from "./zoneLandingPages.js";

export const ABOUT_PHOTO_KEY = "about_photo";

/** Lo guardado en `site_settings` (clave `about_photo`) → la dirección de la foto, o "" si no hay o el dato está dañado. @param {unknown} value */
export function aboutPhotoUrl(value) {
  const url = value && typeof value === "object" ? /** @type {any} */ (value).url : "";
  return typeof url === "string" && /^(https:\/\/|data:image\/)/.test(url) ? url : "";
}

// Cabeceras municipales [lat, lng] y de qué lado del punto va el nombre: Torreón, Gómez Palacio y Lerdo están pegadas y, con el
// nombre siempre a la derecha, se encimarían.
/** @type {Record<string, { at: [number, number], label: "right" | "left-up" | "left-down" | "right-down" | "above" }>} */
const PLACES = {
  torreon: { at: [25.5439, -103.4189], label: "right-down" },
  "gomez-palacio": { at: [25.5611, -103.4983], label: "left-up" },
  lerdo: { at: [25.5361, -103.5244], label: "left-down" },
  matamoros: { at: [25.5281, -103.2283], label: "right" },
  "francisco-i-madero": { at: [25.7753, -103.2731], label: "above" },
  "san-pedro": { at: [25.7589, -102.9828], label: "left-down" },
};

// El mapa mide 330 × 240 unidades; la escala es la misma a lo ancho y a lo alto (a esta latitud un grado de longitud mide menos).
export const MAP = Object.freeze({ width: 330, height: 240, scale: 365, lat: 25.7753, lng: -103.5244, x: 126, y: 62 });
const LNG_FACTOR = Math.cos((25.65 * Math.PI) / 180);
const KM_PER_DEGREE = 111.2;

/** [lat, lng] → { x, y } en unidades del mapa. @param {readonly [number, number]} at */
export function projectPlace([lat, lng]) {
  return { x: MAP.x + (lng - MAP.lng) * LNG_FACTOR * MAP.scale, y: MAP.y + (MAP.lat - lat) * MAP.scale };
}

/** Cuántas unidades del mapa son estos kilómetros. @param {number} km */
export const kmToMap = (km) => (km / KM_PER_DEGREE) * MAP.scale;

/** Cuadrícula de coordenadas cada 0.1°: las posiciones de las líneas que caen dentro del mapa. */
export function mapGrid() {
  const vertical = [];
  const horizontal = [];
  for (let i = -1050; i <= -1010; i += 1) {
    const { x } = projectPlace([MAP.lat, i / 10]);
    if (x > 0 && x < MAP.width) vertical.push(x);
  }
  for (let i = 240; i <= 270; i += 1) {
    const { y } = projectPlace([i / 10, MAP.lng]);
    if (y > 0 && y < MAP.height) horizontal.push(y);
  }
  return { vertical, horizontal };
}

/**
 * Las ciudades vigentes del sitio repartidas en las que se saben ubicar en el mapa y las demás (una ciudad agregada en el panel no
 * tiene coordenadas: se enlista debajo, no se inventa dónde está).
 * @param {readonly string[]} cities
 */
export function placeCities(cities) {
  const placed = [];
  const others = [];
  for (const name of cities || []) {
    const slug = slugify(name);
    const place = Object.hasOwn(PLACES, slug) ? PLACES[slug] : null;
    if (place) placed.push({ name, slug, label: place.label, ...projectPlace(place.at) });
    else others.push({ name, slug });
  }
  return { placed, others };
}

/**
 * «Honestidad, Responsabilidad y Compromiso.» → ["Honestidad", "Responsabilidad", "Compromiso"]. Si alguien escribió frases en vez de
 * una lista de palabras devuelve null y el texto se muestra tal cual.
 * @param {string} text
 */
export function splitValues(text) {
  const parts = String(text || "")
    .trim()
    .replace(/\.$/, "")
    .split(/\n|,\s*(?:y|e|and)\s+|,|\s+(?:y|e|and)\s+/i)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2 || parts.some((part) => part.length > 28 || /[.:;]/.test(part))) return null;
  return parts.map((part) => part[0].toLocaleUpperCase("es") + part.slice(1));
}

/** Un renglón por certificación (se quitan guiones o viñetas del inicio). @param {string} text */
export const splitLines = (text) =>
  String(text || "")
    .split("\n")
    .map((line) => line.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean);

// El orden del equipo lo pone la oficina en la ficha de cada asesor (1 sale primero); quien no tiene número va después, por nombre.
/** @param {Array<Record<string, any>> | null | undefined} advisors */
export function sortTeam(advisors) {
  /** @param {Record<string, any>} a */
  const rank = (a) => (Number(a.sort_order) > 0 ? Number(a.sort_order) : Number.MAX_SAFE_INTEGER);
  return [...(advisors || [])].sort((a, b) => rank(a) - rank(b) || String(a.name || "").localeCompare(String(b.name || ""), "es"));
}
