// 452: historial de precios de materiales y aviso de alzas. Funciones puras: las usan el modo demo (que lleva su propio historial,
// igual que el disparador de la migración 0149 en la base) y la pantalla del catálogo.

export const DEFAULT_RISE_THRESHOLD_PCT = 10;
export const RISE_WINDOW_DAYS = 90; // solo cuentan los cambios recientes: una alza de hace un año ya no es una alerta

const num = (value) => (value == null || value === "" ? null : Number(value));

// Cambio porcentual de `from` a `to` (redondeado a décimas). null si falta alguno o `from` no es positivo.
export function pctChange(from, to) {
  const a = num(from);
  const b = num(to);
  if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) || a <= 0) return null;
  return Math.round(((b - a) / a) * 1000) / 10;
}

// Lo que hace el disparador de la base, para el modo demo: la fila de historial de un alta o de un cambio de precio, o null si el
// precio no cambió (guardar otra vez lo mismo, o cambiar solo el nombre, no registra nada).
export function materialPriceRecord(before, after, now = new Date()) {
  const internal = num(after.unit_price_internal);
  const external = num(after.unit_price_external);
  if (!before) {
    if (internal == null && external == null) return null;
    return { material_id: after.id, unit_price_internal: internal, unit_price_external: external, previous_internal: null, previous_external: null, changed_at: now.toISOString() };
  }
  const pi = num(before.unit_price_internal);
  const pe = num(before.unit_price_external);
  if (pi === internal && pe === external) return null;
  return { material_id: after.id, unit_price_internal: internal, unit_price_external: external, previous_internal: pi, previous_external: pe, changed_at: now.toISOString() };
}

// El último cambio de precio de cada material con precio anterior: Map(materialId → { pct, from, to, at, field }).
// `pct` es el del precio interno (con el que se calcula el presupuesto); si ese no cambió, el externo. Los altas no cuentan (no hay
// «antes»). history: filas de material_price_history, en cualquier orden.
export function latestPriceChanges(history) {
  const out = new Map();
  const sorted = [...(history || [])].sort((a, b) => String(b.changed_at).localeCompare(String(a.changed_at)));
  for (const row of sorted) {
    if (out.has(row.material_id)) continue;
    const internal = pctChange(row.previous_internal, row.unit_price_internal);
    const external = pctChange(row.previous_external, row.unit_price_external);
    if (internal != null && internal !== 0) out.set(row.material_id, { pct: internal, from: num(row.previous_internal), to: num(row.unit_price_internal), at: row.changed_at, field: "internal" });
    else if (external != null && external !== 0) out.set(row.material_id, { pct: external, from: num(row.previous_external), to: num(row.unit_price_external), at: row.changed_at, field: "external" });
  }
  return out;
}

// Materiales cuyo último cambio fue una alza de `thresholdPct` % o más en los últimos RISE_WINDOW_DAYS días, la mayor primero.
// → [{ materialId, ...cambio }]
export function priceRises(history, thresholdPct = DEFAULT_RISE_THRESHOLD_PCT, now = new Date()) {
  const limit = now.getTime() - RISE_WINDOW_DAYS * 86400000;
  const threshold = Number.isFinite(Number(thresholdPct)) && Number(thresholdPct) > 0 ? Number(thresholdPct) : DEFAULT_RISE_THRESHOLD_PCT;
  return [...latestPriceChanges(history)]
    .map(([materialId, change]) => ({ materialId, ...change }))
    .filter((c) => c.pct >= threshold && new Date(c.at).getTime() >= limit)
    .sort((a, b) => b.pct - a.pct);
}
