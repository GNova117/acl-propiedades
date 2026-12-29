// 742: la UMA que usa el simulador de crédito. Viene una de fábrica (infonavitSimulator.js) y la oficina puede capturar la nueva
// en Ajustes del sitio sin tocar código. El INEGI la cambia cada 1 de febrero: pasado ese día, la guardada ya venció.
import { UMA_2026 } from "./infonavitSimulator";

export const UMA_KEY = "uma";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidUma(value) {
  return Number(value?.mensual) > 0 && ISO_DATE.test(value?.vigenciaDesde ?? "") && !Number.isNaN(Date.parse(value.vigenciaDesde));
}

// Lo guardado solo manda si es válido y no es más viejo que lo de fábrica.
export function normalizeUma(saved) {
  return isValidUma(saved) && saved.vigenciaDesde >= UMA_2026.vigenciaDesde ? { mensual: Number(saved.mensual), vigenciaDesde: saved.vigenciaDesde } : UMA_2026;
}

// El primer 1 de febrero posterior a la fecha desde la que rige.
export function umaExpiresOn(uma) {
  const [year, month] = uma.vigenciaDesde.split("-").map(Number);
  return `${month >= 2 ? year + 1 : year}-02-01`;
}

export function isUmaExpired(uma, today = new Date()) {
  return today.toLocaleDateString("en-CA") >= umaExpiresOn(uma);
}
