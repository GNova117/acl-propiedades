import { describe, expect, it } from "vitest";
import { buildMySales, rowsOfYear, salesYears, summarizeYear } from "./mySales";

const properties = [
  { id: "p1", title: "Casa A", price: 1000000 },
  { id: "p2", title: "Casa B", price: 2000000 },
  { id: "p3", title: "Casa C", price: 500000 },
  { id: "p4", title: "Casa D", price: 800000 },
];
const venta = (property_id, advisor_id, fecha_venta) => ({ id: `v-${property_id}`, property_id, advisor_id, fecha_venta });
const com = (property_id, advisor_id, concept, amount, status = "pendiente", extra = {}) => ({ property_id, advisor_id, concept, amount, status, paid_on: status === "pagada" ? "2026-04-20" : null, created_at: "2026-04-01T10:00:00Z", ...extra });

describe("buildMySales", () => {
  it("solo las ventas del asesor, con el precio vigente de la propiedad", () => {
    const rows = buildMySales({ ventas: [venta("p1", "a1", "2026-02-10"), venta("p2", "a2", "2026-03-01")], properties, advisorId: "a1" });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ propertyId: "p1", price: 1000000, sold: true, concepts: [], commission: null });
  });

  it("la comisión registrada se junta con su venta; sin registrar queda en null (no es cero)", () => {
    const rows = buildMySales({
      ventas: [venta("p1", "a1", "2026-02-10"), venta("p2", "a1", "2026-03-01")],
      properties,
      commissions: [com("p1", "a1", "venta", 120000, "pagada")],
      advisorId: "a1",
    });
    expect(rows.find((r) => r.propertyId === "p1")).toMatchObject({ sold: true, concepts: ["venta"], commission: { total: 120000, paid: 120000, pending: 0 } });
    expect(rows.find((r) => r.propertyId === "p2")).toMatchObject({ sold: true, commission: null });
  });

  it("separa lo pagado de lo pendiente cuando hay captación y venta en la misma casa", () => {
    const [row] = buildMySales({
      ventas: [venta("p1", "a1", "2026-02-10")],
      properties,
      commissions: [com("p1", "a1", "venta", 100000, "pagada"), com("p1", "a1", "captacion", 40000, "pendiente")],
      advisorId: "a1",
    });
    expect(row.concepts).toEqual(["captacion", "venta"]);
    expect(row.commission).toEqual({ total: 140000, paid: 100000, pending: 40000 });
  });

  it("quien solo captó ve su comisión de esa casa, sin contarla como venta suya, con la fecha de la venta si se conoce", () => {
    const rows = buildMySales({
      ventas: [venta("p3", "a2", "2026-04-01")],
      properties,
      commissions: [com("p3", "a1", "captacion", 40000), com("p3", "a2", "venta", 15000)],
      advisorId: "a1",
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ propertyId: "p3", sold: false, fecha: "2026-04-01", concepts: ["captacion"], commission: { total: 40000, pending: 40000 } });
  });

  it("sin la venta a la vista, la fecha es la del pago o la de captura", () => {
    const rows = buildMySales({ properties, advisorId: "a1", commissions: [com("p3", "a1", "captacion", 1, "pagada"), com("p4", "a1", "captacion", 1)] });
    expect(rows.map((r) => [r.propertyId, r.fecha])).toEqual([["p3", "2026-04-20"], ["p4", "2026-04-01"]]);
  });

  it("lo más reciente primero", () => {
    const rows = buildMySales({ ventas: [venta("p1", "a1", "2026-01-05"), venta("p2", "a1", "2026-03-01")], properties, advisorId: "a1" });
    expect(rows.map((r) => r.propertyId)).toEqual(["p2", "p1"]);
  });
});

describe("salesYears / summarizeYear / rowsOfYear", () => {
  const rows = buildMySales({
    ventas: [venta("p1", "a1", "2026-02-10"), venta("p2", "a1", "2026-02-25"), venta("p4", "a1", "2025-12-20")],
    properties,
    commissions: [com("p1", "a1", "venta", 120000, "pagada"), com("p3", "a1", "captacion", 40000, "pendiente", { created_at: "2026-04-01T10:00:00Z" })],
    advisorId: "a1",
  });

  it("los años con datos, el más reciente primero, y siempre el actual", () => {
    expect(salesYears(rows, new Date(2026, 5, 1))).toEqual([2026, 2025]);
    expect(salesYears([], new Date(2030, 0, 1))).toEqual([2030]);
  });

  it("cifras del año: ventas y volumen solo de lo vendido; comisión pagada, pendiente y ventas sin comisión registrada", () => {
    const s = summarizeYear(rows, 2026);
    expect(s).toMatchObject({ count: 2, volume: 3000000, commission: 160000, paid: 120000, pending: 40000, unregistered: 1 });
    expect(s.months[1]).toMatchObject({ count: 2, volume: 3000000, commission: 120000 });
    expect(s.months[3]).toMatchObject({ count: 0, commission: 40000 }); // captación de abril
    expect(summarizeYear(rows, 2025)).toMatchObject({ count: 1, volume: 800000, commission: 0, unregistered: 1 });
    expect(rowsOfYear(rows, 2025)).toHaveLength(1);
  });
});
