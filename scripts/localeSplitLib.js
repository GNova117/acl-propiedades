// Reparto de las traducciones: «núcleo» (lo que usa el sitio público y lo compartido) y «panel» (lo que solo usan las pantallas de
// /admin). El núcleo viaja en la carga inicial; lo del panel se baja al entrar al panel. Se decide mirando QUÉ ARCHIVOS puede
// alcanzar el sitio público: se parte de main.jsx, se siguen las importaciones (también las dinámicas) y NO se entra a src/pages/admin.
// Una clave de traducción es «solo del panel» si ningún archivo alcanzable desde el sitio público la menciona. Ante la duda, núcleo.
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

// Los archivos que el sitio público puede cargar (sin entrar al panel).
export function publicFiles(srcDir, entry, { isAdminPath }) {
  const seen = new Set();
  const queue = [entry];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const code = readFileSync(file, "utf8");
    for (const match of code.matchAll(IMPORT_RE)) {
      const target = resolveImport(file, match[1] || match[2] || "");
      if (target && !isAdminPath(target) && !seen.has(target)) queue.push(target);
    }
  }
  return seen;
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

// Parte un idioma en { core, admin } según lo que usa el sitio público. `keep`: grupos o «grupo.subgrupo» que siempre van al núcleo.
export function splitLocale(locale, publicUsage, keep = []) {
  const core = {};
  const admin = {};
  const keepSet = new Set(keep);
  for (const [group, value] of Object.entries(locale)) {
    const used = publicUsage.get(group);
    if (keepSet.has(group) || used?.whole || value === null || typeof value !== "object" || Array.isArray(value)) {
      core[group] = value;
      continue;
    }
    const coreSub = {};
    const adminSub = {};
    for (const [sub, subValue] of Object.entries(value)) {
      const base = sub.replace(PLURAL_OR_CONTEXT, "$1");
      const isUsed = keepSet.has(`${group}.${sub}`) || keepSet.has(`${group}.${base}`) || [...(used?.subs || [])].some((u) => sub === u || sub.startsWith(`${u}_`) || base === u);
      (isUsed ? coreSub : adminSub)[sub] = subValue;
    }
    if (Object.keys(coreSub).length) core[group] = coreSub;
    if (Object.keys(adminSub).length) admin[group] = adminSub;
  }
  return { core, admin };
}

export function buildSplit({ root, locales, keep = [] }) {
  const srcDir = join(root, "src");
  const isAdminPath = (file) => relative(srcDir, file).startsWith(join("pages", "admin"));
  const entry = join(srcDir, "main.jsx");
  const files = publicFiles(srcDir, entry, { isAdminPath });
  const code = [...files].map((file) => readFileSync(file, "utf8")).join("\n");
  const groups = new Set(Object.values(locales).flatMap((locale) => Object.keys(locale)));
  const usage = usageOf(code, groups);
  const result = {};
  for (const [lang, locale] of Object.entries(locales)) result[lang] = splitLocale(locale, usage, keep);
  return { result, publicFileCount: files.size };
}
