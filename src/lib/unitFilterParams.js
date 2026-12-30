// 703: los filtros de lotes y departamentos viven en la dirección, para poder mandar «lotes de más de 200 m² disponibles».
import { emptyUnitFilters, UNIT_SORT_OPTIONS } from "./developments.js";

// [filtro, parámetro de la URL]
const PARAMS = [
  ["model", "modelo"],
  ["bedrooms", "recamaras"],
  ["floorFrom", "piso"],
  ["section", "etapa"],
  ["block", "manzana"],
  ["minLand", "terreno"],
  ["maxPrice", "precio"],
];
const NUMERIC = new Set(["bedrooms", "floorFrom", "minLand", "maxPrice"]);
export const UNIT_FILTER_PARAMS = [...PARAMS.map(([, name]) => name), "esquina", "todos", "orden"];

export function unitFiltersFromParams(params, kind = "torre") {
  const filters = emptyUnitFilters(kind);
  for (const [key, name] of PARAMS) {
    const value = params.get(name);
    if (value && (!NUMERIC.has(key) || /^\d+$/.test(value))) filters[key] = value;
  }
  if (params.get("esquina")) filters.premium = true;
  if (params.get("todos")) filters.status = "";
  const sort = params.get("orden");
  if (UNIT_SORT_OPTIONS[kind === "privada" ? "privada" : "torre"].includes(sort)) filters.sortBy = sort;
  return filters;
}

// Devuelve una copia de `params` con los filtros escritos (lo que está en su valor de siempre no se escribe).
export function unitFiltersToParams(params, filters, kind = "torre") {
  const next = new URLSearchParams(params);
  UNIT_FILTER_PARAMS.forEach((name) => next.delete(name));
  for (const [key, name] of PARAMS) if (filters[key] !== "" && filters[key] != null) next.set(name, String(filters[key]));
  if (filters.premium) next.set("esquina", "1");
  if (filters.status === "") next.set("todos", "1");
  if (filters.sortBy !== emptyUnitFilters(kind).sortBy) next.set("orden", filters.sortBy);
  return next;
}
