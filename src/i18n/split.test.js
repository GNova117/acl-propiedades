// El reparto de las traducciones (núcleo / páginas / panel) tiene que estar al día y no perder ni inventar nada.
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

  it("núcleo + páginas + panel = el archivo fuente completo, en los dos idiomas (no se pierde ni se inventa nada)", () => {
    for (const [lang, source] of [["es", es], ["en", en]]) {
      const core = JSON.parse(files[`${lang}.core.json`]);
      const pages = JSON.parse(files[`${lang}.pages.json`]);
      const admin = JSON.parse(files[`${lang}.admin.json`]);
      expect(merge(merge(core, pages), admin)).toEqual(source);
    }
  });

  it("ninguna llave está en dos partes a la vez", () => {
    const leaves = (obj, prefix = "") => Object.entries(obj).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? leaves(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
    const seen = new Map();
    for (const part of ["core", "pages", "admin"]) {
      for (const key of leaves(JSON.parse(files[`es.${part}.json`]))) {
        expect(seen.get(key), `${key} en ${part} y ${seen.get(key)}`).toBeUndefined();
        seen.set(key, part);
      }
    }
  });

  it("el marco del sitio y el inicio van en el núcleo; las demás páginas y el panel, aparte", () => {
    const core = JSON.parse(files["es.core.json"]);
    for (const group of ["nav", "common", "hero", "propertyType", "properties", "footer"]) expect(core[group], group).toBeTruthy();
    const pages = JSON.parse(files["es.pages.json"]);
    // 548: el aviso de privacidad y los términos ya no viajan en la carga inicial, y de la ficha de una
    // propiedad solo se quedan los pocos textos que comparte el botón de compartir del inicio.
    for (const group of ["privacy", "terms"]) {
      expect(pages[group], group).toBeTruthy();
      expect(core[group], group).toBeUndefined();
    }
    expect(Object.keys(pages.detail).length).toBeGreaterThan(Object.keys(core.detail ?? {}).length * 5);
    const admin = JSON.parse(files["es.admin.json"]);
    expect(Object.keys(admin).length).toBeGreaterThan(10);
    expect(JSON.stringify(admin).length).toBeGreaterThan(50_000);
    // La carga inicial lleva menos de la tercera parte de los textos.
    expect(files["es.core.json"].length).toBeLessThan((files["es.pages.json"].length + files["es.admin.json"].length) / 2);
  });
});
