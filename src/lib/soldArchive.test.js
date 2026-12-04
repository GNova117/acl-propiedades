import { describe, expect, it } from "vitest";
import { soldToArchive } from "./soldArchive";

const NOW = Date.parse("2026-12-02T12:00:00Z");
const sold = (id, extra = {}) => ({ id, status: "vendida", active: true, updated_at: "2026-12-01T00:00:00Z", ...extra });

describe("soldToArchive", () => {
  it("toma la fecha de la venta registrada y respeta el plazo", () => {
    const props = [sold("vieja"), sold("reciente")];
    const ventas = [{ property_id: "vieja", fecha_venta: "2025-10-30" }, { property_id: "reciente", fecha_venta: "2026-11-22" }];
    expect(soldToArchive(props, ventas, 180, NOW).map((p) => p.id)).toEqual(["vieja"]);
    expect(soldToArchive(props, ventas, 30, NOW).map((p) => p.id)).toEqual(["vieja"]);
    expect(soldToArchive(props, ventas, 5, NOW).map((p) => p.id)).toEqual(["vieja", "reciente"]);
  });
  it("sin venta registrada usa la última vez que cambió la propiedad", () => {
    expect(soldToArchive([sold("a", { updated_at: "2025-01-01T00:00:00Z" })], [], 180, NOW)).toHaveLength(1);
    expect(soldToArchive([sold("b")], [], 180, NOW)).toHaveLength(0);
  });
  it("no toca lo que no está vendido, ya inactivo o en la papelería", () => {
    const old = { updated_at: "2020-01-01T00:00:00Z" };
    const props = [sold("a", { ...old, status: "disponible" }), sold("b", { ...old, active: false }), sold("c", { ...old, deleted_at: "x" }), sold("d", old)];
    expect(soldToArchive(props, [], 180, NOW).map((p) => p.id)).toEqual(["d"]);
  });
  it("tolera listas vacías", () => {
    expect(soldToArchive(undefined, undefined, 180, NOW)).toEqual([]);
  });
});
