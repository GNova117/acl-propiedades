// 707: filtros de la lista de desarrollos (ciudad, precio máximo, año de entrega y orden). Se muestran cuando hay más de seis.
import { developmentStats } from "./developments.js";

export const MIN_TO_FILTER = 7;
export const EMPTY_LIST_FILTERS = { zone: "", maxPrice: "", year: "", sort: "" };

const yearOf = (development) => String(development.delivery_date || "").slice(0, 4);
const unique = (values) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));

export const listOptions = (developments) => ({
  zones: unique(developments.map((d) => String(d.zone || "").trim())),
  years: unique(developments.map(yearOf)),
});

export function filterDevelopmentList(developments, { zone, maxPrice, year, sort }) {
  const price = (d) => developmentStats(d).fromPrice;
  const list = developments
    .filter((d) => !zone || String(d.zone || "").trim() === zone)
    .filter((d) => !year || yearOf(d) === year)
    // Sin unidades disponibles no hay precio: con un tope de precio no salen.
    .filter((d) => !maxPrice || (price(d) != null && price(d) <= Number(maxPrice)));
  if (sort === "price") list.sort((a, b) => (price(a) ?? Infinity) - (price(b) ?? Infinity));
  if (sort === "delivery") list.sort((a, b) => String(a.delivery_date || "9999").localeCompare(String(b.delivery_date || "9999")));
  return list;
}
