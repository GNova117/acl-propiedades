import { describe, expect, it } from "vitest";
import { matchesFilters } from "./backend/local/shared";
import { isRentMode, rentActiveCount, rentFromParams, rentQueryFilters, rentToParams } from "./rentFilters";

const base = { active: true, operation_type: "renta", type: "casa", status: "disponible" };

describe("rentQueryFilters", () => {
  it("no manda nada si no se está viendo renta", () => {
    expect(rentQueryFilters({ operationType: "venta", furnished: true, maxDeposit: "5000" })).toEqual({});
    expect(rentQueryFilters({ operationType: "", furnished: true })).toEqual({});
  });
  it("manda lo capturado en /rentas o con Operación = Renta", () => {
    const f = { furnished: true, petsAllowed: false, maxDeposit: "8000", maxLease: "6", availableBy: "2027-01-15" };
    expect(rentQueryFilters(f, true)).toEqual({ furnished: true, petsAllowed: undefined, maxDeposit: 8000, maxLeaseMonths: 6, availableBy: "2027-01-15" });
    expect(rentQueryFilters({ ...f, operationType: "renta" })).toMatchObject({ furnished: true, maxDeposit: 8000 });
  });
  it("ignora valores inválidos", () => {
    expect(rentQueryFilters({ maxDeposit: "-3", maxLease: "abc", availableBy: "mañana" }, true)).toEqual({
      furnished: undefined, petsAllowed: undefined, maxDeposit: undefined, maxLeaseMonths: undefined, availableBy: undefined,
    });
  });
});

describe("dirección", () => {
  it("ida y vuelta", () => {
    const filters = { operationType: "renta", furnished: true, petsAllowed: true, maxDeposit: "9000", maxLease: "12", availableBy: "2027-02-01" };
    const params = new URLSearchParams();
    rentToParams(filters, params);
    expect(rentFromParams(params)).toEqual({ furnished: true, petsAllowed: true, maxDeposit: "9000", maxLease: "12", availableBy: "2027-02-01" });
  });
  it("descarta plazos y fechas inválidos y no escribe en venta", () => {
    expect(rentFromParams(new URLSearchParams("plazo=7&disponible=x&deposito=abc"))).toEqual({ furnished: false, petsAllowed: false, maxDeposit: "", maxLease: "", availableBy: "" });
    const params = new URLSearchParams();
    rentToParams({ operationType: "venta", furnished: true }, params);
    expect(params.toString()).toBe("");
  });
  it("cuenta los filtros puestos", () => {
    expect(rentActiveCount({ furnished: true, maxDeposit: "5000" }, true)).toBe(2);
    expect(rentActiveCount({ furnished: true, operationType: "venta" })).toBe(0);
    expect(isRentMode({ operationType: "renta" })).toBe(true);
  });
});

describe("matchesFilters con filtros de renta", () => {
  const query = (f) => rentQueryFilters(f, true);
  it("amueblado y mascotas piden un sí explícito", () => {
    expect(matchesFilters({ ...base, furnished: true }, query({ furnished: true }))).toBe(true);
    expect(matchesFilters({ ...base, furnished: false }, query({ furnished: true }))).toBe(false);
    expect(matchesFilters({ ...base, furnished: null }, query({ furnished: true }))).toBe(false);
    expect(matchesFilters({ ...base, pets_allowed: true }, query({ petsAllowed: true }))).toBe(true);
    expect(matchesFilters({ ...base, pets_allowed: null }, query({ petsAllowed: true }))).toBe(false);
  });
  it("depósito y plazo: tope; sin dato no cumple", () => {
    expect(matchesFilters({ ...base, rent_deposit: 8000 }, query({ maxDeposit: "8000" }))).toBe(true);
    expect(matchesFilters({ ...base, rent_deposit: 9000 }, query({ maxDeposit: "8000" }))).toBe(false);
    expect(matchesFilters({ ...base }, query({ maxDeposit: "8000" }))).toBe(false);
    expect(matchesFilters({ ...base, min_lease_months: 6 }, query({ maxLease: "6" }))).toBe(true);
    expect(matchesFilters({ ...base, min_lease_months: 12 }, query({ maxLease: "6" }))).toBe(false);
  });
  it("disponibilidad: sin fecha = ya; con fecha, la que sea hasta lo pedido", () => {
    expect(matchesFilters({ ...base }, query({ availableBy: "2027-01-01" }))).toBe(true);
    expect(matchesFilters({ ...base, available_from: "2026-12-20" }, query({ availableBy: "2027-01-01" }))).toBe(true);
    expect(matchesFilters({ ...base, available_from: "2027-03-01" }, query({ availableBy: "2027-01-01" }))).toBe(false);
  });
});
