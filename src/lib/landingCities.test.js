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
    expect(normalizeLandingCities({ list: ["  Viesca ", "Torreón"] })).toEqual(["Viesca", "Torreón"]);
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
    expect(findCityBySlug("viesca")).toBeNull();
    expect(setLandingCities({ list: ["Torreón", "Viesca"] })).toBe(true);
    expect(findCityBySlug("viesca")).toBe("Viesca");
    expect(getLandingCities()).toEqual(["Torreón", "Viesca"]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(setLandingCities({ list: ["Torreón", "Viesca"] })).toBe(false); // igual: no avisa
    expect(listener).toHaveBeenCalledTimes(1);
    off();
  });
  it("una ciudad quitada deja de tener página", () => {
    setLandingCities({ list: ["Torreón"] });
    expect(findCityBySlug("lerdo")).toBeNull();
    expect(colonyPath("Lerdo - Centro")).toBeNull();
  });
  it("las funciones puras aceptan la lista explícita (el servidor no comparte estado)", () => {
    const cities = ["Viesca"];
    expect(findCityBySlug("viesca", cities)).toBe("Viesca");
    expect(splitColonyZone("Viesca - Centro", cities)).toEqual({ city: "Viesca", colony: "Centro" });
    expect(colonyPath("Viesca - Centro", cities)).toBe("/propiedades/zona/viesca/centro");
    expect(findColonyZone(["Viesca - Centro"], "viesca", "centro", cities)).toBe("Viesca - Centro");
    const properties = [{ status: "disponible", active: true, zone: "Viesca - Centro" }];
    expect(coloniesWithListings(properties, "Viesca", cities)).toHaveLength(1);
    expect(getLandingCities()).toBe(DEFAULT_LANDING_CITIES); // no cambió la vigente
  });
});

describe("zonas agrupadas por las ciudades vigentes", () => {
  const zones = [{ name: "Torreón - Centro" }, { name: "Viesca - Centro" }, { name: "Viesca" }, { name: "Otra" }];
  it("antes de agregar la ciudad, sus zonas caen en «sin ciudad»", () => {
    expect(cityOfZone("Viesca - Centro")).toBeNull();
    expect(groupZonesByCity(zones).map((g) => g.city)).toEqual(["Torreón", null]);
  });
  it("al agregarla, tienen su propio grupo, en el orden de la lista", () => {
    setLandingCities({ list: ["Viesca", "Torreón"] });
    expect(cityOfZone("Viesca - Centro")).toBe("Viesca");
    expect(groupZonesByCity(zones).map((g) => [g.city, g.zones.length])).toEqual([["Viesca", 2], ["Torreón", 1], [null, 1]]);
  });
});
