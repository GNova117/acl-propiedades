// Textos del sitio editables desde el panel (auditoría 457, `site_settings` clave `texts`): el encabezado del inicio, el bloque de vender,
// las herramientas, el título y la descripción para Google y la página «Nosotros». Es una lista CERRADA de textos (nada más se puede
// cambiar desde aquí) y cada uno se puede escribir en español y en inglés. Lo guardado se pone ENCIMA del texto de fábrica de
// src/i18n/locales/{es,en}.json; vaciar un texto (o «Volver al original») deja el de fábrica.
import i18n from "i18next";
import esCore from "../i18n/locales/generated/es.core.json";

export const SITE_TEXTS_KEY = "texts";
export const SITE_TEXT_LANGS = Object.freeze(["es", "en"]);

/** @typedef {{ key: string, group: "home" | "about", max: number, multiline?: boolean }} SiteTextField */
/** @type {readonly SiteTextField[]} */
export const SITE_TEXT_FIELDS = Object.freeze([
  { key: "hero.title", group: "home", max: 120 },
  { key: "hero.subtitle", group: "home", max: 300, multiline: true },
  { key: "home.tools.eyebrow", group: "home", max: 60 },
  { key: "home.tools.title", group: "home", max: 120 },
  { key: "home.sell.eyebrow", group: "home", max: 60 },
  { key: "home.sell.title", group: "home", max: 120 },
  { key: "home.sell.text", group: "home", max: 400, multiline: true },
  { key: "home.sell.cta", group: "home", max: 60 },
  { key: "home.sell.ctaSecondary", group: "home", max: 60 },
  { key: "home.seoTitle", group: "home", max: 70 },
  { key: "home.seoDescription", group: "home", max: 200, multiline: true },
  { key: "about.title", group: "about", max: 80 },
  { key: "about.intro", group: "about", max: 800, multiline: true },
  { key: "about.mission", group: "about", max: 600, multiline: true },
  { key: "about.vision", group: "about", max: 600, multiline: true },
  { key: "about.values", group: "about", max: 300, multiline: true },
  { key: "about.paymentMethodsBody", group: "about", max: 500, multiline: true },
  // De fábrica van vacíos: solo el negocio sabe su historia y sus certificaciones. Vacíos no se muestran.
  { key: "about.history", group: "about", max: 1500, multiline: true },
  { key: "about.credentials", group: "about", max: 600, multiline: true },
  { key: "about.photoCaption", group: "about", max: 140 },
]);

const FIELD_BY_KEY = new Map(SITE_TEXT_FIELDS.map((f) => [f.key, f]));
export const isEditableTextKey = (key) => FIELD_BY_KEY.has(key);

// i18next interpreta {{…}} y $t(…): en un texto libre no tiene sentido y podría dejar huecos.
const FORBIDDEN = /\{\{|\}\}|\$t\(/;

/** Lo que dice el texto de fábrica en español (para mostrarlo en el panel y comprobar límites). */
export function defaultSiteText(key) {
  /** @type {any} */
  let node = esCore;
  for (const part of key.split(".")) node = node?.[part];
  return typeof node === "string" ? node : "";
}

const clean = (value, multiline) => {
  const s = String(value ?? "").replace(/\r\n?/g, "\n");
  return (multiline ? s.replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n") : s.replace(/\s+/g, " ")).trim();
};

/**
 * Lo guardado (o lo escrito en el panel) → { es: {llave: texto}, en: {…} } solo con textos de la lista, no vacíos, dentro del límite y sin
 * llaves de i18next. Lo demás se descarta: un dato dañado no rompe el sitio.
 * @param {unknown} value
 */
export function normalizeSiteTexts(value) {
  /** @type {Record<string, Record<string, string>>} */
  const out = { es: {}, en: {} };
  const src = value && typeof value === "object" ? /** @type {Record<string, any>} */ (value) : {};
  for (const lang of SITE_TEXT_LANGS) {
    const bag = src[lang];
    if (!bag || typeof bag !== "object") continue;
    for (const field of SITE_TEXT_FIELDS) {
      const text = clean(bag[field.key], field.multiline);
      if (text && text.length <= field.max && !FORBIDDEN.test(text)) out[lang][field.key] = text;
    }
  }
  return out;
}

/**
 * Valida lo escrito en el panel: { ok, errors: { "es|llave": "tooLong" | "forbidden" }, value }. `value` es lo que se guarda.
 * @param {unknown} input
 */
export function validateSiteTexts(input) {
  /** @type {Record<string, string>} */
  const errors = {};
  const src = input && typeof input === "object" ? /** @type {Record<string, any>} */ (input) : {};
  for (const lang of SITE_TEXT_LANGS) {
    for (const field of SITE_TEXT_FIELDS) {
      const text = clean(src[lang]?.[field.key], field.multiline);
      if (!text) continue;
      if (text.length > field.max) errors[`${lang}|${field.key}`] = "tooLong";
      else if (FORBIDDEN.test(text)) errors[`${lang}|${field.key}`] = "forbidden";
    }
  }
  const value = normalizeSiteTexts(input);
  return { ok: Object.keys(errors).length === 0, errors, value };
}

export const hasSiteTexts = (value) => SITE_TEXT_LANGS.some((lang) => Object.keys(normalizeSiteTexts(value)[lang]).length > 0);

// ── Aplicar sobre i18next ─────────────────────────────────────────────────────────────────────────
// Se guarda cuál texto se está pisando para poder quitarlo: «llave» de fábrica = lo que dice el archivo de traducción del idioma.
/** @type {Record<string, Set<string>>} */
const applied = { es: new Set(), en: new Set() };

async function factoryText(lang, key) {
  if (lang === "es") return defaultSiteText(key);
  const module = await import("../i18n/locales/generated/en.core.json");
  /** @type {any} */
  let node = module.default;
  for (const part of key.split(".")) node = node?.[part];
  return typeof node === "string" ? node : undefined;
}

/**
 * Pone los textos guardados sobre los de fábrica y devuelve los de fábrica a lo que ya no esté (se llama al abrir el sitio y al guardar).
 * Si el idioma aún no se ha bajado, el texto queda en su espacio y `addResourceBundle(…, overwrite = false)` de i18n/index.js lo respeta.
 * @param {unknown} value
 */
export async function applySiteTexts(value) {
  const texts = normalizeSiteTexts(value);
  for (const lang of SITE_TEXT_LANGS) {
    for (const [key, text] of Object.entries(texts[lang])) {
      i18n.addResource(lang, "translation", key, text);
      applied[lang].add(key);
    }
    for (const key of [...applied[lang]]) {
      if (key in texts[lang]) continue;
      applied[lang].delete(key);
      const original = await factoryText(lang, key);
      if (original !== undefined) i18n.addResource(lang, "translation", key, original);
    }
  }
}
