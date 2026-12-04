// Tipo de operación de una propiedad: «venta» o «renta» (auditoría 481). Antes el valor de la venta se llamaba `compra` (se migró así
// en 2026-11: la 0012 lo había cambiado de «venta» a «compra» y la 0013 lo dejó). La migración 0156 lo renombra a `venta` en la base;
// `normalizeOperation` queda para lo que todavía pueda traer el valor viejo (direcciones guardadas o compartidas con `?operacion=compra`,
// el modelo del chatbot, criterios de alertas escritos por una versión anterior del sitio).
export const OPERATION_TYPES = Object.freeze(["venta", "renta"]);
export const DEFAULT_OPERATION = "venta";
export const LEGACY_SALE_OPERATION = "compra";

// «compra» → «venta»; lo demás (renta, vacío, null) se queda igual.
export const normalizeOperation = (value) => (value === LEGACY_SALE_OPERATION ? "venta" : value);

// Una propiedad sin tipo de operación es de venta (como siempre).
export const isRentProperty = (property) => normalizeOperation(property?.operation_type) === "renta";
export const isSaleProperty = (property) => !isRentProperty(property);

// «Venta» / «Renta» en el idioma de la pantalla (acepta el valor viejo).
export const operationLabel = (t, value) => t(`propertyOperation.${normalizeOperation(value) || DEFAULT_OPERATION}`);
