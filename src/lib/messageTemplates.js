import { formatMXN } from "./format";

// Plantillas de respuesta rápida para Mensajes de contacto: las 4
// situaciones más frecuentes (disponibilidad, precio, agendar visita,
// agradecimiento) que de otro modo se escriben a mano cada vez. "price"
// solo aplica si el mensaje viene ligado a una propiedad — sin ella no hay
// precio que compartir.
//
// 473: cada plantilla se puede reescribir desde el panel (Mensajes → Plantillas). `overrides` es { clave: texto } con lo guardado en
// message_templates; lo que no se editó sigue saliendo del texto de siempre (traducido). El texto editado usa {{name}}, {{property}}
// y {{price}}, que se llenan al contestar.
export const TEMPLATE_KEYS = ["availability", "price", "visit", "thanks"];
export const TEMPLATE_VARS = ["name", "property", "price"];

// El texto original de la plantilla, con las variables sin llenar (para mostrarlo y editarlo).
export const defaultTemplateText = (t, key) =>
  t(`messages.templates.${key}Text`, { name: "{{name}}", property: "{{property}}", price: "{{price}}", interpolation: { escapeValue: false } });

export function fillTemplate(text, vars) {
  return String(text ?? "").replace(/\{\{\s*(\w+)\s*\}\}/g, (whole, key) => (key in vars ? String(vars[key] ?? "") : whole));
}

// Variables que el texto usa pero no existen (para avisar de un error de dedo como {{nombre}}).
export function unknownVars(text) {
  return [...new Set([...String(text ?? "").matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]))].filter((v) => !TEMPLATE_VARS.includes(v));
}

export const overridesMap = (rows) => Object.fromEntries((rows || []).filter((r) => r?.key && String(r.body ?? "").trim()).map((r) => [r.key, r.body]));

export function quickReplyTemplates(t, message, property, overrides = {}) {
  const name = (message.name || "").trim().split(/\s+/)[0] || "";
  const propertyLabel = property?.title || t("messages.templates.theProperty");

  const vars = { name, property: propertyLabel, price: property ? formatMXN(property.price) : "" };
  const build = (key) => ({
    key,
    label: t(`messages.templates.${key}Label`),
    text: overrides[key] ? fillTemplate(overrides[key], vars) : t(`messages.templates.${key}Text`, vars),
  });
  // «Precio» solo si el mensaje viene ligado a una propiedad.
  return TEMPLATE_KEYS.filter((key) => key !== "price" || property).map(build);
}
