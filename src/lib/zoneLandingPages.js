import { urlSlug } from "./slug.js";
// Ciudades con página de aterrizaje propia ("/propiedades/zona/:zoneSlug"), el pie del sitio y los grupos de zonas de los formularios.
// 506: ya no están fijas en código. Estas seis (las tres de la 0084 y las de la 0162) son el valor de arranque; el panel (/admin/sitio) guarda la lista vigente en
// `site_settings` (clave `cities`) y useLandingCities la pone aquí al abrir el sitio. Las funciones puras reciben la lista como último
// parámetro (el servidor la pasa explícito: no comparte estado entre visitas); sin él usan la vigente.
export const DEFAULT_LANDING_CITIES = ["Torreón", "Gómez Palacio", "Lerdo", "Matamoros", "Francisco I. Madero", "San Pedro"];
export const MAX_LANDING_CITIES = 12;
export const CITIES_SETTING_KEY = "cities";

export const slugify = urlSlug;

// Lo guardado ({ list } o un arreglo) → lista de nombres válidos: sin vacíos, sin repetidos (ni por mayúsculas o acentos), sin « - »
// (separa ciudad y colonia en el nombre de una zona) y como máximo MAX_LANDING_CITIES. Sin nada válido, las de arranque.
export function normalizeLandingCities(value) {
  const raw = Array.isArray(value) ? value : Array.isArray(value?.list) ? value.list : null;
  if (!raw) return DEFAULT_LANDING_CITIES;
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const name = item.replace(/\s+/g, " ").trim();
    const slug = slugify(name);
    if (!name || name.length > 40 || name.includes(" - ") || !slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push(name);
    if (out.length >= MAX_LANDING_CITIES) break;
  }
  return out.length ? out : DEFAULT_LANDING_CITIES;
}

// Lista vigente en esta visita (la lee cada función que no recibe una). Se cambia con setLandingCities; quien pinta se suscribe con
// subscribeLandingCities (ver useLandingCities).
let activeCities = DEFAULT_LANDING_CITIES;
const listeners = new Set();
export const getLandingCities = () => activeCities;
export function setLandingCities(value) {
  const next = normalizeLandingCities(value);
  if (next.length === activeCities.length && next.every((city, i) => city === activeCities[i])) return false;
  activeCities = next;
  listeners.forEach((listener) => listener());
  return true;
}
export function subscribeLandingCities(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function findCityBySlug(slug, cities = activeCities) {
  return cities.find((city) => slugify(city) === slug) || null;
}

// property.zone se captura desde /admin/zonas, donde cada zona es "Ciudad"
// (p. ej. "Torreón") o "Ciudad - Colonia" (p. ej. "Torreón - Las Villas") —
// siempre con la ciudad como lo primero. No se usa property.address: es
// texto libre y puede mencionar otra ciudad de pasada (p. ej. una propiedad
// en Lerdo con dirección "Carretera Lerdo-Torreón" no está en Torreón).
export function propertyMatchesCity(property, city) {
  if (!property || !city) return false;
  const zone = (property.zone || "").trim().toLowerCase();
  if (!zone) return false;
  const normalizedCity = city.trim().toLowerCase();
  return zone === normalizedCity || zone.startsWith(`${normalizedCity} - `);
}

// ── Páginas por colonia ("/propiedades/zona/torreon/las-villas") ──

// "Torreón - Las Villas" → { city: "Torreón", colony: "Las Villas" }; la zona de ciudad sola ("Torreón") o una zona que
// no sigue el patrón → null (no tiene página de colonia).
export function splitColonyZone(zoneName, cities = activeCities) {
  const name = String(zoneName || "").trim();
  for (const city of cities) {
    const prefix = `${city} - `;
    if (name.toLowerCase().startsWith(prefix.toLowerCase())) {
      const colony = name.slice(prefix.length).trim();
      return colony ? { city, colony } : null;
    }
  }
  return null;
}

export function colonyPath(zoneName, cities = activeCities) {
  const parts = splitColonyZone(zoneName, cities);
  if (!parts) return null;
  return `/propiedades/zona/${slugify(parts.city)}/${slugify(parts.colony)}`;
}

// Nombre de zona (como está en el catálogo de /admin/zonas) que corresponde a la ciudad y colonia de la dirección.
// `zoneNames`: nombres de zona del catálogo. null si no existe.
export function findColonyZone(zoneNames, citySlug, colonySlug, cities = activeCities) {
  if (!citySlug || !colonySlug) return null;
  return (
    (zoneNames || []).find((name) => {
      const parts = splitColonyZone(name, cities);
      return parts && slugify(parts.city) === citySlug && slugify(parts.colony) === colonySlug;
    }) || null
  );
}

export function propertyMatchesZone(property, zoneName) {
  const zone = String(property?.zone || "").trim().toLowerCase();
  return Boolean(zone) && zone === String(zoneName || "").trim().toLowerCase();
}

// Colonias de una ciudad con propiedades disponibles, de la que más tiene a la que menos (y por nombre).
// → [{ zone, colony, count, path }]
export function coloniesWithListings(properties, city, cities = activeCities) {
  const counts = new Map();
  for (const property of properties || []) {
    if (property.status !== "disponible" || property.active === false || !propertyMatchesCity(property, city)) continue;
    const parts = splitColonyZone(property.zone, cities);
    if (!parts) continue;
    const key = `${parts.city} - ${parts.colony}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([zone, count]) => ({ zone, colony: splitColonyZone(zone, cities).colony, count, path: colonyPath(zone, cities) }))
    .sort((a, b) => b.count - a.count || a.colony.localeCompare(b.colony, "es"));
}
