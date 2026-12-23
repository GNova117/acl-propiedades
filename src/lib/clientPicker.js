// Cita de la Agenda: elegir el cliente escribiendo su nombre, teléfono o correo en vez de recorrer una lista desplegable
// con todos los clientes. Funciones puras: el formulario solo pinta el resultado (ver components/ClientCombobox.jsx).

import { foldText } from "./visitPropertyPicker";

const digitsOf = (text) => String(text ?? "").replace(/\D/g, "");

/**
 * Clientes que coinciden con lo escrito: cada palabra debe aparecer en el nombre, el correo o el teléfono, sin importar
 * acentos ni mayúsculas; un número (3 dígitos o más) también se busca en el teléfono sin espacios ni guiones.
 * Primero los que empiezan con lo escrito y luego por nombre. Sin texto: todos por nombre. `limit` evita una lista enorme.
 */
export function filterClients(clients, query, { limit = 30 } = {}) {
  const folded = foldText(query);
  const tokens = folded.split(/\s+/).filter(Boolean);
  const digits = digitsOf(query);
  const list = (clients || []).filter((c) => c && c.id);
  const matching = tokens.length
    ? list.filter((c) => {
        const haystack = foldText([c.name, c.email, c.phone].filter(Boolean).join(" "));
        if (tokens.every((token) => haystack.includes(token))) return true;
        return digits.length >= 3 && digits.length === folded.replace(/[\s()+-]/g, "").length && digitsOf(c.phone).includes(digits);
      })
    : list;
  const rank = (c) => (folded && foldText(c.name).startsWith(folded) ? 0 : 1);
  return matching
    .map((c) => ({ c, r: rank(c), name: String(c.name || "") }))
    .sort((a, b) => a.r - b.r || a.name.localeCompare(b.name, "es"))
    .slice(0, limit)
    .map((entry) => entry.c);
}
