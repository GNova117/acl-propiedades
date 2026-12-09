import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/fonts.css", import.meta.url), "utf8");

describe("fuentes propias", () => {
  it("declara Inter (variable, un solo archivo para 100–900) y Rajdhani (500–700) con archivos que existen", () => {
    const faces = [...css.matchAll(/font-family: "([^"]+)";[\s\S]*?font-weight: ([\d ]+);[\s\S]*?url\("([^"]+)"\)/g)];
    expect(faces.map(([, family, weight]) => `${family} ${weight}`)).toEqual(["Inter 100 900", "Rajdhani 500", "Rajdhani 600", "Rajdhani 700"]);
    for (const [, , , path] of faces) expect(existsSync(new URL(`../src/${path}`, import.meta.url)), path).toBe(true);
  });

  it("todas con font-display: swap (el texto se ve mientras carga la fuente)", () => {
    expect(css.match(/font-display: swap/g)).toHaveLength(4);
  });

  it("522: respaldos con las medidas de cada fuente, detrás de ella en la lista", () => {
    const fallbacks = [...css.matchAll(/font-family: "([^"]+ Fallback)";\s*font-weight: ([\d ]+);\s*src: (local\([^;]+);\s*size-adjust: ([\d.]+)%;/g)];
    expect(fallbacks.map(([, family, weight]) => `${family} ${weight}`)).toEqual(["Inter Fallback 100 500", "Inter Fallback 600 900", "Rajdhani Fallback 100 500", "Rajdhani Fallback 600 900"]);
    for (const [, , , src, size] of fallbacks) {
      expect(src).toMatch(/Liberation Sans/); // gemela métrica de Arial en Linux
      expect(Number(size)).toBeGreaterThan(80);
      expect(Number(size)).toBeLessThan(110);
    }
    const root = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
    expect(root).toMatch(/--font-body: "Inter", "Inter Fallback",/);
    expect(root).toMatch(/--font-heading: "Rajdhani", "Rajdhani Fallback",/);
  });
});
