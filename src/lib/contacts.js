// @ts-check
// Un solo contacto con etapas (auditoría 474). Clientes y Prospectos siguen siendo dos tablas (los expedientes, documentos y ventas
// cuelgan de `clients`; el embudo, de `prospectos`), pero la persona ya no se pierde entre una y otra:
//  · la lista de Clientes y el contador del panel también cuentan a los prospectos que todavía no son cliente;
//  · al capturar un cliente que ya era prospecto se avisa y se liga (no se captura dos veces).
// Aquí vive lo puro: qué prospectos cuentan como «sin convertir».
import { OPEN_STAGES } from "./prospects.js";
import { emailKey, phoneKey } from "./duplicates.js";

/** @typedef {{ id: string, name?: string, phone?: string | null, email?: string | null, stage?: string, client_id?: string | null, advisor_id?: string | null }} ContactRow */

/**
 * Prospectos con el embudo abierto que no están ligados a un cliente ni coinciden (mismo teléfono o correo) con uno que ya existe.
 * Los cerrados y perdidos no cuentan: «cerrado» ya es cliente o venta, y «perdido» ya no es un contacto activo.
 * @param {ContactRow[]} prospects
 * @param {ContactRow[]} clients
 * @returns {ContactRow[]}
 */
export function unconvertedProspects(prospects, clients) {
  const phones = new Set(clients.map((c) => phoneKey(c.phone)).filter(Boolean));
  const emails = new Set(clients.map((c) => emailKey(c.email)).filter(Boolean));
  return (prospects || []).filter((p) => {
    if (p.client_id) return false;
    if (!OPEN_STAGES.includes(String(p.stage))) return false;
    const pk = phoneKey(p.phone);
    const ek = emailKey(p.email);
    if (pk && phones.has(pk)) return false;
    if (ek && emails.has(ek)) return false;
    return true;
  });
}

/**
 * Los que se ven con la búsqueda de la pantalla (nombre, teléfono, correo).
 * @param {ContactRow[]} rows
 * @param {string} search
 */
export function filterContacts(rows, search) {
  const term = String(search || "").trim().toLowerCase();
  if (!term) return rows;
  const digits = term.replace(/\D/g, "");
  return rows.filter(
    (r) =>
      String(r.name || "").toLowerCase().includes(term) ||
      String(r.email || "").toLowerCase().includes(term) ||
      (digits.length >= 3 && String(r.phone || "").replace(/\D/g, "").includes(digits)),
  );
}
