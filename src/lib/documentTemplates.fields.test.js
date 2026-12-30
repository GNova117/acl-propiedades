import { describe, expect, it } from "vitest";
import { fieldKeyFrom, unknownPlaceholders } from "./documentTemplates";

describe("campos de las plantillas", () => {
  it("hace la clave a partir del nombre, sin acentos", () => {
    expect(fieldKeyFrom("Fecha de entrega (año)")).toBe("fecha_de_entrega_ano");
    expect(fieldKeyFrom("2° aval")).toBe("aval");
  });

  it("señala los marcadores que no existen", () => {
    const body = "{{cliente.nombre}} {{clientee.nombre}} {{ campo.plazo }} {{campo.otro}}";
    expect(unknownPlaceholders(body, [{ key: "plazo" }])).toEqual(["clientee.nombre", "campo.otro"]);
  });
});
