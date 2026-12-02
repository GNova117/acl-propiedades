// 435 y 436: etiquetas de clientes y fechas de seguimiento (cumpleaños y aniversario de compra). Funciones puras.
import { parseTags } from "./blogPosts";

export const CLIENT_MAX_TAGS = 8;

// Etiquetas escritas separadas por coma → lista limpia (misma regla que el blog: minúsculas, sin repetir, hasta 8).
export const parseClientTags = (input) => parseTags(input);

// Lo que se guarda de más en un cliente: solo lo que el formulario mandó (`undefined` = no tocarlo, para que un guardado parcial como
// activar/desactivar no borre las etiquetas).
export function clientExtraFields(data = {}) {
  return {
    ...(data.tags !== undefined ? { tags: parseClientTags(data.tags) } : {}),
    ...(data.purchase_date !== undefined ? { purchase_date: /^\d{4}-\d{2}-\d{2}$/.test(String(data.purchase_date)) ? data.purchase_date : null } : {}),
  };
}

// Las columnas nuevas; en una base que aún no las tiene un cliente sin etiquetas ni fecha de compra se guarda sin ellas.
export const CLIENT_EXTRA_KEYS = ["tags", "purchase_date"];
export const hasClientExtras = (payload) => (payload.tags?.length ?? 0) > 0 || Boolean(payload.purchase_date);
export const withoutClientExtras = (payload) => Object.fromEntries(Object.entries(payload).filter(([key]) => !CLIENT_EXTRA_KEYS.includes(key)));
export async function saveClientWithFallback(payload, run, isMissing) {
  const result = await run(payload);
  if (result.error && isMissing(result.error) && !hasClientExtras(payload)) return run(withoutClientExtras(payload));
  return result;
}

// Todas las etiquetas en uso, con cuántos clientes tiene cada una (las más usadas primero).
export function tagCounts(clients) {
  const counts = new Map();
  for (const client of clients || []) for (const tag of client?.tags || []) counts.set(tag, (counts.get(tag) || 0) + 1);
  return [...counts.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "es"));
}

const DAY = 86400000;
const midday = (y, m, d) => new Date(y, m, d, 12, 0, 0).getTime();

// La próxima vez que cae un mes/día a partir de hoy (el 29 de febrero se celebra el 28 en años sin bisiesto). → { at: ms, year }
function nextOccurrence(month, day, today) {
  for (const year of [today.getFullYear(), today.getFullYear() + 1]) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const d = month === 1 && day === 29 && !leap ? 28 : day;
    const at = midday(year, month, d);
    if (at >= midday(today.getFullYear(), today.getMonth(), today.getDate())) return { at, year };
  }
  return null;
}

// Cumpleaños y aniversarios de compra que caen en los próximos `days` días (hoy incluido), de los clientes activos, ordenados por fecha.
// → [{ client, kind: "cumpleanos" | "aniversario", daysAway, years, on: "AAAA-MM-DD" }]  (years: edad o años desde la compra)
export function upcomingFollowups(clients, { now = Date.now(), days = 14 } = {}) {
  const today = new Date(now);
  const base = midday(today.getFullYear(), today.getMonth(), today.getDate());
  const out = [];
  for (const client of clients || []) {
    if (!client || client.active === false) continue;
    for (const [kind, field] of [["cumpleanos", "fecha_nacimiento"], ["aniversario", "purchase_date"]]) {
      const raw = client[field];
      const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(raw ?? ""));
      if (!match) continue;
      const [, y, m, d] = match.map(Number);
      const next = nextOccurrence(m - 1, d, today);
      if (!next) continue;
      const daysAway = Math.round((next.at - base) / DAY);
      const years = next.year - y;
      if (daysAway > days || years < 1) continue; // un aniversario de «0 años» (compró este año el mismo día) no es aniversario
      out.push({ client, kind, daysAway, years, on: new Date(next.at).toISOString().slice(0, 10) });
    }
  }
  return out.sort((a, b) => a.daysAway - b.daysAway || String(a.client.name).localeCompare(String(b.client.name), "es"));
}
