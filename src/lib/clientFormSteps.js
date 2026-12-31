// Formulario de cliente por pasos (/admin/clientes/nuevo y /admin/clientes/:id), con la misma barra de avance y pestañas
// numeradas que el de propiedades (propertyFormSteps.js). A diferencia de aquel, aquí NO se puede avanzar con el paso
// incompleto: «Siguiente» revisa el paso y, si falta algo, lo marca y se queda; las pestañas de más adelante solo se abren
// cuando todo lo anterior está completo. Así nadie deja espacios en blanco por saltarse una sección.
//
// Todo es puro (sin React): qué pasos tiene un cliente, qué campos son obligatorios, qué formato debe tener cada dato y cómo se
// convierte lo capturado en lo que se guarda.
import {
  CLIENT_ADDRESS_FIELDS,
  CLIENT_COMPANY_FIELDS,
  CLIENT_NAME_FIELDS,
  CLIENT_NSS_FIELDS,
  CLIENT_PASSWORD_FIELDS,
  CLIENT_PERSONAL_FIELDS,
  CLIENT_REFERENCE_FIELDS,
  CLIENT_SELLER_FIELDS,
  requiredClientKeys,
} from "./clientExpedienteFields";
import { composeRazonSocial, splitRazonSocial } from "./razonSocial";
import { splitNombreCompleto } from "./solicitudAvaluo";

// Pasos y los campos que se pintan en cada uno. «basicos» y «seguimiento» se pintan a mano en el formulario (nombre, tipo,
// financiamiento, etiquetas, notas…); aquí solo se dice qué llaves les tocan para validar y ubicar errores.
const BASIC_KEYS = ["name", "type", "phone", "email", "financiamiento"];
const FOLLOWUP_KEYS = ["tags", "purchase_date", "notes", "active"];

export function clientFormSteps(form = {}) {
  const buyer = form.type !== "vendedor";
  const seller = form.type !== "comprador";
  const steps = [
    { key: "basicos", keys: BASIC_KEYS },
    { key: "personales", fields: [...CLIENT_NAME_FIELDS, ...CLIENT_PERSONAL_FIELDS] },
    { key: "domicilio", fields: CLIENT_ADDRESS_FIELDS },
  ];
  steps.push({ key: "nss", fields: CLIENT_NSS_FIELDS });
  steps.push({ key: "contrasena", fields: CLIENT_PASSWORD_FIELDS });
  if (buyer) steps.push({ key: "empresa", fields: CLIENT_COMPANY_FIELDS });
  steps.push({ key: "referencias", fields: CLIENT_REFERENCE_FIELDS });
  if (seller) steps.push({ key: "venta", fields: CLIENT_SELLER_FIELDS });
  steps.push({ key: "seguimiento", keys: FOLLOWUP_KEYS });
  return steps.map((step) => ({ ...step, keys: step.keys || step.fields.map((f) => f.key) }));
}

// Índice del paso en el que está un campo (o null si este cliente no tiene ese campo).
export function stepIndexOfField(steps, key) {
  const index = steps.findIndex((step) => step.keys.includes(key));
  return index === -1 ? null : index;
}

// ── Obligatorios ───────────────────────────────────────────────────────────────────────────────────────────────────
// Las mismas reglas que el semáforo de la lista (requiredClientKeys), en llaves del formulario: la razón social se pide en sus
// dos partes. El tipo de cliente siempre trae valor (es una lista sin opción vacía).
export function requiredFormKeys(form) {
  return requiredClientKeys(form).flatMap((key) => (key === "razon_social" ? ["razon_social_nombre", "razon_social_tipo"] : [key]));
}

// ── Formatos ───────────────────────────────────────────────────────────────────────────────────────────────────────
const digits = (value) => String(value ?? "").replace(/\D/g, "");
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// Las mismas que revisa la base (restricciones `check` de clients, migración 0074).
const RFC = /^[A-ZÑ&]{4}[0-9]{6}[A-Z0-9]{3}$/;
const CURP = /^[A-Z]{4}[0-9]{6}[HM][A-Z]{5}[A-Z0-9]{2}$/;

// Teléfono mexicano: 10 dígitos (con lada). Se aceptan espacios, guiones, paréntesis, el +52 adelante y una extensión al final
// («871 123 4567 ext. 12»).
export function isValidPhone(value) {
  const main = String(value ?? "").split(/ext\.?|extensi[oó]n|\bx\b/i)[0];
  let d = digits(main);
  if (d.length === 13 && d.startsWith("521")) d = d.slice(3);
  else if (d.length === 12 && d.startsWith("52")) d = d.slice(2);
  return d.length === 10;
}

// NSS: 11 dígitos (se aceptan espacios o guiones al capturar; se guarda solo con dígitos).
export const normalizeNss = (value) => digits(value);
export const isValidNss = (value) => /^\d{11}$/.test(normalizeNss(value));

// Registro patronal del IMSS: 11 caracteres; el primero puede ser letra o número y los otros 10 son dígitos (A4081503104,
// 3212345678 9…). Un RFC (AEL820331SD7) no pasa. Se guarda en mayúsculas y sin espacios ni guiones.
export const normalizeRegistroPatronal = (value) => String(value ?? "").toUpperCase().replace(/[\s-]/g, "");
export const isValidRegistroPatronal = (value) => /^[A-Z0-9][0-9]{10}$/.test(normalizeRegistroPatronal(value));

export const isValidCodigoPostal = (value) => /^\d{5}$/.test(String(value ?? "").trim());

const todayIso = (now) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Llave → qué formato debe cumplir (solo se revisa si trae algo; lo vacío lo decide «obligatorio»). Devuelve el código de error.
function formatError(key, value, now) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  if (key === "phone" || key === "tel_empresa" || key === "dh_telefono_casa" || /^referencia\d_telefono$/.test(key)) return isValidPhone(text) ? null : "phone";
  if (key === "email" || /^referencia\d_correo$/.test(key)) return EMAIL.test(text) ? null : "email";
  if (key === "rfc") return RFC.test(text.toUpperCase()) ? null : "rfc";
  if (key === "curp") return CURP.test(text.toUpperCase()) ? null : "curp";
  if (key === "fecha_nacimiento") return /^\d{4}-\d{2}-\d{2}$/.test(text) && text <= todayIso(now) && text >= "1900-01-01" ? null : "date";
  if (key === "dh_codigo_postal") return isValidCodigoPostal(text) ? null : "cp";
  if (key === "nss") return isValidNss(text) ? null : "nss";
  if (key === "registro_patronal") return isValidRegistroPatronal(text) ? null : "registroPatronal";
  return null;
}

// Errores del formulario completo: { llave: código } en el orden del formulario. Códigos: "required" o uno de formato
// (phone, email, rfc, curp, date, cp, nss, registroPatronal). `passwordSaved`: ya hay una contraseña guardada y no se tocó, así
// que cuenta como capturada aunque el campo esté vacío (nunca se manda a la pantalla si no se pide).
export function validateClientForm(form, { passwordSaved = false, now = Date.now() } = {}) {
  const required = new Set(requiredFormKeys(form));
  const errors = {};
  for (const step of clientFormSteps(form)) {
    for (const key of step.keys) {
      const value = form[key];
      const empty = String(value ?? "").trim() === "" && !(key === "contrasena_portal" && passwordSaved);
      if (empty) {
        if (required.has(key)) errors[key] = "required";
        continue;
      }
      const code = formatError(key, value, now);
      if (code) errors[key] = code;
    }
  }
  return errors;
}

// 956 y 1010: para guardar y completar después bastan nombre y teléfono; lo demás que se haya escrito debe estar bien.
export function validateClientQuick(form, options) {
  const all = validateClientForm(form, options);
  const errors = Object.fromEntries(Object.entries(all).filter(([, code]) => code !== "required"));
  for (const key of ["name", "phone"]) if (!String(form[key] ?? "").trim()) errors[key] = "required";
  return errors;
}

// Solo los errores de un paso.
export function validateClientStep(form, stepIndex, options) {
  const step = clientFormSteps(form)[stepIndex];
  if (!step) return {};
  const all = validateClientForm(form, options);
  return Object.fromEntries(Object.entries(all).filter(([key]) => step.keys.includes(key)));
}

// Pasos con al menos un error, en orden.
export function stepsWithErrors(steps, errors) {
  return [...new Set(Object.keys(errors || {}).map((key) => stepIndexOfField(steps, key)).filter((i) => i != null))].sort((a, b) => a - b);
}

// Hasta qué paso se puede llegar: el primero que tenga algo pendiente (los de después siguen cerrados). Con todo completo, el último.
export function furthestReachableStep(form, options) {
  const steps = clientFormSteps(form);
  const firstWithErrors = stepsWithErrors(steps, validateClientForm(form, options))[0];
  return firstWithErrors ?? steps.length - 1;
}

export const clampStep = (step, total) => Math.min(Math.max(Number(step) || 0, 0), Math.max(total - 1, 0));
export const progressPercent = (step, total) => Math.round(((clampStep(step, total) + 1) / Math.max(total, 1)) * 100);

// ── De la base al formulario y de vuelta ───────────────────────────────────────────────────────────────────────────
// El nombre separado se precarga partiendo el nombre completo (nombre(s) + apellido paterno + materno, lo más común), solo si
// los tres están vacíos: lo que ya se capturó o corrigió no se toca.
export function prefillNameParts(form) {
  if (CLIENT_NAME_FIELDS.some((f) => String(form[f.key] ?? "").trim())) return form;
  const { nombres, apellidoPaterno, apellidoMaterno } = splitNombreCompleto(form.name);
  if (!nombres) return form;
  return { ...form, dh_nombres: nombres.toUpperCase(), dh_apellido_paterno: apellidoPaterno.toUpperCase(), dh_apellido_materno: apellidoMaterno.toUpperCase() };
}

// Partes del domicilio → una sola línea («CALLE 1 #23, CENTRO, TORREÓN, COAHUILA, C.P. 27000»).
export function composeDomicilio(form) {
  const cp = String(form.dh_codigo_postal ?? "").trim();
  return [form.dh_calle_numero, form.dh_colonia, form.dh_municipio, form.dh_estado]
    .map((part) => String(part ?? "").trim())
    .concat(cp ? [`C.P. ${cp}`] : [])
    .filter(Boolean)
    .join(", ");
}

// Un cliente guardado → lo que muestra el formulario: la razón social en sus dos partes y el nombre separado precargado.
export function recordToClientForm(record) {
  const { nombre, tipo } = splitRazonSocial(record.razon_social);
  return prefillNameParts({ ...record, razon_social_nombre: nombre, razon_social_tipo: tipo });
}

const trimUpper = (value) => String(value ?? "").trim().toUpperCase();

// Lo capturado → lo que se guarda. Junta la razón social, arma el domicilio con sus partes (si no hay partes se respeta el que
// ya tenía, p. ej. uno capturado antes de separarlo), deja RFC/CURP en mayúsculas, NSS y registro patronal sin espacios, y copia
// a la identificación del derechohabiente lo que ya está en los datos personales (CURP, RFC, celular y teléfono del trabajo).
export function clientFormToRecord(form) {
  const rfc = trimUpper(form.rfc);
  const curp = trimUpper(form.curp);
  const record = {
    ...form,
    rfc,
    curp,
    nss: normalizeNss(form.nss),
    registro_patronal: normalizeRegistroPatronal(form.registro_patronal),
    razon_social: composeRazonSocial(form.razon_social_nombre, form.razon_social_tipo),
    domicilio: composeDomicilio(form) || String(form.domicilio ?? "").trim(),
    dh_curp: curp || form.dh_curp || "",
    dh_rfc: rfc || form.dh_rfc || "",
    dh_telefono_celular: String(form.phone ?? "").trim() || form.dh_telefono_celular || "",
    dh_telefono_trabajo: String(form.tel_empresa ?? "").trim() || form.dh_telefono_trabajo || "",
  };
  delete record.razon_social_nombre;
  delete record.razon_social_tipo;
  return record;
}

// Borrador automático (formDraft.js): la contraseña del portal NUNCA se guarda en el navegador.
export const DRAFT_EXCLUDED_KEYS = ["contrasena_portal"];
export const draftableForm = (form) => Object.fromEntries(Object.entries(form).filter(([key]) => !DRAFT_EXCLUDED_KEYS.includes(key)));
