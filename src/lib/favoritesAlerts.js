// Avisos de Favoritos: cuántas de tus propiedades guardadas bajaron de precio (rebaja vigente) o ya no están disponibles.
import { getPriceDrop } from "./propertyBadges";

export function favoritesAlerts(properties, now = Date.now()) {
  let dropped = 0;
  let unavailable = 0;
  for (const property of properties || []) {
    if (property?.status && property.status !== "disponible") unavailable += 1;
    else if (getPriceDrop(property, now)) dropped += 1;
  }
  return { dropped, unavailable };
}

// El orden de Favoritos: como se guardaron o por precio; en cualquier caso, las que ya no están disponibles van al final.
export function sortFavorites(properties, order) {
  const gone = (p) => (p.status && p.status !== "disponible" ? 1 : 0);
  const byPrice = order === "price_asc" ? (a, b) => (Number(a.price) || 0) - (Number(b.price) || 0) : order === "price_desc" ? (a, b) => (Number(b.price) || 0) - (Number(a.price) || 0) : () => 0;
  return [...(properties || [])].sort((a, b) => gone(a) - gone(b) || byPrice(a, b));
}
