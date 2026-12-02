// Datos extra de la propiedad (migración 0131; auditoría 338, 339, 341–344, 377, 385, 386). Todo es opcional: vacío = «no capturado».
// Funciones puras: las usan el formulario del panel, los dos backends (demo y Supabase), el listado y la ficha.
import { numOrNull } from "./format";
import { cleanFaqs } from "./propertyFaqs";

export const CREDIT_TYPES = ["infonavit", "fovissste", "bancario", "contado"];

// Los campos que se guardan tal cual en `properties`, por grupo (para limpiarlos o quitarlos si la base aún no tiene las columnas).
const NUMBER_FIELDS = [
  "land_m2", "built_m2", "maintenance_fee", "lot_front_m", "lot_depth_m", "power_kva", "highway_distance_km", "customs_distance_km",
  "floor_number", "rent_deposit", "min_lease_months",
];
const TEXT_FIELDS = ["zoning", "topography", "industrial_park", "parking_assignment"];
const TRISTATE_FIELDS = ["has_elevator", "pets_allowed", "furnished"];
export const EXTRA_FIELD_KEYS = [...NUMBER_FIELDS, ...TEXT_FIELDS, ...TRISTATE_FIELDS, "gated_community", "credit_types", "available_from", "faqs", "image_meta"];

// El formulario manda "", "yes" o "no" en los sí/no sin valor por omisión; la base guarda null, true o false.
export function tristate(value) {
  if (value === true || value === "yes") return true;
  if (value === false || value === "no") return false;
  return null;
}
export const fromTristate = (value) => (value === true ? "yes" : value === false ? "no" : "");

const positiveOrNull = (value) => {
  const n = numOrNull(value);
  return n != null && n >= 0 ? n : null;
};

// Lo que viene del formulario → lo que se guarda.
export function extraFields(data = {}) {
  const out = {};
  for (const key of NUMBER_FIELDS) out[key] = positiveOrNull(data[key]);
  for (const key of TEXT_FIELDS) out[key] = String(data[key] ?? "").trim() || null;
  for (const key of TRISTATE_FIELDS) out[key] = tristate(data[key]);
  out.gated_community = data.gated_community === true;
  out.credit_types = CREDIT_TYPES.filter((credit) => (data.credit_types || []).includes(credit));
  out.available_from = /^\d{4}-\d{2}-\d{2}$/.test(String(data.available_from ?? "")) ? data.available_from : null;
  out.faqs = cleanFaqs(data.faqs); // 311: preguntas propias de la propiedad
  return out;
}

// ¿Tiene algún dato extra capturado? (al crear, si no hay ninguno no se manda nada y una base sin las columnas sigue funcionando).
export function hasExtraData(fields) {
  return EXTRA_FIELD_KEYS.some((key) => {
    const value = fields[key];
    if (Array.isArray(value)) return value.length > 0;
    if (key === "image_meta") return Boolean(value) && Object.keys(value).length > 0;
    if (key === "gated_community") return value === true; // «no» es el valor de partida
    return value !== null && value !== undefined; // un «no» en elevador, mascotas o amueblado sí es un dato
  });
}

export function withoutExtraFields(payload) {
  const rest = { ...payload };
  for (const key of EXTRA_FIELD_KEYS) delete rest[key];
  return rest;
}

// Precio por m²: la misma regla que la columna calculada `price_per_m2` de la base (en un terreno cuenta el terreno; en lo demás la
// construcción; si falta, la superficie principal), redondeado a centavos. null si no hay superficie.
export function pricePerM2(property) {
  const specific = property?.type === "terreno" ? property?.land_m2 : property?.built_m2;
  const surface = Number(specific) > 0 ? Number(specific) : Number(property?.area_m2);
  const price = Number(property?.price);
  if (!(surface > 0) || !Number.isFinite(price)) return null;
  return Math.round((price / surface) * 100) / 100;
}

// El precio por m² solo dice algo en una venta (en renta es el alquiler mensual).
export const showsPricePerM2 = (property) => property?.operation_type !== "renta" && pricePerM2(property) != null;

// Orden «menor precio por m²»: las que no tienen superficie, al final.
export const comparePricePerM2 = (a, b) => (pricePerM2(a) ?? Infinity) - (pricePerM2(b) ?? Infinity);

export const creditsOf = (property) => CREDIT_TYPES.filter((credit) => (property?.credit_types || []).includes(credit));

// Los datos extra van en el mismo guardado. Si la base todavía no tiene las columnas (migración sin correr) y no se capturó ninguno,
// se guarda sin ellos: el sitio nuevo funciona antes de correr el SQL. Si sí se capturó alguno, el error se muestra (no se tira un dato
// que la persona escribió). `run(payload)` → { data, error }; `isMissing(error)` dice si el error es «columna inexistente».
export async function saveWithExtrasFallback(payload, run, isMissing) {
  const result = await run(payload);
  if (result.error && isMissing(result.error) && !hasExtraData(payload)) return run(withoutExtraFields(payload));
  return result;
}

// ── Formulario del panel ──────────────────────────────────────────────────────────────────────────────────────────
// Valores de partida de los campos extra (texto vacío = sin capturar) y su lectura desde una propiedad ya guardada.
export const EXTRA_FORM_DEFAULTS = Object.freeze({
  ...Object.fromEntries([...NUMBER_FIELDS, ...TEXT_FIELDS].map((key) => [key, ""])),
  ...Object.fromEntries(TRISTATE_FIELDS.map((key) => [key, ""])),
  gated_community: false,
  credit_types: [],
  available_from: "",
  faqs: [],
});

export function extraToForm(property = {}) {
  const out = { ...EXTRA_FORM_DEFAULTS, credit_types: [], faqs: [] };
  for (const key of NUMBER_FIELDS) out[key] = property[key] ?? "";
  for (const key of TEXT_FIELDS) out[key] = property[key] || "";
  for (const key of TRISTATE_FIELDS) out[key] = fromTristate(property[key]);
  out.gated_community = property.gated_community === true;
  out.credit_types = creditsOf(property);
  out.available_from = property.available_from || "";
  out.faqs = Array.isArray(property.faqs) ? property.faqs.map((f) => ({ q: f.q || "", a: f.a || "" })) : [];
  return out;
}
