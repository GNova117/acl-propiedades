// 413: perfil de compra de un prospecto (migración 0140): cómo piensa pagar, cuánto le autorizaron, en cuánto tiempo quiere comprar y qué otras
// zonas le interesan. Funciones puras (el formulario, las tarjetas, el cruce con propiedades y los dos backends las usan).
export const PROSPECT_CREDITS = ["infonavit", "fovissste", "bancario", "contado", "mixto"];
export const PROSPECT_URGENCIES = ["inmediata", "1_3_meses", "3_6_meses", "sin_prisa"];
export const MAX_INTEREST_ZONES = 6;

export const emptyProfileForm = () => ({ credit_type: "", preapproved_amount: "", purchase_urgency: "", interest_zones: [] });

export const profileToForm = (p = {}) => ({
  credit_type: p.credit_type || "",
  preapproved_amount: p.preapproved_amount == null ? "" : String(p.preapproved_amount),
  purchase_urgency: p.purchase_urgency || "",
  interest_zones: Array.isArray(p.interest_zones) ? [...p.interest_zones] : [],
});

const cleanZones = (zones) => {
  const seen = new Set();
  const out = [];
  for (const raw of zones || []) {
    const zone = String(raw ?? "").trim();
    if (zone && !seen.has(zone.toLowerCase())) {
      seen.add(zone.toLowerCase());
      out.push(zone);
    }
  }
  return out.slice(0, MAX_INTEREST_ZONES);
};

// Lo que se guarda. `had`: el prospecto ya tenía perfil guardado. Solo entonces se manda aunque esté vacío (para poder borrarlo); si nunca tuvo
// y sigue sin nada, no se manda ningún campo, así guardar un prospecto no depende de que las columnas ya existan.
export function profileFields(form, { had = false } = {}) {
  const amount = Number(form.preapproved_amount);
  const fields = {
    credit_type: PROSPECT_CREDITS.includes(form.credit_type) ? form.credit_type : null,
    preapproved_amount: String(form.preapproved_amount ?? "").trim() !== "" && Number.isFinite(amount) && amount >= 0 ? Math.round(amount) : null,
    purchase_urgency: PROSPECT_URGENCIES.includes(form.purchase_urgency) ? form.purchase_urgency : null,
    interest_zones: cleanZones(form.interest_zones),
  };
  const hasData = Boolean(fields.credit_type || fields.preapproved_amount != null || fields.purchase_urgency || fields.interest_zones.length);
  return hasData || had ? fields : {};
}

export const hasProfile = (p) => Boolean(p?.credit_type || p?.preapproved_amount != null || p?.purchase_urgency || (p?.interest_zones || []).length);

// Cuántos prisa tiene (para ordenar y filtrar): 3 inmediata … 0 sin dato o sin prisa.
export const urgencyRank = (p) => ({ inmediata: 3, "1_3_meses": 2, "3_6_meses": 1 })[p?.purchase_urgency] ?? 0;
// «Compra pronto»: inmediata o de 1 a 3 meses.
export const buysSoon = (p) => urgencyRank(p) >= 2;

// Todas las zonas que le interesan (la de «qué busca» más las otras), sin repetir.
export function allZones(p) {
  const main = String(p?.search_criteria?.zone ?? "").trim();
  return cleanZones([main, ...(p?.interest_zones || [])]);
}
