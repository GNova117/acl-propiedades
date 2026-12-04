import { describe, expect, it } from "vitest";
import { nextStatuses, ourAmount, partnerAmount, sharedOperationFields, summarizeShared, validateSharedOperation } from "./sharedOperations";

const base = { property_label: "Casa en Lerdo", partner_name: "Inmobiliaria Norte", role: "traen_comprador", partner_pct: 50, status: "en_proceso" };

describe("reparto (466)", () => {
  it("calcula lo de la otra parte y lo nuestro a pesos enteros", () => {
    expect(partnerAmount({ commission_amount: 100000, partner_pct: 50 })).toBe(50000);
    expect(partnerAmount({ commission_amount: 33333, partner_pct: 33.3 })).toBe(11100);
    expect(ourAmount({ commission_amount: 100000, partner_pct: 40 })).toBe(60000);
  });
  it("sin monto no hay cálculo", () => {
    expect(partnerAmount({ partner_pct: 50 })).toBeNull();
    expect(partnerAmount({ commission_amount: "", partner_pct: 50 })).toBeNull();
    expect(ourAmount({ partner_pct: 50 })).toBeNull();
  });
});

describe("validateSharedOperation", () => {
  it("acepta una operación en proceso mínima", () => {
    expect(validateSharedOperation(base)).toEqual({});
  });
  it("pide socio, rol, porcentaje válido y propiedad", () => {
    const errors = validateSharedOperation({ status: "en_proceso", partner_pct: 0 });
    expect(errors).toMatchObject({ partner_name: "required", role: "required", partner_pct: "range", property: "required" });
    expect(validateSharedOperation({ ...base, partner_pct: 101 }).partner_pct).toBe("range");
    expect(validateSharedOperation({ ...base, partner_pct: "" }).partner_pct).toBe("required");
  });
  it("cerrar o pagar exige el monto; pagar, además, una fecha que no sea futura", () => {
    expect(validateSharedOperation({ ...base, status: "cerrada" }).commission_amount).toBe("needed");
    expect(validateSharedOperation({ ...base, status: "cerrada", commission_amount: 1000 })).toEqual({});
    expect(validateSharedOperation({ ...base, status: "pagada", commission_amount: 1000 }, "2026-12-10").paid_on).toBe("required");
    expect(validateSharedOperation({ ...base, status: "pagada", commission_amount: 1000, paid_on: "2026-12-20" }, "2026-12-10").paid_on).toBe("future");
    expect(validateSharedOperation({ ...base, status: "pagada", commission_amount: 1000, paid_on: "2026-12-05" }, "2026-12-10")).toEqual({});
  });
  it("un monto negativo o raro se rechaza", () => {
    expect(validateSharedOperation({ ...base, commission_amount: -5 }).commission_amount).toBe("invalid");
    expect(validateSharedOperation({ ...base, commission_amount: "abc" }).commission_amount).toBe("invalid");
  });
});

describe("sharedOperationFields", () => {
  it("limpia espacios y solo conserva la fecha de pago si está pagada", () => {
    expect(sharedOperationFields({ ...base, partner_name: "  Norte ", partner_contact: " ", paid_on: "2026-12-01", status: "cerrada", commission_amount: "1500" })).toMatchObject({
      partner_name: "Norte", partner_contact: null, paid_on: null, commission_amount: 1500, status: "cerrada",
    });
    expect(sharedOperationFields({ ...base, status: "pagada", commission_amount: 10, paid_on: "2026-12-01" }).paid_on).toBe("2026-12-01");
  });
});

describe("summarizeShared", () => {
  it("separa lo que se debe, lo pagado y lo que sigue en proceso; ignora canceladas", () => {
    const rows = [
      { status: "cerrada", commission_amount: 100000, partner_pct: 50 },
      { status: "pagada", commission_amount: 40000, partner_pct: 25 },
      { status: "en_proceso", partner_pct: 50 },
      { status: "cancelada", commission_amount: 999999, partner_pct: 50 },
    ];
    expect(summarizeShared(rows)).toMatchObject({ owed: 50000, paid: 10000, inProgress: 1, count: 3 });
    expect(summarizeShared(null).count).toBe(0);
  });
  it("estados a los que se puede pasar", () => {
    expect(nextStatuses("en_proceso")).toEqual(["cerrada", "cancelada"]);
    expect(nextStatuses("cerrada")).toEqual(["pagada", "cancelada"]);
    expect(nextStatuses("pagada")).toEqual([]);
  });
});
