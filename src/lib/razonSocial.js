// Razón social completa de la empresa donde trabaja el comprador: el nombre más el tipo de sociedad («AUTOMOTRIZ ELFER, S.A.
// DE C.V.»). En la base se guarda en una sola columna (`razon_social`), así el perfilamiento, la hoja del cliente y los PDF la
// imprimen completa sin cambiar nada; el formulario la parte en dos campos (nombre + tipo) para poder elegir o escribir el tipo.

// Opciones que se ofrecen al capturar (se puede escribir otra). «Persona física» es para cuando el patrón es una persona y no
// una sociedad: la razón social queda solo con el nombre.
export const PERSONA_FISICA = "Persona física";
export const TIPOS_SOCIEDAD = [
  "S.A. de C.V.",
  "S. de R.L. de C.V.",
  "S.A.",
  "S. de R.L.",
  "S.A.P.I. de C.V.",
  "S.A.B. de C.V.",
  "S.A.S.",
  "S.C.",
  "A.C.",
  "S.P.R. de R.L.",
  "S.C. de R.L.",
  PERSONA_FISICA,
];

// Para comparar sin puntos, espacios, comas, acentos ni mayúsculas: «S.A. de C.V.», «SA DE CV» y «s.a. de c.v.» son lo mismo.
const norm = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

// Formas escritas a mano (abreviadas o completas) → la opción de la lista.
const ALIASES = new Map([
  ...TIPOS_SOCIEDAD.filter((tipo) => tipo !== PERSONA_FISICA).map((tipo) => [norm(tipo), tipo]),
  [norm("Sociedad Anónima de Capital Variable"), "S.A. de C.V."],
  [norm("Sociedad Anónima"), "S.A."],
  [norm("Sociedad de Responsabilidad Limitada de Capital Variable"), "S. de R.L. de C.V."],
  [norm("Sociedad de Responsabilidad Limitada"), "S. de R.L."],
  [norm("Sociedad Anónima Promotora de Inversión de Capital Variable"), "S.A.P.I. de C.V."],
  [norm("Sociedad por Acciones Simplificada"), "S.A.S."],
  [norm("Sociedad Civil"), "S.C."],
  [norm("Asociación Civil"), "A.C."],
]);

// El tipo de una lista escrito como lo escribió la persona: si es uno de la lista (aunque lo haya tecleado distinto), se usa la
// forma de la lista; si no, tal cual.
export const canonicalTipoSociedad = (tipo) => ALIASES.get(norm(tipo)) || String(tipo || "").trim();

const isPersonaFisica = (tipo) => norm(tipo) === norm(PERSONA_FISICA);

// Un tipo escrito a mano que no está en la lista se reconoce si va después de la última coma y parece abreviatura (lleva punto
// y es corto), p. ej. «DISTRIBUIDORA DEL NORTE, S. EN C.».
const looksLikeAbbreviation = (tail) => tail.length > 0 && tail.length <= 25 && tail.includes(".");

// «AUTOMOTRIZ ELFER, S.A. DE C.V.» → { nombre: "AUTOMOTRIZ ELFER", tipo: "S.A. de C.V." }. Sin tipo reconocible → todo es el
// nombre y el tipo queda vacío (así una razón social incompleta, como «AUTOMOTRIZ ELFER», pide que se elija el tipo).
export function splitRazonSocial(text) {
  const value = String(text || "").trim();
  if (!value) return { nombre: "", tipo: "" };
  const tokens = value.split(/\s+/);
  for (let k = Math.min(8, tokens.length - 1); k >= 1; k -= 1) {
    const tipo = ALIASES.get(norm(tokens.slice(-k).join(" ")));
    if (tipo) return { nombre: tokens.slice(0, -k).join(" ").replace(/[\s,]+$/, ""), tipo };
  }
  const comma = value.lastIndexOf(",");
  if (comma > 0) {
    const tail = value.slice(comma + 1).trim();
    if (looksLikeAbbreviation(tail)) return { nombre: value.slice(0, comma).trim(), tipo: tail };
  }
  return { nombre: value, tipo: "" };
}

// Nombre + tipo → la razón social que se guarda. Si el nombre va todo en mayúsculas (como suele capturarse), el tipo también.
export function composeRazonSocial(nombre, tipo) {
  const base = String(nombre || "").trim().replace(/[\s,]+$/, "");
  const rawTipo = String(tipo || "").trim();
  if (!base) return "";
  if (!rawTipo || isPersonaFisica(rawTipo)) return base;
  const canonical = canonicalTipoSociedad(rawTipo);
  const allCaps = base === base.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(base);
  return `${base}, ${allCaps ? canonical.toUpperCase() : canonical}`;
}
