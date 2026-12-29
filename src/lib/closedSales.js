// 1087: las ventas que la oficina ya cerró son el dato más confiable para una valuación. Funciones puras.
import { cityOfZone } from "./zones";

// Las `limit` ventas más parecidas: primero la misma zona, luego la misma ciudad y, dentro de cada grupo,
// la superficie construida más cercana (sin superficie, la venta más reciente).
export function similarSales({ ventas = [], properties = [], zone = "", builtArea = 0, limit = 3 }) {
  if (!zone) return [];
  const byId = new Map(properties.map((p) => [p.id, p]));
  const city = cityOfZone(zone);
  return ventas
    .map((venta) => {
      const property = byId.get(venta.property_id);
      if (!property) return null;
      const rank = property.zone === zone ? 0 : city && cityOfZone(property.zone || "") === city ? 1 : null;
      if (rank === null) return null;
      const price = Number(venta.final_price || property.price) || 0;
      if (price <= 0) return null;
      const area = Number(property.area_m2) || 0;
      return { id: venta.id, property, fecha: venta.fecha_venta, price, area, perM2: area > 0 ? Math.round(price / area) : null, rank };
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (builtArea > 0) {
        const da = a.area > 0 ? Math.abs(a.area - builtArea) : Infinity;
        const db = b.area > 0 ? Math.abs(b.area - builtArea) : Infinity;
        if (da !== db) return da - db;
      }
      return String(b.fecha || "").localeCompare(String(a.fecha || ""));
    })
    .slice(0, limit);
}
