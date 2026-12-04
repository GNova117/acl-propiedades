import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LANDING_CITIES,
  MAX_LANDING_CITIES,
  colonyPath,
  coloniesWithListings,
  findCityBySlug,
  findColonyZone,
  getLandingCities,
  normalizeLandingCities,
  setLandingCities,
  splitColonyZone,
  subscribeLandingCities,
} from "./zoneLandingPages";
import { cityOfZone, groupZonesByCity } from "./zones";

afterEach(() => setLandingCities(null));

describe("normalizeLandingCities", () => {
  it("sin valor o sin nada válido, las de arranque", () => {
    expect(normalizeLandingCities(null)).toBe(DEFAULT_LANDING_CITIES);
    expect(normalizeLandingCities({ list: [] })).toBe(DEFAULT_LANDING_CITIES);
    expect(normalizeLandingCities({ list: ["", "  ", 5, null] })).toBe(DEFAULT_LANDING_CITIES);
    expect(normalizeLandingCities("Torreón")).toBe(DEFAULT_LANDING_CITIES);
  });
  it("acepta { list } o un arreglo y limpia espacios", () => {
    expect(normalizeLandingCities({ list: ["  Matamoros ", "Torreón"] })).toEqual(["Matamoros", "Torreón"]);
    expect(normalizeLandingCities(["Lerdo"])).toEqual(["Lerdo"]);
  });
  it("quita repetidos (aunque cambien mayúsculas o acentos) y nombres con « - » o demasiado largos", () => {
    expect(normalizeLandingCities({ list: ["Torreón", "torreon", "TORREÓN", "Gómez Palacio - Centro", "x".repeat(41), "Lerdo"] })).toEqual(["Torreón", "Lerdo"]);
  });
  it("tope de ciudades", () => {
    const many = Array.from({ length: 30 }, (_, i) => `Ciudad ${i}`);
    expect(normalizeLandingCities(many)).toHaveLength(MAX_LANDING_CITIES);
  });
});

describe("lista vigente", () => {
  it("setLandingCities cambia lo que ven las funciones sin lista explícita y avisa a quien se suscribió", () => {
    const listener = vi.fn();
    const off = subscribeLandingCities(listener);
    expect(findCityBySlug("matamoros")).toBeNull();
    expect(setLandingCities({ list: ["Torreón", "Matamoros"] })).toBe(true);
    expect(findCityBySlug("matamoros")).toBe("Matamoros");
    expect(getLandingCities()).toEqual(["Torreón", "Matamoros"]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(setLandingCities({ list: ["Torreón", "Matamoros"] })).toBe(false); // igual: no avisa
    expect(listener).toHaveBeenCalledTimes(1);
    off();
  });
  it("una ciudad quitada deja de tener página", () => {
    setLandingCities({ list: ["Torreón"] });
    expect(findCityBySlug("lerdo")).toBeNull();
    expect(colonyPath("Lerdo - Centro")).toBeNull();
  });
  it("las funciones puras aceptan la lista explícita (el servidor no comparte estado)", () => {
    const cities = ["Matamoros"];
    expect(findCityBySlug("matamoros", cities)).toBe("Matamoros");
    expect(splitColonyZone("Matamoros - Centro", cities)).toEqual({ city: "Matamoros", colony: "Centro" });
    expect(colonyPath("Matamoros - Centro", cities)).toBe("/propiedades/zona/matamoros/centro");
    expect(findColonyZone(["Matamoros - Centro"], "matamoros", "centro", cities)).toBe("Matamoros - Centro");
    const properties = [{ status: "disponible", active: true, zone: "Matamoros - Centro" }];
    expect(coloniesWithListings(properties, "Matamoros", cities)).toHaveLength(1);
    expect(getLandingCities()).toBe(DEFAULT_LANDING_CITIES); // no cambió la vigente
  });
});

describe("zonas agrupadas por las ciudades vigentes", () => {
  const zones = [{ name: "Torreón - Centro" }, { name: "Matamoros - Centro" }, { name: "Matamoros" }, { name: "Otra" }];
  it("antes de agregar la ciudad, sus zonas caen en «sin ciudad»", () => {
    expect(cityOfZone("Matamoros - Centro")).toBeNull();
    expect(groupZonesByCity(zones).map((g) => g.city)).toEqual(["Torreón", null]);
  });
  it("al agregarla, tienen su propio grupo, en el orden de la lista", () => {
    setLandingCities({ list: ["Matamoros", "Torreón"] });
    expect(cityOfZone("Matamoros - Centro")).toBe("Matamoros");
    expect(groupZonesByCity(zones).map((g) => [g.city, g.zones.length])).toEqual([["Matamoros", 2], ["Torreón", 1], [null, 1]]);
  });
});
