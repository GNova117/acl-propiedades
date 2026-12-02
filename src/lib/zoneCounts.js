// 401: cuántas propiedades ofrecidas hay en cada zona, para el filtro («Senderos (4)»). Misma regla que la función `public_zone_counts`
// de la base (migración 0133): activas y disponibles o apartadas, contadas por zona Y por tipo ({ zona: { casa: 2, nave_industrial: 1 } }),
// porque cada sección del sitio lista solo sus tipos y el número tiene que coincidir con lo que se ve. El modo demo y el respaldo
// (si aún no se corre el SQL) usan esto.
const OFFERED = new Set(["disponible", "apartada"]);

// rows: [{ zone, type, status, active }] → { [zona]: { [tipo]: n } }
export function countByZone(rows) {
  const counts = {};
  for (const row of rows || []) {
    if (!row?.zone || row.active === false || row.deleted_at || !OFFERED.has(row.status ?? "disponible")) continue;
    const byType = (counts[row.zone] ||= {});
    byType[row.type] = (byType[row.type] || 0) + 1;
  }
  return counts;
}

// El conteo por zona de ciertos tipos: { [zona]: n }. Sin tipos (null o vacío) suma todos.
export function zoneTotals(counts, types) {
  if (!counts) return null;
  const wanted = types && types.length ? new Set(types) : null;
  const totals = {};
  for (const [zone, byType] of Object.entries(counts)) {
    const sum = Object.entries(byType || {}).reduce((acc, [type, n]) => (!wanted || wanted.has(type) ? acc + Number(n) : acc), 0);
    totals[zone] = sum;
  }
  return totals;
}

// El conteo de una zona por su nombre, sin importar mayúsculas ni acentos; 0 si no está y undefined si no hay datos de conteo.
export function zoneCount(totals, name) {
  if (!totals) return undefined;
  if (name in totals) return totals[name];
  const fold = (text) => String(text ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const wanted = fold(name);
  const key = Object.keys(totals).find((k) => fold(k) === wanted);
  return key ? totals[key] : 0;
}
