import { describe, expect, it } from "vitest";
import { DEFAULT_OPERATION, isRentProperty, isSaleProperty, normalizeOperation, operationLabel } from "./operationType";

describe("normalizeOperation (481)", () => {
  it("el valor viejo «compra» pasa a «venta»; lo demás queda igual", () => {
    expect(normalizeOperation("compra")).toBe("venta");
    expect(normalizeOperation("venta")).toBe("venta");
    expect(normalizeOperation("renta")).toBe("renta");
    expect(normalizeOperation("")).toBe("");
    expect(normalizeOperation(undefined)).toBeUndefined();
  });

  it("una propiedad sin operación es de venta", () => {
    expect(DEFAULT_OPERATION).toBe("venta");
    expect(isSaleProperty({})).toBe(true);
    expect(isSaleProperty({ operation_type: "compra" })).toBe(true);
    expect(isRentProperty({ operation_type: "renta" })).toBe(true);
    expect(isRentProperty(null)).toBe(false);
  });

  it("la etiqueta sale de propertyOperation, también con el valor viejo", () => {
    const t = (key) => key;
    expect(operationLabel(t, "compra")).toBe("propertyOperation.venta");
    expect(operationLabel(t, "renta")).toBe("propertyOperation.renta");
    expect(operationLabel(t, undefined)).toBe("propertyOperation.venta");
  });
});
