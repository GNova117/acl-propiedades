// Prospectos por etapas: helpers puros (sin acceso a datos) que usan la lista,
// el formulario, el panel de pendientes y la búsqueda global.

import { filtersToCriteria } from "./alertMatch";
import { firstPresentAdvisor } from "./absences";
import { normalizeOperation } from "./operationType";
import { emptyProfileForm, profileFields, profileToForm } from "./prospectProfile";

export const PROSPECT_STAGES = ["nuevo", "contactado", "interesado", "negociacion", "cerrado", "perdido"];
export const OPEN_STAGES = ["nuevo", "contactado", "interesado", "negociacion"];
export const PROSPECT_SOURCES = ["manual", "visita", "visita_agendada", "whatsapp", "chatbot", "simulador", "estimacion", "comparador", "alerta", "sitio", "recomendacion", "redes", "importado", "otro"];

export const isOpenStage = (stage) => OPEN_STAGES.includes(stage);

// La etapa con la que se abre el tablero en el teléfono: la primera abierta que tiene prospectos y, si
// todos están cerrados o perdidos, la primera que tenga alguno (no abrir en una pestaña vacía).
export const firstStageWithProspects = (prospects) =>
  OPEN_STAGES.find((stage) => prospects.some((p) => p.stage === stage)) ||
  PROSPECT_STAGES.find((stage) => prospects.some((p) => p.stage === stage)) ||
  PROSPECT_STAGES[0];

export const todayISO = (now = new Date()) => now.toLocaleDateString("en-CA");

// Días enteros desde una fecha/hora ISO (0 = hoy). null si no hay fecha.
export function daysSince(iso) {
  if (!iso) return null;
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return null;
  const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((start(new Date()) - start(then)) / 86400000);
}

// Estado del seguimiento programado de un prospecto abierto:
// "overdue" (fecha pasada), "today" o null (sin fecha, futura o ya cerrado).
export function followUpState(prospect) {
  if (!isOpenStage(prospect.stage) || !prospect.next_followup_at) return null;
  const today = todayISO();
  if (prospect.next_followup_at < today) return "overdue";
  if (prospect.next_followup_at === today) return "today";
  return null;
}

// Fecha (YYYY-MM-DD, la misma forma que next_followup_at) dentro de `days` días.
export function addDaysISO(days, from = new Date()) {
  return new Date(from.getFullYear(), from.getMonth(), from.getDate() + days).toLocaleDateString("en-CA");
}

// «Olvidado»: un prospecto abierto sin seguimiento programado al que nadie ha contactado en FORGOTTEN_DAYS días (cuenta desde su
// último contacto o, si nunca se le contactó, desde que se capturó). Los entrantes sin atender ya tienen su propio aviso.
export const FORGOTTEN_DAYS = 7;
export function isForgotten(prospect, now = new Date(), days = FORGOTTEN_DAYS) {
  if (!isOpenStage(prospect.stage) || prospect.next_followup_at || unattendedState(prospect, now)) return false;
  const since = new Date(prospect.last_contact_at || prospect.created_at);
  if (Number.isNaN(since.getTime())) return false;
  return now - since >= days * 86400000;
}

// Atajos al registrar un contacto: cuándo dar el siguiente seguimiento.
export const FOLLOWUP_OPTIONS = [
  { key: "tomorrow", days: 1 },
  { key: "days3", days: 3 },
  { key: "week1", days: 7 },
  { key: "week2", days: 14 },
];

// 430: al avanzar de etapa un prospecto abierto no debe quedar sin siguiente paso. Si no tiene un seguimiento vigente
// (sin fecha o ya vencido), se le fija uno según la etapa a la que pasa. null = no hace falta tocar nada.
export const STAGE_FOLLOWUP_DAYS = { nuevo: 1, contactado: 2, interesado: 3, negociacion: 2 };
export function stageChangeFollowup(prospect, newStage, now = new Date()) {
  if (!isOpenStage(newStage)) return null;
  const current = prospect.next_followup_at;
  if (current && current >= todayISO(now)) return null;
  return addDaysISO(STAGE_FOLLOWUP_DAYS[newStage] ?? 2, now);
}

// Campos que se guardan al registrar un contacto. `nextFollowup`: una fecha
// (YYYY-MM-DD) para programar el siguiente seguimiento, null para dejarlo sin
// fecha, o undefined para no tocar una fecha futura ya programada (si el
// seguimiento era para hoy o estaba vencido, ya se atendió y se limpia).
export function contactFields(prospect, nextFollowup, now = new Date()) {
  const fields = { last_contact_at: now.toISOString() };
  if (nextFollowup !== undefined) fields.next_followup_at = nextFollowup;
  else if (followUpState(prospect)) fields.next_followup_at = null;
  if (prospect.stage === "nuevo") fields.stage = "contactado";
  return fields;
}

// Orígenes "entrantes": el prospecto llegó solo (sitio, chatbot, alerta...) y
// alguien tiene que escribirle. Los que captura el propio asesor (manual,
// visita, recomendación, redes, otro) no cuentan: él ya sabe que existen.
// Estos números y la lista de orígenes se repiten en notify_unattended_prospects()
// (schema.sql, "Aviso de prospectos sin atender"): si cambian aquí, cambian allá.
export const INBOUND_SOURCES = ["whatsapp", "chatbot", "simulador", "estimacion", "comparador", "alerta", "sitio"];
export const UNATTENDED_WARN_HOURS = 1; // avisa al asesor (o a la oficina si no tiene)
export const UNATTENDED_LATE_HOURS = 4; // escala a la oficina

// Prospecto entrante que sigue en "nuevo" sin ningún contacto registrado.
// Devuelve { hours, level } ("warn" desde la hora, "late" desde las 4 h) o null
// si no aplica o todavía no pasa la primera hora.
export function unattendedState(prospect, now = new Date()) {
  if (prospect.stage !== "nuevo" || prospect.last_contact_at) return null;
  if (!INBOUND_SOURCES.includes(prospect.source)) return null;
  const created = new Date(prospect.created_at);
  if (Number.isNaN(created.getTime())) return null;
  const hours = (now - created) / 3600000;
  if (hours < UNATTENDED_WARN_HOURS) return null;
  return { hours: Math.floor(hours), level: hours >= UNATTENDED_LATE_HOURS ? "late" : "warn" };
}

// Antigüedad lista para mostrar: horas hasta 47 h, después días.
export function unattendedAge(hours) {
  return hours < 48 ? { unit: "hours", count: hours } : { unit: "days", count: Math.floor(hours / 24) };
}

// Etapa inicial sugerida al importar una visita (interés registrado en ella).
const VISIT_INTEREST_TO_STAGE = {
  muy_interesado: "interesado",
  interesado: "interesado",
  oferta_realizada: "negociacion",
  // Descartó ESA propiedad, pero la persona sigue marcada como posible cliente.
  descartado: "contactado",
};

// Campos de un prospecto nuevo a partir de una visita marcada como "posible
// cliente". No se copia el comentario público de la visita (es el que ve el
// vendedor), solo las notas internas.
export function visitToProspectFields(visit) {
  return {
    name: (visit.prospect_name || "").trim() || "Sin nombre",
    phone: visit.prospect_phone || null,
    email: null,
    source: "visita",
    stage: VISIT_INTEREST_TO_STAGE[visit.interest] || "nuevo",
    advisor_id: visit.advisor_id || null,
    property_id: visit.property_id || null,
    visit_id: visit.id,
    looking_for: visit.looking_for || null,
    notes: visit.internal_notes || null,
    last_contact_at: visit.visited_at || null,
    next_followup_at: null,
    lost_reason: null,
  };
}

// Prospecto nuevo a partir de un mensaje del sitio (formulario, solicitud de
// contacto o botón de WhatsApp de una propiedad). El asesor sale de la
// propiedad: si tiene varios asignados, se le da al primero de la lista en
// vez de dejarlo sin dueño — un prospecto con advisor_id null solo lo ve la
// oficina (RLS de prospectos), así que en una propiedad compartida nadie lo
// traería en su seguimiento aunque a todos les llegó el aviso de WhatsApp del
// mensaje original. La oficina puede reasignarlo después desde su edición.
export function messageToProspectFields(message, property, { absentIds = new Set() } = {}) {
  const advisors = property?.advisors || [];
  return {
    name: (message.name || "").trim() || "Sin nombre",
    phone: message.phone || null,
    email: message.email || null,
    source: ["whatsapp", "simulador", "estimacion", "comparador", "alerta"].includes(message.channel) ? message.channel : "sitio",
    stage: "nuevo",
    // Un mensaje de la tarjeta de un asesor es de ese asesor; si no, el primero de la propiedad que no esté ausente hoy (lib/absences.js).
    advisor_id: message.advisor_id || firstPresentAdvisor(advisors, absentIds)?.id || null,
    property_id: message.property_id || null,
    message_id: message.id,
    looking_for: null,
    notes: message.message || null,
    last_contact_at: null,
    next_followup_at: null,
    lost_reason: null,
  };
}

// "Qué busca" estructurado (prospectos.search_criteria): mismo formato que los
// criterios de las alertas del sitio, para poder cruzarlo con las propiedades
// usando la misma coincidencia (alertMatch.matchesCriteria). El formulario solo
// edita estos campos; los demás criterios que pudiera traer (superficie, baños,
// estacionamiento, amenidades — p. ej. de una alerta convertida en prospecto)
// se conservan aparte en `want_extra` para no perderse al guardar.
const EDITABLE_CRITERIA = ["type", "operation_type", "zone", "min_price", "max_price", "min_bedrooms"];

export const emptyWantForm = () => ({
  want_type: "",
  want_operation: "",
  want_zone: "",
  want_min_price: "",
  want_max_price: "",
  want_min_bedrooms: "",
  want_extra: {},
  want2_type: "",
  want2_operation: "",
  want2_zone: "",
  want2_max_price: "",
});

export { emptyProfileForm };

// 1002: segunda búsqueda (casa para vivir y además terreno para invertir).
export const secondSearchToForm = (criteria) => ({
  want2_type: String(criteria?.type ?? ""),
  want2_operation: String(normalizeOperation(criteria?.operation_type) ?? ""),
  want2_zone: String(criteria?.zone ?? ""),
  want2_max_price: String(criteria?.max_price ?? ""),
});

export const secondSearchFromForm = (form) =>
  filtersToCriteria({ type: form.want2_type, operationType: form.want2_operation, zone: String(form.want2_zone || "").trim(), maxPrice: form.want2_max_price });

export function criteriaToForm(criteria) {
  const c = criteria && typeof criteria === "object" ? criteria : {};
  const text = (v) => (v == null ? "" : String(v));
  return {
    want_type: text(c.type),
    want_operation: text(normalizeOperation(c.operation_type)),
    want_zone: text(c.zone),
    want_min_price: text(c.min_price),
    want_max_price: text(c.max_price),
    want_min_bedrooms: text(c.min_bedrooms),
    want_extra: Object.fromEntries(Object.entries(c).filter(([key]) => !EDITABLE_CRITERIA.includes(key))),
  };
}

export function criteriaFromForm(form) {
  return {
    ...(form.want_extra || {}),
    ...filtersToCriteria({
      type: form.want_type,
      operationType: form.want_operation,
      zone: String(form.want_zone || "").trim(),
      minPrice: form.want_min_price,
      maxPrice: form.want_max_price,
      minBedrooms: form.want_min_bedrooms,
    }),
  };
}

export const emptyProspectForm = (overrides = {}) => ({
  name: "",
  phone: "",
  email: "",
  source: "manual",
  stage: "nuevo",
  advisor_id: "",
  property_id: "",
  looking_for: "",
  tags: "",
  notes: "",
  next_followup_at: "",
  lost_reason: "",
  ...emptyWantForm(),
  ...emptyProfileForm(),
  ...overrides,
});

export const prospectToForm = (p) => ({
  name: p.name || "",
  phone: p.phone || "",
  email: p.email || "",
  source: p.source || "manual",
  stage: p.stage || "nuevo",
  advisor_id: p.advisor_id || "",
  property_id: p.property_id || "",
  looking_for: p.looking_for || "",
  tags: (p.tags || []).join(", "),
  notes: p.notes || "",
  next_followup_at: p.next_followup_at || "",
  lost_reason: p.lost_reason || "",
  ...criteriaToForm(p.search_criteria),
  ...secondSearchToForm(p.second_search),
  ...profileToForm(p),
});

// 995: «inversionista, urge, inversionista» → ["inversionista", "urge"].
export const parseTags = (text) => {
  const seen = new Map();
  for (const raw of String(text || "").split(",")) {
    const tag = raw.trim().slice(0, 30);
    if (tag && !seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag);
  }
  return [...seen.values()].slice(0, 10);
};

const blank = (v) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
};

// `hadCriteria`: el prospecto ya tenía "qué busca" guardado. Solo entonces se
// manda search_criteria vacío (null) para borrarlo; si nunca tuvo y sigue sin
// nada, el campo ni se envía, así guardar un prospecto no depende de que la
// columna exista en bases que aún no tienen la migración.
export function toProspectFields(form, { hadCriteria = false, hadProfile = false, hadTags = false, hadSecond = false } = {}) {
  const tags = parseTags(form.tags);
  const second = secondSearchFromForm(form);
  const hasSecondSearch = Object.keys(second).length > 0;
  const criteria = criteriaFromForm(form);
  const hasCriteria = Object.keys(criteria).length > 0;
  return {
    ...(hasCriteria ? { search_criteria: criteria } : hadCriteria ? { search_criteria: null } : {}),
    ...(hasSecondSearch ? { second_search: second } : hadSecond ? { second_search: null } : {}),
    ...(tags.length || hadTags ? { tags } : {}), // 995: igual que arriba, solo viaja si hay o si había
    ...profileFields(form, { had: hadProfile }), // 413: crédito, monto preaprobado, urgencia y otras zonas
    name: form.name.trim(),
    phone: blank(form.phone),
    email: blank(form.email),
    source: form.source || "manual",
    stage: form.stage,
    advisor_id: form.advisor_id || null,
    property_id: form.property_id || null,
    looking_for: blank(form.looking_for),
    notes: blank(form.notes),
    next_followup_at: form.next_followup_at || null,
    lost_reason: form.stage === "perdido" ? blank(form.lost_reason) : null,
  };
}

// Devuelve { campo: "clave i18n" } con los errores; vacío si todo está bien.
export function validateProspectForm(form) {
  const errors = {};
  if (!form.name.trim()) errors.name = "prospects.form.errors.name";
  if (!form.phone.trim() && !form.email.trim()) errors.phone = "prospects.form.errors.contact";
  if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) errors.email = "prospects.form.errors.email";
  const { min_price: minPrice, max_price: maxPrice } = criteriaFromForm(form);
  if (minPrice != null && maxPrice != null && minPrice > maxPrice) errors.want_max_price = "prospects.form.errors.budgetRange";
  return errors;
}
