import { describe, expect, it } from "vitest";
import { fillTemplate, overridesMap, quickReplyTemplates, unknownVars } from "./messageTemplates";

// Un t() mínimo: devuelve la clave con las variables, para ver qué se pidió.
const t = (key, vars = {}) => `${key}|${vars.name ?? ""}|${vars.property ?? ""}|${vars.price ?? ""}`;
const message = { name: "Ana López" };
const property = { title: "Casa Lerdo", price: 1500000 };

describe("quickReplyTemplates", () => {
  it("sin propiedad no ofrece «precio»", () => {
    expect(quickReplyTemplates(t, message, null).map((x) => x.key)).toEqual(["availability", "visit", "thanks"]);
  });
  it("con propiedad ofrece las 4, en orden", () => {
    expect(quickReplyTemplates(t, message, property).map((x) => x.key)).toEqual(["availability", "price", "visit", "thanks"]);
  });
  it("sin edición usa el texto de siempre (traducido) con el primer nombre", () => {
    const [first] = quickReplyTemplates(t, message, property);
    expect(first.text).toBe("messages.templates.availabilityText|Ana|Casa Lerdo|$1,500,000");
  });
  it("un texto editado reemplaza al original y se llena con nombre, propiedad y precio", () => {
    const list = quickReplyTemplates(t, message, property, { price: "Hola {{name}}, {{property}} cuesta {{price}}. ¿Platicamos?" });
    expect(list.find((x) => x.key === "price").text).toBe("Hola Ana, Casa Lerdo cuesta $1,500,000. ¿Platicamos?");
    expect(list.find((x) => x.key === "thanks").text).toContain("messages.templates.thanksText");
  });
});

describe("fillTemplate / unknownVars / overridesMap", () => {
  it("llena las variables conocidas y deja las demás como están", () => {
    expect(fillTemplate("Hola {{ name }}, {{otra}}", { name: "Ana" })).toBe("Hola Ana, {{otra}}");
  });
  it("avisa de las variables que no existen (error de dedo)", () => {
    expect(unknownVars("Hola {{nombre}} y {{name}} {{nombre}}")).toEqual(["nombre"]);
    expect(unknownVars("sin variables")).toEqual([]);
  });
  it("overridesMap ignora filas vacías", () => {
    expect(overridesMap([{ key: "visit", body: "Hola" }, { key: "thanks", body: "   " }, { key: "", body: "x" }, null])).toEqual({ visit: "Hola" });
    expect(overridesMap(undefined)).toEqual({});
  });
});
