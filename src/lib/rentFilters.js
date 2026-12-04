// 338: filtros propios de la renta (amueblado, mascotas, depósito, plazo mínimo y fecha de disponibilidad). Funciones puras: las usan
// el listado (/rentas y «Operación: Renta» en /propiedades), las etiquetas de filtros activos y la dirección compartible.
// Solo cuentan cuando se está viendo renta: si se cambia a venta, quedan guardados pero no se aplican ni se muestran.

export const RENT_EMPTY = { furnished: false, petsAllowed: false, maxDeposit: "", maxLease: "", availableBy: "" };
export const RENT_LEASE_OPTIONS = [1, 3, 6, 12];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const positive = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

// ¿Se está viendo renta? (la sección /rentas, o la Operación «Renta» elegida en el listado general).
export const isRentMode = (filters, rentOnly = false) => rentOnly || filters?.operationType === "renta";

// Lo que se le pide a la base (nada si no se está viendo renta).
export function rentQueryFilters(filters, rentOnly = false) {
  if (!isRentMode(filters, rentOnly)) return {};
  return {
    furnished: filters.furnished ? true : undefined,
    petsAllowed: filters.petsAllowed ? true : undefined,
    maxDeposit: positive(filters.maxDeposit) ?? undefined,
    maxLeaseMonths: positive(filters.maxLease) ?? undefined,
    availableBy: ISO_DATE.test(filters.availableBy || "") ? filters.availableBy : undefined,
  };
}

// Dirección → filtros.
export function rentFromParams(params) {
  return {
    furnished: params.get("amueblado") === "1",
    petsAllowed: params.get("mascotas") === "1",
    maxDeposit: /^\d{1,9}$/.test(params.get("deposito") || "") ? params.get("deposito") : "",
    maxLease: RENT_LEASE_OPTIONS.includes(Number(params.get("plazo"))) ? params.get("plazo") : "",
    availableBy: ISO_DATE.test(params.get("disponible") || "") ? params.get("disponible") : "",
  };
}

// Filtros → dirección (solo en modo renta).
export function rentToParams(filters, params, rentOnly = false) {
  if (!isRentMode(filters, rentOnly)) return;
  if (filters.furnished) params.set("amueblado", "1");
  if (filters.petsAllowed) params.set("mascotas", "1");
  if (positive(filters.maxDeposit)) params.set("deposito", String(filters.maxDeposit));
  if (positive(filters.maxLease)) params.set("plazo", String(filters.maxLease));
  if (ISO_DATE.test(filters.availableBy || "")) params.set("disponible", filters.availableBy);
}

// Cuántos filtros de renta hay puestos (para el contador del panel y el «¿hay filtros?»).
export function rentActiveCount(filters, rentOnly = false) {
  if (!isRentMode(filters, rentOnly)) return 0;
  return [filters.furnished, filters.petsAllowed, positive(filters.maxDeposit), positive(filters.maxLease), ISO_DATE.test(filters.availableBy || "")].filter(Boolean).length;
}
