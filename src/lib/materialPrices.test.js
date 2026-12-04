import { describe, expect, it } from "vitest";
import { latestPriceChanges, materialPriceRecord, pctChange, priceRises } from "./materialPrices";

const now = new Date("2026-12-10T12:00:00Z");
const row = (over) => ({ material_id: "m1", unit_price_internal: 230, unit_price_external: 250, previous_internal: 200, previous_external: 250, changed_at: "2026-12-05T10:00:00Z", ...over });

describe("pctChange", () => {
  it("calcula el cambio y lo redondea a décimas", () => {
    expect(pctChange(200, 230)).toBe(15);
    expect(pctChange(300, 290)).toBe(-3.3);
    expect(pctChange("100", "100")).toBe(0);
  });
  it("null si falta un dato o el anterior no es positivo", () => {
    expect(pctChange(null, 5)).toBeNull();
    expect(pctChange(0, 5)).toBeNull();
    expect(pctChange(5, "")).toBeNull();
  });
});

describe("materialPriceRecord (espejo del disparador)", () => {
  it("un alta con precio registra; sin precio no", () => {
    expect(materialPriceRecord(null, { id: "m1", unit_price_internal: 200, unit_price_external: null }, now)).toMatchObject({ material_id: "m1", unit_price_internal: 200, previous_internal: null });
    expect(materialPriceRecord(null, { id: "m1" }, now)).toBeNull();
  });
  it("un cambio de precio registra el antes y el después; el mismo precio o solo el nombre no", () => {
    const before = { id: "m1", name: "A", unit_price_internal: 200, unit_price_external: 250 };
    expect(materialPriceRecord(before, { ...before, unit_price_internal: 230 }, now)).toMatchObject({ unit_price_internal: 230, previous_internal: 200, previous_external: 250 });
    expect(materialPriceRecord(before, { ...before, unit_price_internal: "200" }, now)).toBeNull();
    expect(materialPriceRecord(before, { ...before, name: "B" }, now)).toBeNull();
  });
});

describe("latestPriceChanges y priceRises", () => {
  it("toma el último cambio con precio anterior de cada material (el alta no cuenta)", () => {
    const map = latestPriceChanges([
      row({ material_id: "m1", previous_internal: null, previous_external: null, changed_at: "2026-11-01T10:00:00Z" }), // alta
      row({ material_id: "m1", unit_price_internal: 220, previous_internal: 200, changed_at: "2026-12-01T10:00:00Z" }),
      row({ material_id: "m1", unit_price_internal: 260, previous_internal: 220, changed_at: "2026-12-08T10:00:00Z" }),
    ]);
    expect(map.get("m1")).toMatchObject({ pct: 18.2, from: 220, to: 260, field: "internal" });
  });
  it("si el interno no cambió, usa el externo", () => {
    const map = latestPriceChanges([row({ unit_price_internal: 200, previous_internal: 200, unit_price_external: 300, previous_external: 250 })]);
    expect(map.get("m1")).toMatchObject({ pct: 20, field: "external" });
  });
  it("las alzas de X % o más y recientes, la mayor primero; bajas y viejas no", () => {
    const history = [
      row({ material_id: "a", unit_price_internal: 230, previous_internal: 200 }), // +15 %
      row({ material_id: "b", unit_price_internal: 300, previous_internal: 200 }), // +50 %
      row({ material_id: "c", unit_price_internal: 205, previous_internal: 200 }), // +2.5 %
      row({ material_id: "d", unit_price_internal: 100, previous_internal: 200 }), // baja
      row({ material_id: "e", unit_price_internal: 400, previous_internal: 200, changed_at: "2026-06-01T10:00:00Z" }), // vieja
    ];
    expect(priceRises(history, 10, now).map((r) => [r.materialId, r.pct])).toEqual([["b", 50], ["a", 15]]);
    expect(priceRises(history, 20, now).map((r) => r.materialId)).toEqual(["b"]);
    expect(priceRises(history, "abc", now).map((r) => r.materialId)).toEqual(["b", "a"]); // umbral inválido → el de siempre
  });
});
