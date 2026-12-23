// Buscador de «Mis visitas»: para encontrar una visita por quien fue (nombre o teléfono), por la propiedad (código o
// título) o por lo que se anotó (comentario, qué busca). Cada palabra escrita debe aparecer en alguno de esos datos,
// sin importar acentos ni mayúsculas; el teléfono también se encuentra escrito sin espacios ni guiones.

import { foldText } from "./visitPropertyPicker";

/**
 * @param {{ prospect_name?: string, prospect_phone?: string, comments?: string, looking_for?: string }} visit
 * @param {string} query lo que se escribió en el buscador
 * @param {string} [propertyText] cómo se nombra la propiedad de la visita («ACL-1001 · Casa en Senderos»)
 */
export function visitMatches(visit, query, propertyText = "") {
  const tokens = foldText(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const phone = String(visit.prospect_phone || "");
  const haystack = foldText(
    [visit.prospect_name, phone, phone.replace(/\D/g, ""), propertyText, visit.comments, visit.looking_for].filter(Boolean).join(" ")
  );
  return tokens.every((token) => haystack.includes(token));
}
