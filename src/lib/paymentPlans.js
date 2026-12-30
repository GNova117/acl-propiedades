// Formas de pago de un desarrollo (preventa): cada plan dice qué parte del precio se paga de enganche, cuánto en
// mensualidades durante la obra y cuánto a la entrega (con crédito o recursos propios), y si tiene descuento. Se guarda
// en `developments.payment_plans` (jsonb, migración 0159) y es información pública, igual que los precios.
// El apartado (`reservation_amount`) es lo que se paga para separar la unidad; se abona al enganche.
import { numberFormat } from "./numberFormat.js";

export const MAX_PAYMENT_PLANS = 5;
export const MAX_PLAN_MONTHS = 120;
export const MAX_PLAN_DISCOUNT = 30;
export const MAX_RESERVATION_DAYS = 90;
// Días que dura un apartado si el desarrollo no dice otra cosa.
export const DEFAULT_RESERVATION_DAYS = 7;

// Plantillas que el panel ofrece para no empezar de cero (los porcentajes se ajustan después).
export const PLAN_TEMPLATES = [
  { key: "contado", name: "Contado", name_en: "Cash", down_pct: 100, months: 0, monthly_pct: 0, discount_pct: 5 },
  { key: "preventa", name: "Enganche y mensualidades", name_en: "Down payment and installments", down_pct: 20, months: 12, monthly_pct: 30, discount_pct: 0 },
  { key: "credito", name: "Crédito hipotecario", name_en: "Mortgage loan", down_pct: 10, months: 0, monthly_pct: 0, discount_pct: 0 },
];

const num = (value) => {
  if (value === "" || value == null) return null;
  const n = Number(String(value).replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};
const round2 = (n) => Math.round(n * 100) / 100;

// Un plan con números (o NaN si algo no es número), tal como lo deja el formulario.
export function planFields(plan = {}) {
  return {
    name: String(plan.name ?? "").trim(),
    // 716: nombre en inglés, opcional.
    ...(String(plan.name_en ?? "").trim() ? { name_en: String(plan.name_en).trim().slice(0, 60) } : {}),
    down_pct: num(plan.down_pct) ?? 0,
    months: num(plan.months) ?? 0,
    monthly_pct: num(plan.monthly_pct) ?? 0,
    discount_pct: num(plan.discount_pct) ?? 0,
  };
}

// Lo que queda para la entrega, en %.
export function deliveryPct(plan) {
  const p = planFields(plan);
  return round2(100 - p.down_pct - p.monthly_pct);
}

// El primer problema de un plan, o null. Las llaves son las de developments.admin.errors.
export function planProblem(plan) {
  const p = planFields(plan);
  if (!p.name || p.name.length > 60) return "planName";
  const pct = (n) => Number.isFinite(n) && n >= 0 && n <= 100;
  if (!pct(p.down_pct) || !pct(p.monthly_pct)) return "planPercent";
  if (!Number.isInteger(p.months) || p.months < 0 || p.months > MAX_PLAN_MONTHS) return "planMonths";
  // Mensualidades sin meses (o meses sin porcentaje) no se pueden repartir.
  if ((p.monthly_pct > 0) !== (p.months > 0)) return "planMonths";
  if (p.down_pct + p.monthly_pct > 100.0001) return "planPercent";
  if (!Number.isFinite(p.discount_pct) || p.discount_pct < 0 || p.discount_pct > MAX_PLAN_DISCOUNT) return "planDiscount";
  return null;
}

// El primer problema de la lista de planes (o del apartado), o null.
export function paymentPlansProblem({ payment_plans: plans = [], reservation_amount: amount, reservation_days: days } = {}) {
  if (plans.length > MAX_PAYMENT_PLANS) return "planTooMany";
  for (const plan of plans) {
    const problem = planProblem(plan);
    if (problem) return problem;
  }
  const a = num(amount);
  if (a != null && !(a >= 0)) return "reservationAmount";
  const d = num(days);
  if (d != null && !(Number.isInteger(d) && d >= 1 && d <= MAX_RESERVATION_DAYS)) return "reservationDays";
  return null;
}

// Lo que se guarda: planes con nombre y números redondeados; el apartado como número o null.
export function paymentFields({ payment_plans: plans = [], reservation_amount: amount, reservation_days: days } = {}) {
  const a = num(amount);
  const d = num(days);
  return {
    payment_plans: plans
      .map(planFields)
      .filter((p) => p.name && !planProblem(p))
      .slice(0, MAX_PAYMENT_PLANS)
      .map((p) => ({ name: p.name, ...(p.name_en ? { name_en: p.name_en } : {}), down_pct: round2(p.down_pct), months: p.months, monthly_pct: round2(p.monthly_pct), discount_pct: round2(p.discount_pct) })),
    reservation_amount: a > 0 ? Math.round(a) : null,
    reservation_days: Number.isInteger(d) && d >= 1 && d <= MAX_RESERVATION_DAYS ? d : null,
  };
}

// Los planes que se pueden mostrar (bien formados) de un desarrollo.
export function developmentPlans(development) {
  return (development?.payment_plans || []).map(planFields).filter((p) => p.name && !planProblem(p));
}

// Cuánto se paga en cada parte de un plan para un precio dado, en pesos enteros. Las mensualidades se redondean y la
// diferencia queda en la entrega, así las partes siempre suman el total. El apartado se abona al enganche (si el apartado
// es mayor que el enganche, se abona hasta cubrirlo).
export function planBreakdown(price, plan, reservationAmount = 0) {
  const p = planFields(plan);
  const list = Math.round(Number(price) || 0);
  const discount = Math.round((list * p.discount_pct) / 100);
  const total = list - discount;
  const down = Math.round((total * p.down_pct) / 100);
  const monthly = p.months > 0 ? Math.round((total * p.monthly_pct) / 100 / p.months) : 0;
  const delivery = total - down - monthly * p.months;
  const reservation = Math.min(Math.max(0, Math.round(Number(reservationAmount) || 0)), down);
  return {
    list,
    discount,
    total,
    down,
    downPct: p.down_pct,
    reservation,
    downAfterReservation: down - reservation,
    months: p.months,
    monthly,
    monthlyPct: p.monthly_pct,
    delivery,
    deliveryPct: deliveryPct(p),
    discountPct: p.discount_pct,
  };
}

// La fecha límite de un apartado nuevo: hoy + los días del desarrollo (o los de siempre), como AAAA-MM-DD.
export function reservationDueDate(development, today = new Date()) {
  const days = Number.isInteger(development?.reservation_days) && development.reservation_days > 0 ? development.reservation_days : DEFAULT_RESERVATION_DAYS;
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
  return date.toLocaleDateString("en-CA");
}

// Un porcentaje con el formato del idioma del sitio (español de México o inglés de EE. UU.): «12.5%».
export function formatPct(value, language = "es") {
  const locale = String(language).startsWith("en") ? "en-US" : "es-MX";
  return numberFormat(locale, { style: "percent", maximumFractionDigits: 2 }).format((Number(value) || 0) / 100);
}

let nextPlanKey = 0;
// En el formulario del panel cada plan lleva una llave local (`_key`, no se guarda: paymentFields solo toma los campos
// del plan) para que React no confunda los renglones al quitar uno.
export function withPlanKey(plan) {
  nextPlanKey += 1;
  return { ...plan, _key: `plan-${nextPlanKey}` };
}

// 536: si el desarrollo tiene algo que mostrar en «Formas de pago» (planes o monto de apartado); la barra de secciones lo usa.
export function hasPaymentInfo(development) {
  return developmentPlans(development).length > 0 || Number(development?.reservation_amount) > 0;
}

// 716: el nombre del plan en el idioma de quien navega: el capturado en inglés o, para las plantillas, su traducción.
export function planLabel(plan, language) {
  if (!String(language || "").startsWith("en")) return plan.name;
  const known = PLAN_TEMPLATES.find((template) => template.name.toLowerCase() === String(plan.name).trim().toLowerCase());
  return plan.name_en || known?.name_en || plan.name;
}
