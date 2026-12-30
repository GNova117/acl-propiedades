// El listado con los filtros de una alerta guardada (mismos nombres que usa /propiedades y el aviso que se manda).
import { normalizeOperation } from "./operationType";

const LIST_PARAMS = {
  type: "tipo", operation_type: "operacion", tipo_nave: "navetipo", zone: "zona", min_price: "min", max_price: "max", min_area: "minm2",
  max_area: "maxm2", min_bedrooms: "recamaras", min_bathrooms: "banos", min_parking: "estacionamiento",
};

export function alertSearchPath(criteria) {
  const c = criteria || {};
  const params = new URLSearchParams();
  for (const [key, name] of Object.entries(LIST_PARAMS)) {
    const value = key === "operation_type" && c[key] ? normalizeOperation(c[key]) : c[key];
    if (value !== undefined && value !== null && value !== "") params.set(name, String(value));
  }
  if (Array.isArray(c.amenities) && c.amenities.length) params.set("amenidades", c.amenities.join(","));
  const search = params.toString();
  return search ? `/propiedades?${search}` : "/propiedades";
}
