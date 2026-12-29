// @ts-check
// ÚNICA fuente de los datos públicos de la oficina: teléfono, WhatsApp, correo y dirección. El pie de página, la página de
// Contacto, los botones de WhatsApp, la ficha en PDF, la guía del comprador, el chatbot y los datos estructurados para Google
// salen de aquí. Para cambiar un dato se cambia AQUÍ (y nada más); src/lib/office.test.js falla si alguien lo vuelve a copiar.
// El número es el de la oficina (871 324 3271), distinto del número dedicado de WhatsApp Business que manda los avisos
// automáticos (ese vive en los secretos de las funciones de Supabase, no aquí).
const PHONE_DIGITS = "8713243271"; // 10 dígitos, sin lada de país

export const OFFICE = {
  name: "ACL Propiedades",
  phoneDisplay: "871 324 3271",
  phoneTel: `+52${PHONE_DIGITS}`,
  whatsapp: `52${PHONE_DIGITS}`,
  whatsappUrl: `https://wa.me/52${PHONE_DIGITS}`,
  email: "inmobiliaria@aclpropiedades.com",
  // Dirección: la completa (streetAddress + código postal) es la que se muestra en todo el sitio (516). La corta ya no se muestra;
  // se conserva por compatibilidad con lo que ya estaba guardado en el panel.
  addressShort: "Blvd. Independencia, Local 16, Plaza San Luciano",
  addressCity: "Torreón, Coahuila",
  streetAddress: "Blvd. Independencia 2600, Local 16, Plaza San Luciano, Estrella",
  postalCode: "27010",
  city: "Torreón",
  region: "Coahuila",
  regionShort: "Coah.",
  country: "MX",
  areaServed: ["Torreón", "Gómez Palacio", "Lerdo", "Matamoros", "Francisco I. Madero", "San Pedro"],
  facebook: "https://www.facebook.com/Aclpropiedadess/",
};

// Estos son los valores de fábrica. Desde el panel (/admin/sitio → «Datos del negocio», auditoría 456) se pueden cambiar el teléfono,
// el correo, la dirección y el Facebook: lo guardado se aplica ENCIMA de estos valores, sobre el mismo objeto `OFFICE` (así quien ya lo
// importa lo ve cambiar sin tocar nada). `OFFICE_WHATSAPP` es un `export let`: su valor cambia con el resto (los módulos que lo importan
// ven el nuevo). Quien guarde un dato derivado en una constante de módulo se queda con el viejo: léelo al usarlo.
export const OFFICE_DEFAULTS = Object.freeze({ ...OFFICE, areaServed: Object.freeze([...OFFICE.areaServed]) });

// Compatibilidad con quien ya importaba esta constante (botón flotante y WhatsApp de cada propiedad).
export let OFFICE_WHATSAPP = OFFICE.whatsapp;

// 516: el domicilio COMPLETO (número y código postal), el mismo en el pie, Nosotros, Contacto, el aviso de privacidad y los
// términos: Google cruza que el domicilio coincida en todas partes, y el aviso de privacidad debe dar el domicilio completo.
// Se leen al usarse (no en una constante) porque se pueden cambiar desde el panel.
export const officeStreetLine = () => OFFICE.streetAddress;
export const officeCityLine = () => `${OFFICE.postalCode} ${OFFICE.city}, ${OFFICE.region}`;
export const officeFullAddress = () => `${officeStreetLine()}, ${officeCityLine()}`;
// El teléfono con espacios que no se parten («871 324 3271» nunca queda «871 324» en un renglón y «3271» en el siguiente). Solo
// para texto en pantalla: en PDF, publicaciones o datos para Google va el normal.
export const officePhoneNoBreak = () => OFFICE.phoneDisplay.replace(/ /g, "\u00a0");
// Datos que los textos legales (aviso de privacidad y términos) toman de aquí en lugar de llevar una copia escrita a mano.
export const officeLegalVars = () => ({ address: officeFullAddress(), email: OFFICE.email, phone: officePhoneNoBreak() });

// 871 324 3271 (lada de 3 y número de 7 en 3-4, como se ha mostrado siempre).
/** @param {string} digits */
export const formatPhoneDisplay = (digits) => `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;

let version = 0;
/** @type {Set<() => void>} */
const listeners = new Set();
/** @param {() => void} listener */
export const subscribeOffice = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
// Cambia cada vez que se aplican datos nuevos (para que React vuelva a pintar lo que muestra la oficina).
export const getOfficeVersion = () => version;

// Aplica los datos cambiados (parciales: lo que falte se queda con el valor de fábrica). Un teléfono se da en 10 dígitos.
// `{}` o `null` devuelve todo a los valores de fábrica.
/** @param {Record<string, any> | null | undefined} overrides */
export function setOfficeOverrides(overrides) {
  const o = overrides && typeof overrides === "object" ? overrides : {};
  const phone = typeof o.phone === "string" && /^\d{10}$/.test(o.phone) ? o.phone : null;
  /** @param {"email" | "addressShort" | "streetAddress" | "postalCode"} key */
  const text = (key) => (typeof o[key] === "string" && o[key].trim() ? o[key].trim() : OFFICE_DEFAULTS[key]);
  Object.assign(OFFICE, {
    instagram: typeof o.instagram === "string" ? o.instagram : "",
    tiktok: typeof o.tiktok === "string" ? o.tiktok : "",
    youtube: typeof o.youtube === "string" ? o.youtube : "",
    email: text("email"),
    addressShort: text("addressShort"),
    streetAddress: text("streetAddress"),
    postalCode: text("postalCode"),
    // El Facebook se puede dejar vacío a propósito (no hay página): vacío = no se muestra el enlace.
    facebook: typeof o.facebook === "string" ? o.facebook.trim() : OFFICE_DEFAULTS.facebook,
  });
  if (phone) {
    Object.assign(OFFICE, {
      phoneDisplay: formatPhoneDisplay(phone),
      phoneTel: `+52${phone}`,
      whatsapp: `52${phone}`,
      whatsappUrl: `https://wa.me/52${phone}`,
    });
  } else {
    Object.assign(OFFICE, {
      phoneDisplay: OFFICE_DEFAULTS.phoneDisplay,
      phoneTel: OFFICE_DEFAULTS.phoneTel,
      whatsapp: OFFICE_DEFAULTS.whatsapp,
      whatsappUrl: OFFICE_DEFAULTS.whatsappUrl,
    });
  }
  OFFICE_WHATSAPP = OFFICE.whatsapp;
  version += 1;
  listeners.forEach((listener) => listener());
}
