// Convierte "" o null/undefined a null y cualquier otro valor a Number —
// usado por ambos backends para los campos numéricos opcionales de
// propiedades (bedrooms, altura_libre, mantenimiento_pct, etc.), que llegan
// del formulario como string vacío cuando no se capturan.
import { keySlug } from "./slug.js";
import { operationLabel } from "./operationType.js";
import { numberFormat } from "./numberFormat.js";
// 276: clase de la etiqueta de estatus. Disponible = verde, apartada = ámbar, vendida o rentada = rojo; cualquier estatus que no se
// conozca (uno nuevo) sale neutro, no con el rojo de «vendida».
export function statusBadgeClass(status) {
  if (status === "disponible") return "badge-available";
  if (status === "apartada") return "badge-reserved";
  if (status === "vendida" || status === "rentada") return "badge-sold";
  return "badge-neutral";
}

export function numOrNull(value) {
  return value === "" || value == null ? null : Number(value);
}

// El admin captura WhatsApp como texto libre ("+52 871 487 1494" es lo
// natural al escribir un número, aunque el formulario pida "521XXXXXXXXXX")
// pero wa.me solo acepta dígitos — un "+" o espacio en medio del número
// genera un enlace que no abre el chat. Se aplica tanto al guardar como al
// construir el enlace, para que un dato ya guardado mal también se autocorrija.
export function whatsappDigits(value) {
  return (value || "").replace(/\D/g, "");
}

// Un WhatsApp mexicano en una sola forma: 52 + 10 dígitos. Acepta 10 dígitos, 52 + 10 y el formato viejo 521 + 10 (el «1» ya no se usa);
// cualquier otra cosa (un número del extranjero) se deja solo con dígitos.
export function normalizeMxWhatsapp(value) {
  const digits = whatsappDigits(value);
  if (digits.length === 10) return `52${digits}`;
  if (digits.length === 13 && digits.startsWith("521")) return `52${digits.slice(3)}`;
  return digits;
}

// Enlace de WhatsApp a un teléfono mexicano (10 dígitos → se antepone la lada 52),
// con un texto ya escrito si se pasa. null si el teléfono no tiene dígitos.
export function whatsappUrl(phone, text) {
  const digits = normalizeMxWhatsapp(phone);
  if (!digits) return null;
  return text ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : `https://wa.me/${digits}`;
}

// Un documento de cliente capturado por cámara siempre es jpeg; uno
// subido directo puede ser un PDF (contrato, cédula fiscal, etc. que ya
// existen como archivo). En modo demo file_path/signed_url es la propia
// data URL (empieza con "data:application/pdf"); contra Supabase real
// file_path es la ruta del archivo en el bucket (termina en ".pdf") — cubre
// las dos. Se revisa file_path antes que signed_url a propósito: la URL
// firmada real de Supabase trae un "?token=..." al final, así que nunca
// termina en ".pdf" aunque el archivo sí lo sea.
export function isPdfDoc(doc) {
  const src = doc.file_path || doc.signed_url || "";
  return src.startsWith("data:application/pdf") || src.toLowerCase().endsWith(".pdf");
}

const MXN_OPTIONS = { style: "currency", currency: "MXN", maximumFractionDigits: 0 };

export function formatMXN(value) {
  const number = Number(value) || 0;
  return numberFormat("es-MX", MXN_OPTIONS).format(number);
}

export function formatArea(value) {
  const number = Number(value) || 0;
  return `${numberFormat("es-MX").format(number)} m²`;
}

// 376: pies cuadrados (los compradores e inversionistas de naves industriales suelen pensar en ft²). 1 m² = 10.7639 ft².
export const M2_TO_FT2 = 10.7639;
export function formatAreaFt2(m2) {
  const number = Number(m2);
  if (!Number.isFinite(number) || number <= 0) return "";
  return `${numberFormat("es-MX").format(Math.round(number * M2_TO_FT2))} ft²`;
}

// Tipos de propiedad: casa/departamento/nave_industrial/terreno vienen
// sembrados de fábrica, pero desde /admin/zonas (sección "Tipos de
// propiedad") se pueden agregar más — el catálogo real vive en la tabla
// property_types (db.getPropertyTypes()), no aquí. Estas dos siguen fijas
// en código porque tienen apartado propio del sitio (menú, ruta y filtros
// independientes) — cualquier tipo nuevo que se agregue cae por default en
// el listado general "/propiedades".
// Locales comerciales (local_comercial) también tienen apartado propio: ya no se mezclan con casas y departamentos.
export const SPECIAL_SECTION_TYPES = { nave_industrial: "/naves-industriales", terreno: "/terrenos", local_comercial: "/locales-comerciales" };

export function propertyListPath(type) {
  return SPECIAL_SECTION_TYPES[type] || "/propiedades";
}

// Convierte el texto que escribe el admin en un tipo nuevo ("Bodega") a un
// identificador técnico estable ("bodega") — mismo tratamiento que se le
// da a cualquier slug en este proyecto (sin acentos, minúsculas, guión
// bajo). No se persiste el acento porque `type` funciona como llave para
// filtros/rutas, no como texto a mostrar.
export const slugify = keySlug;

// Etiqueta a mostrar para un tipo de propiedad: usa la traducción i18n si
// existe (los 4 tipos de fábrica están traducidos ES/EN); si no — un tipo
// que el admin acaba de agregar — cae a una versión legible del slug en
// vez de mostrar la clave de traducción cruda ("propertyType.bodega").
export function propertyTypeLabel(t, type) {
  const key = `propertyType.${type}`;
  const translated = t(key);
  if (translated !== key) return translated;
  return String(type)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// Encabezado + datos clave para compartir una propiedad por WhatsApp/redes
// (al estilo de las fichas que ya circulan en otros portales inmobiliarios).
// Compartido entre la tarjeta de listado (PropertyCard, sin amenidades
// cargadas) y la ficha de propiedad (PropertyDetail, que le agrega
// amenidades y el link antes de unir las líneas) para no repetir el mismo
// armado de texto en los dos lugares.
// Lo que se publica como «dónde está»: la dirección capturada, o solo la zona si la propiedad tiene la ubicación aproximada.
export function publicPlace(property) {
  return property.location_approximate ? property.zone : property.address;
}

export function propertyShareLines(property, t) {
  const lines = [
    `📍 ${operationLabel(t, property.operation_type)} | ${propertyTypeLabel(t, property.type)} en ${publicPlace(property)}`,
    "",
    `💰 ${formatMXN(property.price)} MXN`,
    `📐 ${formatArea(property.area_m2)}`,
  ];
  if (property.bedrooms != null) lines.push(`🛌 ${property.bedrooms} recámaras`);
  if (property.bathrooms != null) lines.push(`🛁 ${property.bathrooms} baños`);
  if (property.parking != null) lines.push(`🚗 ${property.parking} estacionamientos`);
  return lines;
}

export const CLIENT_TYPES = ["comprador", "vendedor", "ambos"];

// Segmenta al cliente por su fuente de financiamiento — determina qué
// trámites de crédito aplican y permite preseleccionar datos en la
// Solicitud de avalúo y la Solicitud de crédito cuando es "infonavit".
export const FINANCIAMIENTO_TYPES = ["infonavit", "fovissste", "bancario", "contado"];

// Nota: "cedula_fiscal" es el documento del RFC (la cédula de identificación
// fiscal) — se etiqueta como "RFC" en la interfaz, no se creó un tipo
// "rfc" aparte para no partir en dos los documentos ya capturados.
export const DOC_TYPES = [
  "solicitud_avaluo",
  "ine",
  "curp",
  "cedula_fiscal",
  "acta_nacimiento",
  "escrituras",
  "predial",
  "agua",
  "luz",
  "cuenta_bancaria",
  "pago_avaluo",
  "contrato",
  "carta_deslindamiento",
  "aviso_privacidad",
  "carta_derechos",
];

// Qué documentos se capturan según el tipo de cliente: a un comprador no le
// aplican escrituras/predial/agua/luz ni la cuenta bancaria (son del inmueble
// y del cobro del vendedor) y a un vendedor no le aplica la solicitud/pago de
// avalúo. Un cliente "ambos" ve todo. El orden es el mismo del expediente
// para avalúos (ver lib/expedienteAvaluoPdf.js) para que la pantalla de
// captura y el PDF se lean igual; la cuenta bancaria va al final de los
// documentos del vendedor porque es para el pago, no para el valuador.
const DOC_TYPES_SHARED_TAIL = ["contrato", "carta_deslindamiento", "aviso_privacidad", "carta_derechos"];

export const DOC_TYPES_BY_CLIENT_TYPE = {
  comprador: ["solicitud_avaluo", "ine", "acta_nacimiento", "cedula_fiscal", "curp", "pago_avaluo", ...DOC_TYPES_SHARED_TAIL],
  vendedor: [
    "escrituras",
    "predial",
    "agua",
    "luz",
    "ine",
    "acta_nacimiento",
    "cedula_fiscal",
    "curp",
    "cuenta_bancaria",
    ...DOC_TYPES_SHARED_TAIL,
  ],
};

export function docTypesForClientType(clientType) {
  return DOC_TYPES_BY_CLIENT_TYPE[clientType] || DOC_TYPES;
}

export const DOC_TYPE_ASPECT = {
  ine: 1.59,
  curp: 0.77,
  cedula_fiscal: 0.77,
  acta_nacimiento: 0.77,
  solicitud_avaluo: 0.77,
  escrituras: 0.77,
  predial: 0.77,
  agua: 0.77,
  luz: 0.77,
  cuenta_bancaria: 0.77,
  pago_avaluo: 0.77,
  contrato: 0.77,
  carta_deslindamiento: 0.77,
  aviso_privacidad: 0.77,
  carta_derechos: 0.77,
};

// Fecha de entrega de un desarrollo: «2027-06-01» o «2027-06» → «junio de 2027»; un texto libre («Segundo semestre 2027») se deja tal cual.
export function formatDeliveryDate(value, locale = "es-MX") {
  const text = String(value ?? "").trim();
  const match = text.match(/^(\d{4})-(\d{2})(?:-\d{2})?$/);
  if (!match) return text;
  const month = Number(match[2]);
  if (month < 1 || month > 12) return text;
  return new Date(Date.UTC(Number(match[1]), month - 1, 1)).toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" });
}

// Días enteros desde una fecha hasta `now` (nunca negativo); null si la fecha no es válida.
// 520: «Publicada hace X días» solo mientras la publicación es reciente. Pasado ese plazo, decirle al comprador que lleva meses
// sin venderse le da fuerza para negociar contra el vendedor; el panel sigue mostrando los días completos.
export const PUBLISHED_AGO_MAX_DAYS = 30;
export function showsPublishedAgo(days) {
  return days != null && days <= PUBLISHED_AGO_MAX_DAYS;
}

export function daysSince(value, now = new Date()) {
  if (value == null || value === "") return null;
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return null;
  return Math.max(0, Math.floor((now.getTime() - time) / 86400000));
}
