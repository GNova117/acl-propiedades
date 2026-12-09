// Reparte es.json y en.json en «núcleo» (carga inicial), «páginas» (las demás páginas públicas, se bajan con cada una; 548) y
// «panel» (solo /admin, se baja al entrar al panel).
// Uso: npm run i18n:split   (regenera src/i18n/locales/generated/*)  ·  npm run i18n:split:check   (falla si están desactualizados)
// Se corre solo antes de compilar. Ver scripts/localeSplitLib.js para cómo se decide qué es del panel.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { buildSplit } from "./localeSplitLib.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const localesDir = join(root, "src/i18n/locales");
const outDir = join(localesDir, "generated");
const read = (file) => JSON.parse(readFileSync(join(localesDir, file), "utf8"));

// Grupos o «grupo.subgrupo» que se piden de formas que el análisis no ve (se agregan aquí si una pantalla pública muestra una llave cruda).
const KEEP = JSON.parse(readFileSync(join(root, "src/i18n/coreKeys.json"), "utf8")).keep;

export function generate() {
  const { result } = buildSplit({ root, locales: { es: read("es.json"), en: read("en.json") }, keep: KEEP });
  const files = {};
  for (const [lang, parts] of Object.entries(result)) {
    files[`${lang}.core.json`] = `${JSON.stringify(parts.core, null, 1)}\n`;
    files[`${lang}.pages.json`] = `${JSON.stringify(parts.pages, null, 1)}\n`;
    files[`${lang}.admin.json`] = `${JSON.stringify(parts.admin, null, 1)}\n`;
  }
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = generate();
  if (process.argv.includes("--check")) {
    const stale = Object.entries(files).filter(([name, text]) => !existsSync(join(outDir, name)) || readFileSync(join(outDir, name), "utf8") !== text);
    if (stale.length) {
      console.error(`Las traducciones repartidas están desactualizadas (${stale.map(([n]) => n).join(", ")}): corre \`npm run i18n:split\` y sube el resultado.`);
      process.exit(1);
    }
    console.log("Traducciones repartidas al día.");
  } else {
    mkdirSync(outDir, { recursive: true });
    for (const [name, text] of Object.entries(files)) writeFileSync(join(outDir, name), text);
    console.log(`Traducciones repartidas: ${Object.keys(files).join(", ")}`);
  }
}
