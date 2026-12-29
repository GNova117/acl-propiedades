import { describe, expect, it } from "vitest";
import { isUmaExpired, normalizeUma, umaExpiresOn } from "./uma";
import { UMA_2026, simularCreditoInfonavit } from "./infonavitSimulator";

describe("UMA", () => {
  it("sin nada guardado, o con algo inválido o viejo, queda la de fábrica", () => {
    for (const saved of [null, {}, { mensual: 0, vigenciaDesde: "2027-02-01" }, { mensual: 3000, vigenciaDesde: "2025-02-01" }, { mensual: 3700, vigenciaDesde: "pronto" }]) {
      expect(normalizeUma(saved)).toBe(UMA_2026);
    }
    expect(normalizeUma({ mensual: "3700", vigenciaDesde: "2027-02-01" })).toEqual({ mensual: 3700, vigenciaDesde: "2027-02-01" });
  });

  it("vence el 1 de febrero siguiente", () => {
    expect(umaExpiresOn(UMA_2026)).toBe("2027-02-01");
    expect(umaExpiresOn({ vigenciaDesde: "2027-01-08" })).toBe("2027-02-01");
    expect(isUmaExpired(UMA_2026, new Date("2027-01-31T12:00:00"))).toBe(false);
    expect(isUmaExpired(UMA_2026, new Date("2027-02-01T12:00:00"))).toBe(true);
  });

  it("el simulador usa la UMA que se le pasa", () => {
    const input = { edad: 30, sexo: "hombre", salarioMensual: 20000, ssv: 0 };
    expect(simularCreditoInfonavit(input, { mensual: 8000 }).tasaAnual).toBeLessThan(simularCreditoInfonavit(input).tasaAnual);
  });
});
