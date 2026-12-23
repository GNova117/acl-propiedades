// Datos del expediente que se capturan junto con el cliente: los datos
// personales (nombre separado en apellidos, fecha de nacimiento, estado civil,
// RFC, CURP, identificación oficial y domicilio por partes) de cualquier
// cliente, el NSS, la contraseña del portal de crédito y 2 referencias
// personales; del comprador además los datos de la empresa donde trabaja; del
// vendedor el número de crédito.
//
// Estos mismos datos también se capturan en el perfilamiento (a petición
// explícita del negocio se piden en los dos lados). Para no hacer que el
// usuario los teclee dos veces, AdminClientProfiling.jsx precarga un
// perfilamiento nuevo con lo que ya haya en el cliente (ver
// perfilamientoVendedor.js/perfilamientoComprador.js) usando las mismas
// llaves que aquí. Aun así cada perfilamiento guarda su propia copia, para
// no romper si luego se corrige el cliente.
//
// Cada dato se captura UNA sola vez: el nombre separado y el domicilio por
// partes son los mismos campos `dh_*` que pide la Solicitud de avalúo / de
// crédito INFONAVIT («identificación del derechohabiente»), y el CURP, RFC y
// teléfonos de esa sección se copian de los datos personales al guardar
// (clientFormToRecord en clientFormSteps.js). Antes se pedían dos veces y la
// segunda casi siempre se quedaba en blanco.
//
// Las etiquetas van en español directo, igual que perfilamientoComprador.js
// /perfilamientoVendedor.js: son definiciones que se usan tanto para pintar
// el formulario como para imprimir la hoja membretada.

import { ESTADOS_CIVILES } from "./perfilamientoShared";
import { TIPOS_SOCIEDAD } from "./razonSocial";

// Nombre separado como en la identificación (lo pide el formato INFONAVIT).
// Se precarga partiendo el nombre completo; se puede corregir.
export const CLIENT_NAME_FIELDS = [
  { key: "dh_apellido_paterno", label: "Apellido paterno", type: "text", uppercase: true },
  { key: "dh_apellido_materno", label: "Apellido materno", type: "text", uppercase: true },
  { key: "dh_nombres", label: "Nombre(s)", type: "text", uppercase: true },
];

// Comunes a comprador y vendedor — mismas llaves que la sección de datos
// generales de cada perfilamiento, para que la precarga sea directa.
export const CLIENT_PERSONAL_FIELDS = [
  { key: "fecha_nacimiento", label: "Fecha de nacimiento", type: "date" },
  { key: "estado_civil", label: "Estado civil", type: "select", options: ESTADOS_CIVILES },
  { key: "rfc", label: "RFC", type: "text", uppercase: true, maxLength: 13 },
  { key: "curp", label: "CURP", type: "text", uppercase: true, maxLength: 18 },
  { key: "identificacion_oficial", label: "Número de identificación oficial", type: "text" },
];

// Domicilio por partes (antes era un solo cuadro de texto y la Solicitud de
// avalúo/crédito, que lo pide separado, quedaba sin calle ni colonia). Con
// estas partes se arma `domicilio` (el texto de una línea que usan el
// perfilamiento y la hoja del cliente).
export const CLIENT_ADDRESS_FIELDS = [
  { key: "dh_calle_numero", label: "Calle y número", type: "text", full: true, uppercase: true },
  { key: "dh_colonia", label: "Colonia o fraccionamiento", type: "text", uppercase: true },
  { key: "dh_municipio", label: "Municipio", type: "text", uppercase: true },
  { key: "dh_estado", label: "Estado", type: "text", uppercase: true },
  { key: "dh_codigo_postal", label: "Código postal", type: "text", inputMode: "numeric", maxLength: 5 },
  { key: "dh_telefono_casa", label: "Teléfono de casa", type: "tel" },
];

export const CLIENT_NSS_FIELDS = [
  { key: "nss", label: "Número de seguro social (NSS)", type: "text", inputMode: "numeric", maxLength: 14, hint: "11 dígitos." },
];

// Contraseña del portal de crédito (INFONAVIT/FOVISSSTE/banco), no del
// sistema. Se guarda cifrada y solo la ve quien tenga el apartado
// «Contraseñas del portal» (ver README, «Contraseña del portal»).
export const CLIENT_PASSWORD_FIELDS = [
  { key: "contrasena_portal", label: "Contraseña del portal (INFONAVIT/FOVISSSTE/banco)", type: "text", sensitive: true },
];

export const CLIENT_BUYER_FIELDS = [...CLIENT_NSS_FIELDS, ...CLIENT_PASSWORD_FIELDS];

// Sección 1 ("Datos de identificación del derechohabiente") de la Solicitud
// de avalúo y de la Solicitud de crédito INFONAVIT — mismas claves `dh_*`
// que usa solicitudAvaluo.js (clienteToDerechohabiente las toma de aquí
// antes de recurrir al perfilamiento o de partir el nombre completo).
// Nombre, apellidos, CURP, RFC y domicilio van en mayúsculas porque así los
// pide el formato oficial impreso. En el formulario ya no se piden aparte:
// salen de los datos personales y del domicilio (ver arriba).
export const CLIENT_DERECHOHABIENTE_FIELDS = [
  ...CLIENT_NAME_FIELDS,
  { key: "dh_curp", label: "CURP", type: "text", uppercase: true },
  { key: "dh_rfc", label: "RFC", type: "text", uppercase: true },
  ...CLIENT_ADDRESS_FIELDS.filter((f) => f.key !== "dh_telefono_casa"),
  { key: "dh_telefono_casa", label: "Teléfono casa", type: "tel" },
  { key: "dh_telefono_trabajo", label: "Teléfono trabajo", type: "tel" },
  { key: "dh_telefono_celular", label: "Teléfono celular", type: "tel" },
];

// Empresa donde trabaja el comprador: es lo que pide el trámite de crédito
// para comprobar la relación laboral. En la base es `razon_social` (completa,
// con el tipo de sociedad), `registro_patronal` y `tel_empresa` — mismas
// llaves que en el perfilamiento del comprador. En pantalla la razón social
// se captura en dos partes (nombre + tipo de sociedad, que se elige de la
// lista o se escribe) y se juntan al guardar (ver razonSocial.js).
export const CLIENT_COMPANY_FIELDS = [
  { key: "razon_social_nombre", label: "Nombre de la empresa", type: "text", full: true, hint: "Como aparece en el recibo de nómina, sin el tipo de sociedad." },
  { key: "razon_social_tipo", label: "Tipo de sociedad", type: "combo", options: TIPOS_SOCIEDAD, hint: "Elige de la lista o escríbelo; p. ej. S.A. de C.V. o S. de R.L. de C.V." },
  { key: "registro_patronal", label: "Registro patronal (IMSS)", type: "text", uppercase: true, maxLength: 13, hint: "11 caracteres, p. ej. A4081503104. No es el RFC de la empresa." },
  { key: "tel_empresa", label: "Teléfono de la empresa", type: "tel", hint: "10 dígitos, con lada." },
];

// Lo que se guarda e imprime de la empresa (la razón social ya completa).
export const CLIENT_COMPANY_SHEET_FIELDS = [
  { key: "razon_social", label: "Razón social", type: "text", full: true },
  { key: "registro_patronal", label: "Registro patronal", type: "text" },
  { key: "tel_empresa", label: "Teléfono de la empresa", type: "tel" },
];

export const CLIENT_SELLER_FIELDS = [{ key: "numero_credito", label: "Número de crédito", type: "text" }];

export const CLIENT_REFERENCE_FIELDS = [1, 2].flatMap((n) => [
  { key: `referencia${n}_nombre`, label: `Referencia ${n} — nombre completo`, type: "text" },
  { key: `referencia${n}_telefono`, label: `Referencia ${n} — número de teléfono`, type: "tel" },
  { key: `referencia${n}_correo`, label: `Referencia ${n} — correo`, type: "email" },
  { key: `referencia${n}_direccion`, label: `Referencia ${n} — dirección`, type: "text", full: true },
]);

// Columnas del expediente que se guardan en `clients` (las que manda el
// formulario y lee la hoja del cliente). `domicilio` ya no se captura a mano:
// se arma con el domicilio por partes, pero sigue siendo columna.
export const CLIENT_EXPEDIENTE_KEYS = [
  ...new Set(
    [
      ...CLIENT_PERSONAL_FIELDS,
      { key: "domicilio" },
      ...CLIENT_DERECHOHABIENTE_FIELDS,
      ...CLIENT_BUYER_FIELDS,
      ...CLIENT_COMPANY_SHEET_FIELDS,
      ...CLIENT_SELLER_FIELDS,
      ...CLIENT_REFERENCE_FIELDS,
    ].map((f) => f.key),
  ),
];

const DERECHOHABIENTE_TITLE = "Datos de identificación del derechohabiente";
const COMPANY_TITLE = "Datos de la empresa";
const REFERENCES_TITLE = "Referencias personales";

// ── Datos obligatorios ─────────────────────────────────────────────────────────────────────────────────────────────
// Siempre (cualquier tipo de cliente y de financiamiento): nombre, teléfono, correo, tipo de financiamiento, el nombre separado
// (apellido paterno y nombre(s); el materno no, hay quien tiene uno solo), los datos personales y el domicilio por partes (el
// teléfono de casa no), y las 2 referencias personales (nombre completo, teléfono y dirección de cada una; el correo no).
// Además:
//  · Comprador (o ambos): el teléfono de la empresa donde trabaja, con cualquier financiamiento.
//  · Comprador con crédito (INFONAVIT, FOVISSSTE, bancario): la empresa (nombre y tipo de sociedad); con INFONAVIT también el
//    registro patronal (es del IMSS).
//  · Con INFONAVIT, sea comprador o vendedor: NSS y contraseña del portal; el vendedor además su número de crédito.
//  · Con otro crédito o de contado, NSS y contraseña se muestran y se pueden capturar, pero no se exigen.
// Las llaves son las de la base (`razon_social` completa); el formulario las traduce a sus dos campos de razón social
// (clientFormSteps.js).
export const CLIENT_BASIC_REQUIRED_KEYS = [
  "name",
  "phone",
  "email",
  "financiamiento",
  "dh_apellido_paterno",
  "dh_nombres",
  ...CLIENT_PERSONAL_FIELDS.map((f) => f.key),
  ...CLIENT_ADDRESS_FIELDS.filter((f) => f.key !== "dh_telefono_casa").map((f) => f.key),
];

const REFERENCE_REQUIRED_KEYS = CLIENT_REFERENCE_FIELDS.filter((f) => !f.key.endsWith("_correo")).map((f) => f.key);

// Lo exigido además de lo básico, en el orden en que aparece en el formulario (NSS, contraseña, empresa, referencias, venta).
export function requiredExpedienteKeys(client) {
  const financiamiento = client?.financiamiento || "";
  const infonavit = financiamiento === "infonavit";
  const credit = financiamiento !== "" && financiamiento !== "contado";
  const buyer = client?.type !== "vendedor";
  const seller = client?.type !== "comprador";
  const keys = [];
  if (infonavit) keys.push("nss", "contrasena_portal");
  if (buyer) {
    if (credit) {
      keys.push("razon_social");
      if (infonavit) keys.push("registro_patronal");
    }
    keys.push("tel_empresa");
  }
  keys.push(...REFERENCE_REQUIRED_KEYS);
  if (seller && infonavit) keys.push("numero_credito");
  return keys;
}

// Todo lo obligatorio para este cliente, en el orden en que aparece en el formulario.
export const requiredClientKeys = (client) => [...CLIENT_BASIC_REQUIRED_KEYS, ...requiredExpedienteKeys(client)];

// ¿Tiene dato? Los espacios no cuentan. La contraseña del portal ya no viaja con el cliente (se guarda cifrada y solo se
// descifra a pedido): basta con que la base diga que hay una guardada.
export function hasClientValue(client, key) {
  if (key === "contrasena_portal" && client?.tiene_contrasena_portal) return true;
  return String(client?.[key] ?? "").trim() !== "";
}

// Llaves obligatorias que siguen vacías.
export const missingRequiredClient = (client) => requiredClientKeys(client).filter((key) => !hasClientValue(client, key));

const ROL_LABELS = { comprador: "Comprador", vendedor: "Vendedor", ambos: "Comprador y vendedor" };

// Secciones de la hoja de datos del cliente en el expediente — mismo formato
// que consumen buildPerfilamientoPdf/PerfilamientoManager (los campos vacíos
// no se imprimen y una sección `optional` sin nada se omite completa). La
// contraseña del portal solo se imprime si ya se mostró en pantalla (quien
// no tiene permiso de verla nunca la recibe).
export function clientSheetSections(client) {
  const datos = {
    key: "cliente",
    title: "Datos del cliente",
    fields: [
      { key: "name", label: "Nombre completo", type: "text" },
      { key: "rol", label: "Rol en el expediente", type: "text" },
      { key: "phone", label: "Número de teléfono", type: "tel" },
      { key: "email", label: "Correo", type: "email" },
      ...CLIENT_PERSONAL_FIELDS,
      { key: "domicilio", label: "Domicilio", type: "textarea", full: true },
      ...CLIENT_BUYER_FIELDS,
      ...(client.type !== "comprador" ? CLIENT_SELLER_FIELDS : []),
      { key: "notes", label: "Notas", type: "textarea", full: true },
    ],
  };

  const referencias = { key: "referencias", title: REFERENCES_TITLE, optional: true, fields: CLIENT_REFERENCE_FIELDS };
  if (client.type === "vendedor") return [datos, referencias];
  return [
    datos,
    { key: "derechohabiente", title: DERECHOHABIENTE_TITLE, optional: true, fields: CLIENT_DERECHOHABIENTE_FIELDS },
    { key: "empresa", title: COMPANY_TITLE, optional: true, fields: CLIENT_COMPANY_SHEET_FIELDS },
    referencias,
  ];
}

// `rol` no es columna de la tabla: se deriva del tipo de cliente para que la
// hoja diga si es el comprador o el vendedor de la operación.
export function clientSheetData(client) {
  return { ...client, rol: ROL_LABELS[client.type] || client.type };
}
