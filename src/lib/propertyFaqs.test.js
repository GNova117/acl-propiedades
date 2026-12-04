import { describe, expect, it } from "vitest";
import { MAX_FAQS, MAX_FAQ_ANSWER, MAX_FAQ_QUESTION, cleanFaqs, hasFaqs, mergeFaqs } from "./propertyFaqs";

describe("cleanFaqs", () => {
  it("quita las incompletas, recorta espacios y limita el largo", () => {
    const out = cleanFaqs([{ q: "  ¿Acepta   crédito? ", a: " Sí,  Infonavit " }, { q: "sin respuesta", a: "  " }, { q: "", a: "sin pregunta" }, null, { q: "x".repeat(500), a: "y".repeat(3000) }]);
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({ q: "¿Acepta crédito?", a: "Sí, Infonavit" });
    expect(out[1].q).toHaveLength(MAX_FAQ_QUESTION);
    expect(out[1].a).toHaveLength(MAX_FAQ_ANSWER);
  });
  it("no más de 10 y tolera lo que no es lista", () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ q: `p${i}`, a: `r${i}` }));
    expect(cleanFaqs(many)).toHaveLength(MAX_FAQS);
    expect(cleanFaqs(undefined)).toEqual([]);
    expect(cleanFaqs("texto")).toEqual([]);
  });
  it("hasFaqs", () => {
    expect(hasFaqs([])).toBe(false);
    expect(hasFaqs([{ q: "a", a: "" }])).toBe(false);
    expect(hasFaqs([{ q: "a", a: "b" }])).toBe(true);
  });
});

describe("mergeFaqs", () => {
  const auto = [["¿Cuál es el precio?", "$1"], ["¿Dónde está?", "Aquí"]];
  it("suma las propias al final", () => {
    expect(mergeFaqs(auto, [{ q: "¿Acepta crédito?", a: "Sí" }])).toEqual([...auto, ["¿Acepta crédito?", "Sí"]]);
  });
  it("no repite una pregunta que ya está (sin importar mayúsculas)", () => {
    expect(mergeFaqs(auto, [{ q: "¿dónde está?", a: "otra" }])).toEqual(auto);
  });
  it("respeta el tope y tolera vacío", () => {
    expect(mergeFaqs(auto, Array.from({ length: 10 }, (_, i) => ({ q: `p${i}`, a: "r" })), { max: 5 })).toHaveLength(5);
    expect(mergeFaqs(undefined, undefined)).toEqual([]);
  });
});
