import { describe, expect, it } from "vitest";
import { amenityLabel } from "./amenityLabel";

// t de prueba: conoce solo algunas llaves y devuelve la llave si no existe (como i18next).
const TABLE = { "amenityNames.alberca": "Pool" };
const t = (key) => TABLE[key] ?? key;

describe("amenityLabel", () => {
  const alberca = { key: "alberca", label: "Alberca" };
  it("en español, el de la base", () => {
    expect(amenityLabel(t, "es", alberca)).toBe("Alberca");
    expect(amenityLabel(t, "es-MX", { ...alberca, label_en: "Swimming pool" })).toBe("Alberca");
  });
  it("en inglés: primero el que capturó el equipo, luego la traducción de fábrica, luego el de la base", () => {
    expect(amenityLabel(t, "en", { ...alberca, label_en: "Swimming pool" })).toBe("Swimming pool");
    expect(amenityLabel(t, "en", alberca)).toBe("Pool");
    expect(amenityLabel(t, "en-US", { key: "gimnasio", label: "Gimnasio" })).toBe("Gimnasio");
  });
  it("un nombre en inglés vacío o con solo espacios no cuenta", () => {
    expect(amenityLabel(t, "en", { ...alberca, label_en: "  " })).toBe("Pool");
  });
  it("tolera lo que no hay", () => {
    expect(amenityLabel(t, "en", null)).toBe("");
    expect(amenityLabel(t, "en", { label: "Algo" })).toBe("Algo");
  });
});
