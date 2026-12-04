// Documentos del expediente que se «echan a perder» (438): un comprobante de
// domicilio o un estado de cuenta de hace más de 3 meses, una constancia fiscal
// vieja… Los bancos, notarías y el Infonavit piden documentos recientes, así que
// el panel avisa cuando ya toca pedirlo de nuevo. No hace falta dato nuevo: se
// cuenta desde la fecha en que se capturó o se subió (captured_at).
//
// INE, CURP, acta, escrituras y predial no caducan por antigüedad aquí (su
// vigencia depende del documento, no de la fecha de captura), así que no entran.

export const FRESHNESS_RULES = {
  agua: { maxDays: 90 },
  luz: { maxDays: 90 },
  cuenta_bancaria: { maxDays: 90 },
  cedula_fiscal: { maxDays: 90 },
};

// Con cuántos días de margen se avisa «por vencer» antes de que se pase.
export const FRESHNESS_WARN_DAYS = 15;

const DAY = 86400000;

export const documentAgeDays = (doc, now = Date.now()) => {
  const at = new Date(doc?.captured_at || doc?.created_at || NaN).getTime();
  if (Number.isNaN(at)) return null;
  return Math.max(0, Math.floor((now - at) / DAY));
};

// "ok" | "soon" (le quedan ≤15 días) | "stale" (ya pasó) | null (este tipo no caduca por antigüedad o no hay fecha).
export function documentFreshness(doc, now = Date.now()) {
  const rule = FRESHNESS_RULES[doc?.doc_type];
  const age = documentAgeDays(doc, now);
  if (!rule || age === null) return null;
  if (age > rule.maxDays) return "stale";
  if (age > rule.maxDays - FRESHNESS_WARN_DAYS) return "soon";
  return "ok";
}

// Solo cuenta el documento más reciente de cada tipo: si ya subieron uno nuevo,
// el viejo no hace falta renovarlo. Los respaldos (fotos de apoyo) se ignoran.
export function documentsToRenew(documents, now = Date.now()) {
  const latest = new Map();
  for (const doc of documents || []) {
    if (doc.file_kind === "backup_image") continue;
    if (!FRESHNESS_RULES[doc.doc_type]) continue;
    const at = new Date(doc.captured_at || doc.created_at || 0).getTime();
    const prev = latest.get(doc.doc_type);
    if (!prev || at > prev.at) latest.set(doc.doc_type, { doc, at });
  }
  const out = [];
  for (const { doc } of latest.values()) {
    const state = documentFreshness(doc, now);
    if (state === "stale" || state === "soon") out.push({ docType: doc.doc_type, state, ageDays: documentAgeDays(doc, now), doc });
  }
  // Primero los ya vencidos, y entre ellos el más viejo.
  return out.sort((a, b) => (a.state === b.state ? b.ageDays - a.ageDays : a.state === "stale" ? -1 : 1));
}
