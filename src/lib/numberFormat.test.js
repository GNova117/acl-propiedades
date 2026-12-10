import { describe, expect, it } from "vitest";
import { numberFormat } from "./numberFormat";
import { formatArea, formatMXN } from "./format";

describe("numberFormat (560)", () => {
  it("reutiliza el mismo formateador para el mismo idioma y opciones", () => {
    const a = numberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
    const b = numberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
    expect(a).toBe(b);
    expect(numberFormat("es-MX")).toBe(numberFormat("es-MX"));
  });

  it("arma uno distinto si cambian el idioma o las opciones", () => {
    expect(numberFormat("es-MX")).not.toBe(numberFormat("en-US"));
    expect(numberFormat("es-MX", { maximumFractionDigits: 1 })).not.toBe(numberFormat("es-MX", { maximumFractionDigits: 2 }));
  });

  it("los precios y superficies siguen saliendo igual", () => {
    expect(formatMXN(2450000)).toBe("$2,450,000");
    expect(formatMXN("x")).toBe("$0");
    expect(formatArea(1800)).toBe("1,800 m²");
  });
});
