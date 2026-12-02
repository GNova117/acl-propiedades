import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import es from "./locales/generated/es.core.json";

// Las traducciones van repartidas (scripts/splitLocales.mjs): el «núcleo» es lo que usa el sitio público y viaja en la carga inicial;
// lo que solo usan las pantallas de /admin va aparte y se baja al entrar al panel (`ensureAdminLocale`). Los archivos de
// src/i18n/locales/{es,en}.json siguen siendo la fuente: ahí se escribe; el reparto se regenera solo al compilar.
// Del núcleo solo viaja el español en la carga inicial; el inglés (otros ~100 kB comprimidos) se baja cuando se pide: con ?lang=en, con el
// idioma guardado o al tocar el botón de idioma. `i18nReady` se resuelve cuando el idioma activo ya está cargado (main.jsx espera antes de
// pintar, para que el inglés no salga un instante en español).
const LOADERS = { en: () => import("./locales/generated/en.core.json") };
const ADMIN_LOADERS = {
  es: () => import("./locales/generated/es.admin.json"),
  en: () => import("./locales/generated/en.admin.json"),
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
let adminWanted = false;

// Textos que solo usa el panel, de un idioma. Se agregan sin pisar lo que ya hubiera (los nombres de tipos que edita el admin).
function loadAdminBundle(code) {
  const load = ADMIN_LOADERS[code];
  if (!load) return Promise.resolve();
  pendingAdmin[code] ||= load()
    .then((module) => {
      i18n.addResourceBundle(code, "translation", module.default, true, false);
    })
    .catch((err) => {
      console.error("No se pudieron cargar los textos del panel", code, err);
      delete pendingAdmin[code]; // se reintenta la próxima vez
    });
  return pendingAdmin[code];
}

// Los textos del panel en español (el de respaldo) y en el idioma activo. Se llama al entrar a /admin: las pantallas del panel no se
// pintan hasta que esto termina (ver AuthShell), así que nunca se ve una llave cruda.
export function ensureAdminLocale() {
  adminWanted = true;
  const active = String(i18n.language || "es").slice(0, 2);
  return Promise.all([ensureLanguage(active), loadAdminBundle("es"), active !== "es" ? loadAdminBundle(active) : null]).then(() => undefined);
}

// Baja (una sola vez) el idioma pedido y lo agrega. `overwrite = false`: lo que ya se inyectó en caliente (los nombres de tipos de
// propiedad que edita el admin) no se pisa con los de fábrica.
export function ensureLanguage(lng) {
  const code = String(lng || "").slice(0, 2);
  const load = LOADERS[code];
  // Si ya se entró al panel, el idioma nuevo trae también sus textos del panel.
  const adminPart = adminWanted ? loadAdminBundle(code) : Promise.resolve();
  if (!load || i18n.hasResourceBundle(code, "translation") && i18n.getResource(code, "translation", "nav")) return adminPart;
  pending[code] ||= Promise.all([adminPart, load()])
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
