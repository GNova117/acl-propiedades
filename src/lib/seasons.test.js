import { describe, expect, it } from "vitest";
import { getActiveSeason, greetingYear, isSeasonActive, SEASONS, splitGreeting } from "./seasons";

const season = (id) => SEASONS.find((s) => s.id === id);

describe("isSeasonActive", () => {
  it("un rango normal (que no cruza el fin de año) es activo dentro de sus fechas", () => {
    const sanValentin = season("san-valentin"); // 7–14 feb
    expect(isSeasonActive(sanValentin, new Date(2026, 1, 10))).toBe(true);
    expect(isSeasonActive(sanValentin, new Date(2026, 1, 6))).toBe(false);
    expect(isSeasonActive(sanValentin, new Date(2026, 1, 15))).toBe(false);
  });

  it("un rango que cruza el fin de año (31 dic – 6 ene) es activo en ambos lados", () => {
    const anioNuevo = season("anio-nuevo");
    expect(isSeasonActive(anioNuevo, new Date(2026, 11, 31))).toBe(true);
    expect(isSeasonActive(anioNuevo, new Date(2027, 0, 3))).toBe(true);
    expect(isSeasonActive(anioNuevo, new Date(2026, 6, 1))).toBe(false); // julio, nada que ver
  });
});

describe("greetingYear", () => {
  it("el 31 de diciembre ya felicita por el año que empieza", () => {
    expect(greetingYear(new Date(2026, 11, 31))).toBe(2027);
  });

  it("cualquier otro mes felicita por el año en curso", () => {
    expect(greetingYear(new Date(2026, 5, 15))).toBe(2026);
  });
});

describe("getActiveSeason (sin window, como en el servidor/pruebas)", () => {
  it("sin ninguna temporada vigente, devuelve null en vez de una por default", () => {
    expect(getActiveSeason(new Date(2026, 3, 15))).toBeNull(); // 15 de abril, ninguna plantilla cubre esa fecha
  });

  it("devuelve la plantilla cuya fecha sí aplica", () => {
    expect(getActiveSeason(new Date(2026, 1, 10))?.id).toBe("san-valentin");
  });
});

describe("getActiveSeason con el ajuste del panel (453)", () => {
  it("«auto» o sin ajuste sigue la fecha", () => {
    expect(getActiveSeason(new Date(2026, 1, 10), "auto")?.id).toBe("san-valentin");
    expect(getActiveSeason(new Date(2026, 1, 10))?.id).toBe("san-valentin");
  });

  it("«off» apaga las decoraciones aunque la fecha las pida", () => {
    expect(getActiveSeason(new Date(2026, 1, 10), "off")).toBeNull();
    expect(getActiveSeason(new Date(2026, 11, 20), "off")).toBeNull();
  });

  it("el id de una temporada la deja puesta en cualquier fecha", () => {
    expect(getActiveSeason(new Date(2026, 3, 15), "navidad")?.id).toBe("navidad");
  });

  it("un id que ya no existe cae a la fecha", () => {
    expect(getActiveSeason(new Date(2026, 1, 10), "ya-no-existe")?.id).toBe("san-valentin");
  });
});

// 510: en celular el saludo va en un renglón (solo la primera frase).
describe("splitGreeting", () => {
  it("separa la primera frase del resto", () => {
    expect(splitGreeting("¡Feliz Navidad y próspero Año Nuevo! Les desea ACL Propiedades.")).toEqual(["¡Feliz Navidad y próspero Año Nuevo!", "Les desea ACL Propiedades."]);
    expect(splitGreeting("Feliz Día del Amor y la Amistad. Enamórate de tu próximo hogar.")).toEqual(["Feliz Día del Amor y la Amistad.", "Enamórate de tu próximo hogar."]);
  });

  it("una sola frase queda entera", () => {
    expect(splitGreeting("Día de Muertos: honramos a quienes hicieron de su casa un hogar.")).toEqual(["Día de Muertos: honramos a quienes hicieron de su casa un hogar.", ""]);
    expect(splitGreeting(undefined)).toEqual(["", ""]);
  });
});
