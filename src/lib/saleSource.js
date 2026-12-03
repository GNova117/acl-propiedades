// 441: de dónde vino cada venta y en cuánto se cerró (migración 0142). Funciones puras: las usan el modal de «vendida», el formulario de
// Reportes, el reporte «Ventas por fuente» y los dos backends.
export const SALE_SOURCES = ["sitio", "facebook", "portal", "referido", "letrero_qr", "otro"];
export const NO_SOURCE = "sin_dato";

export const emptySaleExtras = () => ({ source: "", final_price: "" });

export const saleExtrasToForm = (venta = {}) => ({
  source: venta.source || "",
  final_price: venta.final_price == null ? "" : String(venta.final_price),
});

// Precio de cierre escrito → número, o null si está vacío o no es válido (la validación aparte avisa del error).
export function parseFinalPrice(value) {
  const text = String(value ?? "").replace(/[,\s$]/g, "");
  if (text === "") return null;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

export const isInvalidFinalPrice = (value) => String(value ?? "").trim() !== "" && parseFinalPrice(value) == null;

// Lo que se guarda. `had`: la venta ya tenía fuente o precio de cierre. Solo entonces se manda aunque esté vacío (para poder borrarlo);
// si nunca tuvo y sigue sin nada, no se manda ningún campo: así registrar una venta no depende de que las columnas ya existan.
export function saleExtraFields(form, { had = false } = {}) {
  const fields = {
    source: SALE_SOURCES.includes(form.source) ? form.source : null,
    final_price: parseFinalPrice(form.final_price),
  };
  return fields.source || fields.final_price != null || had ? fields : {};
}

export const hasSaleExtras = (venta) => Boolean(venta?.source) || venta?.final_price != null;
export const SALE_EXTRA_KEYS = ["source", "final_price"];

// En una base que aún no tiene las columnas: una venta sin fuente ni precio de cierre se guarda igual sin ellas.
export async function saveVentaWithFallback(row, run, isMissing) {
  const result = await run(row);
  if (result.error && isMissing(result.error) && !row.source && row.final_price == null) {
    return run(Object.fromEntries(Object.entries(row).filter(([key]) => !SALE_EXTRA_KEYS.includes(key))));
  }
  return result;
}

// «Ventas por fuente»: cuántas, qué parte del total y cuánto dinero vino de cada una (las más numerosas primero; «sin dato» al final).
// `rows`: las filas de buildSaleRows ({ source, price }); `price` ya es el de cierre si lo hay.
export function sourceBreakdown(rows) {
  const total = rows.length;
  const buckets = new Map();
  for (const row of rows) {
    const key = SALE_SOURCES.includes(row.source) ? row.source : NO_SOURCE;
    const bucket = buckets.get(key) || { source: key, count: 0, volume: 0 };
    bucket.count += 1;
    bucket.volume += Number(row.price) || 0;
    buckets.set(key, bucket);
  }
  return [...buckets.values()]
    .map((b) => ({ ...b, share: total ? b.count / total : 0 }))
    .sort((a, b) => (a.source === NO_SOURCE) - (b.source === NO_SOURCE) || b.count - a.count || b.volume - a.volume);
}

// Cuánto se cerró por debajo (o por encima) del precio de lista: { amount (negativo = por debajo), pct } o null si no hay precio de cierre.
export function priceGap(listPrice, finalPrice) {
  const list = Number(listPrice);
  if (finalPrice == null || finalPrice === "" || !Number.isFinite(list) || list <= 0) return null;
  const amount = Number(finalPrice) - list;
  return { amount, pct: (amount / list) * 100 };
}
