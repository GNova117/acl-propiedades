import { describe, expect, it } from "vitest";
import { CREDIT_TYPES, EXTRA_FORM_DEFAULTS, extraToForm, comparePricePerM2, creditsOf, extraFields, fromTristate, hasExtraData, pricePerM2, saveWithExtrasFallback, showsPricePerM2, tristate, withoutExtraFields } from "./propertyExtras";

describe("extraFields", () => {
  it("vacío → null, sí/no sin valor → null, créditos y gated con su valor de partida", () => {
    const f = extraFields({});
    expect(f).toMatchObject({ land_m2: null, built_m2: null, maintenance_fee: null, zoning: null, has_elevator: null, pets_allowed: null, furnished: null, gated_community: false, credit_types: [], available_from: null });
  });
  it("convierte números y recorta textos", () => {
    const f = extraFields({ land_m2: "250.5", built_m2: "", maintenance_fee: "1800", floor_number: "3", zoning: "  Habitacional ", parking_assignment: " Cajones 12 y 13 " });
    expect(f).toMatchObject({ land_m2: 250.5, built_m2: null, maintenance_fee: 1800, floor_number: 3, zoning: "Habitacional", parking_assignment: "Cajones 12 y 13" });
  });
  it("rechaza números negativos o no numéricos", () => {
    expect(extraFields({ maintenance_fee: "-5", land_m2: "abc" })).toMatchObject({ maintenance_fee: null, land_m2: null });
  });
  it("sí/no: true/false/«yes»/«no»/vacío", () => {
    expect(["yes", true, "no", false, "", undefined].map(tristate)).toEqual([true, true, false, false, null, null]);
    expect([true, false, null].map(fromTristate)).toEqual(["yes", "no", ""]);
    expect(extraFields({ has_elevator: "yes", pets_allowed: "no" })).toMatchObject({ has_elevator: true, pets_allowed: false });
  });
  it("solo acepta los créditos conocidos, sin repetir y en orden fijo", () => {
    expect(extraFields({ credit_types: ["contado", "otro", "infonavit", "contado"] }).credit_types).toEqual(["infonavit", "contado"]);
    expect(CREDIT_TYPES).toEqual(["infonavit", "fovissste", "bancario", "contado"]);
  });
  it("la fecha de disponibilidad solo si es AAAA-MM-DD", () => {
    expect(extraFields({ available_from: "2027-01-15" }).available_from).toBe("2027-01-15");
    expect(extraFields({ available_from: "15/01/2027" }).available_from).toBeNull();
  });
});

describe("hasExtraData / withoutExtraFields", () => {
  it("detecta si hay algo capturado", () => {
    expect(hasExtraData(extraFields({}))).toBe(false);
    expect(hasExtraData(extraFields({ gated_community: true }))).toBe(true);
    expect(hasExtraData(extraFields({ credit_types: ["infonavit"] }))).toBe(true);
    expect(hasExtraData(extraFields({ has_elevator: "no" }))).toBe(true);
    expect(hasExtraData(extraFields({ faqs: [{ q: "a", a: "b" }] }))).toBe(true);
    expect(hasExtraData(extraFields({ faqs: [{ q: "a", a: "" }] }))).toBe(false);
    expect(hasExtraData({ ...extraFields({}), image_meta: {} })).toBe(false);
    expect(hasExtraData({ ...extraFields({}), image_meta: { abc: { alt: "x" } } })).toBe(true);
  });
  it("quita solo los campos extra", () => {
    expect(withoutExtraFields({ title: "x", price: 1, land_m2: 5, credit_types: [] })).toEqual({ title: "x", price: 1 });
  });
});

describe("pricePerM2", () => {
  it("usa la construcción en casa y departamento, el terreno en terreno y la superficie principal si falta", () => {
    expect(pricePerM2({ type: "casa", price: 2000000, area_m2: 200 })).toBe(10000);
    expect(pricePerM2({ type: "casa", price: 2000000, area_m2: 200, built_m2: 160 })).toBe(12500);
    expect(pricePerM2({ type: "terreno", price: 1500000, area_m2: 300, land_m2: 250, built_m2: 10 })).toBe(6000);
    expect(pricePerM2({ type: "departamento", price: 1000000, area_m2: 0 })).toBeNull();
    expect(pricePerM2(null)).toBeNull();
  });
  it("redondea a centavos como la base", () => {
    expect(pricePerM2({ type: "casa", price: 1000000, area_m2: 3 })).toBe(333333.33);
  });
  it("en renta no se muestra", () => {
    expect(showsPricePerM2({ type: "casa", operation_type: "renta", price: 9000, area_m2: 90 })).toBe(false);
    expect(showsPricePerM2({ type: "casa", operation_type: "compra", price: 900000, area_m2: 90 })).toBe(true);
  });
  it("ordena de menor a mayor y las sin superficie al final", () => {
    const list = [{ price: 3, area_m2: 1 }, { price: 1, area_m2: 0 }, { price: 1, area_m2: 1 }];
    expect(list.sort(comparePricePerM2).map((p) => p.price / (p.area_m2 || 1))).toEqual([1, 3, 1]);
    expect(list[2].area_m2).toBe(0);
  });
});

describe("creditsOf", () => {
  it("devuelve los créditos conocidos de la propiedad", () => {
    expect(creditsOf({ credit_types: ["contado", "x", "infonavit"] })).toEqual(["infonavit", "contado"]);
    expect(creditsOf({})).toEqual([]);
  });
});

describe("saveWithExtrasFallback", () => {
  const missing = (error) => error?.code === "42703";
  const base = { title: "Casa", price: 1 };

  it("guarda con todo cuando la base ya tiene las columnas", async () => {
    const calls = [];
    const result = await saveWithExtrasFallback({ ...base, ...extraFields({}) }, async (row) => (calls.push(row), { data: { ok: true }, error: null }), missing);
    expect(result.data).toEqual({ ok: true });
    expect(calls).toHaveLength(1);
  });

  it("si la columna no existe y no se capturó nada extra, reintenta sin los campos extra", async () => {
    const calls = [];
    const run = async (row) => (calls.push(row), "land_m2" in row ? { data: null, error: { code: "42703" } } : { data: { ok: true }, error: null });
    const result = await saveWithExtrasFallback({ ...base, ...extraFields({}) }, run, missing);
    expect(result.data).toEqual({ ok: true });
    expect(calls).toHaveLength(2);
    expect(calls[1]).toEqual(base);
  });

  it("si la columna no existe pero sí se capturó un dato extra, muestra el error en vez de tirar el dato", async () => {
    const run = async () => ({ data: null, error: { code: "42703" } });
    const result = await saveWithExtrasFallback({ ...base, ...extraFields({ maintenance_fee: "900" }) }, run, missing);
    expect(result.error.code).toBe("42703");
  });

  it("otros errores no se reintentan", async () => {
    let n = 0;
    const result = await saveWithExtrasFallback({ ...base, ...extraFields({}) }, async () => (n += 1, { data: null, error: { code: "23505" } }), missing);
    expect(result.error.code).toBe("23505");
    expect(n).toBe(1);
  });
});

describe("formulario", () => {
  it("ida y vuelta: lo guardado vuelve al formulario y del formulario a lo guardado", () => {
    const saved = extraFields({ land_m2: "250", maintenance_fee: "1800", gated_community: true, has_elevator: "no", credit_types: ["fovissste"], available_from: "2027-02-01", zoning: "Mixto", faqs: [{ q: "¿Acepta crédito?", a: "Sí" }] });
    const form = extraToForm(saved);
    expect(form).toMatchObject({ land_m2: 250, maintenance_fee: 1800, gated_community: true, has_elevator: "no", credit_types: ["fovissste"], available_from: "2027-02-01", zoning: "Mixto", built_m2: "", faqs: [{ q: "¿Acepta crédito?", a: "Sí" }] });
    expect(extraFields(form)).toEqual(saved);
  });
  it("una propiedad sin datos extra da el formulario vacío y no comparte el arreglo de créditos", () => {
    const form = extraToForm({});
    expect(form).toEqual(EXTRA_FORM_DEFAULTS);
    form.credit_types.push("x");
    expect(EXTRA_FORM_DEFAULTS.credit_types).toEqual([]);
  });
});
