// 433: tipo de cita de la agenda (visita, firma, avalúo, entrega, otro) para ponerle color. La columna `agenda_citas.kind` (migración 0136)
// guarda el tipo; una cita sin tipo guardado (base sin el SQL, o cita vieja) se deduce: con propiedad es una visita, sin propiedad es «otro».
export const CITA_KINDS = ["visita", "firma", "avaluo", "entrega", "otro"];

export function citaKind(cita) {
  if (CITA_KINDS.includes(cita?.kind)) return cita.kind;
  return cita?.property_id ? "visita" : "otro";
}

// Lo que se manda al guardar: solo un tipo válido; si no, nada (la base pone «visita»).
export const cleanKind = (kind) => (CITA_KINDS.includes(kind) ? kind : undefined);
