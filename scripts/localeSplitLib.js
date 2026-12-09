// Reparto de las traducciones en tres partes (548):
//   «núcleo»  lo que usa la carga inicial (main.jsx, el marco del sitio, el inicio y lo que ellos bajan después): viaja de entrada;
//   «páginas» lo que solo usan las demás páginas públicas (las que App.jsx carga con `lazyPage`): se baja junto con cada página;
//   «panel»   lo que solo usan las pantallas de /admin: se baja al entrar al panel.
// Se decide mirando QUÉ ARCHIVOS se alcanzan: desde main.jsx, siguiendo las importaciones (también las dinámicas) salvo las de
// `lazyPage`, y sin entrar a src/pages/admin, sale el núcleo; desde cada `lazyPage`, las páginas. Una clave va al núcleo si algún
// archivo del núcleo la menciona; si no, a páginas si alguna página la menciona; si no, al panel. Ante la duda, a la parte más temprana.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const EXTENSIONS = [".js", ".jsx", ".ts", ".tsx"];
const PLURAL_OR_CONTEXT = /^(.*?)(?:_(?:zero|one|two|few|many|other))?$/;

export function listSourceFiles(root) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (EXTENSIONS.includes(name.slice(name.lastIndexOf("."))) && !/\.test\.[jt]sx?$/.test(name)) out.push(full);
    }
  };
  walk(root);
  return out;
}

const IMPORT_RE = /(?:import|export)\s+(?:[^"'`;]*?\s+from\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

export function resolveImport(fromFile, specifier) {
  if (!specifier.startsWith(".")) return null;
  const base = resolve(dirname(fromFile), specifier);
  const candidates = [base, ...EXTENSIONS.map((ext) => base + ext), ...EXTENSIONS.map((ext) => join(base, `index${ext}`))];
  return candidates.find((file) => existsSync(file) && statSync(file).isFile() && EXTENSIONS.some((ext) => file.endsWith(ext))) || null;
}

// Los archivos que el sitio público puede cargar desde `entries` (sin entrar al panel). `skipDynamic`: archivos a los que no se entra
// por una importación dinámica (las páginas de `lazyPage`); si alguien los importa de forma estática, sí cuentan.
export function publicFiles(srcDir, entries, { isAdminPath, skipDynamic = new Set() }) {
  const seen = new Set();
  const queue = [].concat(entries);
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const code = readFileSync(file, "utf8");
    for (const match of code.matchAll(IMPORT_RE)) {
      const target = resolveImport(file, match[1] || match[2] || "");
      if (!target || isAdminPath(target) || seen.has(target)) continue;
      if (match[2] && skipDynamic.has(target)) continue;
      queue.push(target);
    }
  }
  return seen;
}

const LAZY_PAGE_RE = /lazyPage\(\s*\(\)\s*=>\s*import\(\s*["']([^"']+)["']\s*\)\s*\)/g;

// Las páginas que App.jsx carga con `lazyPage(() => import("…"))`: antes de pintarse esperan los textos de «páginas».
export function lazyPageEntries(appFile) {
  const code = readFileSync(appFile, "utf8");
  return [...code.matchAll(LAZY_PAGE_RE)].map((match) => resolveImport(appFile, match[1])).filter(Boolean);
}

const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const BOUNDARY = "(?<![A-Za-z0-9_$.])";

// De un texto de código: para cada grupo de primer nivel, ¿se usa entero (dinámico o sin subgrupo) o qué subgrupos se mencionan?
export function usageOf(code, topLevelKeys) {
  const usage = new Map();
  for (const key of topLevelKeys) {
    const k = escapeRe(key);
    const subs = new Set();
    let whole = false;
    for (const m of code.matchAll(new RegExp(`${BOUNDARY}${k}\\.([A-Za-z0-9_$]+)`, "g"))) {
      if (m[1].startsWith("$")) whole = true; // `grupo.${algo}` → dinámico
      else subs.add(m[1]);
    }
    // El grupo como texto suelto («grupo»), `grupo.` armado con una variable o un acceso `grupo[...]`.
    if (new RegExp(`["'\`]${k}["'\`]|["'\`]${k}\\.["'\`]|${BOUNDARY}${k}\\[`).test(code)) whole = true;
    if (whole || subs.size) usage.set(key, { whole, subs });
  }
  return usage;
}

const usesSub = (used, group, sub, keepSet) => {
  const base = sub.replace(PLURAL_OR_CONTEXT, "$1");
  if (keepSet && (keepSet.has(`${group}.${sub}`) || keepSet.has(`${group}.${base}`))) return true;
  return Boolean(used?.whole) || [...(used?.subs || [])].some((u) => sub === u || sub.startsWith(`${u}_`) || base === u);
};

// Parte un idioma en { core, pages, admin }. `coreUsage`: lo que usa la carga inicial; `pagesUsage`: lo que usan las páginas públicas
// (sin él, todo lo público va al núcleo, como antes de 548). `keep`: grupos o «grupo.subgrupo» que siempre van al núcleo.
export function splitLocale(locale, coreUsage, keep = [], pagesUsage = new Map()) {
  const parts = { core: {}, pages: {}, admin: {} };
  const keepSet = new Set(keep);
  for (const [group, value] of Object.entries(locale)) {
    const used = coreUsage.get(group);
    if (keepSet.has(group) || used?.whole || value === null || typeof value !== "object" || Array.isArray(value)) {
      parts.core[group] = value;
      continue;
    }
    const pageUsed = pagesUsage.get(group);
    for (const [sub, subValue] of Object.entries(value)) {
      const part = usesSub(used, group, sub, keepSet) ? "core" : usesSub(pageUsed, group, sub) ? "pages" : "admin";
      (parts[part][group] ||= {})[sub] = subValue;
    }
  }
  return parts;
}

// ¿El archivo traduce algo? (`t(`, i18n, useTranslation, <Trans>). Si no, no puede buscar una clave: solo puede pasarla escrita
// como texto («"agenda.kinds.visita"») a quien sí traduce.
const TRANSLATES = /(?<![A-Za-z0-9_$.])t\(|i18n|useTranslation|<Trans\b|withTranslation/;
const LITERAL_RE = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g;

// El texto que se analiza de un archivo. De uno que no traduce solo cuenta lo que va entre comillas, sin las comillas: así
// `visits.filter(…)` o el nombre de una tabla («"prospects"») no se confunden con textos del sitio, y una clave escrita como texto
// («"agenda.kinds.visita"», `agenda.${tipo}`) sí cuenta.
export function analyzedCode(code) {
  if (TRANSLATES.test(code)) return code;
  return [...code.matchAll(LITERAL_RE)].map((m) => m[0].slice(1, -1)).join("\n");
}

export function buildSplit({ root, locales, keep = [] }) {
  const srcDir = join(root, "src");
  const isAdminPath = (file) => relative(srcDir, file).startsWith(join("pages", "admin"));
  const pageEntries = lazyPageEntries(join(srcDir, "App.jsx"));
  const coreFiles = publicFiles(srcDir, join(srcDir, "main.jsx"), { isAdminPath, skipDynamic: new Set(pageEntries) });
  const pageFiles = publicFiles(srcDir, pageEntries, { isAdminPath });
  const codeOf = (files) => [...files].map((file) => analyzedCode(readFileSync(file, "utf8"))).join("\n");
  const groups = new Set(Object.values(locales).flatMap((locale) => Object.keys(locale)));
  const coreUsage = usageOf(codeOf(coreFiles), groups);
  const pagesUsage = usageOf(codeOf(pageFiles), groups);
  const result = {};
  for (const [lang, locale] of Object.entries(locales)) result[lang] = splitLocale(locale, coreUsage, keep, pagesUsage);
  return { result, publicFileCount: new Set([...coreFiles, ...pageFiles]).size, pageEntries };
}
