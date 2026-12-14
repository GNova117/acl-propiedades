// Definición de campos del perfilamiento del comprador, tomada de la hoja
// de datos generales del comprador. Organizada en secciones, igual que la
// del vendedor — comparten el motor de perfilamientoShared.js.

import { ESTADOS_CIVILES } from "./perfilamientoShared";

export const COMPRADOR_SECTIONS = [
  {
    key: "comprador",
    title: "Datos generales del comprador",
    titleKey: "profiling.buyerSection",
    fields: [
      { key: "nombre", label: "Nombre completo del comprador", type: "text", required: true },
      { key: "nss", label: "NSS", type: "text", format: "nss" },
      { key: "telefono", label: "Teléfono", type: "tel", format: "telefono" },
      // Contraseña de portal de crédito (INFONAVIT/FOVISSSTE/banco), no del sistema.
      // Se guarda a petición explícita del negocio — ver README para el riesgo aceptado.
      { key: "contrasena_portal", label: "Contraseña (portal INFONAVIT/FOVISSSTE/banco)", type: "text", sensitive: true },
      { key: "fecha_nacimiento", label: "Fecha de nacimiento", type: "date", required: true },
      { key: "estado_civil", label: "Estado civil", type: "select", options: ESTADOS_CIVILES },
      { key: "domicilio", label: "Domicilio", type: "textarea", required: true, full: true },
      { key: "correo", label: "Correo electrónico", type: "email", format: "email" },
      { key: "curp", label: "CURP", type: "text", format: "curp", uppercase: true },
      { key: "rfc", label: "RFC", type: "text", format: "rfc", uppercase: true },
      { key: "registro_patronal", label: "Registro patronal", type: "text" },
      { key: "tel_empresa", label: "Teléfono de la empresa", type: "tel" },
      { key: "razon_social", label: "Razón social", type: "text", full: true },
    ],
  },
  {
    key: "referencias",
    title: "Referencias personales",
    titleKey: "profiling.referencesSection",
    fields: [
      { key: "referencia1_nombre", label: "Referencia 1 — nombre completo", type: "text" },
      { key: "referencia1_telefono", label: "Referencia 1 — teléfono", type: "tel" },
      { key: "referencia1_correo", label: "Referencia 1 — correo", type: "email", format: "email" },
      { key: "referencia1_direccion", label: "Referencia 1 — dirección", type: "textarea", full: true },
      { key: "referencia2_nombre", label: "Referencia 2 — nombre completo", type: "text" },
      { key: "referencia2_telefono", label: "Referencia 2 — teléfono", type: "tel" },
      { key: "referencia2_correo", label: "Referencia 2 — correo", type: "email", format: "email" },
      { key: "referencia2_direccion", label: "Referencia 2 — dirección", type: "textarea", full: true },
    ],
  },
];

// Con qué se precarga un perfilamiento nuevo: lo que ya se capturó al
// registrar al cliente (mismas llaves, ver clientExpedienteFields.js), para
// no hacer que el usuario lo teclee otra vez.
export function compradorInitialValues(client) {
  if (!client) return {};
  return {
    nombre: client.name || "",
    correo: client.email || "",
    telefono: client.phone || "",
    fecha_nacimiento: client.fecha_nacimiento || "",
    estado_civil: client.estado_civil || "",
    domicilio: client.domicilio || "",
    rfc: client.rfc || "",
    curp: client.curp || "",
    nss: client.nss || "",
    contrasena_portal: client.contrasena_portal || "", // ya no viene con el cliente (0160): AdminClientProfiling la pide aparte
    razon_social: client.razon_social || "",
    registro_patronal: client.registro_patronal || "",
    tel_empresa: client.tel_empresa || "",
    referencia1_nombre: client.referencia1_nombre || "",
    referencia1_telefono: client.referencia1_telefono || "",
    referencia1_correo: client.referencia1_correo || "",
    referencia1_direccion: client.referencia1_direccion || "",
    referencia2_nombre: client.referencia2_nombre || "",
    referencia2_telefono: client.referencia2_telefono || "",
    referencia2_correo: client.referencia2_correo || "",
    referencia2_direccion: client.referencia2_direccion || "",
  };
}

// Campos que la lista NO necesita: NSS, contraseña, CURP y RFC son datos
// sensibles y solo viajan cuando se abre un perfilamiento concreto.
export const PERFILAMIENTO_COMPRADOR_LIST_FIELDS = [
  "id",
  "cliente_id",
  "nombre",
  "telefono",
  "fecha_creacion",
  "fecha_modificacion",
];
