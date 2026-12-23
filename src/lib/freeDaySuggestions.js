// «Día libre» en Mi día: cuando no hay citas ni contactos pendientes, en vez de solo felicitar se sugiere en qué usar el
// tiempo, con lo que ya tiene el asesor:
//   - prospectos «sin seguimiento (7+ días)» (la misma regla del filtro de Prospectos, ver isForgotten en prospects.js),
//     del que lleva más tiempo sin contacto al más reciente;
//   - fichas de propiedades disponibles que no están completas (ver propertyCompleteness.js), de la más incompleta a la
//     menos. Para un asesor, solo las suyas; la oficina ve las de todos.
// Las naves industriales tienen su propio apartado y no salen en «Propiedades», a donde lleva la sugerencia.
// Funciones puras; Mi día solo pinta el resultado. Los datos ya vienen filtrados por RLS (un asesor recibe solo lo suyo).

import { isForgotten } from "./prospects";
import { propertyCompleteness } from "./propertyCompleteness";

const contactedAt = (p) => new Date(p.last_contact_at || p.created_at).getTime() || 0;

export function freeDaySuggestions({ prospects = [], properties = [], advisorId = null, now = new Date() } = {}) {
  const forgotten = prospects.filter((p) => p && isForgotten(p, now)).sort((a, b) => contactedAt(a) - contactedAt(b));
  const incomplete = properties
    .filter(
      (p) =>
        p &&
        p.type !== "nave_industrial" &&
        (p.status ?? "disponible") === "disponible" &&
        (!advisorId || (p.advisor_ids || []).includes(advisorId))
    )
    .map((property) => ({ property, ...propertyCompleteness(property) }))
    .filter((entry) => !entry.complete)
    .sort((a, b) => a.percent - b.percent)
    .map(({ property, percent }) => ({ property, percent }));
  return { forgotten, incomplete, isEmpty: forgotten.length === 0 && incomplete.length === 0 };
}

// «Ana, Beto y 2 más»: los primeros nombres y cuántos quedan. `max` nombres a lo mucho.
export function namesPreview(names, max = 2) {
  const list = names.filter(Boolean);
  return { shown: list.slice(0, max), rest: Math.max(0, list.length - max) };
}
