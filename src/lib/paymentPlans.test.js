import { describe, expect, it } from "vitest";
import {
  DEFAULT_RESERVATION_DAYS,
  PLAN_TEMPLATES,
  deliveryPct,
  developmentPlans,
  paymentFields,
  paymentPlansProblem,
  planBreakdown,
  planProblem,
  reservationDueDate,
} from "./paymentPlans.js";
import { buildDevelopmentPayload, validateDevelopment } from "./developments.js";

const preventa = { name: "Preventa", down_pct: 20, months: 12, monthly_pct: 30, discount_pct: 0 };

describe("planProblem", () => {
  it("las plantillas son planes válidos", () => {
    for (const template of PLAN_TEMPLATES) expect(planProblem(template)).toBeNull();
  });

  it("pide nombre corto", () => {
    expect(planProblem({ ...preventa, name: "  " })).toBe("planName");
    expect(planProblem({ ...preventa, name: "x".repeat(61) })).toBe("planName");
  });

  it("los porcentajes van de 0 a 100 y enganche + mensualidades no pasan de 100", () => {
    expect(planProblem({ ...preventa, down_pct: -1 })).toBe("planPercent");
    expect(planProblem({ ...preventa, down_pct: "abc" })).toBe("planPercent");
    expect(planProblem({ ...preventa, down_pct: 80, monthly_pct: 30 })).toBe("planPercent");
    expect(planProblem({ ...preventa, down_pct: 70, monthly_pct: 30 })).toBeNull();
    expect(planProblem({ ...preventa, down_pct: "12,5" })).toBeNull();
  });

  it("mensualidades y meses van juntos, en meses enteros", () => {
    expect(planProblem({ ...preventa, months: 0 })).toBe("planMonths");
    expect(planProblem({ ...preventa, monthly_pct: 0 })).toBe("planMonths");
    expect(planProblem({ ...preventa, months: 2.5 })).toBe("planMonths");
    expect(planProblem({ ...preventa, months: 121 })).toBe("planMonths");
    expect(planProblem({ ...preventa, months: "", monthly_pct: "" })).toBeNull();
  });

  it("el descuento va de 0 a 30 %", () => {
    expect(planProblem({ ...preventa, discount_pct: 31 })).toBe("planDiscount");
    expect(planProblem({ ...preventa, discount_pct: -2 })).toBe("planDiscount");
    expect(planProblem({ ...preventa, discount_pct: 8 })).toBeNull();
  });
});

describe("paymentPlansProblem y paymentFields", () => {
  it("a lo más 5 planes", () => {
    expect(paymentPlansProblem({ payment_plans: Array(6).fill(preventa) })).toBe("planTooMany");
    expect(paymentPlansProblem({ payment_plans: Array(5).fill(preventa) })).toBeNull();
  });

  it("el apartado: monto no negativo y de 1 a 90 días enteros (o vacío)", () => {
    expect(paymentPlansProblem({ reservation_amount: -1 })).toBe("reservationAmount");
    expect(paymentPlansProblem({ reservation_amount: "veinte" })).toBe("reservationAmount");
    expect(paymentPlansProblem({ reservation_days: 0 })).toBe("reservationDays");
    expect(paymentPlansProblem({ reservation_days: 91 })).toBe("reservationDays");
    expect(paymentPlansProblem({ reservation_days: 1.5 })).toBe("reservationDays");
    expect(paymentPlansProblem({ reservation_amount: "", reservation_days: "" })).toBeNull();
    expect(paymentPlansProblem({ reservation_amount: "20000", reservation_days: "15" })).toBeNull();
  });

  it("guarda números redondeados y deja fuera lo vacío", () => {
    const fields = paymentFields({
      payment_plans: [{ name: " Preventa ", down_pct: "20,555", months: "12", monthly_pct: "30", discount_pct: "" }, { name: "" }],
      reservation_amount: "20000.4",
      reservation_days: "10",
    });
    expect(fields).toEqual({
      payment_plans: [{ name: "Preventa", down_pct: 20.56, months: 12, monthly_pct: 30, discount_pct: 0 }],
      reservation_amount: 20000,
      reservation_days: 10,
    });
    expect(paymentFields({ reservation_amount: 0, reservation_days: "" })).toEqual({ payment_plans: [], reservation_amount: null, reservation_days: null });
  });

  it("developmentPlans solo muestra planes bien formados", () => {
    expect(developmentPlans({ payment_plans: [preventa, { name: "Roto", down_pct: 200 }] })).toEqual([preventa]);
    expect(developmentPlans({})).toEqual([]);
    expect(developmentPlans(null)).toEqual([]);
  });

  it("validateDevelopment y el payload del desarrollo los incluyen", () => {
    const base = { name: "Torre", developer_name: "Constructora", zone: "Torreón", models: [], units: [] };
    expect(validateDevelopment({ ...base, payment_plans: [{ ...preventa, discount_pct: 50 }] }).payment_plans).toBe("planDiscount");
    expect(validateDevelopment({ ...base, reservation_days: 200 }).payment_plans).toBe("reservationDays");
    expect(validateDevelopment({ ...base, payment_plans: [preventa], reservation_amount: 15000 }).payment_plans).toBeUndefined();
    const payload = buildDevelopmentPayload({ ...base, payment_plans: [preventa], reservation_amount: "15000", reservation_days: "7" }, {});
    expect(payload.payment_plans).toEqual([preventa]);
    expect(payload.reservation_amount).toBe(15000);
    expect(payload.reservation_days).toBe(7);
  });
});

describe("planBreakdown", () => {
  it("reparte el precio en enganche, mensualidades y entrega, y las partes suman el total", () => {
    const b = planBreakdown(1_800_000, preventa, 20_000);
    expect(b.total).toBe(1_800_000);
    expect(b.down).toBe(360_000);
    expect(b.reservation).toBe(20_000);
    expect(b.downAfterReservation).toBe(340_000);
    expect(b.monthly).toBe(45_000);
    expect(b.delivery).toBe(900_000);
    expect(b.deliveryPct).toBe(50);
    expect(b.down + b.monthly * b.months + b.delivery).toBe(b.total);
  });

  it("aplica el descuento y redondea sin perder pesos", () => {
    const b = planBreakdown(1_234_567, { name: "Contado", down_pct: 100, months: 0, monthly_pct: 0, discount_pct: 5 });
    expect(b.discount).toBe(61_728);
    expect(b.total).toBe(1_172_839);
    expect(b.down).toBe(1_172_839);
    expect(b.delivery).toBe(0);
    const odd = planBreakdown(1_000_001, { name: "Raro", down_pct: 10, months: 7, monthly_pct: 33, discount_pct: 0 });
    expect(odd.down + odd.monthly * odd.months + odd.delivery).toBe(odd.total);
  });

  it("el apartado se abona al enganche hasta cubrirlo", () => {
    const b = planBreakdown(100_000, { name: "Crédito", down_pct: 10, months: 0, monthly_pct: 0, discount_pct: 0 }, 50_000);
    expect(b.reservation).toBe(10_000);
    expect(b.downAfterReservation).toBe(0);
  });

  it("deliveryPct es lo que queda", () => {
    expect(deliveryPct(preventa)).toBe(50);
    expect(deliveryPct({ down_pct: 33.33, monthly_pct: 33.33 })).toBe(33.34);
  });
});

describe("reservationDueDate", () => {
  it("suma los días del desarrollo, o los de siempre", () => {
    const today = new Date(2026, 11, 28);
    expect(reservationDueDate({ reservation_days: 10 }, today)).toBe("2027-01-07");
    expect(reservationDueDate({}, today)).toBe(`2027-01-0${28 + DEFAULT_RESERVATION_DAYS - 31}`);
    expect(reservationDueDate(null, today)).toBe("2027-01-04");
  });
});
