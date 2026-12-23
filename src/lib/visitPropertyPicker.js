// «Registrar visita»: elegir la propiedad escribiendo en vez de recorrer una lista desplegable larga.
// Se busca por código, título, zona (colonia) o dirección, sin importar acentos ni mayúsculas; cada palabra escrita
// debe aparecer en alguno de esos datos. Las propiedades del asesor salen primero: casi siempre la visita es de una suya.
// Funciones puras: el formulario solo pinta el resultado (ver components/PropertyCombobox.jsx).

import { isPending } from "./agendaCitas";

// Texto sin acentos y en minúsculas, para comparar lo que se escribe con lo guardado.
export const foldText = (text) =>
  String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

// Cómo se nombra una propiedad en el campo y en la lista: «ACL-012 · Casa en Senderos».
export const propertyLabel = (property) => [property?.code, property?.title].filter(Boolean).join(" · ");

const isOwn = (property, advisorId) => Boolean(advisorId) && (property.advisor_ids || []).includes(advisorId);

/**
 * Propiedades que coinciden con lo escrito, en el orden en que conviene ofrecerlas:
 *   1. las que tienen lo escrito en su código (quien escribe el código sabe cuál quiere),
 *   2. las del asesor,
 *   3. las demás; dentro de cada grupo, por código y título.
 * Sin texto: todas, las del asesor primero. `limit` evita una lista enorme en el teléfono.
 */
export function filterVisitProperties(properties, query, { advisorId = null, limit = 30 } = {}) {
  const tokens = foldText(query).split(/\s+/).filter(Boolean);
  const list = (properties || []).filter((p) => p && p.id);
  const matching = tokens.length
    ? list.filter((p) => {
        const haystack = foldText([p.code, p.title, p.zone, p.address].filter(Boolean).join(" "));
        return tokens.every((token) => haystack.includes(token));
      })
    : list;
  // «101» encuentra el código «ACL-101» igual que «acl-101».
  const compact = foldText(query).replace(/\s+/g, "");
  const rank = (p) => {
    if (compact && foldText(p.code).replace(/\s+/g, "").includes(compact)) return 0;
    return isOwn(p, advisorId) ? 1 : 2;
  };
  return matching
    .map((p) => ({ p, r: rank(p), label: propertyLabel(p) }))
    .sort((a, b) => a.r - b.r || a.label.localeCompare(b.label, "es"))
    .slice(0, limit)
    .map((entry) => entry.p);
}

/**
 * Citas de hoy que pueden volverse una visita: con propiedad y todavía pendientes (ni canceladas, ni ya cerradas, ni
 * solicitudes sin asesor: esas no están «confirmadas»).
 * Por hora (las de todo el día al final). Los datos ya vienen filtrados por RLS: un asesor solo recibe las suyas.
 */
export function todaysVisitCitas(citas, now = new Date()) {
  const today = now.toLocaleDateString("en-CA");
  return (citas || [])
    .filter((c) => c && c.fecha === today && c.property_id && isPending(c))
    .sort((a, b) => (a.hora ? 0 : 1) - (b.hora ? 0 : 1) || String(a.hora || "").localeCompare(String(b.hora || "")));
}
