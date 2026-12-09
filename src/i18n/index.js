import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import es from "./locales/generated/es.core.json";

// Las traducciones van repartidas (scripts/splitLocales.mjs): el «núcleo» es lo que usa la carga inicial (marco del sitio e inicio);
// lo de las demás páginas públicas se baja con cada página (`ensurePagesLocale`, 548) y lo que solo usan las pantallas de /admin,
// al entrar al panel (`ensureAdminLocale`). Los archivos de
// src/i18n/locales/{es,en}.json siguen siendo la fuente: ahí se escribe; el reparto se regenera solo al compilar.
// Del núcleo solo viaja el español en la carga inicial; el inglés (otros ~100 kB comprimidos) se baja cuando se pide: con ?lang=en, con el
// idioma guardado o al tocar el botón de idioma. `i18nReady` se resuelve cuando el idioma activo ya está cargado (main.jsx espera antes de
// pintar, para que el inglés no salga un instante en español).
const LOADERS = { en: () => import("./locales/generated/en.core.json") };
const ADMIN_LOADERS = {
  es: () => import("./locales/generated/es.admin.json"),
  en: () => import("./locales/generated/en.admin.json"),
};
// 548: los textos de las páginas públicas que no son el inicio (ficha, aviso de privacidad, calculadoras…). Se bajan junto con la
// página (`lazyPage`, src/i18n/lazyPage.js) y al entrar al panel.
const PAGES_LOADERS = {
  es: () => import("./locales/generated/es.pages.json"),
  en: () => import("./locales/generated/en.pages.json"),
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      es: { translation: es },
    },
    fallbackLng: "es",
    supportedLngs: ["es", "en"],
    interpolation: { escapeValue: false },
    // Re-renderiza los componentes cuando se agregan traducciones en caliente:
    // los nombres de tipos de propiedad editables se inyectan así (ver
    // src/lib/propertyTypeLabels.js).
    react: { bindI18nStore: "added" },
    detection: {
      // ?lang=en (enlaces hreflang / compartidos) manda sobre lo guardado; sin él, la elección guardada o español.
      order: ["querystring", "localStorage"],
      lookupQuerystring: "lang",
      caches: ["localStorage"],
      lookupLocalStorage: "acl_language",
    },
  });

const pending = {};
const pendingAdmin = {};
const pendingPages = {};
let adminWanted = false;
let pagesWanted = false;

// Una parte de los textos (del panel o de las páginas) de un idioma. Se agrega sin pisar lo que ya hubiera (los nombres de tipos que
// edita el admin, los textos editados del sitio).
function loadBundle(loaders, cache, code, label) {
  const load = loaders[code];
  if (!load) return Promise.resolve();
  cache[code] ||= load()
    .then((module) => {
      i18n.addResourceBundle(code, "translation", module.default, true, false);
    })
    .catch((err) => {
      console.error(`No se pudieron cargar los textos ${label}`, code, err);
      delete cache[code]; // se reintenta la próxima vez
    });
  return cache[code];
}

const loadAdminBundle = (code) => loadBundle(ADMIN_LOADERS, pendingAdmin, code, "del panel");
const loadPagesBundle = (code) => loadBundle(PAGES_LOADERS, pendingPages, code, "de las páginas");

// Los textos de las páginas públicas en español (el de respaldo) y en el idioma activo. Los espera cada página antes de pintarse.
export function ensurePagesLocale() {
  pagesWanted = true;
  const active = String(i18n.language || "es").slice(0, 2);
  return Promise.all([ensureLanguage(active), loadPagesBundle("es"), active !== "es" ? loadPagesBundle(active) : null]).then(() => undefined);
}

// Los textos del panel en español (el de respaldo) y en el idioma activo. Se llama al entrar a /admin: las pantallas del panel no se
// pintan hasta que esto termina (ver AuthShell), así que nunca se ve una llave cruda.
export function ensureAdminLocale() {
  adminWanted = true;
  const active = String(i18n.language || "es").slice(0, 2);
  // El panel también usa textos que comparte con las páginas públicas (548): esos viajan con las páginas, no con el panel.
  return Promise.all([ensurePagesLocale(), loadAdminBundle("es"), active !== "es" ? loadAdminBundle(active) : null]).then(() => undefined);
}

// Baja (una sola vez) el idioma pedido y lo agrega. `overwrite = false`: lo que ya se inyectó en caliente (los nombres de tipos de
// propiedad que edita el admin) no se pisa con los de fábrica.
export function ensureLanguage(lng) {
  const code = String(lng || "").slice(0, 2);
  const load = LOADERS[code];
  // Si ya se entró al panel o a una página, el idioma nuevo trae también esos textos.
  const extraPart = Promise.all([adminWanted ? loadAdminBundle(code) : null, pagesWanted ? loadPagesBundle(code) : null]);
  if (!load || i18n.hasResourceBundle(code, "translation") && i18n.getResource(code, "translation", "nav")) return extraPart;
  pending[code] ||= Promise.all([extraPart, load()])
    .then(async ([, module]) => {
      i18n.addResourceBundle(code, "translation", module.default, true, false);
      // Si ese es el idioma activo, se vuelve a aplicar: `resolvedLanguage` (y con él <html lang>, el SEO y los plurales) se calculó cuando
      // todavía no había textos en ese idioma y seguía en español.
      if (i18n.language?.startsWith(code)) await i18n.changeLanguage(i18n.language);
    })
    .catch((err) => {
      console.error("No se pudo cargar el idioma", code, err);
    })
    .finally(() => {
      delete pending[code];
    });
  return pending[code];
}

export const i18nReady = ensureLanguage(i18n.language);

export default i18n;
