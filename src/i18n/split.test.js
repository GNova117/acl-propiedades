// El reparto de las traducciones (núcleo / panel) tiene que estar al día y no perder ni inventar nada.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generate } from "../../scripts/splitLocales.mjs";
import es from "./locales/es.json";
import en from "./locales/en.json";

const merge = (a, b) => {
  const out = { ...a };
  for (const [key, value] of Object.entries(b)) out[key] = value && typeof value === "object" && !Array.isArray(value) && out[key] ? merge(out[key], value) : value;
  return out;
};

describe("traducciones repartidas", () => {
  const files = generate();

  it("los archivos generados están al día (corre `npm run i18n:split` y súbelos)", () => {
    for (const [name, text] of Object.entries(files)) {
      expect(readFileSync(new URL(`./locales/generated/${name}`, import.meta.url), "utf8"), name).toBe(text);
    }
  });

  it("núcleo + panel = el archivo fuente completo, en los dos idiomas (no se pierde ni se inventa nada)", () => {
    for (const [lang, source] of [["es", es], ["en", en]]) {
      const core = JSON.parse(files[`${lang}.core.json`]);
      const admin = JSON.parse(files[`${lang}.admin.json`]);
      expect(merge(core, admin)).toEqual(source);
    }
  });

  it("lo que usa el sitio público está en el núcleo y el panel trae una parte importante aparte", () => {
    const core = JSON.parse(files["es.core.json"]);
    for (const group of ["nav", "common", "propertyType", "properties", "detail", "contact", "blog"]) expect(core[group], group).toBeTruthy();
    const admin = JSON.parse(files["es.admin.json"]);
    expect(Object.keys(admin).length).toBeGreaterThan(10);
    expect(JSON.stringify(admin).length).toBeGreaterThan(50_000);
  });
});
