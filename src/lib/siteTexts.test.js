import { readFileSync } from "node:fs";
import i18n from "i18next";
import { beforeAll, describe, expect, it } from "vitest";
import es from "../i18n/locales/es.json";
import en from "../i18n/locales/en.json";
import { SITE_TEXT_FIELDS, applySiteTexts, defaultSiteText, hasSiteTexts, isEditableTextKey, normalizeSiteTexts, validateSiteTexts } from "./siteTexts";

const read = (bundle, key) => key.split(".").reduce((node, part) => node?.[part], bundle);

describe("lista de textos editables (457)", () => {
  it("todos existen en español e inglés y caben en su límite de fábrica", () => {
    for (const field of SITE_TEXT_FIELDS) {
      for (const bundle of [es, en]) {
        const text = read(bundle, field.key);
        expect(typeof text, field.key).toBe("string");
        expect(text.length, field.key).toBeLessThanOrEqual(field.max);
        expect(text, field.key).not.toMatch(/\{\{/);
      }
    }
    expect(defaultSiteText("hero.title")).toBe(es.hero.title);
  });

  it("todos viajan en el núcleo del sitio público (no en el reparto del panel)", () => {
    for (const field of SITE_TEXT_FIELDS) expect(defaultSiteText(field.key), field.key).toBe(read(es, field.key));
  });

  it("no hay llaves repetidas", () => {
    expect(new Set(SITE_TEXT_FIELDS.map((f) => f.key)).size).toBe(SITE_TEXT_FIELDS.length);
  });
});

describe("normalizeSiteTexts / validateSiteTexts", () => {
  it("solo conserva textos de la lista, sin vacíos y limpios", () => {
    const value = normalizeSiteTexts({
      es: { "hero.title": "  Tu   casa  ", "nav.about": "no se puede", "about.intro": "   ", "home.sell.cta": 42 },
      en: { "hero.title": "Your home" },
      fr: { "hero.title": "Ignorado" },
    });
    expect(value).toEqual({ es: { "hero.title": "Tu casa", "home.sell.cta": "42" }, en: { "hero.title": "Your home" } });
  });

  it("conserva los saltos de línea de los párrafos pero no más de uno en blanco", () => {
    const { es: texts } = normalizeSiteTexts({ es: { "about.intro": "Uno.  \n\n\n\n  Dos." } });
    expect(texts["about.intro"]).toBe("Uno.\n\nDos.");
  });

  it("un valor dañado no rompe nada", () => {
    expect(normalizeSiteTexts(null)).toEqual({ es: {}, en: {} });
    expect(normalizeSiteTexts("hola")).toEqual({ es: {}, en: {} });
    expect(normalizeSiteTexts({ es: "x", en: [] })).toEqual({ es: {}, en: {} });
    expect(hasSiteTexts({})).toBe(false);
    expect(hasSiteTexts({ es: { "hero.title": "x" } })).toBe(true);
  });

  it("avisa de lo demasiado largo y de las llaves de i18next, y no lo guarda", () => {
    const result = validateSiteTexts({ es: { "hero.title": "x".repeat(121), "about.title": "Hola {{name}}" }, en: { "hero.title": "Ok" } });
    expect(result.ok).toBe(false);
    expect(result.errors).toEqual({ "es|hero.title": "tooLong", "es|about.title": "forbidden" });
    expect(result.value).toEqual({ es: {}, en: { "hero.title": "Ok" } });
    expect(validateSiteTexts({ es: { "hero.title": "Bien" } }).ok).toBe(true);
    expect(isEditableTextKey("hero.title")).toBe(true);
    expect(isEditableTextKey("nav.about")).toBe(false);
  });
});

describe("applySiteTexts", () => {
  beforeAll(async () => {
    await i18n.init({ lng: "es", fallbackLng: "es", resources: { es: { translation: es }, en: { translation: en } }, interpolation: { escapeValue: false } });
  });

  it("pone el texto guardado encima y lo regresa al original al quitarlo", async () => {
    await applySiteTexts({ es: { "hero.title": "Título nuevo" }, en: { "hero.title": "New title" } });
    expect(i18n.t("hero.title", { lng: "es" })).toBe("Título nuevo");
    expect(i18n.t("hero.title", { lng: "en" })).toBe("New title");
    await applySiteTexts({ es: { "hero.title": "Otro más" } });
    expect(i18n.t("hero.title", { lng: "es" })).toBe("Otro más");
    expect(i18n.t("hero.title", { lng: "en" })).toBe(en.hero.title);
    await applySiteTexts({});
    expect(i18n.t("hero.title", { lng: "es" })).toBe(es.hero.title);
  });
});

describe("la base y el sitio usan la misma lista (0157, ampliada en la 0166)", () => {
  it("las mismas llaves con los mismos límites", () => {
    const sql = readFileSync(new URL("../../supabase/migrations/0166_nosotros_con_historia_certificaciones_y_foto.sql", import.meta.url), "utf8");
    const block = sql.slice(sql.indexOf("jsonb_build_object("), sql.indexOf(");", sql.indexOf("jsonb_build_object(")));
    const pairs = [...block.matchAll(/'([A-Za-z.]+)',\s*(\d+)/g)].map(([, key, max]) => [key, Number(max)]);
    expect(Object.fromEntries(pairs)).toEqual(Object.fromEntries(SITE_TEXT_FIELDS.map((f) => [f.key, f.max])));
  });
});
