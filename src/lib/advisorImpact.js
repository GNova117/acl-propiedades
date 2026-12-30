// Qué se queda sin responsable cuando se desactiva a un asesor: sus citas por venir, sus prospectos abiertos y sus propiedades.
// Funciones puras: reciben las listas ya cargadas.
const OPEN_STAGES_EXCLUDED = new Set(["cerrado", "ganado", "perdido", "descartado"]);

// 1178: lo que hay que pasarle a otra persona, con los mismos criterios que se cuentan en el aviso.
export function advisorItems(advisorId, { citas = [], prospects = [], properties = [] } = {}, today = new Date().toLocaleDateString("en-CA")) {
  return {
    citas: citas.filter((c) => c.advisor_id === advisorId && c.fecha >= today && !["cancelada", "realizada", "no_asistio"].includes(c.status)),
    prospects: prospects.filter((p) => p.advisor_id === advisorId && !OPEN_STAGES_EXCLUDED.has(p.stage)),
    properties: properties.filter((p) => (p.advisor_ids || []).includes(advisorId)),
  };
}

export function advisorImpact(advisorId, { citas = [], prospects = [], properties = [] } = {}, today = new Date().toLocaleDateString("en-CA")) {
  const items = advisorItems(advisorId, { citas, prospects, properties }, today);
  const [upcomingCitas, openProspects, ownedProperties] = [items.citas.length, items.prospects.length, items.properties.length];
  return { upcomingCitas, openProspects, ownedProperties, total: upcomingCitas + openProspects + ownedProperties };
}
