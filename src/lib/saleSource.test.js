import { describe, expect, it } from "vitest";
import { NO_SOURCE, isInvalidFinalPrice, parseFinalPrice, priceGap, saleExtraFields, saleExtrasToForm, saveVentaWithFallback, sourceBreakdown } from "./saleSource";

describe("parseFinalPrice", () => {
  it("acepta comas, espacios y signo de pesos", () => {
    expect(parseFinalPrice("$1,425,000")).toBe(1425000);
    expect(parseFinalPrice(" 900000 ")).toBe(900000);
  });
  it("vacío o inválido es null", () => {
    expect(parseFinalPrice("")).toBeNull();
    expect(parseFinalPrice(undefined)).toBeNull();
    expect(parseFinalPrice("abc")).toBeNull();
    expect(parseFinalPrice("-5")).toBeNull();
  });
  it("isInvalidFinalPrice solo marca lo escrito que no sirve", () => {
    expect(isInvalidFinalPrice("")).toBe(false);
    expect(isInvalidFinalPrice("abc")).toBe(true);
    expect(isInvalidFinalPrice("1000")).toBe(false);
  });
});

describe("saleExtraFields", () => {
  it("sin nada capturado y sin datos previos no manda ningún campo", () => {
    expect(saleExtraFields({ source: "", final_price: "" })).toEqual({});
  });
  it("manda lo capturado, con la fuente validada", () => {
    expect(saleExtraFields({ source: "facebook", final_price: "1,425,000" })).toEqual({ source: "facebook", final_price: 1425000 });
    expect(saleExtraFields({ source: "tiktok", final_price: "10" })).toEqual({ source: null, final_price: 10 });
  });
  it("si ya tenía datos y se vacían, manda null para borrarlos", () => {
    expect(saleExtraFields({ source: "", final_price: "" }, { had: true })).toEqual({ source: null, final_price: null });
  });
  it("saleExtrasToForm regresa lo guardado como texto", () => {
    expect(saleExtrasToForm({ source: "portal", final_price: 900000 })).toEqual({ source: "portal", final_price: "900000" });
    expect(saleExtrasToForm({})).toEqual({ source: "", final_price: "" });
  });
});

describe("sourceBreakdown", () => {
  const rows = [
    { source: "facebook", price: 1000000 },
    { source: "facebook", price: 500000 },
    { source: "referido", price: 2000000 },
    { source: null, price: 300000 },
    { source: "tiktok", price: 100000 }, // fuente desconocida = sin dato
  ];
  it("cuenta, suma y saca el porcentaje de cada fuente", () => {
    const result = sourceBreakdown(rows);
    expect(result.find((r) => r.source === "facebook")).toMatchObject({ count: 2, volume: 1500000 });
    expect(result.find((r) => r.source === "facebook").share).toBeCloseTo(0.4);
    expect(result.find((r) => r.source === NO_SOURCE)).toMatchObject({ count: 2, volume: 400000 });
  });
  it("ordena por cantidad y deja «sin dato» al final", () => {
    expect(sourceBreakdown(rows).map((r) => r.source)).toEqual(["facebook", "referido", NO_SOURCE]);
  });
  it("sin ventas, nada", () => expect(sourceBreakdown([])).toEqual([]));
});

describe("priceGap", () => {
  it("cuánto se cerró por debajo del precio de lista", () => {
    expect(priceGap(1500000, 1425000)).toEqual({ amount: -75000, pct: -5 });
  });
  it("sin precio de cierre o de lista no hay diferencia", () => {
    expect(priceGap(1500000, null)).toBeNull();
    expect(priceGap(0, 100)).toBeNull();
  });
});

describe("saveVentaWithFallback", () => {
  const missing = (error) => error.code === "42703";
  it("reintenta sin las columnas nuevas si faltan y no se capturó nada nuevo", async () => {
    const calls = [];
    const run = async (row) => (calls.push(row), "source" in row ? { error: { code: "42703" } } : { data: row });
    const result = await saveVentaWithFallback({ property_id: "p", source: null, final_price: null }, run, missing);
    expect(result.data).toEqual({ property_id: "p" });
    expect(calls).toHaveLength(2);
  });
  it("si se capturó algo nuevo, el error se muestra (no se pierde en silencio)", async () => {
    const run = async () => ({ error: { code: "42703" } });
    expect((await saveVentaWithFallback({ property_id: "p", source: "sitio" }, run, missing)).error.code).toBe("42703");
  });
});
