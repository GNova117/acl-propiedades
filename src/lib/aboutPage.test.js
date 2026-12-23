import { describe, expect, it } from "vitest";
import { MAP, aboutPhotoUrl, kmToMap, mapGrid, placeCities, splitLines, splitValues } from "./aboutPage";
import { DEFAULT_LANDING_CITIES } from "./zoneLandingPages";
import es from "../i18n/locales/es.json";
import en from "../i18n/locales/en.json";

describe("mapa de municipios de Nosotros", () => {
  it("ubica las seis ciudades de arranque dentro del mapa", () => {
    const { placed, others } = placeCities(DEFAULT_LANDING_CITIES);
    expect(others).toEqual([]);
    expect(placed.map((p) => p.name)).toEqual(DEFAULT_LANDING_CITIES);
    for (const p of placed) {
      expect(p.x, p.name).toBeGreaterThan(0);
      expect(p.x, p.name).toBeLessThan(MAP.width);
      expect(p.y, p.name).toBeGreaterThan(0);
      expect(p.y, p.name).toBeLessThan(MAP.height);
    }
  });

  it("respeta la geografía: Lerdo al oeste, San Pedro al este, Madero al norte de Matamoros", () => {
    const at = Object.fromEntries(placeCities(DEFAULT_LANDING_CITIES).placed.map((p) => [p.slug, p]));
    expect(at.lerdo.x).toBeLessThan(at["gomez-palacio"].x);
    expect(at["gomez-palacio"].x).toBeLessThan(at.torreon.x);
    expect(at.torreon.x).toBeLessThan(at.matamoros.x);
    expect(at.matamoros.x).toBeLessThan(at["san-pedro"].x);
    expect(at["francisco-i-madero"].y).toBeLessThan(at.matamoros.y);
    // Torreón–San Pedro son unos 50 km en línea recta.
    const units = Math.hypot(at.torreon.x - at["san-pedro"].x, at.torreon.y - at["san-pedro"].y);
    expect((units / kmToMap(1))).toBeGreaterThan(45);
    expect((units / kmToMap(1))).toBeLessThan(55);
  });

  it("una ciudad agregada en el panel va aparte, sin inventarle lugar", () => {
    const { placed, others } = placeCities(["Torreón", "Tlahualilo", "Constructor"]);
    expect(placed.map((p) => p.name)).toEqual(["Torreón"]);
    expect(others).toEqual([{ name: "Tlahualilo", slug: "tlahualilo" }, { name: "Constructor", slug: "constructor" }]);
  });

  it("la cuadrícula cae dentro del mapa", () => {
    const { vertical, horizontal } = mapGrid();
    expect(vertical.length).toBeGreaterThan(5);
    expect(horizontal.length).toBeGreaterThan(3);
  });
});

describe("textos en lista", () => {
  it("separa los valores de fábrica en los dos idiomas", () => {
    expect(splitValues(es.about.values)).toEqual(["Honestidad", "Responsabilidad", "Profesionalismo", "Transparencia", "Integridad", "Compromiso"]);
    expect(splitValues(en.about.values)).toEqual(["Honesty", "Responsibility", "Professionalism", "Transparency", "Integrity", "Commitment"]);
  });
  it("si son frases, las deja como texto", () => {
    expect(splitValues("Decimos siempre la verdad sobre cada propiedad, aunque cueste la venta.")).toBeNull();
    expect(splitValues("Honestidad")).toBeNull();
    expect(splitValues("")).toBeNull();
  });
  it("un renglón por certificación", () => {
    expect(splitLines("- Uno\n\n• Dos \nTres")).toEqual(["Uno", "Dos", "Tres"]);
    expect(splitLines("")).toEqual([]);
  });
});

describe("aboutPhotoUrl", () => {
  it("solo acepta direcciones de imagen seguras", () => {
    expect(aboutPhotoUrl({ url: "https://x.co/a.jpg" })).toBe("https://x.co/a.jpg");
    expect(aboutPhotoUrl({ url: "javascript:alert(1)" })).toBe("");
    expect(aboutPhotoUrl({ url: 3 })).toBe("");
    expect(aboutPhotoUrl({})).toBe("");
    expect(aboutPhotoUrl(null)).toBe("");
  });
});
