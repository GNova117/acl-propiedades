// 875 y 876: «Casas en venta en Gómez Palacio», como la gente busca. Encabezado de un listado según sus filtros y páginas por tipo,
// operación y ciudad («/propiedades/zona/gomez-palacio/casas-en-venta»), que existen para Google cuando hay al menos tres. Funciones puras.
import { normalizeOperation } from "./operationType.js";
import { propertyMatchesCity, slugify } from "./zoneLandingPages.js";

export const MIN_TYPE_CITY_LISTINGS = 3;

export const TYPE_SLUGS = {
  casa: "casas",
  departamento: "departamentos",
  terreno: "terrenos",
  local_comercial: "locales-comerciales",
  nave_industrial: "naves-industriales",
};

export function parseTypeSlug(slug) {
  const match = /^(.+)-en-(venta|renta)$/.exec(String(slug || ""));
  const type = match && Object.keys(TYPE_SLUGS).find((key) => TYPE_SLUGS[key] === match[1]);
  return type ? { type, operation: match[2] } : null;
}

export const typeCityPath = (city, type, operation) => `/propiedades/zona/${slugify(city)}/${TYPE_SLUGS[type]}-en-${operation}`;

export const countTypeCity = (rows, city, type, operation) =>
  (rows || []).filter(
    (row) => row.status === "disponible" && row.active !== false && row.type === type && (normalizeOperation(row.operation_type) || "venta") === operation && propertyMatchesCity(row, city),
  ).length;

// Las páginas de una ciudad que sí tienen suficiente, de más a menos.
export function typeCityPages(rows, city) {
  return Object.keys(TYPE_SLUGS)
    .flatMap((type) => ["venta", "renta"].map((operation) => ({ type, operation, count: countTypeCity(rows, city, type, operation), path: typeCityPath(city, type, operation) })))
    .filter((page) => page.count >= MIN_TYPE_CITY_LISTINGS)
    .sort((a, b) => b.count - a.count);
}

// «Casas en renta en Lerdo» a partir de lo que esté puesto; `t` es el traductor.
export function listingHeading(t, { type, operation, place }) {
  let text = t(`listing.types.${TYPE_SLUGS[type] ? type : "any"}`);
  if (operation === "venta" || operation === "renta") text = t(`listing.${operation}`, { what: text });
  return place ? t("listing.place", { what: text, place }) : text;
}
